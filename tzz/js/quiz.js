export const quizMethods = {
    openQuizSetup(subjectId) {
        const sub = this.subjects.find(s => s.id === subjectId);
        if (!sub || sub.questions.length === 0) {
            this.showToast('Môn học này chưa có câu hỏi để làm bài!', 'warning');
            return;
        }

        this.selectedSubjectId = sub.id;
        document.getElementById('setup-subject-name').textContent = sub.name;
        document.getElementById('setup-total-available').textContent = `Ngân hàng hiện có ${sub.questions.length} câu hỏi`;

        const limitInput = document.getElementById('setup-question-limit');
        limitInput.max = sub.questions.length;
        limitInput.value = sub.questions.length;

        const minSelect = document.getElementById('setup-minutes');
        const defTime = String(sub.defaultTime || 15);
        if ([...minSelect.options].some(o => o.value === defTime)) minSelect.value = defTime;

        this.toggleTimerInput();
        this.openModal('quiz-setup-modal');
    },

    toggleTimerInput() {
        const mode = document.querySelector('input[name="quiz-mode"]:checked')?.value || 'exam';
        const timerBox = document.getElementById('setup-timer-box');
        if (mode === 'practice') timerBox.classList.add('opacity-40', 'pointer-events-none');
        else timerBox.classList.remove('opacity-40', 'pointer-events-none');
    },

    startQuiz() {
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub || sub.questions.length === 0) return;

        const mode = document.querySelector('input[name="quiz-mode"]:checked')?.value || 'exam';
        const minutes = parseInt(document.getElementById('setup-minutes').value, 10) || 15;
        const limit = Math.min(sub.questions.length, Math.max(1, parseInt(document.getElementById('setup-question-limit').value, 10) || sub.questions.length));
        const shuffleQ = document.getElementById('setup-shuffle-q').checked;
        const shuffleOpt = document.getElementById('setup-shuffle-opt').checked;

        let pool = sub.questions.map(q => ({
            id: q.id,
            question: q.question,
            options: [...q.options],
            correctIndex: q.correctIndex,
            explanation: q.explanation || ''
        }));

        if (shuffleQ) pool = this.shuffleArray(pool);
        pool = pool.slice(0, limit);

        if (shuffleOpt) {
            pool = pool.map(q => {
                const paired = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
                const shuffled = this.shuffleArray(paired);
                return {
                    ...q,
                    options: shuffled.map(p => p.text),
                    correctIndex: shuffled.findIndex(p => p.isCorrect)
                };
            });
        }

        this.quizState = {
            subjectId: sub.id,
            subjectName: sub.name,
            mode,
            questions: pool,
            currentIndex: 0,
            userAnswers: {},
            flagged: {},
            startTime: Date.now(),
            timeLimitSec: minutes * 60,
            remainingSec: minutes * 60,
            timerInterval: null,
            isSubmitted: false
        };

        this.closeModal('quiz-setup-modal');
        this.navigate('quiz');

        if (mode === 'exam') {
            this.quizState.timerInterval = setInterval(() => {
                this.quizState.remainingSec--;
                const timerEl = document.getElementById('quiz-timer-display');
                if (timerEl) {
                    timerEl.textContent = this.formatDuration(Math.max(0, this.quizState.remainingSec));
                    if (this.quizState.remainingSec <= 60) {
                        timerEl.classList.add('text-rose-600', 'animate-pulse');
                    }
                }
                if (this.quizState.remainingSec <= 0) {
                    clearInterval(this.quizState.timerInterval);
                    this.quizState.timerInterval = null;
                    this.showToast('Hết thời gian làm bài! Hệ thống tự động nộp bài.', 'warning');
                    this.finishAndGradeQuiz();
                }
            }, 1000);
        }
    },

    renderQuizView() {
        const container = document.getElementById('main-container');
        const qs = this.quizState;
        const q = qs.questions[qs.currentIndex];
        if (!q) {
            this.navigate('dashboard');
            return;
        }

        const letters = ['A', 'B', 'C', 'D'];
        const userChoice = qs.userAnswers[qs.currentIndex];
        const hasAnswered = typeof userChoice === 'number';
        const isPractice = qs.mode === 'practice';
        const isFlagged = Boolean(qs.flagged[qs.currentIndex]);
        const answeredCount = Object.keys(qs.userAnswers).length;

        const optionsHtml = q.options.map((opt, idx) => {
            let cardClass = 'border-slate-200 dark:border-slate-700 hover:border-primary-400 dark:hover:border-primary-600 bg-white dark:bg-slate-900';
            let badgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
            let statusIcon = '';

            if (isPractice && hasAnswered) {
                if (idx === q.correctIndex) {
                    cardClass = 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40';
                    badgeClass = 'bg-emerald-600 text-white';
                    statusIcon = '<i class="fa-solid fa-circle-check text-emerald-600 text-lg"></i>';
                } else if (idx === userChoice) {
                    cardClass = 'border-rose-500 bg-rose-50/80 dark:bg-rose-950/40';
                    badgeClass = 'bg-rose-600 text-white';
                    statusIcon = '<i class="fa-solid fa-circle-xmark text-rose-600 text-lg"></i>';
                }
            } else if (userChoice === idx) {
                cardClass = 'border-primary-600 bg-primary-50/70 dark:bg-primary-950/40 ring-2 ring-primary-500/20';
                badgeClass = 'bg-primary-600 text-white';
            }

            return `
                <button type="button" data-action="select-option" data-opt-idx="${idx}" class="w-full text-left p-4 rounded-2xl border-2 transition-all flex items-center gap-3.5 ${cardClass}">
                    <span class="w-9 h-9 rounded-xl font-bold text-sm flex items-center justify-center shrink-0 transition-colors ${badgeClass}">
                        ${letters[idx]}
                    </span>
                    <span class="flex-1 text-sm sm:text-base font-medium text-slate-800 dark:text-slate-100">${this.escapeHtml(opt)}</span>
                    ${statusIcon}
                </button>
            `;
        }).join('');

        const navGridHtml = qs.questions.map((_, idx) => {
            const isCurrent = idx === qs.currentIndex;
            const ans = qs.userAnswers[idx];
            const flagged = qs.flagged[idx];
            let btnClass = 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-transparent';

            if (typeof ans === 'number') {
                if (isPractice) {
                    btnClass = ans === qs.questions[idx].correctIndex
                        ? 'bg-emerald-500 text-white font-bold'
                        : 'bg-rose-500 text-white font-bold';
                } else {
                    btnClass = 'bg-primary-600 text-white font-bold';
                }
            }
            if (isCurrent) {
                btnClass += ' ring-2 ring-offset-2 ring-primary-500 dark:ring-offset-slate-900';
            }

            return `
                <button type="button" data-action="jump-question" data-q-idx="${idx}" class="relative h-9 rounded-xl text-xs font-semibold flex items-center justify-center transition-all ${btnClass}">
                    ${idx + 1}
                    ${flagged ? '<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white dark:border-slate-900"></span>' : ''}
                </button>
            `;
        }).join('');

        container.innerHTML = `
            <div class="space-y-5 fade-in">
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                    <div class="flex items-center gap-3">
                        <button type="button" data-action="quit-quiz" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                            <i class="fa-solid fa-arrow-left"></i> Thoát
                        </button>
                        <div>
                            <div class="flex items-center gap-2">
                                <h2 class="font-bold text-slate-900 dark:text-white text-sm sm:text-base">${this.escapeHtml(qs.subjectName)}</h2>
                                <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${isPractice ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'}">
                                    ${isPractice ? 'Luyện tập' : 'Thi thử'}
                                </span>
                            </div>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Đã làm ${answeredCount}/${qs.questions.length} câu</p>
                        </div>
                    </div>

                    <div class="flex items-center gap-3">
                        ${!isPractice ? `
                            <div class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center gap-2 font-mono font-bold text-sm">
                                <i class="fa-regular fa-clock text-primary-600"></i>
                                <span id="quiz-timer-display">${this.formatDuration(qs.remainingSec)}</span>
                            </div>
                        ` : ''}
                        <button type="button" data-action="submit-quiz" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm flex items-center gap-1.5">
                            <i class="fa-solid fa-paper-plane"></i> Nộp bài
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div class="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
                        <div>
                            <div class="flex items-center justify-between gap-2 mb-4">
                                <span class="px-3 py-1 rounded-xl bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-bold text-xs">
                                    Câu hỏi ${qs.currentIndex + 1} / ${qs.questions.length}
                                </span>
                                <button type="button" data-action="toggle-flag" class="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${isFlagged ? 'border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'}">
                                    <i class="fa-solid fa-flag"></i> ${isFlagged ? 'Đã cắm cờ' : 'Đánh dấu xem lại'}
                                </button>
                            </div>

                            <h3 class="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed mb-6">
                                ${this.escapeHtml(q.question)}
                            </h3>

                            <div class="space-y-3">
                                ${optionsHtml}
                            </div>

                            ${isPractice && hasAnswered ? `
                                <div class="mt-5 p-4 rounded-2xl border ${userChoice === q.correctIndex ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30' : 'border-amber-200 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'}">
                                    <div class="font-bold text-xs uppercase tracking-wider ${userChoice === q.correctIndex ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'} mb-1">
                                        ${userChoice === q.correctIndex ? 'Chính xác! Đáp án đúng là ' + letters[q.correctIndex] : 'Chưa chính xác! Đáp án đúng là ' + letters[q.correctIndex]}
                                    </div>
                                    <p class="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                                        ${this.escapeHtml(q.explanation || 'Hãy ghi nhớ phương án đúng để áp dụng cho các câu tương tự.')}
                                    </p>
                                </div>
                            ` : ''}
                        </div>

                        <div class="mt-8 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <button type="button" data-action="prev-question" ${qs.currentIndex === 0 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none text-xs sm:text-sm font-semibold flex items-center gap-2">
                                <i class="fa-solid fa-chevron-left"></i> Câu trước
                            </button>
                            <span class="text-[11px] text-slate-400 hidden sm:inline">Mẹo: Dùng phím mũi tên ← → hoặc phím 1-4</span>
                            <button type="button" data-action="next-question" ${qs.currentIndex === qs.questions.length - 1 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-white text-xs sm:text-sm font-semibold flex items-center gap-2">
                                Câu tiếp theo <i class="fa-solid fa-chevron-right"></i>
                            </button>
                        </div>
                    </div>

                    <div class="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm h-fit">
                        <h4 class="font-bold text-sm text-slate-900 dark:text-white mb-3 flex items-center justify-between">
                            <span>Danh sách câu hỏi</span>
                            <span class="text-xs font-normal text-slate-500">${answeredCount}/${qs.questions.length}</span>
                        </h4>
                        <div class="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-5 gap-2">
                            ${navGridHtml}
                        </div>
                    </div>
                </div>
            </div>
        `;
    },

    selectAnswer(optIdx) {
        const qs = this.quizState;
        if (qs.isSubmitted) return;
        if (qs.mode === 'practice' && typeof qs.userAnswers[qs.currentIndex] === 'number') return;
        qs.userAnswers[qs.currentIndex] = optIdx;
        this.renderQuizView();
    },

    jumpToQuestion(index) {
        const qs = this.quizState;
        if (index >= 0 && index < qs.questions.length) {
            qs.currentIndex = index;
            this.renderQuizView();
        }
    },

    toggleFlagQuestion() {
        const qs = this.quizState;
        qs.flagged[qs.currentIndex] = !qs.flagged[qs.currentIndex];
        this.renderQuizView();
    },

    quitQuiz() {
        this.openConfirm('Thoát bài làm', 'Kết quả bài làm hiện tại sẽ không được lưu. Bạn có chắc muốn thoát?', () => {
            if (this.quizState.timerInterval) {
                clearInterval(this.quizState.timerInterval);
                this.quizState.timerInterval = null;
            }
            this.navigate('dashboard');
        });
    },

    confirmSubmitQuiz() {
        const qs = this.quizState;
        const unanswered = qs.questions.length - Object.keys(qs.userAnswers).length;
        const msg = unanswered > 0
            ? `Bạn còn ${unanswered} câu chưa chọn đáp án. Bạn có chắc chắn muốn nộp bài ngay bây giờ?`
            : 'Bạn đã hoàn thành tất cả câu hỏi. Xác nhận nộp bài để xem điểm?';

        this.openConfirm('Nộp bài trắc nghiệm', msg, () => {
            this.finishAndGradeQuiz();
        });
    },

    async finishAndGradeQuiz() {
        const qs = this.quizState;
        if (qs.timerInterval) {
            clearInterval(qs.timerInterval);
            qs.timerInterval = null;
        }
        qs.isSubmitted = true;

        let correctCount = 0;
        qs.questions.forEach((q, idx) => {
            if (qs.userAnswers[idx] === q.correctIndex) correctCount++;
        });

        const total = qs.questions.length;
        const score10 = Number(((correctCount / total) * 10).toFixed(2));
        const elapsedSec = Math.max(1, Math.round((Date.now() - qs.startTime) / 1000));

        const resultRecord = {
            id: 'res-' + Date.now(),
            username: this.currentUser.username,
            fullName: this.currentUser.fullName,
            subjectId: qs.subjectId,
            subjectName: qs.subjectName,
            mode: qs.mode,
            score: score10,
            correctCount,
            totalQuestions: total,
            durationSec: elapsedSec,
            dateStr: new Date().toLocaleString('vi-VN')
        };

        this.history.unshift(resultRecord);
        await this.saveHistory();

        this.lastResult = {
            ...resultRecord,
            questions: qs.questions,
            userAnswers: { ...qs.userAnswers }
        };

        this.navigate('result');
    },

    renderResultView() {
        const container = document.getElementById('main-container');
        const res = this.lastResult;
        if (!res) {
            this.navigate('dashboard');
            return;
        }

        const letters = ['A', 'B', 'C', 'D'];
        const pass = res.score >= 5;

        const reviewHtml = res.questions.map((q, idx) => {
            const userAns = res.userAnswers[idx];
            const isCorrect = userAns === q.correctIndex;
            return `
                <div class="bg-white dark:bg-slate-900 border ${isCorrect ? 'border-emerald-200 dark:border-emerald-800/60' : 'border-rose-200 dark:border-rose-800/60'} rounded-2xl p-5 shadow-sm">
                    <div class="flex items-start justify-between gap-3 mb-3">
                        <div class="font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                            <span class="font-bold text-primary-600 dark:text-primary-400">Câu ${idx + 1}:</span> ${this.escapeHtml(q.question)}
                        </div>
                        <span class="px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${isCorrect ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'}">
                            ${isCorrect ? 'Đúng' : (typeof userAns === 'number' ? 'Sai' : 'Bỏ trống')}
                        </span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        ${q.options.map((opt, oIdx) => {
                            const isRightOpt = oIdx === q.correctIndex;
                            const isUserOpt = oIdx === userAns;
                            let cls = 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400';
                            if (isRightOpt) cls = 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 font-bold';
                            else if (isUserOpt) cls = 'border-rose-400 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 font-semibold';

                            return `
                                <div class="px-3 py-2 rounded-xl border flex items-center gap-2 ${cls}">
                                    <span class="font-bold">${letters[oIdx]}.</span>
                                    <span class="flex-1">${this.escapeHtml(opt)}</span>
                                    ${isRightOpt ? '<i class="fa-solid fa-check text-emerald-600"></i>' : (isUserOpt ? '<i class="fa-solid fa-xmark text-rose-600"></i>' : '')}
                                </div>
                            `;
                        }).join('')}
                    </div>

                    ${q.explanation ? `
                        <div class="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
                            <i class="fa-solid fa-lightbulb text-amber-500 mr-1.5"></i><strong>Giải thích:</strong> ${this.escapeHtml(q.explanation)}
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="space-y-6 fade-in">
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 text-center shadow-sm">
                    <div class="w-16 h-16 rounded-2xl mx-auto mb-3 flex items-center justify-center text-3xl ${pass ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400' : 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'}">
                        <i class="fa-solid ${pass ? 'fa-trophy' : 'fa-book-open-reader'}"></i>
                    </div>
                    <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                        Hoàn thành bài ${res.mode === 'exam' ? 'Thi thử' : 'Luyện tập'}: ${this.escapeHtml(res.subjectName)}
                    </h2>
                    <div class="text-4xl sm:text-5xl font-black my-3 ${pass ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
                        ${res.score} <span class="text-lg font-bold text-slate-400">/ 10 điểm</span>
                    </div>

                    <div class="flex flex-wrap justify-center gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-4">
                        <span class="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                            Số câu đúng: <strong class="text-emerald-600">${res.correctCount}/${res.totalQuestions}</strong>
                        </span>
                        <span class="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                            Thời gian làm: <strong>${this.formatDuration(res.durationSec)}</strong>
                        </span>
                        <span class="px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-medium">
                            <i class="fa-solid fa-cloud-check mr-1"></i> Đã lưu lên Cloud
                        </span>
                    </div>

                    <div class="mt-6 flex flex-wrap justify-center gap-3">
                        <button type="button" data-action="nav-dashboard" class="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold">
                            Về danh sách môn học
                        </button>
                        <button type="button" data-action="retry-quiz" class="px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold shadow-sm flex items-center gap-2">
                            <i class="fa-solid fa-rotate-right"></i> Làm lại môn này
                        </button>
                    </div>
                </div>

                <div class="space-y-3">
                    <h3 class="font-bold text-base text-slate-900 dark:text-white">Chi tiết bài làm &amp; Đáp án</h3>
                    ${reviewHtml}
                </div>
            </div>
        `;
    },

    renderHistoryView() {
        const container = document.getElementById('main-container');
        const list = this.history;

        const rowsHtml = list.length === 0
            ? `<div class="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center">
                    <i class="fa-solid fa-clock-rotate-left text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>
                    <h3 class="font-bold text-slate-700 dark:text-slate-200">Chưa có lịch sử làm bài nào</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Hãy chọn một môn học và hoàn thành bài trắc nghiệm để lưu kết quả tại đây.</p>
               </div>`
            : `<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500">
                                    <th class="py-3.5 px-4">Môn học</th>
                                    <th class="py-3.5 px-4">Chế độ</th>
                                    <th class="py-3.5 px-4">Điểm số</th>
                                    <th class="py-3.5 px-4">Đúng / Tổng</th>
                                    <th class="py-3.5 px-4">Thời gian</th>
                                    <th class="py-3.5 px-4">Ngày giờ</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                                ${list.map(h => `
                                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                        <td class="py-3.5 px-4 font-bold text-slate-900 dark:text-white">${this.escapeHtml(h.subjectName)}</td>
                                        <td class="py-3.5 px-4">
                                            <span class="px-2 py-0.5 rounded-md text-xs font-semibold ${h.mode === 'exam' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}">
                                                ${h.mode === 'exam' ? 'Thi thử' : 'Luyện tập'}
                                            </span>
                                        </td>
                                        <td class="py-3.5 px-4 font-extrabold ${h.score >= 5 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${h.score} đ</td>
                                        <td class="py-3.5 px-4">${h.correctCount}/${h.totalQuestions} câu</td>
                                        <td class="py-3.5 px-4 font-mono text-xs">${this.formatDuration(h.durationSec)}</td>
                                        <td class="py-3.5 px-4 text-slate-500 text-xs">${this.escapeHtml(h.dateStr)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
               </div>`;

        container.innerHTML = `
            <div class="space-y-5 fade-in">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 class="text-xl font-extrabold text-slate-900 dark:text-white">Lịch sử làm bài cá nhân</h2>
                        <p class="text-xs text-slate-500 dark:text-slate-400">Tổng cộng ${list.length} lượt làm bài đã đồng bộ trên tài khoản của bạn</p>
                    </div>
                    ${list.length > 0 ? `
                        <button type="button" data-action="clear-history" class="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5">
                            <i class="fa-solid fa-trash-can"></i> Xóa lịch sử
                        </button>
                    ` : ''}
                </div>
                ${rowsHtml}
            </div>
        `;
    },

    clearUserHistory() {
        this.openConfirm(
            'Xóa lịch sử làm bài',
            'Xóa toàn bộ lịch sử làm bài cá nhân của bạn trên đám mây?',
            async () => {
                this.history = [];
                await this.saveHistory();
                this.showToast('Đã xóa lịch sử làm bài.', 'info');
                this.renderHistoryView();
            }
        );
    },

    renderUsersView() {
        if (!this.requireAdmin()) return;

        const container = document.getElementById('main-container');
        container.innerHTML = `
            <div class="space-y-5 fade-in">
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
                    <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-xl bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 flex items-center justify-center text-lg">
                            <i class="fa-solid fa-users-gear"></i>
                        </div>
                        <div>
                            <h2 class="text-lg font-extrabold text-slate-900 dark:text-white">Quản lý Tài khoản &amp; Bảo mật Firebase</h2>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Hệ thống đang kết nối trực tiếp với dự án Firebase <strong>inderx-a5c48</strong></p>
                        </div>
                    </div>
                    <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        Bất kỳ người dùng nào truy cập link trang web của bạn đều có thể tự bấm tab <strong>Đăng ký thành viên</strong> để tạo tài khoản riêng (được cấp quyền <strong>MEMBER</strong> chỉ xem và làm bài thi, không thể chỉnh sửa đề). Để xem toàn bộ danh sách tài khoản đã đăng ký hoặc khóa/xóa tài khoản thành viên, bạn mở trực tiếp bảng điều khiển <strong>Authentication -> Users</strong> trên Firebase Console.
                    </p>
                    <div class="pt-2">
                        <a href="https://console.firebase.google.com/project/inderx-a5c48/authentication/users" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-all">
                            <i class="fa-solid fa-arrow-up-right-from-square"></i> Mở danh sách thành viên trên Firebase Console
                        </a>
                    </div>
                </div>
            </div>
        `;
    }
};
