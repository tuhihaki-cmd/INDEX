/**
 * MODULE TRỢ LÝ AI HỌC TẬP TOÀN DIỆN - QUIZMASTER VN
 * Kiến trúc 2 Tầng:
 * - Tầng 1 (Không Key - Free 100%): Hoạt động đầy đủ toàn bộ 4 nhóm tính năng cốt lõi bằng thuật toán nội bộ thông minh.
 * - Tầng 2 (Có Key - AI Pro 3.5): Kết hợp sức mạnh Gemini 3.5 Flash Lite / Flash Latest để tư duy sâu, dẫn dắt Socrates, chấm Feynman, đọc hiểu & trích dẫn trang từ tài liệu.
 */

export function initAIAssistant(app) {
    const STORAGE_KEY_API = 'qm_admin_free_gemini_key';
    const STORAGE_KEY_PROFILE = 'qm_ai_dynamic_profile_v1';
    const STORAGE_KEY_SRS = 'qm_ai_srs_cards_v1';
    const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'];

    // Tải Bộ nhớ dài hạn (Dynamic Profile) & Dữ liệu Ôn tập ngắt quãng (Spaced Repetition)
    function loadProfile() {
        try {
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_PROFILE) || '{}');
            return {
                persona: raw.persona || 'tam-ly', // 'tam-ly' | 'hai-huoc' | 'nghiem-khac'
                studyGoal: raw.studyGoal || '',
                examDeadline: raw.examDeadline || '',
                weakTopics: Array.isArray(raw.weakTopics) ? raw.weakTopics : [],
                sessionsCount: Number(raw.sessionsCount || 0) + 1
            };
        } catch {
            return { persona: 'tam-ly', studyGoal: '', examDeadline: '', weakTopics: [], sessionsCount: 1 };
        }
    }

    function saveProfile(prof) {
        localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(prof));
    }

    function loadSRS() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY_SRS) || '[]');
        } catch {
            return [];
        }
    }

    function saveSRS(cards) {
        localStorage.setItem(STORAGE_KEY_SRS, JSON.stringify(cards));
    }

    const profile = loadProfile();
    saveProfile(profile);

    const state = {
        isOpen: false,
        activeQuiz: null,
        quizCounter: 0,
        streak: 0,
        chatHistory: [],
        lastAuditReport: null,
        lastGeneratedExam: '',
        lastGeneratedFileName: 'de-trac-nghiem-ai.txt',
        // Dữ liệu nguồn tài liệu khóa chặt (Strict Grounding)
        groundedDoc: null, // { name, pages: [{ page, text }], fullText }
        // Chế độ sư phạm đang kích hoạt: 'normal' | 'socrates' | 'feynman' | 'roleplay'
        pedagogyMode: 'normal',
        feynmanTopic: '',
        roleplayTopic: '',
        // Bộ thẻ Flashcard / SRS vừa tạo
        lastFlashcards: [],
        srsQueue: [],
        srsIndex: 0
    };

    function hasApiKey() {
        return Boolean((localStorage.getItem(STORAGE_KEY_API) || '').trim());
    }

    async function callGeminiWithFallback(apiKey, contentsOrPrompt, systemInstruction = null, temperature = 0.45) {
        let lastErrorMessage = 'Lỗi kết nối Gemini API';
        let lastStatus = 0;

        const contents = Array.isArray(contentsOrPrompt)
            ? contentsOrPrompt
            : [{ role: 'user', parts: [{ text: String(contentsOrPrompt) }] }];

        const payload = {
            contents,
            generationConfig: {
                temperature,
                maxOutputTokens: 8192
            }
        };

        if (systemInstruction) {
            payload.systemInstruction = { parts: [{ text: systemInstruction }] };
        }

        for (const modelName of GEMINI_MODELS) {
            const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                }
            );
            const data = await res.json();
            if (res.ok) {
                return (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
            }
            lastStatus = res.status;
            lastErrorMessage = data?.error?.message || lastErrorMessage;
        }

        if (lastStatus === 400 || lastStatus === 403) {
            localStorage.removeItem(STORAGE_KEY_API);
            updateTierBadge();
        }
        throw new Error(lastErrorMessage);
    }

    function loadScriptOnce(src) {
        return new Promise((resolve, reject) => {
            if (document.querySelector(`script[src="${src}"]`)) return resolve();
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = () => reject(new Error(`Không tải được thư viện: ${src}`));
            document.head.appendChild(s);
        });
    }

    // Đọc file Word / PDF / TXT kèm phân trang chi tiết để hỗ trợ Strict Grounding (trích dẫn số trang)
    async function extractStructuredDoc(file) {
        const lowerName = file.name.toLowerCase();
        const arrayBuffer = await file.arrayBuffer();

        if (lowerName.endsWith('.docx')) {
            await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js');
            const result = await window.mammoth.extractRawText({ arrayBuffer });
            const text = (result.value || '').trim();
            // Chia đoạn ~1800 ký tự tương ứng 1 trang chuẩn Word
            const pages = [];
            for (let i = 0; i < text.length; i += 1800) {
                pages.push({ page: Math.floor(i / 1800) + 1, text: text.slice(i, i + 1800) });
            }
            return { name: file.name, pages, fullText: text };
        }

        if (lowerName.endsWith('.pdf')) {
            const pdfjsUrl = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            await loadScriptOnce(pdfjsUrl);
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            const pages = [];
            let fullText = '';
            const maxPages = Math.min(pdf.numPages, 120);
            for (let p = 1; p <= maxPages; p++) {
                const page = await pdf.getPage(p);
                const content = await page.getTextContent();
                const pageStr = content.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim();
                pages.push({ page: p, text: pageStr });
                fullText += `\n[Trang ${p}] ${pageStr}`;
            }
            return { name: file.name, pages, fullText: fullText.trim() };
        }

        const text = (await file.text()).trim();
        const pages = [];
        for (let i = 0; i < text.length; i += 1800) {
            pages.push({ page: Math.floor(i / 1800) + 1, text: text.slice(i, i + 1800) });
        }
        return { name: file.name, pages, fullText: text };
    }

    function sampleDistributedText(rawText, maxChars = 48000) {
        const clean = String(rawText || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (clean.length <= maxChars) return clean;

        const chunksCount = 6;
        const perChunk = Math.floor(maxChars / chunksCount);
        const step = Math.floor((clean.length - perChunk) / (chunksCount - 1));
        const parts = [];

        for (let i = 0; i < chunksCount; i++) {
            const start = i === chunksCount - 1 ? Math.max(0, clean.length - perChunk) : i * step;
            parts.push(`[Phần ${i + 1}/${chunksCount}]\n` + clean.slice(start, start + perChunk));
        }
        return parts.join('\n\n');
    }

    /* ==================== NHÓM 1: TẠO ĐỀ, TÓM TẮT & FLASHCARD (NO KEY & PRO KEY) ==================== */
    function generateQuestionsOfflineFromText(rawText, desiredCount) {
        const existingKeys = collectExistingQuestionKeys();
        const seen = new Set();
        const sentences = String(rawText || '')
            .replace(/\[Trang \d+\]/g, ' ')
            .replace(/\s+/g, ' ')
            .split(/(?<=[.!?])\s+/)
            .map(s => s.trim())
            .filter(s => s.length >= 45 && s.length <= 260);

        const defPatterns = [
            /^(.{10,90}?)\s+(?:là|được hiểu là|được định nghĩa là)\s+(.{15,160})$/i,
            /^(.{10,90}?)\s+(?:bao gồm|gồm có|được chia thành|có đặc điểm là|có vai trò)\s+(.{15,160})$/i
        ];

        const candidates = [];
        const predicatePool = [];

        sentences.forEach(sent => {
            const cleanSent = sent.replace(/[.!?]+$/, '').trim();
            for (const pat of defPatterns) {
                const m = cleanSent.match(pat);
                if (m) {
                    const subj = m[1].trim();
                    const pred = m[2].trim();
                    if (subj.split(' ').length >= 2 && pred.split(' ').length >= 3) {
                        candidates.push({ subj, pred, full: cleanSent });
                        predicatePool.push(pred);
                        break;
                    }
                }
            }
        });

        if (candidates.length < desiredCount) {
            sentences.forEach(sent => {
                const cleanSent = sent.replace(/[.!?]+$/, '').trim();
                const words = cleanSent.split(' ');
                if (words.length >= 10 && words.length <= 35) {
                    const midIdx = Math.floor(words.length * 0.6);
                    const targetPhrase = words.slice(midIdx, midIdx + 3).join(' ').replace(/[,:;()]/g, '');
                    if (targetPhrase.length >= 6) {
                        const maskedQ = cleanSent.replace(targetPhrase, '________');
                        candidates.push({
                            isCloze: true,
                            question: `Hoàn thành nhận định sau theo tài liệu: "${maskedQ}"`,
                            answer: targetPhrase,
                            full: cleanSent
                        });
                        predicatePool.push(targetPhrase);
                    }
                }
            });
        }

        const fallbackDistractors = [
            'Không thuộc nội dung quy định trong tài liệu',
            'Chỉ áp dụng trong điều kiện đặc biệt ngoài phạm vi nghiên cứu',
            'Là yếu tố thứ yếu không ảnh hưởng đến bản chất vấn đề',
            'Được thực hiện sau khi hoàn tất toàn bộ quy trình đánh giá',
            'Chỉ mang tính chất tham khảo tạm thời trong giai đoạn đầu'
        ];

        const results = [];
        for (const item of candidates) {
            if (results.length >= desiredCount) break;
            const qText = item.isCloze
                ? item.question
                : `Theo nội dung tài liệu, phát biểu nào sau đây đúng về "${item.subj}"?`;
            const correctAns = item.isCloze ? item.answer : item.pred;

            const normQ = normalizeText(qText);
            if (seen.has(normQ) || existingKeys.has(normQ)) continue;
            seen.add(normQ);

            const distractors = [];
            const shuffledPool = [...predicatePool, ...fallbackDistractors].sort(() => Math.random() - 0.5);
            for (const candOpt of shuffledPool) {
                if (distractors.length >= 3) break;
                if (normalizeText(candOpt) !== normalizeText(correctAns) && !distractors.some(d => normalizeText(d) === normalizeText(candOpt))) {
                    distractors.push(candOpt);
                }
            }
            if (distractors.length < 3) continue;

            const correctIndex = Math.floor(Math.random() * 4);
            const options = [...distractors];
            options.splice(correctIndex, 0, correctAns);

            results.push({
                question: qText,
                options,
                correctIndex,
                explanation: `Trích từ tài liệu: "${item.full}".`
            });
        }
        return results;
    }

    // Tạo Flashcard & Sơ đồ tư duy từ tài liệu (No Key & Pro Key)
    function generateFlashcardsOffline(rawText, maxCards = 10) {
        const sentences = String(rawText || '')
            .replace(/\[Trang \d+\]/g, ' ')
            .replace(/\s+/g, ' ')
            .split(/(?<=[.!?])\s+/)
            .map(s => s.trim())
            .filter(s => s.length >= 35 && s.length <= 240);

        const cards = [];
        const seen = new Set();
        for (const s of sentences) {
            if (cards.length >= maxCards) break;
            const m = s.match(/^(.{8,85}?)\s+(?:là|bao gồm|gồm có|có vai trò|được định nghĩa là)\s+(.{15,170})[.!?]?$/i);
            if (m) {
                const front = m[1].trim();
                const back = m[2].trim();
                const key = normalizeText(front);
                if (!seen.has(key)) {
                    seen.add(key);
                    cards.push({ front: `Khái niệm / Đặc điểm: ${front}?`, back });
                }
            }
        }
        return cards;
    }

    // Tìm kiếm khóa nguồn dữ liệu (Strict Grounding) kèm số trang cụ thể
    function queryGroundedDocOffline(query) {
        if (!state.groundedDoc || !Array.isArray(state.groundedDoc.pages)) return [];
        const normFull = normalizeText(query);
        const tokens = normFull.split(' ').filter(t => t.length >= 2);
        const hits = [];

        state.groundedDoc.pages.forEach(p => {
            const sentences = p.text.split(/(?<=[.!?])\s+/);
            sentences.forEach(sent => {
                const normSent = normalizeText(sent);
                let score = 0;
                if (normSent.includes(normFull)) score += 100;
                else if (tokens.length > 0) {
                    let matched = 0;
                    tokens.forEach(tk => { if (normSent.includes(tk)) matched++; });
                    if (matched >= Math.max(1, Math.ceil(tokens.length * 0.5))) score += matched * 15;
                }
                if (score > 0 && sent.trim().length > 20) {
                    hits.push({ page: p.page, text: sent.trim(), score });
                }
            });
        });

        return hits.sort((a, b) => b.score - a.score).slice(0, 4);
    }

    function parseGeneratedBlocks(rawOutput) {
        const cleaned = String(rawOutput || '')
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/^```[\w-]*\s*/gm, '')
            .replace(/```$/gm, '')
            .trim();

        const blocks = cleaned
            .split(/(?=(?:^|\n)\s*(?:Câu|Question)\s*\d+\s*[:.)\-])/i)
            .map(b => b.trim())
            .filter(Boolean);

        const letters = ['A', 'B', 'C', 'D'];
        const parsed = [];

        for (const block of blocks) {
            const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            if (lines.length < 5) continue;

            const qLine = lines[0].replace(/^(?:Câu|Question)\s*\d+\s*[:.)\-]\s*/i, '').trim();
            if (!qLine) continue;

            const opts = ['', '', '', ''];
            let correctIdx = -1;
            let explanation = '';

            for (let i = 1; i < lines.length; i++) {
                const line = lines[i];
                const expMatch = line.match(/^(?:Giải\s*thích|Lời\s*giải|Explanation)\s*[:\-]\s*(.+)/i);
                if (expMatch) {
                    explanation = expMatch[1].trim();
                    continue;
                }

                const optMatch = line.match(/^(\*?)\s*([A-D])\s*[.)\-:]\s*(.+)/i);
                if (optMatch) {
                    const idx = letters.indexOf(optMatch[2].toUpperCase());
                    const hasStarPrefix = optMatch[1] === '*';
                    let textOpt = optMatch[3].trim();
                    const hasStarSuffix = /\*$/.test(textOpt);
                    if (hasStarSuffix) textOpt = textOpt.replace(/\*+$/, '').trim();
                    opts[idx] = textOpt;
                    if (hasStarPrefix || hasStarSuffix) {
                        correctIdx = idx;
                    }
                }
            }

            if (opts.every(o => o.length > 0)) {
                if (correctIdx < 0) correctIdx = 0;
                parsed.push({
                    question: qLine,
                    options: opts,
                    correctIndex: correctIdx,
                    explanation: explanation || 'Dựa theo nội dung tài liệu đã cung cấp.'
                });
            }
        }
        return parsed;
    }

    function formatQuestionsToStandardText(list) {
        const letters = ['A', 'B', 'C', 'D'];
        return list.map((q, idx) => {
            const optText = q.options
                .map((o, i) => `${i === q.correctIndex ? '*' : ''}${letters[i]}. ${o}`)
                .join('\n');
            return `Câu ${idx + 1}: ${q.question}\n${optText}\nGiải thích: ${q.explanation}`;
        }).join('\n\n');
    }

    function collectExistingQuestionKeys() {
        const keys = new Set();
        (app.subjects || []).forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            sub.questions.forEach(q => {
                const k = normalizeText(q.question);
                if (k) keys.add(k);
            });
        });
        return keys;
    }

    async function generateNonDuplicateQuestions({ apiKey, desiredCount, sourcePromptBuilder, onProgress }) {
        const target = Math.max(1, parseInt(desiredCount, 10) || 15);
        const existingKeys = collectExistingQuestionKeys();
        const seenInBatch = new Set();
        const collected = [];

        const batchSize = 15;
        const maxRounds = Math.max(3, Math.ceil(target / batchSize) + 3);

        for (let round = 0; round < maxRounds && collected.length < target; round++) {
            const remaining = target - collected.length;
            const askCount = Math.min(batchSize, remaining + (round > 0 ? 3 : 0));

            if (typeof onProgress === 'function') {
                onProgress(collected.length, target, round + 1);
            }

            const avoidList = collected.slice(-25).map(item => `- ${item.question}`).join('\n');
            const prompt = sourcePromptBuilder(askCount, round + 1, avoidList);
            const rawText = await callGeminiWithFallback(apiKey, prompt);
            const candidates = parseGeneratedBlocks(rawText);

            for (const cand of candidates) {
                if (collected.length >= target) break;
                const normQ = normalizeText(cand.question);
                if (!normQ || normQ.length < 8) continue;
                if (seenInBatch.has(normQ) || existingKeys.has(normQ)) continue;

                seenInBatch.add(normQ);
                collected.push(cand);
            }
        }
        return collected;
    }

    /* ==================== GIAO DIỆN WIDGET ==================== */
    const root = document.createElement('div');
    root.id = 'qm-ai-assistant-root';
    root.className = 'hidden';
    root.innerHTML = `
        <button type="button" id="qm-ai-fab" title="Mở Trợ lý AI Học Tập"
            class="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-600 via-indigo-600 to-violet-600 hover:from-primary-700 hover:to-violet-700 text-white shadow-xl shadow-primary-600/30 flex items-center justify-center transition-all hover:scale-105 active:scale-95">
            <i class="fa-solid fa-robot text-xl"></i>
            <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900"></span>
        </button>

        <div id="qm-ai-panel"
            class="fixed right-4 sm:right-5 z-40 hidden flex-col w-[calc(100vw-2rem)] sm:w-[440px] max-h-[84vh] h-[610px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden fade-in"
            style="bottom: 5.25rem;">
            <!-- Header -->
            <div class="px-4 py-3 bg-gradient-to-r from-primary-600 via-indigo-600 to-violet-600 text-white flex items-center justify-between shrink-0">
                <div class="flex items-center gap-2.5">
                    <div class="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                        <i class="fa-solid fa-robot text-base"></i>
                    </div>
                    <div>
                        <div class="font-bold text-sm leading-tight flex items-center gap-1.5">
                            <span>Trợ lý AI Học Tập</span>
                            <span id="qm-ai-tier-badge" class="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 uppercase">Free</span>
                        </div>
                        <p id="qm-ai-mode-sub" class="text-[11px] text-indigo-100">Sư phạm • Tài liệu • Lộ trình • Luyện tập</p>
                    </div>
                </div>
                <div class="flex items-center gap-1">
                    <button type="button" data-ai-cmd="persona-menu" title="Chọn tính cách AI & Bộ nhớ học tập" class="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-xs transition-colors">
                        <i class="fa-solid fa-masks-theater"></i>
                    </button>
                    <button type="button" data-ai-cmd="config-gemini-key" title="Gắn / Đổi Gemini Key để kết hợp AI 3.5 Pro" class="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-xs transition-colors">
                        <i class="fa-solid fa-key"></i>
                    </button>
                    <button type="button" id="qm-ai-clear-btn" title="Làm mới cuộc trò chuyện" class="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-xs transition-colors">
                        <i class="fa-solid fa-rotate-right"></i>
                    </button>
                    <button type="button" id="qm-ai-close-btn" title="Thu gọn" class="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-sm transition-colors">
                        <i class="fa-solid fa-chevron-down"></i>
                    </button>
                </div>
            </div>

            <!-- Danh sách tin nhắn -->
            <div id="qm-ai-messages" class="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950/50 text-xs sm:text-[13px]"></div>

            <input type="file" id="qm-ai-doc-to-exam-input" accept=".docx,.pdf,.txt" class="hidden">
            <input type="file" id="qm-ai-file-input" accept=".txt,.json,.csv,.html,.htm" class="hidden">

            <!-- Thanh công cụ nhanh 4 nhóm tính năng -->
            <div id="qm-ai-quick-bar" class="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto shrink-0">
                <button type="button" data-ai-cmd="doc-studio" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/60 dark:hover:bg-violet-900/70 text-violet-700 dark:text-violet-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-file-word"></i> Tài liệu & Đề
                </button>
                <button type="button" data-ai-cmd="pedagogy-menu" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/70 text-sky-700 dark:text-sky-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-graduation-cap"></i> Socrates & Feynman
                </button>
                <button type="button" data-ai-cmd="srs-review" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 text-amber-700 dark:text-amber-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-layer-group"></i> Ôn ngắt quãng
                </button>
                <button type="button" data-ai-cmd="study-plan" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/70 text-teal-700 dark:text-teal-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-calendar-check"></i> Lộ trình 15p
                </button>
                <button type="button" data-ai-cmd="quiz" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-primary-700 dark:text-primary-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-bolt text-amber-500"></i> Đố 1 câu
                </button>
                <button type="button" data-ai-cmd="analyze" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-chart-line"></i> Lỗ hổng
                </button>
                <button type="button" id="qm-ai-admin-file-btn" data-ai-cmd="admin-file-check" class="hidden shrink-0 px-2.5 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 dark:bg-orange-950/60 dark:hover:bg-orange-900/70 text-orange-700 dark:text-orange-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-file-circle-check"></i> Rà soát file
                </button>
                <button type="button" id="qm-ai-admin-quick" data-ai-cmd="admin-audit" class="hidden shrink-0 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-shield-halved"></i> Kho đề
                </button>
            </div>

            <!-- Ô nhập liệu -->
            <form id="qm-ai-form" class="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0">
                <input type="text" id="qm-ai-input" autocomplete="off" placeholder="Hỏi bài, giải thích, hoặc gõ lệnh..."
                    class="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm focus:ring-2 focus:ring-primary-500 outline-none">
                <button type="submit" class="w-9 h-9 rounded-xl bg-primary-600 hover:bg-primary-700 text-white flex items-center justify-center shrink-0 transition-colors" title="Gửi">
                    <i class="fa-solid fa-paper-plane text-xs"></i>
                </button>
            </form>
        </div>
    `;
    document.body.appendChild(root);

    const fab = document.getElementById('qm-ai-fab');
    const panel = document.getElementById('qm-ai-panel');
    const messagesBox = document.getElementById('qm-ai-messages');
    const inputEl = document.getElementById('qm-ai-input');
    const formEl = document.getElementById('qm-ai-form');
    const adminQuickBtn = document.getElementById('qm-ai-admin-quick');
    const adminFileBtn = document.getElementById('qm-ai-admin-file-btn');
    const fileInputEl = document.getElementById('qm-ai-file-input');
    const docToExamInputEl = document.getElementById('qm-ai-doc-to-exam-input');
    const tierBadge = document.getElementById('qm-ai-tier-badge');
    const modeSubLabel = document.getElementById('qm-ai-mode-sub');

    function updateTierBadge() {
        if (!tierBadge) return;
        if (hasApiKey()) {
            tierBadge.textContent = 'AI 3.5 Pro';
            tierBadge.className = 'px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-300 text-slate-900 uppercase';
        } else {
            tierBadge.textContent = 'Free';
            tierBadge.className = 'px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 uppercase';
        }
    }

    function updatePedagogyStatus() {
        if (!modeSubLabel) return;
        const modeLabels = {
            normal: 'Sư phạm • Tài liệu • Lộ trình • Luyện tập',
            socrates: '🏛️ Chế độ Socrates: Hỏi gợi mở từng bước',
            feynman: '🧠 Kỹ thuật Feynman: Kiểm tra độ hiểu sâu',
            roleplay: '🎭 Nhập vai & Giả lập tình huống'
        };
        modeSubLabel.textContent = modeLabels[state.pedagogyMode] || modeLabels.normal;
    }

    function esc(str) {
        return app.escapeHtml(str);
    }

    function normalizeText(str) {
        return String(str || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function formatChatMarkdown(text) {
        let safe = esc(text);
        safe = safe.replace(/```([\s\S]*?)```/g, '<pre class="p-2 rounded-lg bg-slate-900 text-slate-100 text-[11px] overflow-x-auto my-1 font-mono"><code>$1</code></pre>');
        safe = safe.replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-primary-600 dark:text-primary-400 font-mono text-[11px]">$1</code>');
        safe = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        safe = safe.replace(/\*(.+?)\*/g, '<em>$1</em>');
        safe = safe.replace(/\n/g, '<br>');
        return safe;
    }

    function scrollToBottom() {
        messagesBox.scrollTop = messagesBox.scrollHeight;
    }

    function addBotHtml(html) {
        const wrapper = document.createElement('div');
        wrapper.className = 'flex items-start gap-2 fade-in';
        wrapper.innerHTML = `
            <div class="w-7 h-7 rounded-xl bg-primary-100 dark:bg-primary-900/50 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0 mt-0.5 text-xs">
                <i class="fa-solid fa-robot"></i>
            </div>
            <div class="flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl rounded-tl-sm p-3 text-slate-700 dark:text-slate-200 shadow-xs leading-relaxed space-y-2 break-words">
                ${html}
            </div>
        `;
        messagesBox.appendChild(wrapper);
        scrollToBottom();
        return wrapper;
    }

    function addUserText(text) {
        const wrapper = document.createElement('div');
        wrapper.className = 'flex justify-end fade-in';
        wrapper.innerHTML = `
            <div class="max-w-[82%] bg-primary-600 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 shadow-xs leading-relaxed break-words">
                ${esc(text)}
            </div>
        `;
        messagesBox.appendChild(wrapper);
        scrollToBottom();
    }

    function getPersonaStyle() {
        const map = {
            'tam-ly': {
                name: 'Tâm lý & Động viên',
                tonePrompt: 'Giọng điệu ấm áp, kiên nhẫn, luôn động viên khi người học gặp câu khó.'
            },
            'hai-huoc': {
                name: 'Hài hước & Gần gũi',
                tonePrompt: 'Giọng điệu dí dỏm, dùng ví dụ đời thường vui nhộn giúp dễ nhớ bài.'
            },
            'nghiem-khac': {
                name: 'Giám khảo Nghiêm khắc',
                tonePrompt: 'Giọng điệu chuẩn mực, súc tích, tập trung vào tính chính xác học thuật và barem chấm điểm.'
            }
        };
        return map[profile.persona] || map['tam-ly'];
    }

    function renderWelcome() {
        messagesBox.innerHTML = '';
        state.chatHistory = [];
        state.pedagogyMode = 'normal';
        updateTierBadge();
        updatePedagogyStatus();

        const user = app.currentUser;
        const name = user ? (user.fullName || user.username) : 'bạn';
        const isPro = hasApiKey();
        const dueCards = loadSRS().filter(c => c.nextReview <= Date.now()).length;

        addBotHtml(`
            <p>Chào <strong>${esc(name)}</strong>! Mình là <strong>Trợ lý AI Học Tập Toàn Diện</strong> ${isPro ? '<span class="text-amber-600 dark:text-amber-400 font-bold">(AI 3.5 Pro ✨)</span>' : '<span class="text-emerald-600 dark:text-emerald-400 font-bold">(Bản Free Không Key)</span>'}.</p>
            ${dueCards > 0 ? `<div class="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11.5px] text-amber-800 dark:text-amber-300 flex items-center justify-between">
                <span><i class="fa-solid fa-bell mr-1"></i>Bạn có <strong>${dueCards} thẻ kiến thức</strong> đến hạn ôn tập!</span>
                <button type="button" data-ai-cmd="srs-review" class="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px]">Ôn ngay</button>
            </div>` : ''}
            <div class="grid grid-cols-2 gap-1.5 text-[11px] pt-0.5">
                <button type="button" data-ai-cmd="doc-studio" class="p-2 rounded-xl bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/50 text-left border border-violet-200/70 dark:border-violet-800/50">
                    <div class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-book-open mr-1"></i>Xử lý Tài liệu</div>
                    <div class="text-[10px] text-slate-500">Tạo đề, Tóm tắt, Flashcard, Khóa nguồn</div>
                </button>
                <button type="button" data-ai-cmd="pedagogy-menu" class="p-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 text-left border border-sky-200/70 dark:border-sky-800/50">
                    <div class="font-bold text-sky-700 dark:text-sky-300"><i class="fa-solid fa-brain mr-1"></i>Tư duy Sư phạm</div>
                    <div class="text-[10px] text-slate-500">Socrates, Feynman, Chấm nháp</div>
                </button>
                <button type="button" data-ai-cmd="study-plan" class="p-2 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-left border border-teal-200/70 dark:border-teal-800/50">
                    <div class="font-bold text-teal-700 dark:text-teal-300"><i class="fa-solid fa-route mr-1"></i>Lộ trình & Mục tiêu</div>
                    <div class="text-[10px] text-slate-500">Micro-quests 15p/ngày, Lịch học</div>
                </button>
                <button type="button" data-ai-cmd="roleplay-menu" class="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-left border border-rose-200/70 dark:border-rose-800/50">
                    <div class="font-bold text-rose-700 dark:text-rose-300"><i class="fa-solid fa-masks-theater mr-1"></i>Nhập vai & Giả lập</div>
                    <div class="text-[10px] text-slate-500">Vấn đáp, Ngoại ngữ, Tính cách AI</div>
                </button>
            </div>
            ${!isPro ? `<p class="text-[11px] text-slate-500">Đang chạy thuật toán <strong>Free Không Key</strong>. Bấm <i class="fa-solid fa-key text-amber-500"></i> trên góc phải để kết hợp <strong>Gemini 3.5</strong> xịn hơn!</p>` : ''}
        `);
    }

    /* ==================== MENU NHÓM 1: TÀI LIỆU, TÓM TẮT, FLASHCARD & KHÓA NGUỒN ==================== */
    function openDocStudio() {
        const isPro = hasApiKey();
        const groundedStatus = state.groundedDoc
            ? `<div class="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] flex items-center justify-between">
                <span><i class="fa-solid fa-lock mr-1"></i>Đang khóa nguồn: <strong>${esc(state.groundedDoc.name)}</strong> (${state.groundedDoc.pages.length} trang)</span>
                <button type="button" data-ai-cmd="clear-grounding" class="underline font-bold">Gỡ</button>
               </div>`
            : `<p class="text-[11px] text-slate-500">Chưa nạp tài liệu khóa nguồn. Tải lên Word/PDF để tạo đề, tóm tắt, thẻ ghi nhớ hoặc hỏi đáp trích dẫn số trang.</p>`;

        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-layer-group mr-1"></i>Xưởng Học Liệu & Khóa Nguồn Dữ Liệu (${isPro ? 'AI 3.5 Pro' : 'Bản Free'}):</p>
                ${groundedStatus}
                <div class="flex flex-wrap items-center gap-2">
                    <label for="qm-doc-exam-count" class="text-[11px] font-semibold">Số câu đề:</label>
                    <input type="number" id="qm-doc-exam-count" min="1" max="500" value="15"
                        class="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <select id="qm-doc-action-mode" class="flex-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold">
                        <option value="exam">1. Tạo đề trắc nghiệm A-D (*)</option>
                        <option value="summary">2. Tóm tắt ý chính & Sơ đồ tư duy</option>
                        <option value="flashcard">3. Tạo bộ Thẻ ghi nhớ (Flashcards)</option>
                        <option value="grounding">4. Nạp để Khóa nguồn (Hỏi kèm số trang)</option>
                    </select>
                </div>
                <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" id="qm-trigger-doc-upload" class="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold inline-flex items-center gap-1.5">
                        <i class="fa-solid fa-cloud-arrow-up"></i> Chọn file (.docx, .pdf, .txt)
                    </button>
                    ${state.groundedDoc ? `
                        <button type="button" data-ai-cmd="doc-summarize-now" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px]">Tóm tắt file đang nạp</button>
                        <button type="button" data-ai-cmd="doc-flashcard-now" class="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold text-[11px]">Tạo Flashcard</button>
                    ` : ''}
                </div>
            </div>
        `);
    }

    async function handleDocFileSelected(file) {
        const countEl = document.getElementById('qm-doc-exam-count');
        const modeEl = document.getElementById('qm-doc-action-mode');
        const numQuestions = Math.max(1, parseInt(countEl?.value || '15', 10) || 15);
        const actionMode = modeEl?.value || 'exam';
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();

        addUserText(`Tải tài liệu "${file.name}" (${actionMode === 'exam' ? `Tạo ${numQuestions} câu đề` : actionMode === 'summary' ? 'Tóm tắt & Mindmap' : actionMode === 'flashcard' ? 'Tạo Flashcards' : 'Khóa nguồn hỏi đáp'})`);
        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-violet-600"></i>Đang phân tích cấu trúc & phân trang file <strong>${esc(file.name)}</strong>...</p>`);

        try {
            const structured = await extractStructuredDoc(file);
            if (!structured.fullText || structured.fullText.length < 30) {
                throw new Error('Không trích xuất được chữ từ file (PDF dạng ảnh scan chưa OCR hoặc file trống).');
            }
            // Luôn lưu vào bộ nhớ Khóa nguồn (Strict Grounding) để hỏi đáp trích dẫn trang ngay sau đó
            state.groundedDoc = structured;

            if (actionMode === 'grounding') {
                statusNode.remove();
                addBotHtml(`
                    <p class="font-bold text-emerald-700 dark:text-emerald-400"><i class="fa-solid fa-lock mr-1"></i>Đã khóa nguồn tài liệu "${esc(file.name)}" (${structured.pages.length} trang)!</p>
                    <p class="text-[12px]">Bây giờ bạn hãy gõ <code>trong tài liệu [câu hỏi]</code> hoặc hỏi bất kỳ nội dung nào của file, mình sẽ chỉ trả lời dựa trên tài liệu này kèm <strong>trích dẫn số trang</strong>.</p>
                `);
                return;
            }

            if (actionMode === 'summary') {
                await runSummarizeGroundedDoc(statusNode);
                return;
            }

            if (actionMode === 'flashcard') {
                await runFlashcardFromGroundedDoc(statusNode, Math.min(numQuestions, 30));
                return;
            }

            // Chế độ 1: Tạo đề trắc nghiệm
            let generatedList = [];
            if (apiKey) {
                const distributedText = sampleDistributedText(structured.fullText, 48000);
                generatedList = await generateNonDuplicateQuestions({
                    apiKey,
                    desiredCount: numQuestions,
                    onProgress: (done, total, roundNum) => {
                        statusNode.querySelector('.flex-1').innerHTML = `
                            <p><i class="fa-solid fa-wand-magic-sparkles fa-spin mr-1.5 text-violet-600"></i>[AI 3.5 Pro] Đợt ${roundNum}: Đã tạo <strong>${done}/${total}</strong> câu không trùng lặp từ <strong>${esc(file.name)}</strong>...</p>
                        `;
                    },
                    sourcePromptBuilder: (askCount, roundNum, avoidList) => `Dựa HOÀN TOÀN vào nội dung tài liệu dưới đây, hãy biên soạn ĐÚNG ${askCount} câu hỏi trắc nghiệm khách quan mới, đa dạng cấp độ (Nhận biết, Thông hiểu, Vận dụng).
${avoidList ? `\nKHÔNG ĐƯỢC TẠO LẠI HOẶC DIỄN ĐẠT TRÙNG CÁC CÂU HỎI SAU:\n${avoidList}\n` : ''}
YÊU CẦU ĐỊNH DẠNG BẮT BUỘC (tuyệt đối không thêm lời mở đầu, không lời kết, không dùng dấu ** in đậm):
Câu 1: [Nội dung câu hỏi]
A. [Phương án A]
*B. [Phương án B - đặt đúng 1 dấu * ngay trước chữ cái của đáp án đúng]
C. [Phương án C]
D. [Phương án D]
Giải thích: [Giải thích ngắn gọn kèm số trang nếu có]

NỘI DUNG TÀI LIỆU (Đợt ${roundNum}):
${distributedText}`
                });
            } else {
                statusNode.querySelector('.flex-1').innerHTML = `
                    <p><i class="fa-solid fa-gears fa-spin mr-1.5 text-violet-600"></i>[Bản Free] Đang trích xuất ${numQuestions} câu hỏi định nghĩa & điền khuyết từ <strong>${esc(file.name)}</strong>...</p>
                `;
                generatedList = generateQuestionsOfflineFromText(structured.fullText, numQuestions);
            }

            if (generatedList.length === 0) {
                throw new Error('Không tạo được câu hỏi hợp lệ từ tài liệu này.');
            }

            const examText = formatQuestionsToStandardText(generatedList);
            const baseName = file.name.replace(/\.[^/.]+$/, '');
            state.lastGeneratedExam = examText;
            state.lastGeneratedFileName = `De_${baseName}_${generatedList.length}cau.txt`;

            statusNode.remove();
            const modeTag = apiKey ? 'AI 3.5 Pro ✨' : 'Bản Free Không Key';
            renderGeneratedExamBox(examText, `Đề từ "${file.name}" [${modeTag} • ${generatedList.length} câu]`);
        } catch (err) {
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="text-rose-600 font-semibold"><i class="fa-solid fa-circle-exclamation mr-1"></i>Lỗi: ${esc(err.message)}</p>
            `;
        }
    }

    async function runSummarizeGroundedDoc(existingStatusNode = null) {
        if (!state.groundedDoc) {
            addBotHtml(`<p>Bạn chưa tải lên tài liệu nào để tóm tắt.</p>`);
            return;
        }
        const statusNode = existingStatusNode || addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-violet-600"></i>Đang tóm tắt & dựng sơ đồ tư duy cho <strong>${esc(state.groundedDoc.name)}</strong>...</p>`);
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();

        if (!apiKey) {
            // Thuật toán tóm tắt trích xuất ý chính theo từng trang (No Key)
            const bullets = state.groundedDoc.pages.slice(0, 8).map(p => {
                const firstGoodSent = p.text.split(/(?<=[.!?])\s+/).find(s => s.length >= 40 && s.length <= 220) || p.text.slice(0, 160);
                return `• <strong>[Trang ${p.page}]</strong> ${esc(firstGoodSent.trim())}`;
            }).join('<br>');

            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-sitemap mr-1"></i>Tóm tắt ý chính theo trang [Bản Free]:</p>
                <div class="text-[12px] space-y-1 leading-relaxed">${bullets}</div>
                <p class="text-[11px] text-slate-400">Gắn Gemini Key để AI 3.5 vẽ sơ đồ tư duy phân nhánh chi tiết hơn.</p>
            `;
            return;
        }

        try {
            const sample = sampleDistributedText(state.groundedDoc.fullText, 42000);
            const prompt = `Hãy tóm tắt tài liệu "${state.groundedDoc.name}" thành 2 phần rõ ràng:
1. TÓM TẮT Ý CHÍNH THEO CHƯƠNG/TRANG (kèm số [Trang X] cụ thể).
2. SƠ ĐỒ TƯ DUY (MINDMAP DẠNG CÂY VĂN BẢN ├─ └─) hệ thống hóa toàn bộ khái niệm cốt lõi.

Nội dung tài liệu:
${sample}`;
            const reply = await callGeminiWithFallback(apiKey, prompt, null, 0.35);
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-sitemap mr-1"></i>Tóm tắt & Sơ đồ tư duy [AI 3.5 Pro]:</p>
                <div class="text-[12px] leading-relaxed">${formatChatMarkdown(reply)}</div>
            `;
        } catch (err) {
            statusNode.querySelector('.flex-1').innerHTML = `<p class="text-rose-600">Lỗi tóm tắt: ${esc(err.message)}</p>`;
        }
    }

    async function runFlashcardFromGroundedDoc(existingStatusNode = null, count = 10) {
        if (!state.groundedDoc) {
            addBotHtml(`<p>Bạn chưa tải lên tài liệu nào để tạo Flashcard.</p>`);
            return;
        }
        const statusNode = existingStatusNode || addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-amber-600"></i>Đang tạo bộ Flashcard & nạp vào hệ thống Ôn tập ngắt quãng...</p>`);
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();
        let cards = [];

        if (!apiKey) {
            cards = generateFlashcardsOffline(state.groundedDoc.fullText, count);
        } else {
            try {
                const sample = sampleDistributedText(state.groundedDoc.fullText, 35000);
                const prompt = `Từ tài liệu sau, tạo đúng ${count} thẻ ghi nhớ (Flashcard) ngắn gọn theo định dạng mỗi dòng:
MẶT TRƯỚC: [Câu hỏi hoặc thuật ngữ] | MẶT SAU: [Định nghĩa ngắn gọn kèm Trang X]
Không thêm lời dẫn. Tài liệu:\n${sample}`;
                const raw = await callGeminiWithFallback(apiKey, prompt, null, 0.4);
                raw.split(/\r?\n/).forEach(line => {
                    const m = line.match(/MẶT TRƯỚC:\s*(.+?)\s*\|\s*MẶT SAU:\s*(.+)/i);
                    if (m) cards.push({ front: m[1].trim(), back: m[2].trim() });
                });
            } catch {
                cards = generateFlashcardsOffline(state.groundedDoc.fullText, count);
            }
        }

        if (cards.length === 0) {
            statusNode.querySelector('.flex-1').innerHTML = `<p class="text-rose-600">Không trích xuất được thẻ ghi nhớ từ tài liệu này.</p>`;
            return;
        }

        state.lastFlashcards = cards;
        // Lưu tự động vào kho Ôn tập ngắt quãng (Spaced Repetition)
        const srsList = loadSRS();
        const now = Date.now();
        cards.forEach(c => {
            if (!srsList.some(item => normalizeText(item.front) === normalizeText(c.front))) {
                srsList.push({
                    id: 'srs-' + Math.random().toString(36).slice(2, 9),
                    front: c.front,
                    back: c.back,
                    source: state.groundedDoc.name,
                    intervalDays: 1,
                    nextReview: now
                });
            }
        });
        saveSRS(srsList);

        statusNode.remove();
        const preview = cards.slice(0, 4).map((c, i) => `
            <div class="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 text-[11.5px]">
                <div class="font-bold text-amber-900 dark:text-amber-200">Thẻ #${i + 1}: ${esc(c.front)}</div>
                <div class="text-slate-600 dark:text-slate-300 mt-0.5">→ ${esc(c.back)}</div>
            </div>
        `).join('');

        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-amber-700 dark:text-amber-300"><i class="fa-solid fa-layer-group mr-1"></i>Đã tạo ${cards.length} Flashcards & lưu vào lịch Ôn ngắt quãng!</p>
                <div class="space-y-1.5">${preview}</div>
                <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" data-ai-cmd="srs-review" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]">Luyện thẻ ngay</button>
                    <button type="button" data-ai-cmd="export-anki" class="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold text-[11px]"><i class="fa-solid fa-file-export mr-1"></i>Xuất file Anki / Quizlet (.CSV)</button>
                </div>
            </div>
        `);
    }

    /* ==================== NHÓM 2: SƯ PHẠM (SOCRATES, FEYNMAN, SPACED REPETITION, CHẤM NHÁP) ==================== */
    function openPedagogyMenu() {
        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-sky-700 dark:text-sky-300"><i class="fa-solid fa-graduation-cap mr-1"></i>Phương pháp Sư phạm Tối ưu Tư duy:</p>
                <div class="space-y-1.5">
                    <button type="button" data-ai-cmd="mode-socrates" class="w-full text-left p-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/50">
                        <div class="font-bold text-sky-800 dark:text-sky-200">1. Hỏi đáp kiểu Socrates</div>
                        <div class="text-[11px] text-slate-500">Không đưa đáp án ngay — đặt câu hỏi gợi mở từng bước để bạn tự suy luận.</div>
                    </button>
                    <button type="button" data-ai-cmd="mode-feynman" class="w-full text-left p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/50">
                        <div class="font-bold text-indigo-800 dark:text-indigo-200">2. Kỹ thuật Feynman (Chống ảo tưởng hiểu bài)</div>
                        <div class="text-[11px] text-slate-500">Bạn tự giải thích một khái niệm bằng lời của mình, AI sẽ chấm độ hiểu sâu và chỉ ra lỗ hổng.</div>
                    </button>
                    <button type="button" data-ai-cmd="draft-grade-hint" class="w-full text-left p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/50">
                        <div class="font-bold text-emerald-800 dark:text-emerald-200">3. Chấm nháp bài tự luận / Sửa lỗi Code</div>
                        <div class="text-[11px] text-slate-500">Gõ <code>chấm bài: [nội dung]</code> hoặc <code>sửa code: [đoạn mã]</code> để nhận góp ý chi tiết.</div>
                    </button>
                </div>
            </div>
        `);
    }

    function startSpacedRepetitionSession() {
        const allCards = loadSRS();
        const now = Date.now();
        const due = allCards.filter(c => c.nextReview <= now);

        if (allCards.length === 0) {
            addBotHtml(`
                <p>Kho thẻ <strong>Ôn tập ngắt quãng (Spaced Repetition)</strong> của bạn đang trống.</p>
                <p class="text-[12px] text-slate-500">Hãy vào mục <strong>Tài liệu & Đề</strong> → chọn tạo <strong>Flashcards</strong> từ giáo trình, hoặc gõ <code>thêm thẻ: [Câu hỏi] | [Đáp án]</code> để bắt đầu!</p>
            `);
            return;
        }

        const queue = due.length > 0 ? due : allCards.slice(0, 10);
        state.srsQueue = queue;
        state.srsIndex = 0;
        renderCurrentSRSCard();
    }

    function renderCurrentSRSCard() {
        const card = state.srsQueue[state.srsIndex];
        if (!card) {
            addBotHtml(`<p class="font-bold text-emerald-600"><i class="fa-solid fa-circle-check mr-1"></i>Bạn đã hoàn thành phiên ôn tập ngắt quãng hôm nay! Đường cong quên lãng đã được cập nhật.</p>`);
            return;
        }
        addBotHtml(`
            <div class="space-y-2" id="srs-box-${card.id}">
                <div class="flex items-center justify-between text-[10px]">
                    <span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">Thẻ ${state.srsIndex + 1}/${state.srsQueue.length} • Chu kỳ ${card.intervalDays} ngày</span>
                    <span class="text-slate-400">${esc(card.source || 'Tự tạo')}</span>
                </div>
                <p class="font-bold text-slate-900 dark:text-white text-[13px]">${esc(card.front)}</p>
                <div class="srs-answer hidden p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[12px] text-slate-700 dark:text-slate-200">
                    <strong>Đáp án:</strong> ${esc(card.back)}
                </div>
                <div class="srs-reveal-wrap">
                    <button type="button" data-srs-reveal="${card.id}" class="w-full py-1.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs">Lật xem đáp án</button>
                </div>
                <div class="srs-rate-wrap hidden grid grid-cols-3 gap-1.5 pt-1 text-[11px]">
                    <button type="button" data-srs-rate="1" class="py-1.5 rounded-lg bg-rose-100 text-rose-700 font-bold">Quên (1 ngày)</button>
                    <button type="button" data-srs-rate="3" class="py-1.5 rounded-lg bg-amber-100 text-amber-700 font-bold">Hơi nhớ (3 ngày)</button>
                    <button type="button" data-srs-rate="7" class="py-1.5 rounded-lg bg-emerald-100 text-emerald-700 font-bold">Thuộc làu (7 ngày)</button>
                </div>
            </div>
        `);
    }

    function rateSRSCard(days) {
        const card = state.srsQueue[state.srsIndex];
        if (!card) return;
        const all = loadSRS();
        const found = all.find(c => c.id === card.id);
        if (found) {
            found.intervalDays = days;
            found.nextReview = Date.now() + days * 24 * 60 * 60 * 1000;
            saveSRS(all);
        }
        state.srsIndex++;
        renderCurrentSRSCard();
    }

    /* ==================== NHÓM 3: LỘ TRÌNH HỌC TẬP & MICRO-QUESTS 15 PHÚT/NGÀY ==================== */
    function openStudyPlanStudio() {
        const dueCount = loadSRS().filter(c => c.nextReview <= Date.now()).length;
        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-teal-700 dark:text-teal-300"><i class="fa-solid fa-calendar-check mr-1"></i>Lộ trình & Nhiệm vụ ngắn (Micro-quests 15 phút/ngày):</p>
                <div class="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/50 space-y-1.5">
                    <p class="font-bold text-teal-900 dark:text-teal-200">Nhiệm vụ hôm nay (15 phút chống trì hoãn):</p>
                    <label class="flex items-center gap-2 text-[11.5px]"><input type="checkbox" class="rounded"> <span>5 phút: Ôn ${dueCount > 0 ? dueCount : 5} thẻ Spaced Repetition</span></label>
                    <label class="flex items-center gap-2 text-[11.5px]"><input type="checkbox" class="rounded"> <span>7 phút: Chinh phục chuỗi 5 câu Đố nhanh</span></label>
                    <label class="flex items-center gap-2 text-[11.5px]"><input type="checkbox" class="rounded"> <span>3 phút: Giải thích 1 khái niệm bằng kỹ thuật Feynman</span></label>
                </div>
                <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" data-ai-cmd="create-custom-roadmap" class="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px]">Lập lộ trình theo ngày thi</button>
                    <button type="button" data-ai-cmd="sync-gcal" class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-[11px]"><i class="fa-regular fa-calendar-plus mr-1 text-primary-600"></i>Đồng bộ Google Calendar</button>
                </div>
            </div>
        `);
    }

    /* ==================== NHÓM 4: NHẬP VAI, TÍNH CÁCH AI & TÍCH HỢP HỆ SINH THÁI ==================== */
    function openRoleplayAndPersonaMenu() {
        const currentP = getPersonaStyle();
        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-rose-700 dark:text-rose-300"><i class="fa-solid fa-masks-theater mr-1"></i>Nhập vai Giả lập & Nhân cách Trợ lý:</p>
                <p class="text-[11px]">Tính cách hiện tại: <strong>${esc(currentP.name)}</strong></p>
                <div class="grid grid-cols-3 gap-1 text-[11px]">
                    <button type="button" data-set-persona="tam-ly" class="py-1.5 px-2 rounded-lg border ${profile.persona === 'tam-ly' ? 'bg-primary-600 text-white font-bold' : 'bg-slate-50 dark:bg-slate-800'}">💖 Tâm lý</button>
                    <button type="button" data-set-persona="hai-huoc" class="py-1.5 px-2 rounded-lg border ${profile.persona === 'hai-huoc' ? 'bg-primary-600 text-white font-bold' : 'bg-slate-50 dark:bg-slate-800'}">😄 Hài hước</button>
                    <button type="button" data-set-persona="nghiem-khac" class="py-1.5 px-2 rounded-lg border ${profile.persona === 'nghiem-khac' ? 'bg-primary-600 text-white font-bold' : 'bg-slate-50 dark:bg-slate-800'}">🧐 Nghiêm khắc</button>
                </div>
                <div class="pt-1 space-y-1">
                    <p class="font-semibold text-[11px] text-slate-600 dark:text-slate-300">Kịch bản Nhập vai thực hành:</p>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" data-start-roleplay="Giám khảo vấn đáp bảo vệ đồ án / thi cuối kỳ" class="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold text-[11px]">🎓 Vấn đáp 1-1</button>
                        <button type="button" data-start-roleplay="Người bản xứ luyện giao tiếp tiếng Anh A2-B1" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px]">🇬🇧 Luyện nói Tiếng Anh</button>
                    </div>
                </div>
            </div>
        `);
    }

    /* ==================== XỬ LÝ HỘI THOẠI ĐA CHẾ ĐỘ (NO KEY & AI 3.5 PRO) ==================== */
    async function handleSmartConversation(userText) {
        const norm = normalizeText(userText);
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();
        const user = app.currentUser;
        const userName = user ? (user.fullName || user.username) : 'bạn';
        const persona = getPersonaStyle();

        // 1. Kiểm tra xem câu hỏi có yêu cầu Strict Grounding (trả lời theo tài liệu đang nạp) không
        const asksDoc = state.groundedDoc && (norm.startsWith('trong tai lieu') || norm.startsWith('theo tai lieu') || norm.includes('trang may') || norm.includes('noi dung file'));
        if (asksDoc) {
            const cleanQ = userText.replace(/^(?:trong\s*tài\s*liệu|theo\s*tài\s*liệu)\s*[:,-]?\s*/i, '').trim();
            if (!apiKey) {
                const hits = queryGroundedDocOffline(cleanQ);
                if (hits.length === 0) {
                    addBotHtml(`<p><i class="fa-solid fa-lock text-amber-500 mr-1"></i><strong>[Khóa nguồn - Bản Free]</strong> Không tìm thấy thông tin khớp trong tài liệu <strong>"${esc(state.groundedDoc.name)}"</strong> (tuyệt đối không bịa thông tin ngoài nguồn).</p>`);
                } else {
                    const list = hits.map(h => `<div class="p-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-[11.5px]"><strong>[Trang ${h.page}]</strong> ${esc(h.text)}</div>`).join('');
                    addBotHtml(`<p class="font-bold text-emerald-700 dark:text-emerald-400"><i class="fa-solid fa-lock mr-1"></i>Trích dẫn từ "${esc(state.groundedDoc.name)}":</p><div class="space-y-1.5">${list}</div>`);
                }
                return;
            }
        }

        // 2. Chế độ KHÔNG KEY (Thuật toán sư phạm & giao tiếp thông minh nội bộ)
        if (!apiKey) {
            // Nhận diện cảm xúc bối rối / nản chí
            if (norm.includes('buon') || norm.includes('met') || norm.includes('nan') || norm.includes('ap luc') || norm.includes('kho qua')) {
                addBotHtml(`
                    <p>Mình hiểu cảm giác này mà <strong>${esc(userName)}</strong>! Đừng tự tạo áp lực quá lớn nhé.</p>
                    <p class="text-[12px] text-slate-600 dark:text-slate-300">Hãy thử chia nhỏ mục tiêu thành nhiệm vụ <strong>15 phút/ngày</strong> trong mục <em>Lộ trình 15p</em> hoặc làm 1 câu đố nhanh để lấy lại nhịp nhé!</p>
                `);
                return;
            }

            if (state.pedagogyMode === 'socrates') {
                addBotHtml(`
                    <p class="font-bold text-sky-700 dark:text-sky-300">🏛️ Gợi mở kiểu Socrates [Bản Free]:</p>
                    <p>Thay vì giải ngay, bạn hãy thử trả lời 3 câu hỏi dẫn dắt sau cho vấn đề <em>"${esc(userText)}"</em>:</p>
                    <ol class="list-decimal pl-4 space-y-1 text-[12px]">
                        <li>Dữ kiện cốt lõi hoặc khái niệm gốc nào đang xuất hiện trong câu hỏi này?</li>
                        <li>Nếu loại trừ các phương án sai rõ ràng, còn lại những hướng nào khả thi?</li>
                        <li>Bạn hãy thử nêu giả thuyết của mình trước, mình sẽ kiểm tra bước tiếp theo!</li>
                    </ol>
                `);
                return;
            }

            if (state.pedagogyMode === 'feynman') {
                const wordCount = userText.split(/\s+/).length;
                const score = Math.min(10, Math.max(4, Math.round(wordCount / 4)));
                addBotHtml(`
                    <p class="font-bold text-indigo-700 dark:text-indigo-300">🧠 Đánh giá Feynman [Bản Free]:</p>
                    <p>Độ chi tiết diễn đạt của bạn đạt khoảng <strong>${score}/10 điểm</strong> (${wordCount} từ).</p>
                    <p class="text-[12px] text-slate-600 dark:text-slate-300">${wordCount < 15
                        ? 'Giải thích còn hơi ngắn — bạn hãy thử lấy thêm 1 ví dụ thực tế để chứng minh mình hiểu bản chất nhé!'
                        : 'Cách diễn đạt khá mạch lạc! Hãy đối chiếu lại với định nghĩa gốc trong kho đề xem có sót từ khóa nào không.'}</p>
                `);
                return;
            }

            if (/^(xin\s*)?chao|hello|hi\b|alo|helo/.test(norm)) {
                addBotHtml(`<p>Chào <strong>${esc(userName)}</strong>! Bạn đang bật tính cách <strong>${esc(persona.name)}</strong>. Hôm nay mình cùng ôn tập gì nào?</p>`);
                return;
            }

            const found = searchQuestionsInBank(userText);
            if (found.length > 0) {
                renderSearchMatches(userText, found);
                return;
            }

            addBotHtml(`
                <p>Mình đã ghi nhận nội dung: <em>"${esc(userText)}"</em>.</p>
                <p class="text-[12px] text-slate-600 dark:text-slate-300">Hiện bạn đang dùng <strong>Bản Free Không Key</strong>. Để AI 3.5 Pro phân tích chuyên sâu, chấm bài tự luận, sửa code và đối đáp Socrates/Feynman linh hoạt theo từng ý của bạn, hãy gắn Gemini Key miễn phí nhé!</p>
                <button type="button" data-ai-cmd="config-gemini-key" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] inline-flex items-center gap-1">
                    <i class="fa-solid fa-key"></i> Kết hợp AI 3.5 Pro ngay
                </button>
            `);
            return;
        }

        // 3. Chế độ CÓ KEY (Kết hợp Gemini 3.5 Pro + Toàn bộ ngữ cảnh Sư phạm, Khóa nguồn, Nhân cách)
        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-primary-600"></i>[AI 3.5 Pro] Đang phân tích...</p>`);

        let modeInstruction = '';
        if (state.pedagogyMode === 'socrates') {
            modeInstruction = 'CHẾ ĐỘ SOCRATES: Tuyệt đối KHÔNG đưa đáp án cuối cùng ngay lập tức. Hãy đặt 1-2 câu hỏi gợi mở từng bước để người học tự suy luận ra bản chất vấn đề.';
        } else if (state.pedagogyMode === 'feynman') {
            modeInstruction = 'CHẾ ĐỘ FEYNMAN: Người học đang cố gắng giải thích một kiến thức bằng lời của họ. Hãy chấm điểm độ hiểu sâu (thang 10), khen ngợi điểm đúng, chỉ ra chỗ mơ hồ hoặc lỗ hổng logic và yêu cầu họ giải thích lại phần còn yếu một cách đơn giản hơn.';
        } else if (state.pedagogyMode === 'roleplay') {
            modeInstruction = `CHẾ ĐỘ NHẬP VAI GIẢ LẬP: Bạn đang nhập vai "${state.roleplayTopic}". Hãy tương tác nhập tâm 100%, đặt tình huống hoặc câu hỏi thực tế và nhận xét phản hồi của người học.`;
        }

        let groundingContext = '';
        if (state.groundedDoc) {
            const topPages = queryGroundedDocOffline(userText);
            const excerpt = topPages.length > 0
                ? topPages.map(p => `[Trang ${p.page}]: ${p.text}`).join('\n')
                : state.groundedDoc.fullText.slice(0, 12000);
            groundingContext = `\nTÀI LIỆU ĐANG KHÓA NGUỒN ("${state.groundedDoc.name}"):\n${excerpt}\nNếu câu hỏi liên quan đến tài liệu này, hãy ưu tiên trích dẫn đúng số [Trang X] và không bịa thông tin ngoài tài liệu.`;
        }

        const sysPrompt = `Bạn là Trợ lý AI Học Tập Hoàn Hảo của nền tảng QuizMaster VN.
Người học: ${userName} (Đã học ${profile.sessionsCount} phiên).
Tính cách AI hiện tại: ${persona.name} — ${persona.tonePrompt}
${modeInstruction}
${groundingContext}
Nguyên tắc chung:
- Luôn giải thích khái niệm khó bằng ngôn ngữ dễ hiểu kèm ví dụ thực tế.
- Nếu người dùng gửi dàn ý bài luận hoặc đoạn code để chấm nháp, hãy chỉ rõ ưu điểm, lỗi logic và gợi ý cách tối ưu.
- Nhận diện sự bối rối/nản chí để động viên kịp thời.`;

        state.chatHistory.push({ role: 'user', parts: [{ text: userText }] });
        if (state.chatHistory.length > 14) {
            state.chatHistory = state.chatHistory.slice(-14);
        }

        try {
            const reply = await callGeminiWithFallback(apiKey, state.chatHistory, sysPrompt, 0.65);
            if (!reply) throw new Error('AI không trả về phản hồi.');
            state.chatHistory.push({ role: 'model', parts: [{ text: reply }] });
            statusNode.querySelector('.flex-1').innerHTML = `<div>${formatChatMarkdown(reply)}</div>`;
            scrollToBottom();
        } catch (err) {
            state.chatHistory.pop();
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="text-rose-600 font-semibold"><i class="fa-solid fa-circle-exclamation mr-1"></i>Lỗi AI 3.5 Pro: ${esc(err.message)}</p>
            `;
        }
    }

    function renderGeneratedExamBox(examText, title) {
        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-circle-check text-emerald-500 mr-1"></i>${esc(title)}</p>
                <pre class="max-h-72 overflow-y-auto p-2.5 rounded-xl bg-slate-900 text-slate-100 text-[11px] whitespace-pre-wrap font-mono leading-relaxed">${esc(examText)}</pre>
                <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" data-ai-cmd="download-gen-exam" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1">
                        <i class="fa-solid fa-download"></i> Tải file đề (.TXT)
                    </button>
                    <button type="button" data-ai-cmd="copy-gen-exam" class="px-2.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-semibold text-[11px] inline-flex items-center gap-1">
                        <i class="fa-regular fa-copy"></i> Copy dán vào Nạp câu hỏi
                    </button>
                </div>
            </div>
        `);
    }

    /* ==================== TRA CỨU CÂU HỎI ==================== */
    function searchQuestionsInBank(cleaned) {
        const normFull = normalizeText(cleaned);
        const tokens = normFull.split(' ').filter(t => t.length >= 2);
        const matches = [];

        app.subjects.forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            sub.questions.forEach(q => {
                const hay = normalizeText(`${q.question} ${(q.options || []).join(' ')} ${q.explanation || ''}`);
                let score = 0;
                if (hay.includes(normFull)) score += 100;
                else if (tokens.length > 0) {
                    let hit = 0;
                    tokens.forEach(tk => { if (hay.includes(tk)) hit++; });
                    if (hit === tokens.length) score += 60;
                    else if (hit >= Math.ceil(tokens.length * 0.6)) score += hit * 10;
                }
                if (score > 0) matches.push({ subjectName: sub.name, q, score });
            });
        });

        matches.sort((a, b) => b.score - a.score);
        return matches;
    }

    function renderSearchMatches(cleaned, matches) {
        const letters = ['A', 'B', 'C', 'D'];
        const topList = matches.slice(0, 4);
        const cards = topList.map((item, idx) => {
            const corrLetter = letters[item.q.correctIndex] || '?';
            const corrText = item.q.options[item.q.correctIndex] || '';
            return `
                <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">${esc(item.subjectName)}</span>
                        <span class="text-[10px] text-slate-400">#${idx + 1}</span>
                    </div>
                    <p class="font-semibold text-slate-900 dark:text-white text-[12px]">${esc(item.q.question)}</p>
                    <p class="text-emerald-700 dark:text-emerald-300 font-bold text-[12px]">
                        <i class="fa-solid fa-circle-check mr-1"></i>Đáp án đúng: ${corrLetter}. ${esc(corrText)}
                    </p>
                    ${item.q.explanation ? `<p class="text-[11px] text-slate-500 dark:text-slate-400 italic"><i class="fa-solid fa-lightbulb text-amber-500 mr-1"></i>${esc(item.q.explanation)}</p>` : ''}
                </div>
            `;
        }).join('');

        addBotHtml(`
            <p>Tìm thấy <strong>${matches.length}</strong> câu hỏi phù hợp${matches.length > 4 ? ' (top 4 kết quả sát nhất)' : ''}:</p>
            <div class="space-y-2">${cards}</div>
        `);
    }

    function handleSearchQuestions(rawQuery) {
        const cleaned = rawQuery
            .replace(/^(?:tìm(?:\s*kiếm)?|tra(?:\s*cứu)?|câu\s*hỏi\s*về|search)\s+/i, '')
            .trim();

        if (!cleaned || cleaned.length < 2) {
            addBotHtml(`<p>Bạn hãy nhập từ khóa dài hơn một chút nhé (ví dụ: <code>tìm Điện Biên Phủ</code>).</p>`);
            return;
        }
        const matches = searchQuestionsInBank(cleaned);
        if (matches.length === 0) {
            addBotHtml(`<p>Không tìm thấy câu hỏi nào khớp với <strong>"${esc(cleaned)}"</strong> trong ngân hàng đề.</p>`);
            return;
        }
        renderSearchMatches(cleaned, matches);
    }

    /* ==================== PHÂN TÍCH LỖ HỔNG & BẢN ĐỒ NĂNG LỰC ==================== */
    function handleAnalyzeWeakness() {
        const list = Array.isArray(app.history) ? app.history : [];
        if (list.length === 0) {
            addBotHtml(`
                <p>Bạn chưa có lượt làm bài trắc nghiệm nào trong lịch sử để vẽ Bản đồ năng lực.</p>
                <p class="text-[12px] text-slate-500">Hãy hoàn thành ít nhất 1 bài thi, mình sẽ đo mức độ thành thạo từng môn và tự động gợi ý bài tập bù đắp lỗ hổng!</p>
            `);
            return;
        }

        const totalAttempts = list.length;
        const avgAll = (list.reduce((s, h) => s + Number(h.score || 0), 0) / totalAttempts).toFixed(2);
        const bySubject = {};

        list.forEach(h => {
            const key = h.subjectName || 'Khác';
            if (!bySubject[key]) bySubject[key] = { name: key, count: 0, sumScore: 0 };
            bySubject[key].count++;
            bySubject[key].sumScore += Number(h.score || 0);
        });

        const subStats = Object.values(bySubject).map(item => ({
            ...item,
            avg: Number((item.sumScore / item.count).toFixed(2)),
            masteryPct: Math.min(100, Math.round((item.sumScore / item.count) * 10))
        })).sort((a, b) => a.avg - b.avg);

        const weakest = subStats[0];
        profile.weakTopics = subStats.filter(s => s.avg < 6.5).map(s => s.name);
        saveProfile(profile);

        const rowsHtml = subStats.map(s => `
            <div class="py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0 text-[12px] space-y-1">
                <div class="flex items-center justify-between">
                    <span class="font-semibold text-slate-800 dark:text-slate-200">${esc(s.name)} <span class="text-slate-400 font-normal">(${s.count} lượt)</span></span>
                    <span class="font-extrabold ${s.avg >= 6.5 ? 'text-emerald-600' : (s.avg >= 5 ? 'text-amber-600' : 'text-rose-600')}">TB: ${s.avg} đ (${s.masteryPct}%)</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div class="h-full ${s.avg >= 6.5 ? 'bg-emerald-500' : (s.avg >= 5 ? 'bg-amber-500' : 'bg-rose-500')}" style="width: ${s.masteryPct}%"></div>
                </div>
            </div>
        `).join('');

        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-slate-900 dark:text-white"><i class="fa-solid fa-map text-primary-600 mr-1.5"></i>Bản đồ Năng lực & Lỗ hổng Kiến thức:</p>
                <div class="grid grid-cols-2 gap-2 text-center">
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="text-base font-extrabold text-primary-600">${totalAttempts}</div>
                        <div class="text-[10px] text-slate-500">Tổng lượt thi</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="text-base font-extrabold text-emerald-600">${avgAll} đ</div>
                        <div class="text-[10px] text-slate-500">Điểm trung bình</div>
                    </div>
                </div>
                <div class="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">${rowsHtml}</div>
                <div class="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[12px] space-y-1.5">
                    <p><strong>Lỗ hổng ưu tiên bù đắp:</strong> Môn <strong>${esc(weakest.name)}</strong> (TB ${weakest.avg} đ).</p>
                    <button type="button" data-drill-subject="${esc(weakest.name)}" class="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]">
                        <i class="fa-solid fa-bolt mr-1"></i>Luyện bù đắp ngay môn ${esc(weakest.name)}
                    </button>
                </div>
            </div>
        `);
    }

    /* ==================== ĐỐ VUI THEO MÔN + STREAK ==================== */
    function handleMiniQuiz(subjectFilterRaw = '') {
        const filterNorm = normalizeText(subjectFilterRaw);
        const pool = [];

        app.subjects.forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            if (filterNorm && !normalizeText(sub.name).includes(filterNorm)) return;
            sub.questions.forEach(q => {
                if (q && q.question && Array.isArray(q.options) && q.options.length >= 2) {
                    pool.push({ subjectName: sub.name, q });
                }
            });
        });

        if (pool.length === 0) {
            addBotHtml(`<p>Không tìm thấy câu hỏi phù hợp${subjectFilterRaw ? ` cho môn <strong>"${esc(subjectFilterRaw)}"</strong>` : ''}.</p>`);
            return;
        }

        const picked = pool[Math.floor(Math.random() * pool.length)];
        state.quizCounter++;
        const quizId = `mq-${state.quizCounter}`;
        state.activeQuiz = {
            quizId,
            subjectName: picked.subjectName,
            question: picked.q,
            answered: false,
            filter: subjectFilterRaw
        };

        const letters = ['A', 'B', 'C', 'D'];
        const optionsHtml = picked.q.options.map((opt, idx) => `
            <button type="button" data-mq-id="${quizId}" data-mq-opt="${idx}"
                class="mq-opt-btn w-full text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-500 hover:bg-primary-50/60 dark:hover:bg-primary-950/40 text-[12px] font-medium flex items-center gap-2 transition-all">
                <span class="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 font-bold text-[11px] flex items-center justify-center shrink-0">${letters[idx]}</span>
                <span class="flex-1">${esc(opt)}</span>
            </button>
        `).join('');

        addBotHtml(`
            <div class="space-y-2" id="${quizId}">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        <i class="fa-solid fa-bolt mr-1"></i>${esc(picked.subjectName)}
                    </span>
                    ${state.streak > 0 ? `<span class="text-[10px] font-bold text-orange-600 dark:text-orange-400">🔥 Chuỗi ${state.streak} câu</span>` : ''}
                </div>
                <p class="font-bold text-slate-900 dark:text-white text-[12.5px]">${esc(picked.q.question)}</p>
                <div class="space-y-1.5">${optionsHtml}</div>
                <div class="mq-feedback hidden pt-1.5 text-[12px]"></div>
            </div>
        `);
    }

    function answerMiniQuiz(quizId, optIdx) {
        const aq = state.activeQuiz;
        if (!aq || aq.quizId !== quizId || aq.answered) return;
        aq.answered = true;

        const block = document.getElementById(quizId);
        if (!block) return;

        const letters = ['A', 'B', 'C', 'D'];
        const correctIdx = aq.question.correctIndex;
        const isCorrect = optIdx === correctIdx;

        if (isCorrect) state.streak++;
        else state.streak = 0;

        block.querySelectorAll('.mq-opt-btn').forEach(btn => {
            const idx = parseInt(btn.getAttribute('data-mq-opt'), 10);
            btn.disabled = true;
            btn.classList.remove('hover:border-primary-500', 'hover:bg-primary-50/60');
            if (idx === correctIdx) {
                btn.classList.add('border-emerald-500', 'bg-emerald-50', 'text-emerald-800', 'dark:bg-emerald-950/50', 'dark:text-emerald-300', 'font-bold');
            } else if (idx === optIdx) {
                btn.classList.add('border-rose-500', 'bg-rose-50', 'text-rose-800', 'dark:bg-rose-950/50', 'dark:text-rose-300');
            } else {
                btn.classList.add('opacity-50');
            }
        });

        const fb = block.querySelector('.mq-feedback');
        if (fb) {
            fb.classList.remove('hidden');
            fb.innerHTML = `
                <div class="p-2.5 rounded-xl ${isCorrect ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'}">
                    <p class="font-bold">${isCorrect ? `Chính xác! ${state.streak >= 2 ? `(🔥 Chuỗi ${state.streak} đúng liên tiếp!)` : 'Tuyệt vời!'}` : `Chưa đúng rồi! Đáp án đúng là ${letters[correctIdx]}.`}</p>
                    ${aq.question.explanation ? `<p class="mt-1 text-[11px] opacity-90">${esc(aq.question.explanation)}</p>` : ''}
                </div>
                <button type="button" data-ai-cmd="quiz-next" class="mt-2 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                    <i class="fa-solid fa-forward"></i> Câu tiếp theo
                </button>
            `;
        }
        scrollToBottom();
    }

    /* ==================== ADMIN RÀ SOÁT FILE & KIỂM TRA KHO ĐỀ ==================== */
    function parseQuestionsFromRaw(content, fileName = '') {
        const lower = fileName.toLowerCase();
        const trimmed = content.trim();

        if (lower.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
            try {
                const parsed = JSON.parse(trimmed);
                const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.questions) ? parsed.questions : []);
                if (arr.length > 0) {
                    return arr.map(item => ({
                        question: String(item.question || item.q || '').trim(),
                        options: Array.isArray(item.options) ? item.options.map(o => String(o).trim()) : [],
                        correctIndex: typeof item.correctIndex === 'number' ? item.correctIndex : -1,
                        explanation: String(item.explanation || '').trim(),
                        multiStars: 0
                    }));
                }
            } catch (_) { /* fallback */ }
        }

        let plainText = trimmed;
        if (lower.endsWith('.html') || lower.endsWith('.htm') || /<html|<body|<div|<p/i.test(trimmed)) {
            const doc = new DOMParser().parseFromString(trimmed, 'text/html');
            plainText = doc.body ? (doc.body.innerText || doc.body.textContent || '') : trimmed;
        }

        const lines = plainText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const questions = [];
        let current = null;

        const qHeaderRegex = /^(?:Câu\s*\d+[:.)\-]|\d+[:.)\-])\s*(.+)/i;
        const optRegex = /^(\*?)\s*([A-D])\s*[.)\-:]\s*(.+)/i;
        const ansLineRegex = /^(?:Đáp\s*án(?:\s*đúng)?|Answer)\s*[:\-]\s*([A-D])/i;
        const expRegex = /^(?:Giải\s*thích|Lời\s*giải|Note)\s*[:\-]\s*(.+)/i;

        lines.forEach(line => {
            const optMatch = line.match(optRegex);
            const ansMatch = line.match(ansLineRegex);
            const expMatch = line.match(expRegex);
            const qMatch = line.match(qHeaderRegex);

            if (optMatch && current) {
                const hasStarPrefix = optMatch[1] === '*';
                const letterIdx = ['A', 'B', 'C', 'D'].indexOf(optMatch[2].toUpperCase());
                let optText = optMatch[3].trim();
                const hasStarSuffix = /\*$/.test(optText);
                if (hasStarSuffix) optText = optText.replace(/\*+$/, '').trim();

                current.options[letterIdx] = optText;
                if (hasStarPrefix || hasStarSuffix) {
                    if (current.correctIndex !== -1 && current.correctIndex !== letterIdx) {
                        current.multiStars++;
                    }
                    current.correctIndex = letterIdx;
                }
            } else if (ansMatch && current) {
                const letterIdx = ['A', 'B', 'C', 'D'].indexOf(ansMatch[1].toUpperCase());
                if (letterIdx !== -1) current.correctIndex = letterIdx;
            } else if (expMatch && current) {
                current.explanation = expMatch[1].trim();
            } else if (qMatch || (!current && line.length > 5)) {
                if (current) questions.push(current);
                current = {
                    question: qMatch ? qMatch[1].trim() : line,
                    options: [],
                    correctIndex: -1,
                    explanation: '',
                    multiStars: 0
                };
            } else if (current && current.options.length === 0) {
                current.question += ' ' + line;
            }
        });

        if (current) questions.push(current);
        return questions;
    }

    function runOfflineFileAudit(questions, sourceLabel) {
        const letters = ['A', 'B', 'C', 'D'];
        const issues = [];
        const seenInFile = new Set();

        questions.forEach((q, i) => {
            const qNum = i + 1;
            const qIssues = [];
            const validOpts = (q.options || []).filter(o => typeof o === 'string' && o.trim().length > 0);

            if (validOpts.length < 4) qIssues.push(`Thiếu phương án (${validOpts.length}/4 đáp án A-D).`);
            if (q.correctIndex < 0 || q.correctIndex > 3 || !q.options[q.correctIndex]) qIssues.push(`Chưa đánh dấu (*) đáp án đúng.`);
            if (q.multiStars > 0) qIssues.push(`Có nhiều hơn 1 dấu (*).`);

            const normQ = normalizeText(q.question);
            if (normQ.length >= 10) {
                if (seenInFile.has(normQ)) qIssues.push(`Câu hỏi bị lặp lại trong cùng file.`);
                seenInFile.add(normQ);
            }

            if (qIssues.length > 0) {
                issues.push({
                    index: qNum,
                    question: q.question,
                    chosen: q.correctIndex >= 0 ? `${letters[q.correctIndex]}. ${q.options[q.correctIndex]}` : 'Chưa chọn',
                    reasons: qIssues
                });
            }
        });

        state.lastAuditReport = { questions, issues, sourceLabel };
        const passedCount = questions.length - issues.length;
        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold"><i class="fa-solid fa-file-circle-check text-amber-500 mr-1"></i>Rà soát: ${esc(sourceLabel)}</p>
                <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800"><div class="font-extrabold text-sm text-indigo-600">${questions.length}</div><div>Tổng câu</div></div>
                    <div class="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30"><div class="font-extrabold text-sm text-emerald-600">${passedCount}</div><div>Hợp lệ</div></div>
                    <div class="p-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30"><div class="font-extrabold text-sm text-rose-600">${issues.length}</div><div>Cảnh báo</div></div>
                </div>
            </div>
        `);
    }

    function handleAdminAudit() {
        if (!app.isAdmin()) {
            addBotHtml(`<p>Chức năng này chỉ dành cho Quản trị viên (<strong>tuhihaki</strong>).</p>`);
            return;
        }
        const standardSubs = app.subjects.filter(s => s.type !== 'html-app');
        let totalQ = 0;
        const detailLines = standardSubs.map(sub => {
            const qs = Array.isArray(sub.questions) ? sub.questions : [];
            totalQ += qs.length;
            return `<li class="flex justify-between"><span>• ${esc(sub.name)}</span><strong>${qs.length} câu</strong></li>`;
        }).join('');

        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-rose-600"><i class="fa-solid fa-shield-halved mr-1"></i>Thống kê Kho đề (${totalQ} câu):</p>
                <ul class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1 text-[12px]">${detailLines}</ul>
            </div>
        `);
    }

    /* ==================== BỘ ĐIỀU PHỐI LỆNH TRUNG TÂM ==================== */
    function processUserMessage(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return;

        if (app.isAdmin() && /(?:^|\n)\s*\*?[A-D]\s*[.)\-:]/i.test(text) && text.includes('\n')) {
            addUserText(`[Dán nội dung đề - ${text.length} ký tự]`);
            const qs = parseQuestionsFromRaw(text, 'văn bản dán trực tiếp');
            if (qs.length > 0) {
                runOfflineFileAudit(qs, 'Nội dung dán trực tiếp');
                return;
            }
        }

        addUserText(text);
        const norm = normalizeText(text);

        // Lệnh thêm thẻ Spaced Repetition thủ công: "thêm thẻ: Mặt trước | Mặt sau"
        const addCardMatch = text.match(/^thêm\s*thẻ\s*:\s*(.+?)\s*\|\s*(.+)$/i);
        if (addCardMatch) {
            const srsList = loadSRS();
            srsList.push({
                id: 'srs-' + Math.random().toString(36).slice(2, 9),
                front: addCardMatch[1].trim(),
                back: addCardMatch[2].trim(),
                source: 'Tự nhập',
                intervalDays: 1,
                nextReview: Date.now()
            });
            saveSRS(srsList);
            addBotHtml(`<p class="text-emerald-600 font-semibold"><i class="fa-solid fa-check mr-1"></i>Đã thêm thẻ mới vào lịch Ôn tập ngắt quãng!</p>`);
            return;
        }

        if (norm.startsWith('do vui') || norm.startsWith('do toi') || norm === 'quiz') {
            const subFilter = text.replace(/^(?:đố\s*vui|đố\s*tôi|quiz)\s*(?:môn)?\s*/i, '').trim();
            handleMiniQuiz(subFilter);
        } else if (norm === 'analyze' || norm.includes('phan tich') || norm.includes('diem yeu') || norm.includes('lo hong')) {
            handleAnalyzeWeakness();
        } else if (norm === 'admin-audit' || norm.includes('kiem tra kho')) {
            handleAdminAudit();
        } else if (/^(?:tim(?:\s*kiem)?|tra(?:\s*cuu)?)\s+/.test(norm)) {
            handleSearchQuestions(text);
        } else {
            handleSmartConversation(text);
        }
    }

    docToExamInputEl.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        handleDocFileSelected(file);
        docToExamInputEl.value = '';
    });

    fileInputEl.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const content = String(ev.target?.result || '');
            addUserText(`Gửi file rà soát: ${file.name}`);
            const parsedQuestions = parseQuestionsFromRaw(content, file.name);
            if (parsedQuestions.length > 0) runOfflineFileAudit(parsedQuestions, file.name);
            fileInputEl.value = '';
        };
        reader.readAsText(file, 'UTF-8');
    });

    fab.addEventListener('click', () => {
        state.isOpen = !state.isOpen;
        if (state.isOpen) {
            panel.classList.remove('hidden');
            panel.classList.add('flex');
            if (messagesBox.children.length === 0) renderWelcome();
            inputEl.focus();
        } else {
            panel.classList.add('hidden');
            panel.classList.remove('flex');
        }
    });

    document.getElementById('qm-ai-close-btn').addEventListener('click', () => {
        state.isOpen = false;
        panel.classList.add('hidden');
        panel.classList.remove('flex');
    });

    document.getElementById('qm-ai-clear-btn').addEventListener('click', () => {
        state.activeQuiz = null;
        state.streak = 0;
        renderWelcome();
    });

    formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = inputEl.value;
        inputEl.value = '';
        processUserMessage(val);
    });

    root.addEventListener('click', (e) => {
        if (e.target.closest('#qm-trigger-doc-upload')) {
            docToExamInputEl.click();
            return;
        }
        if (e.target.closest('#qm-trigger-file-pick')) {
            fileInputEl.click();
            return;
        }

        // Lật thẻ SRS
        const revealBtn = e.target.closest('[data-srs-reveal]');
        if (revealBtn) {
            const id = revealBtn.getAttribute('data-srs-reveal');
            const box = document.getElementById(`srs-box-${id}`);
            if (box) {
                box.querySelector('.srs-answer')?.classList.remove('hidden');
                box.querySelector('.srs-reveal-wrap')?.classList.add('hidden');
                box.querySelector('.srs-rate-wrap')?.classList.remove('hidden');
            }
            return;
        }

        // Chấm mức độ nhớ thẻ SRS
        const rateBtn = e.target.closest('[data-srs-rate]');
        if (rateBtn) {
            rateSRSCard(parseInt(rateBtn.getAttribute('data-srs-rate'), 10) || 1);
            return;
        }

        // Đổi tính cách AI
        const personaBtn = e.target.closest('[data-set-persona]');
        if (personaBtn) {
            profile.persona = personaBtn.getAttribute('data-set-persona');
            saveProfile(profile);
            addBotHtml(`<p class="text-primary-600 font-semibold"><i class="fa-solid fa-check mr-1"></i>Đã đổi tính cách AI sang: <strong>${esc(getPersonaStyle().name)}</strong>!</p>`);
            return;
        }

        // Bắt đầu nhập vai giả lập
        const roleBtn = e.target.closest('[data-start-roleplay]');
        if (roleBtn) {
            state.pedagogyMode = 'roleplay';
            state.roleplayTopic = roleBtn.getAttribute('data-start-roleplay');
            updatePedagogyStatus();
            addBotHtml(`<p class="font-bold text-rose-600">🎭 Đã bật Nhập vai: ${esc(state.roleplayTopic)}</p><p class="text-[12px]">Hãy nhắn câu đầu tiên để bắt đầu buổi thực hành (gõ <code>thoát nhập vai</code> hoặc bấm nút làm mới để dừng).</p>`);
            return;
        }

        // Luyện bù đắp môn yếu
        const drillBtn = e.target.closest('[data-drill-subject]');
        if (drillBtn) {
            const sub = drillBtn.getAttribute('data-drill-subject');
            addUserText(`Đố vui môn ${sub}`);
            handleMiniQuiz(sub);
            return;
        }

        const cmdBtn = e.target.closest('[data-ai-cmd]');
        if (cmdBtn) {
            const cmd = cmdBtn.getAttribute('data-ai-cmd');
            if (cmd === 'doc-studio') openDocStudio();
            else if (cmd === 'pedagogy-menu') openPedagogyMenu();
            else if (cmd === 'srs-review') startSpacedRepetitionSession();
            else if (cmd === 'study-plan') openStudyPlanStudio();
            else if (cmd === 'roleplay-menu' || cmd === 'persona-menu') openRoleplayAndPersonaMenu();
            else if (cmd === 'doc-summarize-now') runSummarizeGroundedDoc();
            else if (cmd === 'doc-flashcard-now') runFlashcardFromGroundedDoc();
            else if (cmd === 'clear-grounding') {
                state.groundedDoc = null;
                addBotHtml(`<p>Đã gỡ khóa nguồn tài liệu.</p>`);
            } else if (cmd === 'mode-socrates') {
                state.pedagogyMode = 'socrates';
                updatePedagogyStatus();
                addBotHtml(`<p class="font-bold text-sky-700">🏛️ Đã bật Chế độ Hỏi đáp Socrates!</p><p class="text-[12px]">Hãy gửi câu hỏi hoặc bài tập bạn đang bí, mình sẽ đặt câu hỏi gợi mở từng bước để bạn tự tìm ra lời giải.</p>`);
            } else if (cmd === 'mode-feynman') {
                state.pedagogyMode = 'feynman';
                updatePedagogyStatus();
                addBotHtml(`<p class="font-bold text-indigo-700">🧠 Đã bật Kỹ thuật Feynman!</p><p class="text-[12px]">Hãy viết lời giải thích của riêng bạn về một khái niệm bất kỳ như đang giảng cho người mới bắt đầu, mình sẽ chấm điểm độ hiểu sâu của bạn!</p>`);
            } else if (cmd === 'draft-grade-hint') {
                addBotHtml(`<p class="text-[12px]">Hãy dán đoạn văn tự luận hoặc đoạn code của bạn kèm tiền tố <code>chấm bài:</code> hoặc <code>sửa code:</code> vào ô chat bên dưới nhé!</p>`);
            } else if (cmd === 'export-anki') {
                const cards = loadSRS();
                if (cards.length === 0) return;
                const csv = cards.map(c => `"${c.front.replace(/"/g, '""')}","${c.back.replace(/"/g, '""')}"`).join('\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'QuizMaster_Flashcards_Anki.csv';
                a.click();
                URL.revokeObjectURL(url);
            } else if (cmd === 'sync-gcal') {
                const title = encodeURIComponent('Ôn tập QuizMaster VN (Micro-quest 15 phút)');
                const details = encodeURIComponent('Ôn thẻ Spaced Repetition + Luyện đề trên QuizMaster VN');
                window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}`, '_blank');
            } else if (cmd === 'create-custom-roadmap') {
                const goal = window.prompt('Nhập mục tiêu / tên kỳ thi và ngày thi (VD: Thi Triết học ngày 20/12):', profile.studyGoal);
                if (goal && goal.trim()) {
                    profile.studyGoal = goal.trim();
                    saveProfile(profile);
                    processUserMessage(`Lập lộ trình ôn tập chi tiết theo từng ngày với nhiệm vụ 15 phút/ngày cho mục tiêu: ${goal.trim()}`);
                }
            } else if (cmd === 'config-gemini-key') {
                const current = localStorage.getItem(STORAGE_KEY_API) || '';
                const entered = window.prompt('Nhập Google Gemini API Key miễn phí (aistudio.google.com/apikey) để kết hợp AI 3.5 Pro (để trống để quay về bản Free):', current);
                if (entered === null) return;
                if (entered.trim()) {
                    localStorage.setItem(STORAGE_KEY_API, entered.trim());
                    updateTierBadge();
                    addBotHtml(`<p class="text-amber-600 font-bold"><i class="fa-solid fa-sparkles mr-1"></i>Đã kết hợp thành công AI 3.5 Pro! Toàn bộ tính năng Sư phạm, Tài liệu & Nhập vai đã mở khóa tối đa.</p>`);
                } else {
                    localStorage.removeItem(STORAGE_KEY_API);
                    updateTierBadge();
                    addBotHtml(`<p class="text-emerald-600 font-semibold">Đã chuyển về chế độ Free Không Key.</p>`);
                }
            } else if (cmd === 'copy-gen-exam' && state.lastGeneratedExam) {
                navigator.clipboard.writeText(state.lastGeneratedExam).then(() => {
                    addBotHtml(`<p class="text-emerald-600 font-semibold">Đã copy toàn bộ đề vào bộ nhớ tạm!</p>`);
                });
            } else if (cmd === 'download-gen-exam' && state.lastGeneratedExam) {
                const blob = new Blob([state.lastGeneratedExam], { type: 'text/plain;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = state.lastGeneratedFileName || 'de-trac-nghiem.txt';
                a.click();
                URL.revokeObjectURL(url);
            } else if (cmd === 'quiz') { addUserText('Đố tôi 1 câu ngẫu nhiên'); handleMiniQuiz(); }
            else if (cmd === 'quiz-next') { handleMiniQuiz(state.activeQuiz?.filter || ''); }
            else if (cmd === 'analyze') { addUserText('Phân tích lỗ hổng kiến thức'); handleAnalyzeWeakness(); }
            else if (cmd === 'admin-file-check') { fileInputEl.click(); }
            else if (cmd === 'admin-audit') { addUserText('Kiểm tra kho đề'); handleAdminAudit(); }
            return;
        }

        const mqBtn = e.target.closest('.mq-opt-btn');
        if (mqBtn) {
            const qId = mqBtn.getAttribute('data-mq-id');
            const optIdx = parseInt(mqBtn.getAttribute('data-mq-opt'), 10);
            answerMiniQuiz(qId, optIdx);
        }
    });

    return {
        onAuthChange(user) {
            if (!user) {
                root.classList.add('hidden');
                state.isOpen = false;
                panel.classList.add('hidden');
                panel.classList.remove('flex');
                messagesBox.innerHTML = '';
                return;
            }
            root.classList.remove('hidden');
            if (app.isAdmin()) {
                adminQuickBtn.classList.remove('hidden');
                adminFileBtn.classList.remove('hidden');
            } else {
                adminQuickBtn.classList.add('hidden');
                adminFileBtn.classList.add('hidden');
            }
            renderWelcome();
        },
        onViewChange(view, quizMode) {
            // Chế độ Thi cử (Exam Mode): Khóa trợ lý AI khi đang thi thử
            if (view === 'quiz' && quizMode === 'exam') {
                root.classList.add('hidden');
                state.isOpen = false;
                panel.classList.add('hidden');
                panel.classList.remove('flex');
            } else if (app.currentUser) {
                root.classList.remove('hidden');
            }
        }
    };
}
