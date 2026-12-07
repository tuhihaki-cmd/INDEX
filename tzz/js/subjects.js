import { DEFAULT_SUBJECTS, SUBJECT_COLORS, SUBJECT_ICONS } from "./data.js";

export const subjectMethods = {
    renderDashboard() {
        const container = document.getElementById('main-container');
        const isAdmin = this.isAdmin();
        const totalQuestions = this.subjects.reduce((sum, s) => sum + (s.type !== 'html-app' && s.questions ? s.questions.length : 0), 0);
        const htmlAppsCount = this.subjects.filter(s => s.type === 'html-app').length;

        const keyword = this.searchQuery.trim().toLowerCase();
        const filteredSubjects = this.subjects.filter(sub => {
            const matchText = !keyword ||
                sub.name.toLowerCase().includes(keyword) ||
                (sub.description && sub.description.toLowerCase().includes(keyword));
            const isHtmlApp = sub.type === 'html-app';
            const qLen = sub.questions ? sub.questions.length : 0;
            if (this.filterStatus === 'html-app') return matchText && isHtmlApp;
            if (this.filterStatus === 'has-q') return matchText && !isHtmlApp && qLen > 0;
            if (this.filterStatus === 'empty') return matchText && !isHtmlApp && qLen === 0;
            return matchText;
        });

        const cardsHtml = filteredSubjects.length === 0
            ? `<div class="col-span-full bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center">
                    <i class="fa-solid fa-folder-open text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>
                    <h3 class="font-bold text-slate-700 dark:text-slate-200">Không tìm thấy môn học phù hợp</h3>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc phía trên.</p>
               </div>`
            : filteredSubjects.map(sub => {
                const c = SUBJECT_COLORS[sub.color] || SUBJECT_COLORS.indigo;
                const isHtmlApp = sub.type === 'html-app';
                const qCount = sub.questions ? sub.questions.length : 0;

                if (isHtmlApp) {
                    return `
                        <div class="group bg-white dark:bg-slate-900 border-2 border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-500 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between fade-in">
                            <div>
                                <div class="flex items-start justify-between gap-3">
                                    <div class="w-12 h-12 rounded-2xl ${c.bg} ${c.text} flex items-center justify-center text-xl shrink-0">
                                        <i class="fa-solid fa-file-code"></i>
                                    </div>
                                    <div class="flex items-center gap-1.5">
                                        <span class="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                                            <i class="fa-solid fa-globe mr-1"></i>Ứng dụng HTML
                                        </span>
                                        ${isAdmin ? `
                                            <button type="button" data-action="open-html-subject" data-subject-id="${this.escapeHtml(sub.id)}" title="Cập nhật file HTML" class="w-7 h-7 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors">
                                                <i class="fa-solid fa-pen text-xs"></i>
                                            </button>
                                            <button type="button" data-action="delete-subject" data-subject-id="${this.escapeHtml(sub.id)}" title="Xóa môn học" class="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors">
                                                <i class="fa-solid fa-trash text-xs"></i>
                                            </button>
                                        ` : ''}
                                    </div>
                                </div>

                                <h3 class="font-bold text-lg text-slate-900 dark:text-white mt-4 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                                    ${this.escapeHtml(sub.name)}
                                </h3>
                                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 min-h-[32px]">
                                    ${this.escapeHtml(sub.description || 'Chạy trực tiếp giao diện bài tập/đề thi HTML')}
                                </p>
                            </div>

                            <div class="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                                <button type="button" data-action="run-html-subject" data-subject-id="${this.escapeHtml(sub.id)}" class="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all">
                                    <i class="fa-solid fa-up-right-from-square"></i>
                                    <span>Chạy bài thi HTML ngay</span>
                                </button>
                                ${isAdmin ? `
                                    <div class="grid grid-cols-2 gap-1.5">
                                        <button type="button" data-action="open-html-subject" data-subject-id="${this.escapeHtml(sub.id)}" class="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                            <i class="fa-solid fa-file-pen"></i> Đổi file HTML
                                        </button>
                                        <button type="button" data-action="download-raw-html-subject" data-subject-id="${this.escapeHtml(sub.id)}" class="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                            <i class="fa-solid fa-download"></i> Tải file gốc
                                        </button>
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    `;
                }

                return `
                    <div class="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-primary-400 dark:hover:border-primary-600 rounded-2xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between fade-in">
                        <div>
                            <div class="flex items-start justify-between gap-3">
                                <div class="w-12 h-12 rounded-2xl ${c.bg} ${c.text} flex items-center justify-center text-xl shrink-0">
                                    <i class="fa-solid ${this.escapeHtml(sub.icon || 'fa-book-open')}"></i>
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <span class="px-2.5 py-1 rounded-full text-xs font-bold ${qCount > 0 ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}">
                                        ${qCount} câu
                                    </span>
                                    ${isAdmin ? `
                                        <button type="button" data-action="edit-subject" data-subject-id="${this.escapeHtml(sub.id)}" title="Sửa môn học" class="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors">
                                            <i class="fa-solid fa-pen text-xs"></i>
                                        </button>
                                        <button type="button" data-action="delete-subject" data-subject-id="${this.escapeHtml(sub.id)}" title="Xóa môn học" class="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors">
                                            <i class="fa-solid fa-trash text-xs"></i>
                                        </button>
                                    ` : ''}
                                </div>
                            </div>

                            <h3 class="font-bold text-lg text-slate-900 dark:text-white mt-4 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                                ${this.escapeHtml(sub.name)}
                            </h3>
                            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 min-h-[32px]">
                                ${this.escapeHtml(sub.description || 'Ngân hàng đề trắc nghiệm tổng hợp')}
                            </p>
                        </div>

                        <div class="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                            <button type="button" data-action="open-quiz-setup" data-subject-id="${this.escapeHtml(sub.id)}" ${qCount === 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-xl bg-primary-600 hover:bg-primary-700 disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm transition-all">
                                <i class="fa-solid fa-play"></i>
                                <span>${qCount > 0 ? 'Vào làm bài trắc nghiệm' : 'Chưa có câu hỏi'}</span>
                            </button>
                            ${isAdmin ? `
                                <div class="grid grid-cols-3 gap-1.5">
                                    <button type="button" data-action="manage-questions" data-subject-id="${this.escapeHtml(sub.id)}" title="Quản lý câu hỏi" class="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                        <i class="fa-solid fa-list-check"></i> Câu hỏi
                                    </button>
                                    <button type="button" data-action="open-upload" data-subject-id="${this.escapeHtml(sub.id)}" title="Nạp câu hỏi vào môn này" class="py-2 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                        <i class="fa-solid fa-cloud-arrow-up"></i> Nạp câu
                                    </button>
                                    <button type="button" data-action="export-subject-html" data-subject-id="${this.escapeHtml(sub.id)}" ${qCount === 0 ? 'disabled' : ''} title="Xuất đề ra file .HTML" class="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 disabled:pointer-events-none dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors">
                                        <i class="fa-solid fa-file-code"></i> Xuất HTML
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

        container.innerHTML = `
            <div class="space-y-6 fade-in">
                <div class="bg-gradient-to-r from-primary-600 via-indigo-600 to-violet-600 rounded-3xl p-6 sm:p-8 text-white shadow-lg shadow-primary-600/15 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div class="space-y-2 max-w-2xl">
                        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-xs font-semibold">
                            <i class="fa-solid ${isAdmin ? 'fa-shield-halved' : 'fa-user-graduate'}"></i>
                            <span>${isAdmin ? 'Chế độ Quản trị viên (Admin • Đồng bộ Cloud)' : 'Chế độ Thành viên (Member • Đồng bộ Cloud)'}</span>
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold tracking-tight">
                            Xin chào, ${this.escapeHtml(this.currentUser.fullName)}!
                        </h2>
                        <p class="text-sm text-indigo-100 leading-relaxed">
                            ${isAdmin
                                ? 'Tạo môn học chuẩn, tải trực tiếp file .HTML có sẵn hoặc bấm nút Trợ lý AI góc phải để kiểm tra đề nhanh.'
                                : 'Chọn một môn học bên dưới để bắt đầu làm bài, hoặc mở Trợ lý AI ở góc phải để tra cứu & ôn tập nhanh.'}
                        </p>
                    </div>
                    <div class="flex flex-wrap gap-3 shrink-0">
                        <div class="px-4 py-3 rounded-2xl bg-white/15 backdrop-blur-sm text-center min-w-[88px]">
                            <div class="text-2xl font-extrabold">${this.subjects.length}</div>
                            <div class="text-[11px] text-indigo-100 font-medium">Tổng môn</div>
                        </div>
                        <div class="px-4 py-3 rounded-2xl bg-white/15 backdrop-blur-sm text-center min-w-[88px]">
                            <div class="text-2xl font-extrabold">${htmlAppsCount}</div>
                            <div class="text-[11px] text-indigo-100 font-medium">Web HTML</div>
                        </div>
                        <div class="px-4 py-3 rounded-2xl bg-white/15 backdrop-blur-sm text-center min-w-[88px]">
                            <div class="text-2xl font-extrabold">${totalQuestions}</div>
                            <div class="text-[11px] text-indigo-100 font-medium">Câu hỏi</div>
                        </div>
                    </div>
                </div>

                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 max-w-2xl">
                        <div class="relative flex-1">
                            <i class="fa-solid fa-magnifying-glass text-slate-400 text-xs absolute left-3.5 top-1/2 -translate-y-1/2"></i>
                            <input type="text" id="dashboard-search-input" value="${this.escapeHtml(this.searchQuery)}" placeholder="Tìm kiếm tên môn học hoặc mô tả..." class="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none">
                        </div>
                        <select id="dashboard-filter-select" class="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none">
                            <option value="all" ${this.filterStatus === 'all' ? 'selected' : ''}>Tất cả môn học</option>
                            <option value="html-app" ${this.filterStatus === 'html-app' ? 'selected' : ''}>Môn chạy file .HTML</option>
                            <option value="has-q" ${this.filterStatus === 'has-q' ? 'selected' : ''}>Môn chuẩn (có câu hỏi)</option>
                            <option value="empty" ${this.filterStatus === 'empty' ? 'selected' : ''}>Chưa có câu hỏi</option>
                        </select>
                    </div>

                    ${isAdmin ? `
                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                            <button type="button" data-action="open-html-subject" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-all">
                                <i class="fa-solid fa-file-code"></i> Tạo môn học bằng file .HTML
                            </button>
                            <button type="button" data-action="open-add-subject" class="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold flex items-center gap-2 shadow-sm transition-all">
                                <i class="fa-solid fa-plus"></i> Thêm môn chuẩn
                            </button>
                        </div>
                    ` : ''}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    ${cardsHtml}
                </div>
            </div>
        `;

        const searchInput = document.getElementById('dashboard-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchQuery = e.target.value;
                const pos = e.target.selectionStart;
                this.renderDashboard();
                const newInput = document.getElementById('dashboard-search-input');
                if (newInput) {
                    newInput.focus();
                    newInput.setSelectionRange(pos, pos);
                }
            });
        }

        const filterSelect = document.getElementById('dashboard-filter-select');
        if (filterSelect) {
            filterSelect.addEventListener('change', (e) => {
                this.filterStatus = e.target.value;
                this.renderDashboard();
            });
        }
    },

    renderHtmlSubjectColorPickers() {
        const colorGrid = document.getElementById('html-subject-colors-grid');
        if (!colorGrid) return;
        colorGrid.innerHTML = Object.entries(SUBJECT_COLORS).map(([key, val]) => {
            const active = this.selectedHtmlSubColor === key;
            return `
                <button type="button" data-pick-html-color="${key}" class="px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${active ? 'border-slate-900 dark:border-white ring-2 ring-emerald-500/30 bg-slate-50 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-700'}">
                    <span class="w-3 h-3 rounded-full ${val.badge}"></span>
                    <span>${val.name}</span>
                </button>
            `;
        }).join('');
    },

    openHtmlSubjectModal(subjectId = null) {
        if (!this.requireAdmin()) return;

        const titleEl = document.getElementById('html-subject-modal-title');
        const idInput = document.getElementById('html-sub-id');
        const nameInput = document.getElementById('html-sub-name');
        const descInput = document.getElementById('html-sub-desc');
        const codeInput = document.getElementById('html-sub-code');
        const fileInput = document.getElementById('html-sub-file-input');
        const statusEl = document.getElementById('html-sub-file-status');
        const sizeBadge = document.getElementById('html-sub-size-badge');

        fileInput.value = '';
        this.uploadedHtmlFileName = '';

        if (subjectId) {
            const sub = this.subjects.find(s => s.id === subjectId && s.type === 'html-app');
            if (!sub) return;
            titleEl.textContent = 'Cập nhật môn học file .HTML';
            idInput.value = sub.id;
            nameInput.value = sub.name;
            descInput.value = sub.description || '';
            codeInput.value = sub.htmlContent || '';
            this.selectedHtmlSubColor = sub.color || 'emerald';
            const sizeKb = (new Blob([sub.htmlContent || '']).size / 1024).toFixed(1);
            sizeBadge.textContent = `${sizeKb} KB`;
            statusEl.innerHTML = `
                <span><i class="fa-solid fa-file-code text-emerald-500 mr-1.5"></i>Đang chỉnh sửa mã nguồn HTML hiện có</span>
                <span class="font-mono text-[11px] font-bold">${sizeKb} KB</span>
            `;
        } else {
            titleEl.textContent = 'Tạo môn học bằng file .HTML';
            idInput.value = '';
            nameInput.value = '';
            descInput.value = '';
            codeInput.value = '';
            this.selectedHtmlSubColor = 'emerald';
            sizeBadge.textContent = '0 KB';
            statusEl.innerHTML = `
                <span><i class="fa-regular fa-file-code text-emerald-500 mr-1.5"></i>Chưa chọn file nào (chọn file hoặc dán mã HTML bên dưới)</span>
                <span id="html-sub-size-badge" class="font-mono text-[11px] text-slate-400">0 KB</span>
            `;
        }

        this.renderHtmlSubjectColorPickers();
        this.openModal('html-subject-modal');
    },

    async saveHtmlSubject(e) {
        e.preventDefault();
        if (!this.requireAdmin()) return;

        const id = document.getElementById('html-sub-id').value;
        const name = document.getElementById('html-sub-name').value.trim();
        const description = document.getElementById('html-sub-desc').value.trim();
        const htmlContent = document.getElementById('html-sub-code').value.trim();

        if (!name) {
            this.showToast('Vui lòng nhập tên môn học!', 'error');
            return;
        }
        if (!htmlContent) {
            this.showToast('Vui lòng chọn file .HTML hoặc dán mã HTML vào khung!', 'error');
            return;
        }

        const byteSize = new Blob([htmlContent]).size;
        if (byteSize > 950 * 1024) {
            this.showToast('Dung lượng file HTML vượt quá 950 KB (giới hạn Cloud Firestore). Vui lòng rút gọn bớt ảnh/font nhúng!', 'error');
            return;
        }

        const btn = document.getElementById('btn-save-html-subject');
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang lưu lên Cloud...';

        try {
            if (id) {
                const sub = this.subjects.find(s => s.id === id);
                if (sub) {
                    sub.type = 'html-app';
                    sub.name = name;
                    sub.description = description;
                    sub.color = this.selectedHtmlSubColor;
                    sub.htmlContent = htmlContent;
                    sub.fileName = this.uploadedHtmlFileName || sub.fileName || `${name}.html`;
                }
                this.showToast(`Đã cập nhật môn HTML "${name}" lên Cloud!`, 'success');
            } else {
                this.subjects.unshift({
                    id: 'html-sub-' + Date.now(),
                    type: 'html-app',
                    name,
                    description,
                    icon: 'fa-file-code',
                    color: this.selectedHtmlSubColor,
                    fileName: this.uploadedHtmlFileName || `${name}.html`,
                    htmlContent,
                    questions: []
                });
                this.showToast(`Đã tạo môn HTML "${name}" và đồng bộ lên Cloud!`, 'success');
            }

            await this.saveSubjects();
            this.closeModal('html-subject-modal');
            this.renderDashboard();
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Lưu &amp; Xuất bản môn HTML';
        }
    },

    renderRunHtmlSubjectView() {
        const container = document.getElementById('main-container');
        const sub = this.subjects.find(s => s.id === this.selectedSubjectId && s.type === 'html-app');
        if (!sub) {
            this.navigate('dashboard');
            return;
        }

        container.innerHTML = `
            <div class="space-y-4 fade-in">
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
                    <div class="flex items-center gap-3">
                        <button type="button" data-action="nav-dashboard" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors">
                            <i class="fa-solid fa-arrow-left"></i> Quay lại môn học
                        </button>
                        <div>
                            <div class="flex items-center gap-2">
                                <h2 class="font-bold text-slate-900 dark:text-white text-sm sm:text-base">${this.escapeHtml(sub.name)}</h2>
                                <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 uppercase">HTML App</span>
                            </div>
                            ${sub.description ? `<p class="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">${this.escapeHtml(sub.description)}</p>` : ''}
                        </div>
                    </div>

                    <div class="flex items-center gap-2">
                        ${this.isAdmin() ? `
                            <button type="button" data-action="open-html-subject" data-subject-id="${this.escapeHtml(sub.id)}" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5">
                                <i class="fa-solid fa-pen"></i> Sửa file
                            </button>
                        ` : ''}
                        <button type="button" data-action="fullscreen-html-frame" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm">
                            <i class="fa-solid fa-expand"></i> Toàn màn hình
                        </button>
                    </div>
                </div>

                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-md">
                    <iframe id="html-subject-runner-frame" class="w-full border-0 bg-white" style="height: calc(100vh - 175px); min-height: 580px;" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"></iframe>
                </div>
            </div>
        `;

        const iframe = document.getElementById('html-subject-runner-frame');
        if (iframe) {
            iframe.srcdoc = sub.htmlContent || '<h3>Không có nội dung HTML</h3>';
        }
    },

    toggleHtmlIframeFullscreen() {
        const iframe = document.getElementById('html-subject-runner-frame');
        if (!iframe) return;
        if (iframe.requestFullscreen) {
            iframe.requestFullscreen();
        } else {
            this.showToast('Trình duyệt không hỗ trợ phóng to tự động!', 'info');
        }
    },

    downloadRawHtmlSubject(subjectId) {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === subjectId && s.type === 'html-app');
        if (!sub || !sub.htmlContent) return;
        const fname = sub.fileName || `${sub.name}.html`;
        this.triggerDownloadFile(fname, sub.htmlContent, 'text/html;charset=utf-8');
        this.showToast(`Đã tải xuống file "${fname}".`, 'success');
    },

    renderSubjectModalPickers() {
        const iconGrid = document.getElementById('subject-icons-grid');
        if (iconGrid) {
            iconGrid.innerHTML = SUBJECT_ICONS.map(ic => {
                const active = this.selectedModalIcon === ic;
                return `
                    <button type="button" data-pick-icon="${ic}" class="h-10 rounded-xl border flex items-center justify-center transition-all ${active ? 'border-primary-600 bg-primary-50 text-primary-600 dark:bg-primary-900/40 dark:text-primary-400 ring-2 ring-primary-500/30' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}">
                        <i class="fa-solid ${ic}"></i>
                    </button>
                `;
            }).join('');
        }

        const colorGrid = document.getElementById('subject-colors-grid');
        if (colorGrid) {
            colorGrid.innerHTML = Object.entries(SUBJECT_COLORS).map(([key, val]) => {
                const active = this.selectedModalColor === key;
                return `
                    <button type="button" data-pick-color="${key}" class="px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${active ? 'border-slate-900 dark:border-white ring-2 ring-primary-500/30 bg-slate-50 dark:bg-slate-800' : 'border-slate-200 dark:border-slate-700'}">
                        <span class="w-3 h-3 rounded-full ${val.badge}"></span>
                        <span>${val.name}</span>
                    </button>
                `;
            }).join('');
        }
    },

    openSubjectModal(subjectId) {
        if (!this.requireAdmin()) return;

        const titleEl = document.getElementById('subject-modal-title');
        const idInput = document.getElementById('subject-id');
        const nameInput = document.getElementById('subject-name');
        const descInput = document.getElementById('subject-desc');
        const timeInput = document.getElementById('subject-default-time');

        if (subjectId) {
            const sub = this.subjects.find(s => s.id === subjectId);
            if (!sub) return;
            titleEl.textContent = 'Chỉnh sửa môn học';
            idInput.value = sub.id;
            nameInput.value = sub.name;
            descInput.value = sub.description || '';
            timeInput.value = sub.defaultTime || 15;
            this.selectedModalIcon = sub.icon || 'fa-book-open';
            this.selectedModalColor = sub.color || 'indigo';
        } else {
            titleEl.textContent = 'Thêm môn học chuẩn';
            idInput.value = '';
            nameInput.value = '';
            descInput.value = '';
            timeInput.value = 15;
            this.selectedModalIcon = 'fa-book-open';
            this.selectedModalColor = 'indigo';
        }

        this.renderSubjectModalPickers();
        this.openModal('subject-modal');
    },

    async saveSubject(e) {
        e.preventDefault();
        if (!this.requireAdmin()) return;

        const id = document.getElementById('subject-id').value;
        const name = document.getElementById('subject-name').value.trim();
        const description = document.getElementById('subject-desc').value.trim();
        const defaultTime = Math.max(1, parseInt(document.getElementById('subject-default-time').value, 10) || 15);

        if (!name) {
            this.showToast('Vui lòng nhập tên môn học!', 'error');
            return;
        }

        if (id) {
            const sub = this.subjects.find(s => s.id === id);
            if (sub) {
                sub.name = name;
                sub.description = description;
                sub.defaultTime = defaultTime;
                sub.icon = this.selectedModalIcon;
                sub.color = this.selectedModalColor;
                this.showToast(`Đã cập nhật môn học "${name}" lên Cloud.`, 'success');
            }
        } else {
            this.subjects.push({
                id: 'sub-' + Date.now(),
                type: 'standard',
                name,
                description,
                defaultTime,
                icon: this.selectedModalIcon,
                color: this.selectedModalColor,
                questions: []
            });
            this.showToast(`Đã tạo môn học mới "${name}" lên Cloud.`, 'success');
        }

        await this.saveSubjects();
        this.closeModal('subject-modal');
        this.renderDashboard();
    },

    deleteSubject(subjectId) {
        if (!this.requireAdmin()) return;
        const sub = this.subjects.find(s => s.id === subjectId);
        if (!sub) return;

        this.openConfirm(
            'Xóa môn học',
            `Bạn có chắc chắn muốn xóa môn "${sub.name}" khỏi hệ thống không?`,
            async () => {
                this.subjects = this.subjects.filter(s => s.id !== subjectId);
                await this.saveSubjects();
                this.showToast(`Đã xóa môn "${sub.name}".`, 'info');
                this.renderDashboard();
            }
        );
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
