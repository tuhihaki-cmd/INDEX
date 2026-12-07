import { storage } from "./firebase.js";
import { DEFAULT_SUBJECTS } from "./data.js";
import { authMethods } from "./auth.js";
import { subjectMethods } from "./subjects.js";
import { parserMethods } from "./parser.js";
import { quizMethods } from "./quiz.js";
import { initAIAssistant } from "./ai-assistant.js";

export const app = {
    subjects: [],
    history: [],
    currentUser: null,
    currentView: 'dashboard',
    selectedSubjectId: null,
    parsedValidQuestions: [],
    selectedModalIcon: 'fa-book-open',
    selectedModalColor: 'indigo',
    selectedHtmlSubColor: 'emerald',
    uploadedHtmlFileName: '',
    searchQuery: '',
    filterStatus: 'all',
    lastResult: null,
    confirmCallback: null,
    unsubSharedSubjects: null,
    aiAssistant: null,

    quizState: {
        subjectId: null,
        subjectName: '',
        mode: 'exam',
        questions: [],
        currentIndex: 0,
        userAnswers: {},
        flagged: {},
        startTime: null,
        timeLimitSec: 0,
        remainingSec: 0,
        timerInterval: null,
        isSubmitted: false
    },

    init() {
        this.loadTheme();
        this.renderSubjectModalPickers();
        this.renderHtmlSubjectColorPickers();
        this.bindEvents();
        this.aiAssistant = initAIAssistant(this);
        this.initFirebaseAuthListener();
    },

    bindEvents() {
        document.addEventListener('click', (e) => {
            const closeModalBtn = e.target.closest('[data-close-modal]');
            if (closeModalBtn) {
                this.closeModal(closeModalBtn.getAttribute('data-close-modal'));
                return;
            }

            const togglePwBtn = e.target.closest('[data-toggle-pw]');
            if (togglePwBtn) {
                this.togglePasswordVisibility(togglePwBtn.getAttribute('data-toggle-pw'), togglePwBtn);
                return;
            }

            const iconBtn = e.target.closest('[data-pick-icon]');
            if (iconBtn) {
                this.selectedModalIcon = iconBtn.getAttribute('data-pick-icon');
                this.renderSubjectModalPickers();
                return;
            }

            const colorBtn = e.target.closest('[data-pick-color]');
            if (colorBtn) {
                this.selectedModalColor = colorBtn.getAttribute('data-pick-color');
                this.renderSubjectModalPickers();
                return;
            }

            const htmlColorBtn = e.target.closest('[data-pick-html-color]');
            if (htmlColorBtn) {
                this.selectedHtmlSubColor = htmlColorBtn.getAttribute('data-pick-html-color');
                this.renderHtmlSubjectColorPickers();
                return;
            }

            const actionEl = e.target.closest('[data-action]');
            if (!actionEl) return;

            const action = actionEl.getAttribute('data-action');
            const subjectId = actionEl.getAttribute('data-subject-id');
            const questionId = actionEl.getAttribute('data-question-id');

            switch (action) {
                case 'nav-dashboard': this.navigate('dashboard'); break;
                case 'nav-history': this.navigate('history'); break;
                case 'nav-users': this.navigate('users'); break;
                case 'open-html-subject': this.openHtmlSubjectModal(subjectId || null); break;
                case 'run-html-subject': this.navigate('run-html', { subjectId }); break;
                case 'download-raw-html-subject': this.downloadRawHtmlSubject(subjectId); break;
                case 'open-upload': this.openUploadModal(subjectId || null); break;
                case 'open-backup': this.openBackupModal(); break;
                case 'toggle-theme': this.toggleTheme(); break;
                case 'logout': this.logout(); break;
                case 'auth-tab-login': this.switchAuthTab('login'); break;
                case 'auth-tab-register': this.switchAuthTab('register'); break;
                case 'open-add-subject': this.openSubjectModal(null); break;
                case 'edit-subject': this.openSubjectModal(subjectId); break;
                case 'delete-subject': this.deleteSubject(subjectId); break;
                case 'open-quiz-setup': this.openQuizSetup(subjectId); break;
                case 'manage-questions': this.navigate('manage-questions', { subjectId }); break;
                case 'export-subject-html': this.exportSubjectHtml(subjectId); break;
                case 'open-add-question': this.openQuestionModal(null); break;
                case 'edit-question': this.openQuestionModal(questionId); break;
                case 'delete-question': this.deleteQuestion(questionId); break;
                case 'delete-all-questions': this.deleteAllQuestionsOfSubject(); break;
                case 'fill-sample': this.fillSampleFormat(); break;
                case 'dl-sample-txt': this.downloadSampleTxt(); break;
                case 'confirm-upload': this.confirmUploadQuestions(); break;
                case 'start-quiz': this.startQuiz(); break;
                case 'select-option': {
                    const optIdx = parseInt(actionEl.getAttribute('data-opt-idx'), 10);
                    this.selectAnswer(optIdx);
                    break;
                }
                case 'jump-question': {
                    const qIdx = parseInt(actionEl.getAttribute('data-q-idx'), 10);
                    this.jumpToQuestion(qIdx);
                    break;
                }
                case 'prev-question': this.jumpToQuestion(this.quizState.currentIndex - 1); break;
                case 'next-question': this.jumpToQuestion(this.quizState.currentIndex + 1); break;
                case 'toggle-flag': this.toggleFlagQuestion(); break;
                case 'submit-quiz': this.confirmSubmitQuiz(); break;
                case 'quit-quiz': this.quitQuiz(); break;
                case 'retry-quiz': this.openQuizSetup(this.quizState.subjectId); break;
                case 'export-backup': this.exportAllData(); break;
                case 'reset-sample': this.resetToDefaultSample(); break;
                case 'clear-history': this.clearUserHistory(); break;
                case 'fullscreen-html-frame': this.toggleHtmlIframeFullscreen(); break;
            }
        });

        document.getElementById('login-form').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('register-form').addEventListener('submit', (e) => this.handleRegister(e));
        document.getElementById('html-subject-form').addEventListener('submit', (e) => this.saveHtmlSubject(e));
        document.getElementById('subject-form').addEventListener('submit', (e) => this.saveSubject(e));
        document.getElementById('question-form').addEventListener('submit', (e) => this.saveQuestion(e));

        document.getElementById('html-sub-file-input').addEventListener('change', (e) => {
            const file = e.target.files ? e.target.files[0] : null;
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                const content = ev.target.result || '';
                document.getElementById('html-sub-code').value = content;
                this.uploadedHtmlFileName = file.name;
                const sizeKb = (new Blob([content]).size / 1024).toFixed(1);
                document.getElementById('html-sub-size-badge').textContent = `${sizeKb} KB`;
                document.getElementById('html-sub-file-status').innerHTML = `
                    <span class="text-emerald-700 dark:text-emerald-300 font-semibold">
                        <i class="fa-solid fa-circle-check mr-1.5"></i>Đã nạp file: ${this.escapeHtml(file.name)}
                    </span>
                    <span class="font-mono text-[11px] font-bold text-emerald-600">${sizeKb} KB</span>
                `;
                const nameInput = document.getElementById('html-sub-name');
                if (!nameInput.value.trim()) {
                    nameInput.value = file.name.replace(/\.html?$/i, '');
                }
                this.showToast(`Đã nạp file "${file.name}" (${sizeKb} KB) sẵn sàng chạy!`, 'success');
            };
            reader.readAsText(file, 'UTF-8');
        });

        document.getElementById('html-sub-code').addEventListener('input', (e) => {
            const sizeKb = (new Blob([e.target.value]).size / 1024).toFixed(1);
            document.getElementById('html-sub-size-badge').textContent = `${sizeKb} KB`;
        });

        document.querySelectorAll('input[name="quiz-mode"]').forEach(radio => {
            radio.addEventListener('change', () => this.toggleTimerInput());
        });

        document.getElementById('upload-file-input').addEventListener('change', (e) => this.handleFileUpload(e));
        document.getElementById('upload-raw-text').addEventListener('input', () => this.parseUploadPreview());

        const dropzone = document.getElementById('upload-dropzone');
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('ring-2', 'ring-primary-500');
        });
        dropzone.addEventListener('dragleave', () => {
            dropzone.classList.remove('ring-2', 'ring-primary-500');
        });
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('ring-2', 'ring-primary-500');
            const file = e.dataTransfer && e.dataTransfer.files ? e.dataTransfer.files[0] : null;
            if (file) this.readUploadedFile(file);
        });

        document.getElementById('backup-import-input').addEventListener('change', (e) => this.importBackupData(e));

        document.getElementById('confirm-ok-btn').addEventListener('click', () => {
            const cb = this.confirmCallback;
            this.closeModal('confirm-modal');
            if (typeof cb === 'function') cb();
        });

        document.addEventListener('keydown', (e) => {
            if (this.currentView !== 'quiz' || this.quizState.isSubmitted) return;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;

            if (e.key === 'ArrowRight') this.jumpToQuestion(this.quizState.currentIndex + 1);
            else if (e.key === 'ArrowLeft') this.jumpToQuestion(this.quizState.currentIndex - 1);
            else if (['1', '2', '3', '4'].includes(e.key)) this.selectAnswer(parseInt(e.key, 10) - 1);
        });
    },

    navigate(view, params = {}) {
        if (!this.currentUser) return;

        if ((view === 'manage-questions' || view === 'users') && !this.isAdmin()) {
            this.showToast('Bạn không có quyền truy cập khu vực quản trị!', 'error');
            view = 'dashboard';
        }

        if (this.quizState.timerInterval && view !== 'quiz') {
            clearInterval(this.quizState.timerInterval);
            this.quizState.timerInterval = null;
        }

        this.currentView = view;
        if (params.subjectId) {
            this.selectedSubjectId = params.subjectId;
        }

        if (this.aiAssistant) {
            this.aiAssistant.onViewChange(view, this.quizState.mode);
        }

        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('bg-primary-50', 'text-primary-700', 'dark:bg-primary-900/40', 'dark:text-primary-300', 'font-semibold');
            btn.classList.add('text-slate-600', 'dark:text-slate-300');
        });
        const activeNav = document.getElementById(`nav-${view}`);
        if (activeNav) {
            activeNav.classList.add('bg-primary-50', 'text-primary-700', 'dark:bg-primary-900/40', 'dark:text-primary-300', 'font-semibold');
            activeNav.classList.remove('text-slate-600', 'dark:text-slate-300');
        }

        switch (view) {
            case 'dashboard': this.renderDashboard(); break;
            case 'manage-questions': this.renderManageQuestions(); break;
            case 'run-html': this.renderRunHtmlSubjectView(); break;
            case 'quiz': this.renderQuizView(); break;
            case 'result': this.renderResultView(); break;
            case 'history': this.renderHistoryView(); break;
            case 'users': this.renderUsersView(); break;
        }
    },

    openBackupModal() {
        if (!this.requireAdmin()) return;
        this.openModal('backup-modal');
    },

    exportAllData() {
        if (!this.requireAdmin()) return;
        const payload = {
            app: 'QuizMaster VN (Firebase Cloud)',
            exportedAt: new Date().toISOString(),
            subjects: this.subjects
        };
        this.triggerDownloadFile(
            `quizmaster-cloud-backup-${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(payload, null, 2),
            'application/json;charset=utf-8'
        );
        this.showToast('Đã xuất file sao lưu JSON thành công!', 'success');
    },

    importBackupData(e) {
        if (!this.requireAdmin()) return;
        const file = e.target.files ? e.target.files[0] : null;
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const data = JSON.parse(ev.target.result);
                if (!Array.isArray(data.subjects)) throw new Error('Cấu trúc file sao lưu không hợp lệ.');
                this.subjects = data.subjects;
                await this.saveSubjects();
                this.closeModal('backup-modal');
                this.showToast('Khôi phục dữ liệu từ file sao lưu lên Cloud thành công!', 'success');
                this.renderDashboard();
            } catch (err) {
                this.showToast('File sao lưu JSON không hợp lệ hoặc bị hỏng!', 'error');
            }
        };
        reader.readAsText(file, 'UTF-8');
        e.target.value = '';
    },

    resetToDefaultSample() {
        if (!this.requireAdmin()) return;
        this.openConfirm(
            'Khôi phục 4 môn mẫu ban đầu',
            'Thao tác này sẽ thay thế danh sách môn học hiện tại trên Cloud bằng 4 môn mẫu (Toán, Tiếng Anh, Lịch Sử, Tin Học). Tiếp tục?',
            async () => {
                this.subjects = JSON.parse(JSON.stringify(DEFAULT_SUBJECTS));
                await this.saveSubjects();
                this.closeModal('backup-modal');
                this.showToast('Đã khôi phục 4 môn học mẫu ban đầu lên Cloud.', 'success');
                this.renderDashboard();
            }
        );
    },

    loadTheme() {
        const savedTheme = storage.getItem('qm_theme');
        if (savedTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    },

    toggleTheme() {
        const isDark = document.documentElement.classList.toggle('dark');
        storage.setItem('qm_theme', isDark ? 'dark' : 'light');
    },

    openModal(id) {
        const el = document.getElementById(id);
        if (el) { el.classList.remove('hidden'); el.classList.add('flex'); }
    },

    closeModal(id) {
        const el = document.getElementById(id);
        if (el) { el.classList.add('hidden'); el.classList.remove('flex'); }
    },

    openConfirm(title, message, onConfirm) {
        document.getElementById('confirm-title').textContent = title;
        document.getElementById('confirm-message').textContent = message;
        this.confirmCallback = onConfirm;
        this.openModal('confirm-modal');
    },

    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        const styles = {
            success: 'bg-emerald-600 text-white',
            error: 'bg-rose-600 text-white',
            warning: 'bg-amber-500 text-white',
            info: 'bg-slate-800 text-white dark:bg-slate-700'
        };
        const icons = {
            success: 'fa-circle-check',
            error: 'fa-circle-xmark',
            warning: 'fa-triangle-exclamation',
            info: 'fa-circle-info'
        };

        toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2.5 fade-in ${styles[type] || styles.info}`;
        toast.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${this.escapeHtml(message)}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.25s ease';
            setTimeout(() => toast.remove(), 260);
        }, 3200);
    },

    escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    shuffleArray(arr) {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    },

    formatDuration(totalSec) {
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    },

    triggerDownloadFile(filename, content, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 500);
    }
};

Object.assign(app, authMethods, subjectMethods, parserMethods, quizMethods);

window.addEventListener('DOMContentLoaded', () => {
    app.init();
});
