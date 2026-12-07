/**
 * MODULE TRỢ LÝ AI QUIZMASTER VN (2 CHẾ ĐỘ: CƠ BẢN KHÔNG KEY & PRO CÓ KEY)
 * - Không Key: Giao tiếp cơ bản, trích xuất câu hỏi từ Word/PDF trực tiếp, tra cứu kho đề, đố vui Streak, phân tích điểm, rà soát file đề.
 * - Có Key (Gemini): Giao tiếp thông minh nhớ ngữ cảnh, giải thích bài tập chi tiết, biên soạn đề từ Word/PDF chuyên sâu.
 */

export function initAIAssistant(app) {
    const STORAGE_KEY_API = 'qm_admin_free_gemini_key';
    const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-latest'];

    const state = {
        isOpen: false,
        activeQuiz: null,
        quizCounter: 0,
        streak: 0,
        chatHistory: [],
        lastAuditReport: null,
        lastGeneratedExam: '',
        lastGeneratedFileName: 'de-trac-nghiem-ai.txt'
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

    async function extractTextFromDocxOrPdf(file) {
        const lowerName = file.name.toLowerCase();
        const arrayBuffer = await file.arrayBuffer();

        if (lowerName.endsWith('.docx')) {
            await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js');
            const result = await window.mammoth.extractRawText({ arrayBuffer });
            return (result.value || '').trim();
        }

        if (lowerName.endsWith('.pdf')) {
            const pdfjsUrl = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
            await loadScriptOnce(pdfjsUrl);
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            let fullText = '';
            const maxPages = Math.min(pdf.numPages, 120);
            for (let p = 1; p <= maxPages; p++) {
                const page = await pdf.getPage(p);
                const content = await page.getTextContent();
                const pageStr = content.items.map(item => item.str).join(' ');
                fullText += `\n--- Trang ${p} ---\n` + pageStr;
            }
            return fullText.trim();
        }

        return await file.text();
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

    /* ==================== TẠO ĐỀ CƠ BẢN (KHÔNG CẦN API KEY) ==================== */
    function generateQuestionsOfflineFromText(rawText, desiredCount) {
        const existingKeys = collectExistingQuestionKeys();
        const seen = new Set();
        const sentences = String(rawText || '')
            .replace(/--- Trang \d+ ---/g, ' ')
            .replace(/\s+/g, ' ')
            .split(/(?<=[.!?])\s+/)
            .map(s => s.trim())
            .filter(s => s.length >= 45 && s.length <= 260);

        // Lọc các câu có cấu trúc định nghĩa ("là", "bao gồm", "được chia thành", "có vai trò", "gồm có"...)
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

        // Bổ sung câu điền khuyết thuật ngữ nếu chưa đủ câu định nghĩa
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

            // Lấy 3 phương án nhiễu khác nhau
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

    const root = document.createElement('div');
    root.id = 'qm-ai-assistant-root';
    root.className = 'hidden';
    root.innerHTML = `
        <button type="button" id="qm-ai-fab" title="Mở Trợ lý AI QuizMaster"
            class="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-600 via-indigo-600 to-violet-600 hover:from-primary-700 hover:to-violet-700 text-white shadow-xl shadow-primary-600/30 flex items-center justify-center transition-all hover:scale-105 active:scale-95">
            <i class="fa-solid fa-robot text-xl"></i>
            <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900"></span>
        </button>

        <div id="qm-ai-panel"
            class="fixed right-4 sm:right-5 z-40 hidden flex-col w-[calc(100vw-2rem)] sm:w-[420px] max-h-[82vh] h-[580px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden fade-in"
            style="bottom: 5.25rem;">
            <div class="px-4 py-3.5 bg-gradient-to-r from-primary-600 via-indigo-600 to-violet-600 text-white flex items-center justify-between shrink-0">
                <div class="flex items-center gap-2.5">
                    <div class="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                        <i class="fa-solid fa-robot text-base"></i>
                    </div>
                    <div>
                        <div class="font-bold text-sm leading-tight flex items-center gap-1.5">
                            <span>Trợ lý AI QuizMaster</span>
                            <span id="qm-ai-tier-badge" class="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 uppercase">Free</span>
                        </div>
                        <p class="text-[11px] text-indigo-100">Trò chuyện • Tạo đề Word/PDF • Ôn tập</p>
                    </div>
                </div>
                <div class="flex items-center gap-1">
                    <button type="button" data-ai-cmd="config-gemini-key" title="Gắn / Đổi Gemini Key để bật chế độ AI Xịn" class="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center text-xs transition-colors">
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

            <div id="qm-ai-messages" class="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950/50 text-xs sm:text-[13px]"></div>

            <input type="file" id="qm-ai-doc-to-exam-input" accept=".docx,.pdf,.txt" class="hidden">
            <input type="file" id="qm-ai-file-input" accept=".txt,.json,.csv,.html,.htm" class="hidden">

            <div id="qm-ai-quick-bar" class="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto shrink-0">
                <button type="button" data-ai-cmd="doc-to-exam" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/60 dark:hover:bg-violet-900/70 text-violet-700 dark:text-violet-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-file-word"></i> Tạo đề từ Word/PDF
                </button>
                <button type="button" data-ai-cmd="quiz" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-primary-700 dark:text-primary-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-bolt text-amber-500"></i> Đố tôi 1 câu
                </button>
                <button type="button" data-ai-cmd="analyze" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-chart-line"></i> Phân tích điểm
                </button>
                <button type="button" id="qm-ai-admin-file-btn" data-ai-cmd="admin-file-check" class="hidden shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 text-amber-700 dark:text-amber-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-file-circle-check"></i> Rà soát file đề
                </button>
                <button type="button" id="qm-ai-admin-quick" data-ai-cmd="admin-audit" class="hidden shrink-0 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-shield-halved"></i> Kho đề
                </button>
                <button type="button" data-ai-cmd="help" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-regular fa-circle-question"></i> Hướng dẫn
                </button>
            </div>

            <form id="qm-ai-form" class="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0">
                <input type="text" id="qm-ai-input" autocomplete="off" placeholder="Nhắn chuyện, hỏi bài, 'tìm...', hoặc 'tạo đề...'..."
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

    function updateTierBadge() {
        if (!tierBadge) return;
        if (hasApiKey()) {
            tierBadge.textContent = 'AI Pro';
            tierBadge.className = 'px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-300 text-slate-900 uppercase';
        } else {
            tierBadge.textContent = 'Free';
            tierBadge.className = 'px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 uppercase';
        }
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

    function renderWelcome() {
        messagesBox.innerHTML = '';
        state.chatHistory = [];
        updateTierBadge();
        const user = app.currentUser;
        const name = user ? (user.fullName || user.username) : 'bạn';
        const isPro = hasApiKey();

        addBotHtml(`
            <p>Chào <strong>${esc(name)}</strong>! Mình là <strong>Trợ lý AI QuizMaster</strong> ${isPro ? '<span class="text-amber-600 dark:text-amber-400 font-bold">(Chế độ AI Pro ✨)</span>' : '<span class="text-emerald-600 dark:text-emerald-400 font-bold">(Chế độ Cơ bản miễn phí)</span>'}.</p>
            <ul class="list-disc pl-4 space-y-1 text-[12px] text-slate-600 dark:text-slate-300">
                <li><strong>Trò chuyện &amp; Hỏi bài:</strong> Nhắn chuyện tự nhiên, hỏi mẹo ôn thi hoặc tra cứu nhanh kiến thức.</li>
                <li class="text-violet-700 dark:text-violet-300"><strong>Tạo đề từ Word / PDF:</strong> Bấm <em>Tạo đề từ Word/PDF</em> — dùng được ngay cả khi <strong>không có Key</strong>!</li>
                <li><strong>Đố vui phản xạ:</strong> Bấm <em>Đố tôi 1 câu</em> hoặc gõ <code>đố vui [tên môn]</code>.</li>
                ${!isPro ? '<li class="text-amber-700 dark:text-amber-300"><strong>Mẹo nâng cấp:</strong> Bấm biểu tượng <i class="fa-solid fa-key"></i> ở góc phải để gắn Gemini Key Free nếu muốn AI giải thích sâu &amp; soạn đề xịn hơn nhé!</li>' : ''}
            </ul>
        `);
    }

    /* ==================== GIAO TIẾP 2 TẦNG: CÓ KEY (AI PRO) & KHÔNG KEY (CƠ BẢN) ==================== */
    function handleOfflineSmartChat(userText) {
        const norm = normalizeText(userText);
        const user = app.currentUser;
        const name = user ? (user.fullName || user.username) : 'bạn';
        const totalSubs = (app.subjects || []).length;
        const totalQs = (app.subjects || []).reduce((sum, s) => sum + (Array.isArray(s.questions) ? s.questions.length : 0), 0);

        if (/^(xin\s*)?chao|hello|hi\b|alo|helo|chao\s*buoi/.test(norm)) {
            addBotHtml(`
                <p>Chào <strong>${esc(name)}</strong>! Hôm nay bạn muốn ôn môn nào trên <strong>QuizMaster VN</strong> nè?</p>
                <p class="text-[12px] text-slate-500 dark:text-slate-400">Hiện kho đề đang có <strong>${totalSubs} môn</strong> với <strong>${totalQs} câu hỏi</strong> sẵn sàng để bạn luyện tập!</p>
            `);
            return;
        }

        if (norm.includes('ban la ai') || norm.includes('ten gi') || norm.includes('lam duoc gi')) {
            addBotHtml(`
                <p>Mình là <strong>Trợ lý AI nội bộ</strong> của QuizMaster VN!</p>
                <p class="text-[12px] text-slate-600 dark:text-slate-300">Dù chưa gắn API Key, mình vẫn có thể trò chuyện cơ bản, rút trích câu hỏi từ file Word/PDF, tra cứu kho đề, đố vui tính chuỗi Streak và phân tích điểm yếu cho bạn. Nếu gắn thêm Gemini Key ở nút <i class="fa-solid fa-key"></i>, mình sẽ mở khóa trí tuệ AI Pro xịn hơn nữa!</p>
            `);
            return;
        }

        if (norm.includes('cam on') || norm.includes('thank') || norm.includes('tuyet')) {
            addBotHtml(`<p>Không có gì đâu <strong>${esc(name)}</strong>! Cố gắng luyện đều mỗi ngày nhé, điểm cao đang chờ bạn đó! 💪</p>`);
            return;
        }

        if (norm.includes('buon') || norm.includes('met') || norm.includes('nan') || norm.includes('ap luc') || norm.includes('kho qua')) {
            addBotHtml(`
                <p>Hít thở sâu một chút nào <strong>${esc(name)}</strong>! Ôn thi nhiều dễ bị quá tải lắm.</p>
                <p class="text-[12px] text-slate-600 dark:text-slate-300">Bạn thử nghỉ ngơi 5-10 phút, nghe một bản nhạc nhẹ, hoặc bấm <strong>Đố tôi 1 câu</strong> để đổi gió nhẹ nhàng thay vì cày cả đề dài nhé!</p>
            `);
            return;
        }

        if (norm.includes('cach hoc') || norm.includes('meo thi') || norm.includes('bi quyet') || norm.includes('on thi')) {
            addBotHtml(`
                <p class="font-bold text-primary-700 dark:text-primary-300">Mẹo ôn trắc nghiệm nhớ lâu trên QuizMaster:</p>
                <ul class="list-disc pl-4 space-y-1 text-[12px] text-slate-600 dark:text-slate-300">
                    <li>Dùng chế độ <strong>Luyện tập</strong> trước để xem đáp án và giải thích ngay sau mỗi câu.</li>
                    <li>Bấm <strong>Phân tích điểm</strong> để biết môn nào điểm thấp nhất và dồn thời gian vào môn đó.</li>
                    <li>Chuyển sang chế độ <strong>Thi thử</strong> tính giờ để rèn phản xạ phân bổ thời gian phòng thi.</li>
                </ul>
            `);
            return;
        }

        // Tự động tìm câu hỏi trong kho đề nếu người dùng hỏi về kiến thức môn học
        const foundInBank = searchQuestionsInBank(userText);
        if (foundInBank.length > 0) {
            renderSearchMatches(userText, foundInBank);
            return;
        }

        // Phản hồi gợi ý khi câu hỏi nằm ngoài kho dữ liệu offline
        addBotHtml(`
            <p>Mình đã nhận câu hỏi: <em>"${esc(userText)}"</em>.</p>
            <p class="text-[12px] text-slate-600 dark:text-slate-300">Hiện bạn đang dùng <strong>chế độ Cơ bản (không Key)</strong> nên mình chỉ trả lời được các câu giao tiếp thông dụng và kiến thức có sẵn trong kho đề.</p>
            <div class="pt-1 flex flex-wrap gap-1.5">
                <button type="button" data-ai-cmd="config-gemini-key" class="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] inline-flex items-center gap-1">
                    <i class="fa-solid fa-key"></i> Gắn Gemini Key Free để trả lời xịn hơn
                </button>
                <button type="button" data-ai-cmd="quiz" class="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-primary-700 dark:text-primary-300 font-semibold text-[11px]">
                    Đố vui ôn bài
                </button>
            </div>
        `);
    }

    async function handleConversationalChat(userText) {
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();
        if (!apiKey) {
            handleOfflineSmartChat(userText);
            return;
        }

        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-primary-600"></i>AI Pro đang suy nghĩ...</p>`);
        const user = app.currentUser;
        const userName = user ? (user.fullName || user.username) : 'Học viên';
        const subjectList = (app.subjects || []).map(s => s.name).join(', ');

        const sysPrompt = `Bạn là Trợ lý AI thông minh, thân thiện và hỗ trợ học tập của nền tảng thi trắc nghiệm trực tuyến QuizMaster VN.
Người dùng hiện tại: ${userName}.
Các môn học hiện có trên web: ${subjectList || 'Chưa có môn nào'}.
Nguyên tắc trả lời:
- Giao tiếp tự nhiên, gần gũi bằng tiếng Việt, súc tích và dễ hiểu.
- Giải thích cặn kẽ công thức, khái niệm, phương pháp giải bài tập hoặc kiến thức chuyên ngành khi người dùng hỏi.
- Nếu người dùng muốn tạo bộ câu hỏi trắc nghiệm, nhắc họ có thể gõ "tạo đề [số câu] câu về [chủ đề]" hoặc bấm nút "Tạo đề từ Word/PDF".`;

        state.chatHistory.push({ role: 'user', parts: [{ text: userText }] });
        if (state.chatHistory.length > 12) {
            state.chatHistory = state.chatHistory.slice(-12);
        }

        try {
            const reply = await callGeminiWithFallback(apiKey, state.chatHistory, sysPrompt, 0.65);
            if (!reply) throw new Error('AI không trả về nội dung.');

            state.chatHistory.push({ role: 'model', parts: [{ text: reply }] });
            statusNode.querySelector('.flex-1').innerHTML = `<div>${formatChatMarkdown(reply)}</div>`;
            scrollToBottom();
        } catch (err) {
            state.chatHistory.pop();
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="text-rose-600 font-semibold"><i class="fa-solid fa-circle-exclamation mr-1"></i>Lỗi kết nối Gemini Pro: ${esc(err.message)}</p>
                <p class="text-[11px] text-slate-500">Bạn có thể kiểm tra lại Key hoặc xóa Key để dùng chế độ Cơ bản miễn phí.</p>
            `;
        }
    }

    /* ==================== TẠO FILE ĐỀ TÙY CHỈNH SỐ LƯỢNG (HỖ TRỢ CẢ KHÔNG KEY & CÓ KEY) ==================== */
    function promptDocToExam() {
        const isPro = hasApiKey();
        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-violet-700 dark:text-violet-300"><i class="fa-solid fa-file-word mr-1"></i>Tạo File Đề Trắc Nghiệm từ Word (.docx) / PDF (.pdf):</p>
                <p>${isPro
                    ? 'Đang bật <strong>Chế độ AI Pro ✨</strong>: Tự động hiểu ngữ cảnh sâu, biên soạn câu hỏi đa dạng và giải thích chi tiết.'
                    : 'Đang dùng <strong>Chế độ Cơ bản (Không Key)</strong>: Tự động rút trích câu hỏi từ tài liệu. (Nếu gắn thêm Gemini Key sẽ tạo câu hỏi thông minh và lắt léo hơn).'}</p>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                    <label for="qm-doc-exam-count" class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Số câu tùy chỉnh:</label>
                    <input type="number" id="qm-doc-exam-count" min="1" max="500" value="15"
                        class="w-24 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <span class="text-[10px] text-slate-400">(1 - 500 câu)</span>
                </div>
                <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" id="qm-trigger-doc-upload" class="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold inline-flex items-center gap-1.5 transition-colors">
                        <i class="fa-solid fa-cloud-arrow-up"></i> Chọn file Word / PDF
                    </button>
                    <button type="button" data-ai-cmd="config-gemini-key" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px]">
                        <i class="fa-solid fa-key mr-1"></i>${isPro ? 'Đổi / Xóa Key' : 'Gắn Key để dùng bản Xịn'}
                    </button>
                </div>
            </div>
        `);
    }

    async function handleDocFileSelected(file) {
        const countEl = document.getElementById('qm-doc-exam-count');
        const parsedNum = countEl ? parseInt(countEl.value, 10) : 15;
        const numQuestions = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : 15;
        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();

        addUserText(`Tải lên tài liệu: ${file.name} (Tạo ${numQuestions} câu - ${apiKey ? 'Chế độ AI Pro' : 'Chế độ Cơ bản'})`);
        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-violet-600"></i>Đang đọc nội dung file <strong>${esc(file.name)}</strong>...</p>`);

        try {
            const rawText = await extractTextFromDocxOrPdf(file);
            if (!rawText || rawText.length < 30) {
                throw new Error('Không trích xuất được chữ từ file này (file PDF dạng ảnh scan chưa OCR hoặc file trống).');
            }

            let generatedList = [];

            if (apiKey) {
                // CHẾ ĐỘ CÓ KEY (AI PRO XỊN)
                const distributedText = sampleDistributedText(rawText, 48000);
                generatedList = await generateNonDuplicateQuestions({
                    apiKey,
                    desiredCount: numQuestions,
                    onProgress: (done, total, roundNum) => {
                        statusNode.querySelector('.flex-1').innerHTML = `
                            <p><i class="fa-solid fa-wand-magic-sparkles fa-spin mr-1.5 text-violet-600"></i>[AI Pro] Đợt ${roundNum}: Đã tạo <strong>${done}/${total}</strong> câu hỏi không trùng lặp từ <strong>${esc(file.name)}</strong>...</p>
                        `;
                    },
                    sourcePromptBuilder: (askCount, roundNum, avoidList) => `Dựa HOÀN TOÀN vào nội dung tài liệu dưới đây, hãy biên soạn ĐÚNG ${askCount} câu hỏi trắc nghiệm khách quan mới, đa dạng khía cạnh (khái niệm, nguyên lý, quy luật, đặc điểm, ý nghĩa phương pháp luận, ví dụ).
${avoidList ? `\nKHÔNG ĐƯỢC TẠO LẠI HOẶC DIỄN ĐẠT TRÙNG CÁC CÂU HỎI SAU:\n${avoidList}\n` : ''}
YÊU CẦU ĐỊNH DẠNG BẮT BUỘC (tuyệt đối không thêm lời mở đầu, không lời kết, không dùng dấu ** in đậm):
Câu 1: [Nội dung câu hỏi]
A. [Phương án A]
*B. [Phương án B - đặt đúng 1 dấu * ngay trước chữ cái của đáp án đúng]
C. [Phương án C]
D. [Phương án D]
Giải thích: [Giải thích ngắn gọn dựa trên tài liệu]

NỘI DUNG TÀI LIỆU (Đợt ${roundNum}):
${distributedText}`
                });
            } else {
                // CHẾ ĐỘ KHÔNG KEY (CƠ BẢN MIỄN PHÍ)
                statusNode.querySelector('.flex-1').innerHTML = `
                    <p><i class="fa-solid fa-gears fa-spin mr-1.5 text-violet-600"></i>[Chế độ Cơ bản] Đang phân tích cấu trúc câu và trích xuất ${numQuestions} câu hỏi từ <strong>${esc(file.name)}</strong>...</p>
                `;
                generatedList = generateQuestionsOfflineFromText(rawText, numQuestions);
            }

            if (generatedList.length === 0) {
                throw new Error('Không tạo được câu hỏi hợp lệ từ tài liệu này (tài liệu quá ngắn hoặc thiếu câu định nghĩa rõ ràng).');
            }

            const examText = formatQuestionsToStandardText(generatedList);
            const baseName = file.name.replace(/\.[^/.]+$/, '');
            state.lastGeneratedExam = examText;
            state.lastGeneratedFileName = `De_${baseName}_${generatedList.length}cau.txt`;

            statusNode.remove();
            const modeTag = apiKey ? 'AI Pro ✨' : 'Cơ bản (Không Key)';
            const shortNote = generatedList.length < numQuestions
                ? ` [${modeTag} — thu được ${generatedList.length}/${numQuestions} câu không trùng từ tài liệu]`
                : ` [${modeTag} — đủ ${generatedList.length} câu, không trùng lặp]`;
            renderGeneratedExamBox(examText, `Đã tạo xong đề từ "${file.name}"${shortNote}`);
        } catch (err) {
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="text-rose-600 font-semibold"><i class="fa-solid fa-circle-exclamation mr-1"></i>Lỗi xử lý file: ${esc(err.message)}</p>
            `;
        }
    }

    async function handleAIGenerateExamFromText(rawCommand) {
        const countMatch = rawCommand.match(/(\d+)\s*câu/i);
        const count = countMatch ? Math.max(parseInt(countMatch[1], 10), 1) : 10;
        const topic = rawCommand
            .replace(/^(?:tạo|soạn|viết|làm)\s*(?:đề|bộ\s*đề|câu\s*hỏi)?\s*(?:\d+\s*câu)?\s*(?:về|chủ\s*đề|môn)?\s*/i, '')
            .trim() || 'Kiến thức tổng hợp';

        const apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();

        // Nếu không có Key: tự động gom các câu hỏi liên quan trong kho đề nội bộ theo chủ đề đó
        if (!apiKey) {
            const matches = searchQuestionsInBank(topic);
            if (matches.length === 0) {
                addBotHtml(`
                    <p>Ở <strong>chế độ Cơ bản (không Key)</strong>, mình chỉ tạo đề theo từ khóa từ những câu đã có trong kho đề (hiện chưa có câu nào về <strong>"${esc(topic)}"</strong>).</p>
                    <p class="text-[12px] text-slate-500">Bạn có thể dùng nút <strong>Tạo đề từ Word/PDF</strong> (không cần Key) hoặc gắn Gemini Key để AI tự sáng tác đề mới theo chủ đề bất kỳ nhé!</p>
                `);
                return;
            }
            const picked = matches.slice(0, count).map(m => ({
                question: m.q.question,
                options: m.q.options,
                correctIndex: m.q.correctIndex,
                explanation: m.q.explanation || 'Trích từ ngân hàng đề QuizMaster.'
            }));
            const examText = formatQuestionsToStandardText(picked);
            state.lastGeneratedExam = examText;
            state.lastGeneratedFileName = `De_${normalizeText(topic).replace(/\s+/g, '_')}_${picked.length}cau.txt`;
            renderGeneratedExamBox(examText, `[Cơ bản] Đề tổng hợp từ kho: ${topic} (${picked.length} câu)`);
            return;
        }

        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-violet-600"></i>[AI Pro] Đang soạn <strong>${count} câu hỏi</strong> không trùng lặp về chủ đề <strong>"${esc(topic)}"</strong>...</p>`);

        try {
            const generatedList = await generateNonDuplicateQuestions({
                apiKey,
                desiredCount: count,
                onProgress: (done, total, roundNum) => {
                    statusNode.querySelector('.flex-1').innerHTML = `
                        <p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-violet-600"></i>[AI Pro] Đợt ${roundNum}: Đã soạn <strong>${done}/${total}</strong> câu về <strong>"${esc(topic)}"</strong>...</p>
                    `;
                },
                sourcePromptBuilder: (askCount, _roundNum, avoidList) => `Hãy soạn ĐÚNG ${askCount} câu hỏi trắc nghiệm khách quan không trùng lặp về chủ đề: "${topic}".
${avoidList ? `Không lặp lại các câu sau:\n${avoidList}\n` : ''}
Yêu cầu định dạng BẮT BUỘC (không lời dẫn đầu/cuối, không dấu **):
Câu 1: [Nội dung câu hỏi]
A. [Phương án A]
*B. [Phương án B - chỉ đặt đúng 1 dấu * ngay trước chữ cái đáp án đúng]
C. [Phương án C]
D. [Phương án D]
Giải thích: [Giải thích ngắn gọn 1 câu]`
            });

            if (generatedList.length === 0) throw new Error('AI không trả về nội dung đề.');

            const examText = formatQuestionsToStandardText(generatedList);
            state.lastGeneratedExam = examText;
            state.lastGeneratedFileName = `De_${normalizeText(topic).replace(/\s+/g, '_')}_${generatedList.length}cau.txt`;
            statusNode.remove();
            renderGeneratedExamBox(examText, `[AI Pro ✨] Đề AI soạn: ${topic} (${generatedList.length} câu)`);
        } catch (err) {
            statusNode.querySelector('.flex-1').innerHTML = `<p class="text-rose-600 font-semibold">Lỗi: ${esc(err.message)}</p>`;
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
            addBotHtml(`<p>Bạn hãy nhập từ khóa dài hơn một chút nhé (ví dụ: <code>tìm Điện Biên Phủ</code> hoặc <code>tìm đạo hàm</code>).</p>`);
            return;
        }

        const matches = searchQuestionsInBank(cleaned);

        if (matches.length === 0) {
            addBotHtml(`
                <p>Không tìm thấy câu hỏi nào khớp với từ khóa <strong>"${esc(cleaned)}"</strong>.</p>
                <p class="text-[11px] text-slate-400">Mẹo: Bấm <strong>Tạo đề từ Word/PDF</strong> để rút trích câu hỏi từ tài liệu của bạn!</p>
            `);
            return;
        }

        renderSearchMatches(cleaned, matches);
    }

    /* ==================== PHÂN TÍCH ĐIỂM YẾU ==================== */
    function handleAnalyzeWeakness() {
        const list = Array.isArray(app.history) ? app.history : [];
        if (list.length === 0) {
            addBotHtml(`
                <p>Bạn chưa có lượt làm bài trắc nghiệm nào trong lịch sử.</p>
                <p class="text-[12px] text-slate-500 dark:text-slate-400">Hãy hoàn thành ít nhất 1 bài thi, mình sẽ thống kê điểm trung bình và chỉ ra môn cần cải thiện!</p>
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
            avg: Number((item.sumScore / item.count).toFixed(2))
        })).sort((a, b) => a.avg - b.avg);

        const weakest = subStats[0];
        const strongest = subStats[subStats.length - 1];

        const rowsHtml = subStats.map(s => `
            <div class="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0 text-[12px]">
                <span class="font-semibold text-slate-800 dark:text-slate-200">${esc(s.name)} <span class="text-slate-400 font-normal">(${s.count} lượt)</span></span>
                <span class="font-extrabold ${s.avg >= 6.5 ? 'text-emerald-600' : (s.avg >= 5 ? 'text-amber-600' : 'text-rose-600')}">TB: ${s.avg} đ</span>
            </div>
        `).join('');

        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-slate-900 dark:text-white"><i class="fa-solid fa-chart-pie text-primary-600 mr-1.5"></i>Báo cáo kết quả học tập:</p>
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
                <div class="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[12px]">
                    <p><strong>Cần ưu tiên ôn tập:</strong> Môn <strong>${esc(weakest.name)}</strong> (TB ${weakest.avg} đ).</p>
                    ${subStats.length > 1 ? `<p class="mt-0.5 text-slate-600 dark:text-slate-300">Thế mạnh: <strong>${esc(strongest.name)}</strong> (TB ${strongest.avg} đ).</p>` : ''}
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
            addBotHtml(`<p>Không tìm thấy câu hỏi phù hợp${subjectFilterRaw ? ` cho môn <strong>"${esc(subjectFilterRaw)}"</strong>` : ''}. Hãy thử lại với tên môn khác nhé!</p>`);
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

    /* ==================== ADMIN RÀ SOÁT FILE & CHẤM CHÉO ĐÁP ÁN ==================== */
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

    function tryVerifySimpleMath(questionText, correctOptionText) {
        const exprMatch = questionText.match(/(\d+(?:\.\d+)?(?:\s*[\+\-\*\/x×÷]\s*\d+(?:\.\d+)?)+)/);
        if (!exprMatch) return null;
        try {
            const cleanExpr = exprMatch[1].replace(/[x×]/gi, '*').replace(/÷/g, '/');
            if (!/^[0-9+\-*/.\s]+$/.test(cleanExpr)) return null;
            const val = Function(`"use strict"; return (${cleanExpr})`)();
            if (typeof val !== 'number' || !isFinite(val)) return null;

            const numInOpt = String(correctOptionText || '').match(/-?\d+(?:\.\d+)?/);
            if (!numInOpt) return null;
            const optVal = parseFloat(numInOpt[0]);
            if (Math.abs(val - optVal) > 0.001) {
                return `Biểu thức "${exprMatch[1]}" tính ra = ${val}, nhưng đáp án đang chọn là "${correctOptionText}".`;
            }
        } catch (_) { /* ignore */ }
        return null;
    }

    function runOfflineFileAudit(questions, sourceLabel) {
        const letters = ['A', 'B', 'C', 'D'];
        const existingMap = new Map();
        app.subjects.forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            sub.questions.forEach(q => {
                const key = normalizeText(q.question);
                if (key.length >= 10) {
                    existingMap.set(key, {
                        subjectName: sub.name,
                        correctText: normalizeText(q.options?.[q.correctIndex] || ''),
                        rawCorrect: q.options?.[q.correctIndex] || ''
                    });
                }
            });
        });

        const issues = [];
        const seenInFile = new Set();

        questions.forEach((q, i) => {
            const qNum = i + 1;
            const qIssues = [];
            const validOpts = (q.options || []).filter(o => typeof o === 'string' && o.trim().length > 0);

            if (validOpts.length < 4) qIssues.push(`Thiếu phương án (mới có ${validOpts.length}/4 đáp án A-D).`);
            if (q.correctIndex < 0 || q.correctIndex > 3 || !q.options[q.correctIndex]) qIssues.push(`Chưa đánh dấu (*) đáp án đúng hợp lệ.`);
            if (q.multiStars > 0) qIssues.push(`Có nhiều hơn 1 đáp án được gắn dấu (*).`);

            const normOpts = validOpts.map(o => normalizeText(o));
            if (new Set(normOpts).size < normOpts.length) qIssues.push(`Có 2 phương án A/B/C/D bị trùng nội dung.`);

            const normQ = normalizeText(q.question);
            if (normQ.length >= 10) {
                if (seenInFile.has(normQ)) qIssues.push(`Câu hỏi bị lặp lại trong cùng file.`);
                seenInFile.add(normQ);

                if (existingMap.has(normQ) && q.options[q.correctIndex]) {
                    const prev = existingMap.get(normQ);
                    const currAnsNorm = normalizeText(q.options[q.correctIndex]);
                    if (prev.correctText && currAnsNorm && prev.correctText !== currAnsNorm) {
                        qIssues.push(`Mâu thuẫn đáp án với kho đề (${prev.subjectName}): kho cũ chọn "${prev.rawCorrect}", file mới chọn "${q.options[q.correctIndex]}".`);
                    }
                }
            }

            if (q.explanation && q.correctIndex >= 0) {
                const expAns = q.explanation.match(/(?:đáp\s*án|chọn)\s*([A-D])\b/i);
                if (expAns) {
                    const expLetter = expAns[1].toUpperCase();
                    const chosenLetter = letters[q.correctIndex];
                    if (expLetter !== chosenLetter) {
                        qIssues.push(`Lời giải thích ghi đáp án ${expLetter}, nhưng dấu (*) lại chọn ${chosenLetter}.`);
                    }
                }
            }

            if (q.correctIndex >= 0) {
                const mathWarn = tryVerifySimpleMath(q.question, q.options[q.correctIndex]);
                if (mathWarn) qIssues.push(mathWarn);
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
        renderAuditReport(questions, issues, sourceLabel);
    }

    function renderAuditReport(questions, issues, sourceLabel) {
        const isPro = hasApiKey();
        const passedCount = questions.length - issues.length;

        const issueCards = issues.slice(0, 8).map(item => `
            <div class="p-2.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 space-y-1">
                <div class="flex items-center justify-between">
                    <span class="text-[10px] font-extrabold uppercase text-rose-700 dark:text-rose-300">Câu #${item.index}</span>
                    <span class="text-[10px] text-slate-500">Đang chọn: <strong>${esc(item.chosen)}</strong></span>
                </div>
                <p class="font-semibold text-slate-900 dark:text-white text-[12px]">${esc(item.question)}</p>
                <ul class="list-disc pl-4 text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                    ${item.reasons.map(r => `<li>${esc(r)}</li>`).join('')}
                </ul>
            </div>
        `).join('');

        addBotHtml(`
            <div class="space-y-2.5">
                <p class="font-bold text-slate-900 dark:text-white">
                    <i class="fa-solid fa-file-circle-check text-amber-500 mr-1.5"></i>Kết quả rà soát: ${esc(sourceLabel)}
                </p>
                <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="font-extrabold text-sm text-indigo-600">${questions.length}</div>
                        <div class="text-slate-500">Tổng câu đọc được</div>
                    </div>
                    <div class="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                        <div class="font-extrabold text-sm text-emerald-600">${passedCount}</div>
                        <div class="text-slate-500">Hợp lệ cấu trúc</div>
                    </div>
                    <div class="p-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30">
                        <div class="font-extrabold text-sm text-rose-600">${issues.length}</div>
                        <div class="text-slate-500">Cần kiểm tra lại</div>
                    </div>
                </div>

                ${issues.length === 0
                    ? `<div class="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[12px]">
                        <i class="fa-solid fa-circle-check mr-1"></i>Tất cả <strong>${questions.length}</strong> câu đều chuẩn định dạng A-D, không trùng lặp và không mâu thuẫn với kho đề cũ!
                       </div>`
                    : `<div class="space-y-2">${issueCards}${issues.length > 8 ? `<p class="text-[11px] text-slate-400">...và còn ${issues.length - 8} câu cảnh báo khác.</p>` : ''}</div>`
                }

                <div class="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 space-y-2 text-[11.5px]">
                    <p class="font-bold text-indigo-900 dark:text-indigo-200">
                        <i class="fa-solid fa-brain mr-1"></i>Chấm đúng/sai kiến thức từng đáp án:
                    </p>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" data-ai-cmd="copy-verify-prompt" class="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition-colors">
                            <i class="fa-regular fa-copy mr-1"></i>Copy đề + Prompt chấm chéo
                        </button>
                        <button type="button" data-ai-cmd="run-gemini-verify" class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors">
                            <i class="fa-solid fa-wand-magic-sparkles mr-1"></i>${isPro ? 'Chấm tự động bằng AI Pro' : 'Gắn Key để chấm tự động'}
                        </button>
                    </div>
                </div>
            </div>
        `);
    }

    async function handleDeepKnowledgeVerify() {
        if (!state.lastAuditReport || state.lastAuditReport.questions.length === 0) {
            addBotHtml(`<p>Chưa có dữ liệu file nào để chấm. Bạn hãy gửi file đề vào trước nhé!</p>`);
            return;
        }

        let apiKey = (localStorage.getItem(STORAGE_KEY_API) || '').trim();
        if (!apiKey) {
            const entered = window.prompt('Nhập Google Gemini API Key miễn phí (aistudio.google.com/apikey) để bật chế độ AI Pro chấm đúng/sai kiến thức:');
            if (!entered || !entered.trim()) return;
            apiKey = entered.trim();
            localStorage.setItem(STORAGE_KEY_API, apiKey);
            updateTierBadge();
        }

        const letters = ['A', 'B', 'C', 'D'];
        const sample = state.lastAuditReport.questions.slice(0, 35);
        const formattedList = sample.map((q, idx) => {
            const opts = (q.options || []).map((o, i) => `${i === q.correctIndex ? '*' : ''}${letters[i]}. ${o}`).join(' | ');
            return `Câu ${idx + 1}: ${q.question}\n   ${opts}`;
        }).join('\n');

        const statusNode = addBotHtml(`<p><i class="fa-solid fa-spinner fa-spin mr-1.5 text-primary-600"></i>[AI Pro] Đang rà soát kiến thức chuyên sâu cho <strong>${sample.length}</strong> câu hỏi...</p>`);

        try {
            const prompt = `Bạn là chuyên gia thẩm định đề thi trắc nghiệm. Hãy kiểm tra tính chính xác về mặt kiến thức của đáp án có dấu (*) trong danh sách câu hỏi dưới đây.\nChỉ liệt kê những câu có đáp án (*) BỊ SAI kiến thức hoặc gây tranh cãi, kèm giải thích ngắn gọn đáp án nào mới đúng. Nếu tất cả đều đúng, chỉ cần xác nhận "Tất cả đáp án đều chính xác".\n\n${formattedList}`;

            const replyText = await callGeminiWithFallback(apiKey, prompt);
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="font-bold text-indigo-700 dark:text-indigo-300"><i class="fa-solid fa-wand-magic-sparkles mr-1"></i>Kết quả thẩm định kiến thức AI Pro:</p>
                <div class="whitespace-pre-line text-[12px] leading-relaxed">${esc(replyText || 'Không nhận được phản hồi.')}</div>
            `;
            scrollToBottom();
        } catch (err) {
            statusNode.querySelector('.flex-1').innerHTML = `
                <p class="text-rose-600 font-semibold"><i class="fa-solid fa-circle-exclamation mr-1"></i>Không thể gọi API: ${esc(err.message)}</p>
            `;
        }
    }

    function handleCopyVerifyPrompt() {
        if (!state.lastAuditReport) return;
        const letters = ['A', 'B', 'C', 'D'];
        const textLines = state.lastAuditReport.questions.map((q, idx) => {
            const opts = (q.options || []).map((o, i) => `${i === q.correctIndex ? '*' : ''}${letters[i]}. ${o}`).join('\n');
            return `Câu ${idx + 1}: ${q.question}\n${opts}`;
        }).join('\n\n');

        const fullPrompt = `Hãy đóng vai giáo viên thẩm định đề thi. Dưới đây là bộ câu hỏi trắc nghiệm có đánh dấu (*) ở đáp án được chọn là đúng. Hãy rà soát từng câu, chỉ ra câu nào chọn SAI đáp án (*) và giải thích ngắn gọn đáp án đúng:\n\n${textLines}`;

        navigator.clipboard.writeText(fullPrompt).then(() => {
            addBotHtml(`<p class="text-emerald-700 dark:text-emerald-300 font-semibold"><i class="fa-solid fa-check mr-1"></i>Đã copy toàn bộ <strong>${state.lastAuditReport.questions.length}</strong> câu hỏi kèm lệnh thẩm định vào bộ nhớ tạm!</p>`);
        }).catch(() => {
            addBotHtml(`<p class="text-rose-600">Trình duyệt chặn quyền copy tự động.</p>`);
        });
    }

    function promptAdminFileUpload() {
        if (!app.isAdmin()) {
            addBotHtml(`<p>Tính năng rà soát file đề chỉ dành cho Quản trị viên (<strong>tuhihaki</strong>).</p>`);
            return;
        }
        addBotHtml(`
            <div class="space-y-2 text-[12px]">
                <p class="font-bold text-amber-700 dark:text-amber-300"><i class="fa-solid fa-file-shield mr-1"></i>Rà soát &amp; Chấm chéo File đề trước khi nhập:</p>
                <p>Hỗ trợ file <code>.txt</code>, <code>.json</code>, <code>.html</code> (định dạng A, B, C, D có dấu <code>*</code> ở đáp án đúng) hoặc dán trực tiếp danh sách câu hỏi vào ô chat.</p>
                <button type="button" id="qm-trigger-file-pick" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold inline-flex items-center gap-1.5 transition-colors">
                    <i class="fa-solid fa-upload"></i> Chọn file đề từ máy tính
                </button>
            </div>
        `);
    }

    function handleAdminAudit() {
        if (!app.isAdmin()) {
            addBotHtml(`<p>Chức năng này chỉ dành cho Quản trị viên (<strong>tuhihaki</strong>).</p>`);
            return;
        }

        const standardSubs = app.subjects.filter(s => s.type !== 'html-app');
        const htmlSubs = app.subjects.filter(s => s.type === 'html-app');
        let totalQ = 0;
        let brokenCount = 0;
        const emptySubs = [];

        const detailLines = standardSubs.map(sub => {
            const qs = Array.isArray(sub.questions) ? sub.questions : [];
            totalQ += qs.length;
            if (qs.length === 0) emptySubs.push(sub.name);

            qs.forEach(q => {
                if (!q.question || !Array.isArray(q.options) || q.options.length < 4 || q.correctIndex < 0 || q.correctIndex > 3) {
                    brokenCount++;
                }
            });

            return `<li class="flex justify-between"><span>• ${esc(sub.name)}</span><strong>${qs.length} câu</strong></li>`;
        }).join('');

        addBotHtml(`
            <div class="space-y-2">
                <p class="font-bold text-rose-600 dark:text-rose-400"><i class="fa-solid fa-shield-halved mr-1.5"></i>Báo cáo Quản trị Kho đề:</p>
                <div class="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="font-extrabold text-sm text-primary-600">${standardSubs.length}</div>
                        <div class="text-slate-500">Môn chuẩn</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="font-extrabold text-sm text-emerald-600">${htmlSubs.length}</div>
                        <div class="text-slate-500">Web HTML</div>
                    </div>
                    <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                        <div class="font-extrabold text-sm text-indigo-600">${totalQ}</div>
                        <div class="text-slate-500">Tổng câu</div>
                    </div>
                </div>
                <ul class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1 text-[12px]">
                    ${detailLines || '<li>Chưa có môn chuẩn nào.</li>'}
                </ul>
                <div class="text-[12px] p-2.5 rounded-xl ${brokenCount > 0 || emptySubs.length > 0 ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300' : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'}">
                    ${brokenCount === 0
                        ? '<p><i class="fa-solid fa-circle-check mr-1"></i>Tất cả câu hỏi đều đầy đủ 4 đáp án &amp; khóa đúng.</p>'
                        : `<p><i class="fa-solid fa-triangle-exclamation mr-1"></i>Phát hiện <strong>${brokenCount}</strong> câu hỏi bị lỗi cấu trúc!</p>`}
                    ${emptySubs.length > 0 ? `<p class="mt-1">Môn chưa có câu hỏi: <strong>${esc(emptySubs.join(', '))}</strong>.</p>` : ''}
                </div>
            </div>
        `);
    }

    function handleHelp() {
        addBotHtml(`
            <div class="space-y-1.5 text-[12px]">
                <p class="font-bold text-slate-900 dark:text-white">So sánh 2 chế độ hoạt động:</p>
                <p>• <strong>Chế độ Cơ bản (Không cần Key):</strong> Trò chuyện cơ bản, tạo đề tự động từ file Word/PDF bằng trích xuất cấu trúc, tra cứu kho đề, đố vui &amp; phân tích điểm.</p>
                <p>• <strong>Chế độ AI Pro (Gắn Gemini Key Free ở nút <i class="fa-solid fa-key"></i>):</strong> Trò chuyện thông minh nhớ ngữ cảnh, giải thích chi tiết từng câu hỏi và biên soạn đề từ Word/PDF đa dạng, sắc bén hơn.</p>
            </div>
        `);
    }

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

        if (norm.startsWith('tao de') || norm.startsWith('soan de') || norm.startsWith('lam de')) {
            handleAIGenerateExamFromText(text);
        } else if (norm.startsWith('do vui') || norm.startsWith('do toi') || norm === 'quiz') {
            const subFilter = text.replace(/^(?:đố\s*vui|đố\s*tôi|quiz)\s*(?:môn)?\s*/i, '').trim();
            handleMiniQuiz(subFilter);
        } else if (norm === 'analyze' || norm.includes('phan tich') || norm.includes('diem yeu')) {
            handleAnalyzeWeakness();
        } else if (norm === 'admin-file-check' || norm.includes('ra soat file') || norm.includes('kiem tra file')) {
            promptAdminFileUpload();
        } else if (norm === 'admin-audit' || norm.includes('kiem tra kho') || norm.includes('thong ke de')) {
            handleAdminAudit();
        } else if (norm === 'help' || norm === 'huong dan') {
            handleHelp();
        } else if (/^(?:tim(?:\s*kiem)?|tra(?:\s*cuu)?)\s+/.test(norm)) {
            handleSearchQuestions(text);
        } else {
            handleConversationalChat(text);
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
            if (parsedQuestions.length === 0) {
                addBotHtml(`<p class="text-rose-600">Không nhận diện được câu hỏi trắc nghiệm nào trong file <strong>${esc(file.name)}</strong>.</p>`);
            } else {
                runOfflineFileAudit(parsedQuestions, file.name);
            }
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

        const cmdBtn = e.target.closest('[data-ai-cmd]');
        if (cmdBtn) {
            const cmd = cmdBtn.getAttribute('data-ai-cmd');
            if (cmd === 'doc-to-exam') { promptDocToExam(); }
            else if (cmd === 'config-gemini-key') {
                const current = localStorage.getItem(STORAGE_KEY_API) || '';
                const entered = window.prompt('Nhập Google Gemini API Key miễn phí (aistudio.google.com/apikey) để bật AI Pro (để trống để quay về chế độ Cơ bản):', current);
                if (entered === null) return;
                if (entered.trim()) {
                    localStorage.setItem(STORAGE_KEY_API, entered.trim());
                    updateTierBadge();
                    addBotHtml(`<p class="text-amber-600 dark:text-amber-400 font-semibold"><i class="fa-solid fa-sparkles mr-1"></i>Đã kích hoạt <strong>Chế độ AI Pro ✨</strong>! Giờ bạn có thể trò chuyện thông minh & tạo đề chuyên sâu rồi.</p>`);
                } else {
                    localStorage.removeItem(STORAGE_KEY_API);
                    updateTierBadge();
                    addBotHtml(`<p class="text-emerald-600 dark:text-emerald-400 font-semibold"><i class="fa-solid fa-check mr-1"></i>Đã xóa Key và chuyển về <strong>Chế độ Cơ bản miễn phí</strong>.</p>`);
                }
            } else if (cmd === 'copy-gen-exam' && state.lastGeneratedExam) {
                navigator.clipboard.writeText(state.lastGeneratedExam).then(() => {
                    addBotHtml(`<p class="text-emerald-600 font-semibold"><i class="fa-solid fa-check mr-1"></i>Đã copy toàn bộ đề! Bạn hãy mở mục <strong>Nạp câu hỏi</strong> và dán (Ctrl+V) vào nhé.</p>`);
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
            else if (cmd === 'analyze') { addUserText('Phân tích điểm yếu của tôi'); handleAnalyzeWeakness(); }
            else if (cmd === 'admin-file-check') { promptAdminFileUpload(); }
            else if (cmd === 'admin-audit') { addUserText('Kiểm tra thống kê kho đề'); handleAdminAudit(); }
            else if (cmd === 'help') { addUserText('Hướng dẫn sử dụng'); handleHelp(); }
            else if (cmd === 'copy-verify-prompt') { handleCopyVerifyPrompt(); }
            else if (cmd === 'run-gemini-verify') { handleDeepKnowledgeVerify(); }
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
