export const parserMethods = {
    openUploadModal(preselectedSubjectId = null) {
        if (!this.requireAdmin()) return;

        const standardSubjects = this.subjects.filter(s => s.type !== 'html-app');
        if (standardSubjects.length === 0) {
            this.showToast('Chưa có môn học chuẩn nào. Hãy bấm "Thêm môn chuẩn" trước!', 'warning');
            return;
        }

        const select = document.getElementById('upload-subject-select');
        select.innerHTML = standardSubjects.map(s =>
            `<option value="${this.escapeHtml(s.id)}">${this.escapeHtml(s.name)} (${s.questions.length} câu hiện có)</option>`
        ).join('');

        if (preselectedSubjectId && standardSubjects.some(s => s.id === preselectedSubjectId)) {
            select.value = preselectedSubjectId;
        } else if (this.selectedSubjectId && standardSubjects.some(s => s.id === this.selectedSubjectId)) {
            select.value = this.selectedSubjectId;
        }

        document.getElementById('upload-raw-text').value = '';
        document.getElementById('upload-file-input').value = '';
        this.parsedValidQuestions = [];
        this.parseUploadPreview();
        this.openModal('upload-modal');
    },

    handleFileUpload(e) {
        const file = e.target.files ? e.target.files[0] : null;
        if (file) this.readUploadedFile(file);
    },

    readUploadedFile(file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
            document.getElementById('upload-raw-text').value = ev.target.result || '';
            this.parseUploadPreview();
            this.showToast(`Đã nạp nội dung từ file "${file.name}".`, 'info');
        };
        reader.readAsText(file, 'UTF-8');
    },

    fillSampleFormat() {
        document.getElementById('upload-raw-text').value = `Câu 1: Đơn vị đo cường độ dòng điện trong hệ SI là gì?
A. Vôn (V)
*B. Ampe (A)
C. Ôm (Ω)
D. Oát (W)
Giải thích: Ampe (ký hiệu A) là đơn vị cơ bản đo cường độ dòng điện.

Câu 2: Hành tinh nào nằm gần Mặt Trời nhất trong Hệ Mặt Trời?
A. Sao Kim
B. Trái Đất
C. Sao Thủy
D. Sao Hỏa
Đáp án: C
Giải thích: Sao Thủy (Mercury) là hành tinh nhỏ nhất và gần Mặt Trời nhất.`;
        this.parseUploadPreview();
    },

    downloadSampleTxt() {
        const sampleTxt = `Câu 1: Thủ đô của nước Việt Nam là thành phố nào?
A. Thành phố Hồ Chí Minh
*B. Hà Nội
C. Đà Nẵng
D. Cần Thơ
Giải thích: Hà Nội là thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam.

Câu 2: Kết quả của phép tính 12 + 8 × 2 là bao nhiêu?
A. 40
B. 24
C. 28
D. 32
Đáp án: C
Giải thích: Thực hiện phép nhân trước: 8 × 2 = 16, sau đó 12 + 16 = 28.`;
        this.triggerDownloadFile('de-mau-trac-nghiem.txt', sampleTxt, 'text/plain;charset=utf-8');
    },

    parseUploadPreview() {
        const raw = document.getElementById('upload-raw-text').value.trim();
        const previewList = document.getElementById('upload-preview-list');
        const validBadge = document.getElementById('preview-valid-badge');
        const errorBadge = document.getElementById('preview-error-badge');
        const statusText = document.getElementById('upload-status-text');
        const confirmBtn = document.getElementById('btn-confirm-upload');

        if (!raw) {
            this.parsedValidQuestions = [];
            validBadge.textContent = '0 hợp lệ';
            errorBadge.classList.add('hidden');
            statusText.textContent = 'Sẵn sàng nhận diện dữ liệu';
            confirmBtn.disabled = true;
            previewList.innerHTML = `
                <div class="h-full flex flex-col items-center justify-center text-slate-400 py-12 text-center">
                    <i class="fa-regular fa-file-lines text-3xl mb-2 opacity-50"></i>
                    <p>Chưa có dữ liệu câu hỏi.<br>Hãy dán nội dung hoặc tải file ở cột bên trái.</p>
                </div>
            `;
            return;
        }

        let parsedItems = [];
        if (raw.startsWith('[') || raw.startsWith('{')) {
            try {
                const jsonObj = JSON.parse(raw);
                const arr = Array.isArray(jsonObj) ? jsonObj : (jsonObj.questions || []);
                parsedItems = arr.map((item, idx) => this._normalizeImportedQuestion(item, idx));
            } catch (e) {
                parsedItems = [];
            }
        }

        if (parsedItems.length === 0) {
            const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            parsedItems = this.parseLinesToQuestions(lines);
        }

        const validItems = parsedItems.filter(q => q.isValid);
        const invalidItems = parsedItems.filter(q => !q.isValid);
        this.parsedValidQuestions = validItems.map(item => ({
            id: 'q-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
            question: item.question,
            options: item.options,
            correctIndex: item.correctIndex,
            explanation: item.explanation || ''
        }));

        validBadge.textContent = `${validItems.length} hợp lệ`;
        if (invalidItems.length > 0) {
            errorBadge.textContent = `${invalidItems.length} lỗi/thiếu đáp án`;
            errorBadge.classList.remove('hidden');
        } else {
            errorBadge.classList.add('hidden');
        }

        confirmBtn.disabled = validItems.length === 0;
        statusText.textContent = validItems.length > 0
            ? `Đã nhận diện ${validItems.length} câu hỏi hợp lệ sẵn sàng đồng bộ.`
            : 'Chưa nhận diện được câu hỏi hợp lệ. Hãy kiểm tra lại định dạng.';

        const letters = ['A', 'B', 'C', 'D'];
        previewList.innerHTML = parsedItems.map((item, idx) => {
            if (!item.isValid) {
                return `
                    <div class="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30">
                        <div class="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                            <i class="fa-solid fa-circle-exclamation"></i> Câu #${idx + 1}: ${this.escapeHtml(item.errorMsg || 'Thiếu phương án hoặc đáp án đúng')}
                        </div>
                        <p class="text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">${this.escapeHtml(item.question || '(Trống)')}</p>
                    </div>
                `;
            }
            return `
                <div class="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    <div class="font-semibold text-slate-900 dark:text-white mb-1.5">
                        <span class="text-primary-600 dark:text-primary-400 font-bold">Câu ${idx + 1}:</span> ${this.escapeHtml(item.question)}
                    </div>
                    <div class="grid grid-cols-1 gap-1">
                        ${item.options.map((opt, oIdx) => {
                            const isCorr = oIdx === item.correctIndex;
                            return `
                                <div class="px-2 py-1 rounded-lg flex items-center gap-1.5 ${isCorr ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800' : 'text-slate-600 dark:text-slate-400'}">
                                    <span>${letters[oIdx]}.</span>
                                    <span class="flex-1">${this.escapeHtml(opt)}</span>
                                    ${isCorr ? '<i class="fa-solid fa-check text-emerald-600"></i>' : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }).join('');
    },

    _normalizeImportedQuestion(item, idx) {
        const qText = String(item.question || item.q || item.title || '').trim();
        const opts = Array.isArray(item.options) ? item.options.map(o => String(o).trim()) : [];
        let cIdx = typeof item.correctIndex === 'number' ? item.correctIndex : -1;
        if (cIdx === -1 && typeof item.answer === 'string') {
            const letterMap = { A: 0, B: 1, C: 2, D: 3 };
            cIdx = letterMap[item.answer.trim().toUpperCase()] ?? -1;
        }
        const isValid = Boolean(qText && opts.length >= 2 && cIdx >= 0 && cIdx < opts.length);
        return {
            question: qText,
            options: opts.slice(0, 4),
            correctIndex: cIdx,
            explanation: String(item.explanation || item.explain || '').trim(),
            isValid,
            errorMsg: isValid ? '' : `Dữ liệu JSON mục #${idx + 1} chưa đủ 4 đáp án`
        };
    },

    parseLinesToQuestions(lines) {
        const results = [];
        let current = null;
        const letterToIdx = { A: 0, B: 1, C: 2, D: 3 };

        const finalizeCurrent = () => {
            if (!current) return;
            const hasEnoughOpts = current.options.length === 4;
            const hasValidCorrect = current.correctIndex >= 0 && current.correctIndex < current.options.length;
            const isValid = Boolean(current.question && hasEnoughOpts && hasValidCorrect);

            let errorMsg = '';
            if (!current.question) errorMsg = 'Thiếu nội dung câu hỏi';
            else if (!hasEnoughOpts) errorMsg = `Mới có ${current.options.length}/4 phương án A, B, C, D`;
            else if (!hasValidCorrect) errorMsg = 'Chưa đánh dấu đáp án đúng (*A. hoặc Đáp án: A)';

            results.push({
                question: current.question,
                options: current.options,
                correctIndex: current.correctIndex,
                explanation: current.explanation,
                isValid,
                errorMsg
            });
            current = null;
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            const expMatch = line.match(/^(?:Giải\s*thích|Lời\s*giải|Explanation)\s*[:\.\-]\s*(.+)$/i);
            if (expMatch && current) {
                current.explanation = expMatch[1].trim();
                continue;
            }

            const ansMatch = line.match(/^(?:Đáp\s*án(?:\s*đúng)?|Answer|Key)\s*[:\.\-]\s*\*?([A-D])\b/i);
            if (ansMatch && current) {
                const letter = ansMatch[1].toUpperCase();
                if (Object.prototype.hasOwnProperty.call(letterToIdx, letter)) {
                    current.correctIndex = letterToIdx[letter];
                }
                continue;
            }

            const optMatch = line.match(/^(\*?)\s*([A-D])[\.\)\:]\s*(.+)$/i);
            if (optMatch && current) {
                const isStar = optMatch[1] === '*';
                const letter = optMatch[2].toUpperCase();
                const optText = optMatch[3].trim();
                const idx = letterToIdx[letter];

                const inlineSplit = line.split(/(?=\*?[A-D][\.\)\:]\s+)/);
                if (inlineSplit.length > 1) {
                    inlineSplit.forEach(part => {
                        const m = part.trim().match(/^(\*?)\s*([A-D])[\.\)\:]\s*(.+)$/i);
                        if (m) {
                            const pStar = m[1] === '*';
                            const pIdx = letterToIdx[m[2].toUpperCase()];
                            current.options[pIdx] = m[3].trim();
                            if (pStar) current.correctIndex = pIdx;
                        }
                    });
                } else {
                    current.options[idx] = optText;
                    if (isStar) current.correctIndex = idx;
                }
                continue;
            }

            const qStartMatch = line.match(/^(?:Câu(?:\s*hỏi)?|Question|Bài)\s*\d+\s*[:\.\)\-]\s*(.+)$/i) ||
                                line.match(/^\d+\s*[\.\)\:]\s*(.+)$/);

            if (qStartMatch) {
                finalizeCurrent();
                current = { question: qStartMatch[1].trim(), options: [], correctIndex: -1, explanation: '' };
                continue;
            }

            if (!current) {
                current = { question: line, options: [], correctIndex: -1, explanation: '' };
            } else if (current.options.length === 0) {
                current.question += ' ' + line;
            } else if (current.options.length >= 4) {
                finalizeCurrent();
                current = { question: line, options: [], correctIndex: -1, explanation: '' };
            }
        }

        finalizeCurrent();
        return results;
    },

    async confirmUploadQuestions() {
        if (!this.requireAdmin()) return;

        const subjectId = document.getElementById('upload-subject-select').value;
        const mode = document.getElementById('upload-mode-select').value;
        const sub = this.subjects.find(s => s.id === subjectId);

        if (!sub || this.parsedValidQuestions.length === 0) return;

        if (mode === 'replace') sub.questions = [...this.parsedValidQuestions];
        else sub.questions.push(...this.parsedValidQuestions);

        await this.saveSubjects();
        this.closeModal('upload-modal');
        this.showToast(`Đã đồng bộ ${this.parsedValidQuestions.length} câu hỏi vào môn "${sub.name}" lên Cloud!`, 'success');

        if (this.currentView === 'manage-questions' && this.selectedSubjectId === sub.id) {
            this.renderManageQuestions();
        } else {
            this.renderDashboard();
        }
    },

    exportSubjectHtml(subjectId) {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === subjectId);
        if (!sub || !sub.questions || sub.questions.length === 0) {
            this.showToast('Môn học chưa có câu hỏi để xuất!', 'warning');
            return;
        }

        const letters = ['A', 'B', 'C', 'D'];
        const questionsHtml = sub.questions.map((q, idx) => {
            const optsHtml = q.options.map((opt, oIdx) => {
                const isCorr = oIdx === q.correctIndex;
                return isCorr
                    ? `<p class="correct"><b>${letters[oIdx]}. ${this.escapeHtml(opt)}</b></p>`
                    : `<p>${letters[oIdx]}. ${this.escapeHtml(opt)}</p>`;
            }).join('\n      ');

            const expHtml = q.explanation
                ? `\n      <p class="explain"><em>Giải thích: ${this.escapeHtml(q.explanation)}</em></p>`
                : '';

            return `  <div class="question-block">
    <p class="q-title"><strong>Câu ${idx + 1}:</strong> ${this.escapeHtml(q.question)}</p>
    <div class="options">
      ${optsHtml}${expHtml}
    </div>
  </div>`;
        }).join('\n\n');

        const fullHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Ngân Hàng Câu Hỏi - ${this.escapeHtml(sub.name)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; max-width: 860px; margin: 32px auto; padding: 0 20px; color: #1e293b; background: #f8fafc; }
    .header { background: #4f46e5; color: #fff; padding: 24px; border-radius: 16px; margin-bottom: 24px; }
    .header h1 { margin: 0 0 6px 0; font-size: 24px; }
    .question-block { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; }
    .options p { margin: 6px 0; padding: 6px 10px; border-radius: 8px; }
    .correct { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
  </style>
</head>
<body>
  <div class="header">
    <h1>ĐỀ TRẮC NGHIỆM MÔN: ${this.escapeHtml(sub.name.toUpperCase())}</h1>
    <p>${this.escapeHtml(sub.description || '')} • Tổng số: ${sub.questions.length} câu hỏi</p>
  </div>
${questionsHtml}
</body>
</html>`;

        const slug = sub.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
        this.triggerDownloadFile(`de-trac-nghiem-${slug || 'mon-hoc'}.html`, fullHtml, 'text/html;charset=utf-8');
        this.showToast(`Đã xuất đề môn "${sub.name}" ra file HTML!`, 'success');
    },

    renderManageQuestions() {
        if (!this.requireAdmin()) return;

        const container = document.getElementById('main-container');
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub) {
            this.navigate('dashboard');
            return;
        }

        const letters = ['A', 'B', 'C', 'D'];
        const qListHtml = sub.questions.length === 0
            ? `<div class="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center">
                    <i class="fa-regular fa-folder-open text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>
                    <h3 class="font-bold text-slate-700 dark:text-slate-200">Môn học này chưa có câu hỏi nào</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">Hãy nạp câu hỏi từ file (.TXT, .CSV, .JSON) hoặc thêm câu hỏi thủ công.</p>
                    <button type="button" data-action="open-upload" data-subject-id="${this.escapeHtml(sub.id)}" class="px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold inline-flex items-center gap-2">
                        <i class="fa-solid fa-cloud-arrow-up"></i> Nạp câu hỏi ngay
                    </button>
               </div>`
            : sub.questions.map((q, idx) => `
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                    <div class="flex items-start justify-between gap-4">
                        <div class="font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-relaxed">
                            <span class="inline-block px-2 py-0.5 rounded-lg bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 font-bold text-xs mr-1.5">Câu ${idx + 1}</span>
                            ${this.escapeHtml(q.question)}
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" data-action="edit-question" data-question-id="${this.escapeHtml(q.id)}" title="Sửa câu hỏi" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-primary-50 text-slate-600 hover:text-primary-600 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-pen text-xs"></i>
                            </button>
                            <button type="button" data-action="delete-question" data-question-id="${this.escapeHtml(q.id)}" title="Xóa câu hỏi" class="w-8 h-8 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 dark:bg-slate-800 dark:text-slate-300 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-trash text-xs"></i>
                            </button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3.5 text-xs">
                        ${q.options.map((opt, oIdx) => {
                            const isCorr = oIdx === q.correctIndex;
                            return `
                                <div class="px-3 py-2 rounded-xl border flex items-center gap-2 ${isCorr ? 'border-emerald-300 bg-emerald-50/80 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}">
                                    <span class="font-bold">${letters[oIdx]}.</span>
                                    <span class="flex-1">${this.escapeHtml(opt)}</span>
                                    ${isCorr ? '<i class="fa-solid fa-circle-check text-emerald-600"></i>' : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>
                    ${q.explanation ? `<div class="mt-3 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2 rounded-xl"><i class="fa-solid fa-lightbulb text-amber-500 mr-1.5"></i>${this.escapeHtml(q.explanation)}</div>` : ''}
                </div>
            `).join('');

        container.innerHTML = `
            <div class="space-y-5 fade-in">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                    <div class="flex items-center gap-3">
                        <button type="button" data-action="nav-dashboard" class="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors">
                            <i class="fa-solid fa-arrow-left"></i>
                        </button>
                        <div>
                            <h2 class="text-lg font-extrabold text-slate-900 dark:text-white">Ngân hàng câu hỏi: ${this.escapeHtml(sub.name)}</h2>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Hiện có <strong>${sub.questions.length}</strong> câu hỏi (đã đồng bộ Cloud)</p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" data-action="open-add-question" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5">
                            <i class="fa-solid fa-plus"></i> Thêm câu hỏi
                        </button>
                        <button type="button" data-action="open-upload" data-subject-id="${this.escapeHtml(sub.id)}" class="px-3.5 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold flex items-center gap-1.5">
                            <i class="fa-solid fa-cloud-arrow-up"></i> Nạp câu hỏi
                        </button>
                        <button type="button" data-action="export-subject-html" data-subject-id="${this.escapeHtml(sub.id)}" ${sub.questions.length === 0 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5">
                            <i class="fa-solid fa-file-code"></i> Xuất HTML
                        </button>
                        ${sub.questions.length > 0 ? `
                            <button type="button" data-action="delete-all-questions" class="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5">
                                <i class="fa-solid fa-trash-can"></i> Xóa tất cả
                            </button>
                        ` : ''}
                    </div>
                </div>

                <div class="space-y-3.5">
                    ${qListHtml}
                </div>
            </div>
        `;
    },

    openQuestionModal(questionId) {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub) return;

        const titleEl = document.getElementById('question-modal-title');
        const idInput = document.getElementById('q-edit-id');
        const textInput = document.getElementById('q-text');
        const expInput = document.getElementById('q-explanation');

        if (questionId) {
            const q = sub.questions.find(item => item.id === questionId);
            if (!q) return;
            titleEl.textContent = 'Chỉnh sửa câu hỏi';
            idInput.value = q.id;
            textInput.value = q.question;
            expInput.value = q.explanation || '';
            for (let i = 0; i < 4; i++) document.getElementById(`q-opt-${i}`).value = q.options[i] || '';
            const radio = document.querySelector(`input[name="q-correct"][value="${q.correctIndex}"]`);
            if (radio) radio.checked = true;
        } else {
            titleEl.textContent = 'Thêm câu hỏi thủ công';
            idInput.value = '';
            textInput.value = '';
            expInput.value = '';
            for (let i = 0; i < 4; i++) document.getElementById(`q-opt-${i}`).value = '';
            const radio0 = document.querySelector('input[name="q-correct"][value="0"]');
            if (radio0) radio0.checked = true;
        }

        this.openModal('question-modal');
    },

    async saveQuestion(e) {
        e.preventDefault();
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub) return;

        const qId = document.getElementById('q-edit-id').value;
        const question = document.getElementById('q-text').value.trim();
        const options = [0, 1, 2, 3].map(i => document.getElementById(`q-opt-${i}`).value.trim());
        const correctRadio = document.querySelector('input[name="q-correct"]:checked');
        const correctIndex = correctRadio ? parseInt(correctRadio.value, 10) : 0;
        const explanation = document.getElementById('q-explanation').value.trim();

        if (!question || options.some(o => !o)) {
            this.showToast('Vui lòng nhập đầy đủ nội dung câu hỏi và 4 đáp án!', 'error');
            return;
        }

        if (qId) {
            const existing = sub.questions.find(item => item.id === qId);
            if (existing) {
                existing.question = question;
                existing.options = options;
                existing.correctIndex = correctIndex;
                existing.explanation = explanation;
            }
            this.showToast('Đã cập nhật câu hỏi lên Cloud.', 'success');
        } else {
            sub.questions.push({ id: 'q-' + Date.now(), question, options, correctIndex, explanation });
            this.showToast('Đã thêm câu hỏi mới lên Cloud.', 'success');
        }

        await this.saveSubjects();
        this.closeModal('question-modal');
        this.renderManageQuestions();
    },

    deleteQuestion(questionId) {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub) return;

        this.openConfirm('Xóa câu hỏi', 'Bạn có chắc muốn xóa câu hỏi này khỏi ngân hàng đề?', async () => {
            sub.questions = sub.questions.filter(q => q.id !== questionId);
            await this.saveSubjects();
            this.showToast('Đã xóa câu hỏi.', 'info');
            this.renderManageQuestions();
        });
    },

    deleteAllQuestionsOfSubject() {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId);
        if (!sub) return;

        this.openConfirm('Xóa toàn bộ câu hỏi', `Xóa sạch tất cả ${sub.questions.length} câu hỏi của môn "${sub.name}"?`, async () => {
            sub.questions = [];
            await this.saveSubjects();
            this.showToast('Đã xóa toàn bộ câu hỏi của môn học.', 'info');
            this.renderManageQuestions();
        });
    }
};
