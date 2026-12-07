/**
 * MODULE TRỢ LÝ AI NỘI BỘ - QUIZMASTER VN (100% FREE, KHÔNG CẦN API KEY)
 * 4 chức năng chính:
 * 1. Tra cứu câu hỏi siêu tốc trong ngân hàng đề
 * 2. Phân tích điểm yếu từ lịch sử làm bài
 * 3. Đố vui phản xạ (Mini-quiz trực tiếp trong khung chat)
 * 4. Trợ giúp kiểm tra & thống kê ngân hàng đề cho Admin (tuhihaki)
 */

export function initAIAssistant(app) {
    const state = {
        isOpen: false,
        isHiddenForExam: false,
        messages: [],
        activeQuiz: null,
        quizCounter: 0
    };

    // Tạo giao diện Widget nổi ở góc dưới bên phải
    const root = document.createElement('div');
    root.id = 'qm-ai-assistant-root';
    root.className = 'hidden';
    root.innerHTML = `
        <!-- Nút mở khung chat nổi -->
        <button type="button" id="qm-ai-fab" title="Mở Trợ lý AI QuizMaster"
            class="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-600 via-indigo-600 to-violet-600 hover:from-primary-700 hover:to-violet-700 text-white shadow-xl shadow-primary-600/30 flex items-center justify-center transition-all hover:scale-105 active:scale-95">
            <i class="fa-solid fa-robot text-xl"></i>
            <span class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white dark:border-slate-900"></span>
        </button>

        <!-- Khung chat Trợ lý AI -->
        <div id="qm-ai-panel"
            class="fixed bottom-22 right-4 sm:right-5 z-40 hidden flex-col w-[calc(100vw-2rem)] sm:w-[390px] max-h-[78vh] h-[540px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden fade-in"
            style="bottom: 5.25rem;">
            <!-- Header -->
            <div class="px-4 py-3.5 bg-gradient-to-r from-primary-600 via-indigo-600 to-violet-600 text-white flex items-center justify-between shrink-0">
                <div class="flex items-center gap-2.5">
                    <div class="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center">
                        <i class="fa-solid fa-robot text-base"></i>
                    </div>
                    <div>
                        <div class="font-bold text-sm leading-tight flex items-center gap-1.5">
                            <span>Trợ lý AI QuizMaster</span>
                            <span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-400/25 text-emerald-100 uppercase">Free</span>
                        </div>
                        <p class="text-[11px] text-indigo-100">Tra cứu • Phân tích điểm • Đố vui ôn tập</p>
                    </div>
                </div>
                <div class="flex items-center gap-1">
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

            <!-- Thanh nút bấm nhanh (Quick Actions) -->
            <div id="qm-ai-quick-bar" class="px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-1.5 overflow-x-auto shrink-0">
                <button type="button" data-ai-cmd="quiz" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/70 text-primary-700 dark:text-primary-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-bolt text-amber-500"></i> Đố tôi 1 câu
                </button>
                <button type="button" data-ai-cmd="analyze" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-chart-line"></i> Phân tích điểm yếu
                </button>
                <button type="button" id="qm-ai-admin-quick" data-ai-cmd="admin-audit" class="hidden shrink-0 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-solid fa-shield-halved"></i> Kiểm tra kho đề
                </button>
                <button type="button" data-ai-cmd="help" class="shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-[11px] flex items-center gap-1 transition-colors">
                    <i class="fa-regular fa-circle-question"></i> Hướng dẫn
                </button>
            </div>

            <!-- Ô nhập câu hỏi / từ khóa -->
            <form id="qm-ai-form" class="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 shrink-0">
                <input type="text" id="qm-ai-input" autocomplete="off" placeholder="Gõ từ khóa cần tìm hoặc hỏi trợ lý..."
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

    function esc(str) {
        return app.escapeHtml(str);
    }

    function normalizeText(str) {
        return String(str || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .trim();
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
            <div class="flex-1 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl rounded-tl-sm p-3 text-slate-700 dark:text-slate-200 shadow-xs leading-relaxed space-y-2">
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
            <div class="max-w-[82%] bg-primary-600 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 shadow-xs leading-relaxed">
                ${esc(text)}
            </div>
        `;
        messagesBox.appendChild(wrapper);
        scrollToBottom();
    }

    function renderWelcome() {
        messagesBox.innerHTML = '';
        const user = app.currentUser;
        const name = user ? (user.fullName || user.username) : 'bạn';
        const isAdmin = app.isAdmin();

        addBotHtml(`
            <p>Chào <strong>${esc(name)}</strong>! Mình là <strong>Trợ lý AI nội bộ</strong> của QuizMaster VN.</p>
            <p class="text-slate-500 dark:text-slate-400 text-[12px]">Bạn có thể bấm các nút nhanh bên dưới hoặc gõ trực tiếp:</p>
            <ul class="list-disc pl-4 space-y-1 text-[12px] text-slate-600 dark:text-slate-300">
                <li><strong>Tìm câu hỏi:</strong> Gõ <code>tìm đạo hàm</code> hoặc từ khóa bất kỳ.</li>
                <li><strong>Đố vui phản xạ:</strong> Bấm <em>Đố tôi 1 câu</em> để ôn tập ngay tại đây.</li>
                <li><strong>Phân tích điểm yếu:</strong> Xem môn nào bạn cần luyện thêm.</li>
                ${isAdmin ? '<li><strong>Kiểm tra kho đề (Admin):</strong> Thống kê &amp; rà soát lỗi câu hỏi.</li>' : ''}
            </ul>
        `);
    }

    /* ==================== TÍNH NĂNG 1: TRA CỨU CÂU HỎI SIÊU TỐC ==================== */
    function handleSearchQuestions(rawQuery) {
        const cleaned = rawQuery
            .replace(/^(?:tìm(?:\s*kiếm)?|tra(?:\s*cứu)?|câu\s*hỏi\s*về|search)\s+/i, '')
            .trim();

        if (!cleaned || cleaned.length < 2) {
            addBotHtml(`<p>Bạn hãy nhập từ khóa dài hơn một chút nhé (ví dụ: <code>tìm Điện Biên Phủ</code> hoặc <code>tìm đạo hàm</code>).</p>`);
            return;
        }

        const normKey = normalizeText(cleaned);
        const matches = [];
        const letters = ['A', 'B', 'C', 'D'];

        app.subjects.forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            sub.questions.forEach(q => {
                const hay = normalizeText(`${q.question} ${(q.options || []).join(' ')} ${q.explanation || ''}`);
                if (hay.includes(normKey)) {
                    matches.push({ subjectName: sub.name, q });
                }
            });
        });

        if (matches.length === 0) {
            addBotHtml(`
                <p>Không tìm thấy câu hỏi nào khớp với từ khóa <strong>"${esc(cleaned)}"</strong> trong ngân hàng đề hiện tại.</p>
                <p class="text-[11px] text-slate-400">Mẹo: Thử tìm với một từ ngắn gọn hơn (VD: tên sự kiện, công thức, từ khóa chính).</p>
            `);
            return;
        }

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
            <p>Tìm thấy <strong>${matches.length}</strong> câu hỏi khớp với <strong>"${esc(cleaned)}"</strong>${matches.length > 4 ? ' (hiển thị 4 kết quả đầu)' : ''}:</p>
            <div class="space-y-2">${cards}</div>
        `);
    }

    /* ==================== TÍNH NĂNG 2: PHÂN TÍCH ĐIỂM YẾU TỪ LỊCH SỬ ==================== */
    function handleAnalyzeWeakness() {
        const list = Array.isArray(app.history) ? app.history : [];
        if (list.length === 0) {
            addBotHtml(`
                <p>Bạn chưa có lượt làm bài trắc nghiệm nào trong lịch sử.</p>
                <p class="text-[12px] text-slate-500 dark:text-slate-400">Hãy chọn một môn học ở màn hình chính và hoàn thành ít nhất 1 bài thi, mình sẽ thống kê điểm trung bình và chỉ ra môn cần cải thiện cho bạn!</p>
            `);
            return;
        }

        const totalAttempts = list.length;
        const avgAll = (list.reduce((s, h) => s + Number(h.score || 0), 0) / totalAttempts).toFixed(2);

        const bySubject = {};
        list.forEach(h => {
            const key = h.subjectName || 'Khác';
            if (!bySubject[key]) {
                bySubject[key] = { name: key, count: 0, sumScore: 0, best: 0, worst: 10 };
            }
            const sc = Number(h.score || 0);
            bySubject[key].count++;
            bySubject[key].sumScore += sc;
            if (sc > bySubject[key].best) bySubject[key].best = sc;
            if (sc < bySubject[key].worst) bySubject[key].worst = sc;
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
                <p class="font-bold text-slate-900 dark:text-white"><i class="fa-solid fa-chart-pie text-primary-600 mr-1.5"></i>Báo cáo kết quả học tập của bạn:</p>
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
                <div class="p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/60">
                    ${rowsHtml}
                </div>
                <div class="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[12px]">
                    <p><strong>Cần ưu tiên ôn tập:</strong> Môn <strong>${esc(weakest.name)}</strong> (TB ${weakest.avg} đ).</p>
                    ${subStats.length > 1 ? `<p class="mt-0.5 text-slate-600 dark:text-slate-300">Thế mạnh hiện tại: <strong>${esc(strongest.name)}</strong> (TB ${strongest.avg} đ).</p>` : ''}
                </div>
            </div>
        `);
    }

    /* ==================== TÍNH NĂNG 3: ĐỐ VUI PHẢN XẠ TRONG KHUNG CHAT ==================== */
    function handleMiniQuiz() {
        const pool = [];
        app.subjects.forEach(sub => {
            if (sub.type === 'html-app' || !Array.isArray(sub.questions)) return;
            sub.questions.forEach(q => {
                if (q && q.question && Array.isArray(q.options) && q.options.length >= 2) {
                    pool.push({ subjectName: sub.name, q });
                }
            });
        });

        if (pool.length === 0) {
            addBotHtml(`<p>Ngân hàng đề hiện chưa có câu hỏi chuẩn nào để đố vui. Hãy nạp thêm câu hỏi trước nhé!</p>`);
            return;
        }

        const picked = pool[Math.floor(Math.random() * pool.length)];
        state.quizCounter++;
        const quizId = `mq-${state.quizCounter}`;
        state.activeQuiz = {
            quizId,
            subjectName: picked.subjectName,
            question: picked.q,
            answered: false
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
                <div class="flex items-center justify-between">
                    <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        <i class="fa-solid fa-bolt mr-1"></i>Đố nhanh • ${esc(picked.subjectName)}
                    </span>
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
                    <p class="font-bold">${isCorrect ? 'Chính xác! Tuyệt vời!' : `Chưa đúng rồi! Đáp án đúng là ${letters[correctIdx]}.`}</p>
                    ${aq.question.explanation ? `<p class="mt-1 text-[11px] opacity-90">${esc(aq.question.explanation)}</p>` : ''}
                </div>
                <button type="button" data-ai-cmd="quiz" class="mt-2 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                    <i class="fa-solid fa-forward"></i> Câu tiếp theo
                </button>
            `;
        }
        scrollToBottom();
    }

    /* ==================== TÍNH NĂNG 4: TRỢ GIÚP THỐNG KÊ CHO ADMIN (TUHIHAKI) ==================== */
    function handleAdminAudit() {
        if (!app.isAdmin()) {
            addBotHtml(`<p>Chức năng kiểm tra &amp; rà soát kho đề chỉ dành cho tài khoản Quản trị viên (<strong>tuhihaki</strong>).</p>`);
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
                <p class="font-bold text-rose-600 dark:text-rose-400"><i class="fa-solid fa-shield-halved mr-1.5"></i>Báo cáo Quản trị Kho đề (Admin):</p>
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
                        : `<p><i class="fa-solid fa-triangle-exclamation mr-1"></i>Phát hiện <strong>${brokenCount}</strong> câu hỏi bị thiếu phương án hoặc chưa chọn đáp án đúng!</p>`}
                    ${emptySubs.length > 0 ? `<p class="mt-1">Môn chưa có câu hỏi: <strong>${esc(emptySubs.join(', '))}</strong>.</p>` : ''}
                </div>
            </div>
        `);
    }

    function handleHelp() {
        addBotHtml(`
            <div class="space-y-1.5 text-[12px]">
                <p class="font-bold text-slate-900 dark:text-white">Hướng dẫn sử dụng nhanh:</p>
                <p>1. <strong>Làm bài trắc nghiệm:</strong> Chọn môn học → bấm <em>Vào làm bài</em> → chọn chế độ <strong>Thi thử</strong> (tính giờ) hoặc <strong>Luyện tập</strong> (xem đáp án ngay).</p>
                <p>2. <strong>Môn học chạy file .HTML:</strong> Bấm thẻ có nhãn <em>Ứng dụng HTML</em> để mở trực tiếp giao diện bài tập HTML gốc.</p>
                <p>3. <strong>Lệnh chat với mình:</strong> Gõ <code>tìm [từ khóa]</code> để tra cứu câu hỏi, gõ <code>đố vui</code> để luyện phản xạ, hoặc gõ <code>phân tích</code> để xem điểm yếu.</p>
            </div>
        `);
    }

    function processUserMessage(rawText) {
        const text = String(rawText || '').trim();
        if (!text) return;

        addUserText(text);
        const norm = normalizeText(text);

        if (norm === 'quiz' || norm.includes('do vui') || norm.includes('do toi') || norm.includes('on tap') || norm.includes('cau ngau nhien')) {
            handleMiniQuiz();
        } else if (norm === 'analyze' || norm.includes('phan tich') || norm.includes('diem yeu') || norm.includes('thong ke diem')) {
            handleAnalyzeWeakness();
        } else if (norm === 'admin-audit' || norm.includes('kiem tra kho') || norm.includes('thong ke de') || norm.includes('loi cau hoi')) {
            handleAdminAudit();
        } else if (norm === 'help' || norm === 'huong dan' || norm === 'tro giup') {
            handleHelp();
        } else {
            handleSearchQuestions(text);
        }
    }

    /* ==================== SỰ KIỆN GIAO DIỆN CHAT ==================== */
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
        renderWelcome();
    });

    formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = inputEl.value;
        inputEl.value = '';
        processUserMessage(val);
    });

    root.addEventListener('click', (e) => {
        const cmdBtn = e.target.closest('[data-ai-cmd]');
        if (cmdBtn) {
            const cmd = cmdBtn.getAttribute('data-ai-cmd');
            if (cmd === 'quiz') { addUserText('Đố tôi 1 câu ngẫu nhiên'); handleMiniQuiz(); }
            else if (cmd === 'analyze') { addUserText('Phân tích điểm yếu của tôi'); handleAnalyzeWeakness(); }
            else if (cmd === 'admin-audit') { addUserText('Kiểm tra thống kê kho đề'); handleAdminAudit(); }
            else if (cmd === 'help') { addUserText('Hướng dẫn sử dụng'); handleHelp(); }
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
            if (app.isAdmin()) adminQuickBtn.classList.remove('hidden');
            else adminQuickBtn.classList.add('hidden');
            renderWelcome();
        },
        onViewChange(view, quizMode) {
            // Tự động ẩn nút chat khi đang ở chế độ Thi thử (exam) để tránh che nút hoặc gây mất tập trung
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
