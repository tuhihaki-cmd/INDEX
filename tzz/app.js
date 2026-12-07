import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
    getAuth,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { initAIAssistant } from "./ai-assistant.js";

// Cấu hình Firebase dự án INDERX (inderx-a5c48)
const firebaseConfig = {
    apiKey: "AIzaSyBh2p4REQYE7Pr4kBHH4X4xe9GXNGb1yRQ",
    authDomain: "inderx-a5c48.firebaseapp.com",
    projectId: "inderx-a5c48",
    storageBucket: "inderx-a5c48.firebasestorage.app",
    messagingSenderId: "1018311845588",
    appId: "1:1018311845588:web:9ebce67c6c4edebcc83d41",
    measurementId: "G-WQLF2C2TZJ"
};

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);

const ADMIN_USERNAME = 'tuhihaki';
const USERNAME_DOMAIN = '@quizmaster.vn';

function usernameToEmail(username) {
    const clean = String(username || '').trim().toLowerCase();
    return clean.includes('@') ? clean : `${clean}${USERNAME_DOMAIN}`;
}

function emailToUsername(email) {
    const clean = String(email || '').trim().toLowerCase();
    return clean.endsWith(USERNAME_DOMAIN) ? clean.slice(0, -USERNAME_DOMAIN.length) : clean;
}

class SafeStorage {
    constructor() {
        this.memoryStore = {};
        this.isLocalAvailable = this._checkAvailability();
    }
    _checkAvailability() {
        try {
            const testKey = '__qm_storage_test__';
            window.localStorage.setItem(testKey, '1');
            window.localStorage.removeItem(testKey);
            return true;
        } catch (e) {
            return false;
        }
    }
    getItem(key) {
        try {
            if (this.isLocalAvailable) return window.localStorage.getItem(key);
        } catch (e) {
            this.isLocalAvailable = false;
        }
        return Object.prototype.hasOwnProperty.call(this.memoryStore, key) ? this.memoryStore[key] : null;
    }
    setItem(key, value) {
        this.memoryStore[key] = String(value);
        try {
            if (this.isLocalAvailable) window.localStorage.setItem(key, String(value));
        } catch (e) {
            this.isLocalAvailable = false;
        }
    }
}

const storage = new SafeStorage();

const DEFAULT_SUBJECTS = [
    {
        id: 'sub-toan',
        type: 'standard',
        name: 'Toán Học',
        description: 'Đại số, Giải tích & Hình học không gian THPT',
        icon: 'fa-calculator',
        color: 'indigo',
        defaultTime: 15,
        questions: [
            {
                id: 'q-toan-1',
                question: 'Đạo hàm của hàm số y = x³ - 3x² + 2 là:',
                options: ["y' = 3x² - 6x", "y' = 3x² - 3x", "y' = x² - 6x", "y' = 3x² - 6x + 2"],
                correctIndex: 0,
                explanation: "Áp dụng công thức (xⁿ)' = n.xⁿ⁻¹, ta có (x³)' = 3x², (-3x²)' = -6x và (2)' = 0."
            },
            {
                id: 'q-toan-2',
                question: 'Hàm số y = (2x - 1)/(x + 1) có đường tiệm cận ngang là:',
                options: ['y = -1', 'y = 2', 'x = -1', 'y = 1/2'],
                correctIndex: 1,
                explanation: 'Giới hạn của y khi x tiến tới vô cùng bằng tỷ số hệ số bậc cao nhất của tử và mẫu: 2/1 = 2.'
            },
            {
                id: 'q-toan-3',
                question: 'Giá trị cực tiểu của hàm số y = x³ - 3x + 2 bằng bao nhiêu?',
                options: ['4', '1', '0', '-1'],
                correctIndex: 2,
                explanation: "y' = 3x² - 3 = 0 ⇔ x = ±1. Tại x = 1 (điểm cực tiểu), giá trị cực tiểu y(1) = 1 - 3 + 2 = 0."
            },
            {
                id: 'q-toan-4',
                question: 'Tập nghiệm của bất phương trình log₂(x - 1) < 3 là:',
                options: ['(1; 9)', '(-∞; 9)', '(1; 7)', '(0; 9)'],
                correctIndex: 0,
                explanation: 'Điều kiện x > 1. Bất phương trình ⇔ x - 1 < 2³ = 8 ⇔ x < 9. Kết hợp điều kiện ta được (1; 9).'
            },
            {
                id: 'q-toan-5',
                question: 'Thể tích khối chóp có diện tích đáy B = 6 và chiều cao h = 4 bằng:',
                options: ['24', '12', '8', '10'],
                correctIndex: 2,
                explanation: 'Thể tích khối chóp V = (1/3).B.h = (1/3).6.4 = 8.'
            }
        ]
    },
    {
        id: 'sub-anh',
        type: 'standard',
        name: 'Tiếng Anh',
        description: 'Ngữ pháp, Từ vựng & Cấu trúc câu trọng tâm',
        icon: 'fa-language',
        color: 'emerald',
        defaultTime: 15,
        questions: [
            {
                id: 'q-anh-1',
                question: 'If I _____ you, I would accept that job offer immediately.',
                options: ['am', 'was', 'were', 'have been'],
                correctIndex: 2,
                explanation: 'Câu điều kiện loại 2 diễn tả giả định không có thật ở hiện tại, động từ "to be" chia là "were" cho tất cả các ngôi.'
            },
            {
                id: 'q-anh-2',
                question: 'By the time we arrived at the cinema, the film _____.',
                options: ['already started', 'had already started', 'has already started', 'was starting'],
                correctIndex: 1,
                explanation: 'Hành động xảy ra trước một hành động khác trong quá khứ (arrived) dùng thì Quá khứ hoàn thành (had + V3/ed).'
            },
            {
                id: 'q-anh-3',
                question: 'She is very interested _____ learning foreign languages.',
                options: ['on', 'at', 'in', 'with'],
                correctIndex: 2,
                explanation: 'Cấu trúc cố định: to be interested in + V-ing/Noun (quan tâm, thích thú điều gì).'
            },
            {
                id: 'q-anh-4',
                question: 'The man _____ is standing over there is my English teacher.',
                options: ['whom', 'which', 'who', 'whose'],
                correctIndex: 2,
                explanation: 'Đại từ quan hệ "who" thay thế cho danh từ chỉ người (The man) và làm chủ ngữ cho động từ "is standing".'
            },
            {
                id: 'q-anh-5',
                question: 'We should _____ plastic bags to protect the environment.',
                options: ['reduce', 'increase', 'produce', 'waste'],
                correctIndex: 0,
                explanation: '"Reduce" nghĩa là cắt giảm, phù hợp với ngữ cảnh giảm thiểu túi nilon để bảo vệ môi trường.'
            }
        ]
    },
    {
        id: 'sub-su',
        type: 'standard',
        name: 'Lịch Sử',
        description: 'Lịch sử Việt Nam & Lịch sử Thế giới hiện đại',
        icon: 'fa-landmark',
        color: 'amber',
        defaultTime: 15,
        questions: [
            {
                id: 'q-su-1',
                question: 'Chiến dịch Điện Biên Phủ năm 1954 diễn ra trong bao nhiêu ngày đêm?',
                options: ['54 ngày đêm', '56 ngày đêm', '60 ngày đêm', '12 ngày đêm'],
                correctIndex: 1,
                explanation: 'Chiến dịch Điện Biên Phủ bắt đầu từ ngày 13/3/1954 và kết thúc thắng lợi vào chiều 7/5/1954 (56 ngày đêm).'
            },
            {
                id: 'q-su-2',
                question: 'Hiệp định Giơ-ne-vơ về chấm dứt chiến tranh, lập lại hòa bình ở Đông Dương được ký kết vào ngày nào?',
                options: ['07/05/1954', '21/07/1954', '27/01/1973', '30/04/1975'],
                correctIndex: 1,
                explanation: 'Hiệp định Giơ-ne-vơ được ký kết vào ngày 21/7/1954, công nhận độc lập, chủ quyền và toàn vẹn lãnh thổ của Việt Nam.'
            },
            {
                id: 'q-su-3',
                question: 'Ai là người soạn thảo bản Tuyên ngôn Độc lập khai sinh ra nước Việt Nam Dân chủ Cộng hòa?',
                options: ['Trường Chinh', 'Phạm Văn Đồng', 'Hồ Chí Minh', 'Võ Nguyên Giáp'],
                correctIndex: 2,
                explanation: 'Chủ tịch Hồ Chí Minh soạn thảo và đọc bản Tuyên ngôn Độc lập tại Quảng trường Ba Đình ngày 2/9/1945.'
            },
            {
                id: 'q-su-4',
                question: 'Phong trào "Đồng khởi" (1959 - 1960) nổ ra tiêu biểu nhất ở tỉnh nào?',
                options: ['Bến Tre', 'Tây Ninh', 'Long An', 'Quảng Nam'],
                correctIndex: 0,
                explanation: 'Phong trào Đồng khởi nổ ra lẻ tẻ ở Vĩnh Thạnh, Bác Ái rồi bùng lên mạnh mẽ nhất ở Mỏ Cày (Bến Tre).'
            },
            {
                id: 'q-su-5',
                question: 'Hiệp hội các quốc gia Đông Nam Á (ASEAN) được thành lập vào năm nào?',
                options: ['1965', '1967', '1976', '1995'],
                correctIndex: 1,
                explanation: 'ASEAN được thành lập ngày 8/8/1967 tại Băng Cốc (Thái Lan) với 5 quốc gia sáng lập ban đầu.'
            }
        ]
    },
    {
        id: 'sub-tin',
        type: 'standard',
        name: 'Tin Học',
        description: 'Khoa học máy tính, Lập trình & Mạng máy tính',
        icon: 'fa-laptop-code',
        color: 'purple',
        defaultTime: 15,
        questions: [
            {
                id: 'q-tin-1',
                question: 'Trong HTML, thẻ nào được sử dụng để tạo một siêu liên kết (hyperlink)?',
                options: ['<link>', '<a>', '<href>', '<url>'],
                correctIndex: 1,
                explanation: 'Thẻ <a> (anchor) kết hợp với thuộc tính href dùng để tạo liên kết tới trang web hoặc tài nguyên khác.'
            },
            {
                id: 'q-tin-2',
                question: 'Độ phức tạp thời gian trung bình của thuật toán tìm kiếm nhị phân (Binary Search) là:',
                options: ['O(n)', 'O(n²)', 'O(log n)', 'O(1)'],
                correctIndex: 2,
                explanation: 'Mỗi bước tìm kiếm nhị phân chia đôi không gian tìm kiếm đã sắp xếp nên độ phức tạp là O(log₂n).'
            },
            {
                id: 'q-tin-3',
                question: 'Giao thức nào sau đây được dùng để truyền tải trang web bảo mật qua Internet?',
                options: ['FTP', 'SMTP', 'HTTPS', 'POP3'],
                correctIndex: 2,
                explanation: 'HTTPS (Hypertext Transfer Protocol Secure) là giao thức truyền tải siêu văn bản có mã hóa SSL/TLS.'
            },
            {
                id: 'q-tin-4',
                question: 'Trong hệ nhị phân, số thập phân 10 được biểu diễn là:',
                options: ['1010', '1100', '1001', '1110'],
                correctIndex: 0,
                explanation: '10 = 8 + 2 = 1×2³ + 0×2² + 1×2¹ + 0×2⁰ = 1010₂.'
            },
            {
                id: 'q-tin-5',
                question: 'Trong cơ sở dữ liệu quan hệ, khóa chính (Primary Key) có đặc điểm gì?',
                options: ['Có thể chứa giá trị NULL', 'Giá trị có thể trùng lặp', 'Xác định duy nhất mỗi bản ghi và không NULL', 'Chỉ được phép là kiểu số nguyên'],
                correctIndex: 2,
                explanation: 'Khóa chính dùng để định danh duy nhất từng bản ghi trong bảng nên bắt buộc không trùng lặp và không rỗng (NOT NULL).'
            }
        ]
    }
];

const SUBJECT_COLORS = {
    indigo: { name: 'Chàm (Indigo)', bg: 'bg-indigo-100 dark:bg-indigo-900/40', text: 'text-indigo-600 dark:text-indigo-400', badge: 'bg-indigo-600' },
    emerald: { name: 'Xanh ngọc', bg: 'bg-emerald-100 dark:bg-emerald-900/40', text: 'text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-600' },
    amber: { name: 'Vàng cam', bg: 'bg-amber-100 dark:bg-amber-900/40', text: 'text-amber-600 dark:text-amber-400', badge: 'bg-amber-500' },
    purple: { name: 'Tím', bg: 'bg-purple-100 dark:bg-purple-900/40', text: 'text-purple-600 dark:text-purple-400', badge: 'bg-purple-600' },
    rose: { name: 'Đỏ hồng', bg: 'bg-rose-100 dark:bg-rose-900/40', text: 'text-rose-600 dark:text-rose-400', badge: 'bg-rose-600' },
    cyan: { name: 'Xanh lơ', bg: 'bg-cyan-100 dark:bg-cyan-900/40', text: 'text-cyan-600 dark:text-cyan-400', badge: 'bg-cyan-600' }
};

const SUBJECT_ICONS = [
    'fa-book-open', 'fa-calculator', 'fa-language', 'fa-landmark', 'fa-laptop-code', 'fa-atom',
    'fa-flask', 'fa-earth-asia', 'fa-scale-balanced', 'fa-stethoscope', 'fa-briefcase', 'fa-music'
];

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

    initFirebaseAuthListener() {
        onAuthStateChanged(auth, async (fbUser) => {
            if (this.unsubSharedSubjects) {
                this.unsubSharedSubjects();
                this.unsubSharedSubjects = null;
            }

            if (!fbUser) {
                this.currentUser = null;
                this.subjects = [];
                this.history = [];
                this.checkAuthAndRender();
                return;
            }

            const uname = emailToUsername(fbUser.email);
            const isAdminUser = uname === ADMIN_USERNAME;

            const userRef = doc(db, 'users', fbUser.uid);
            try {
                const userSnap = await getDoc(userRef);
                if (!userSnap.exists()) {
                    const initialProfile = {
                        uid: fbUser.uid,
                        username: uname,
                        fullName: isAdminUser ? 'Quản trị viên (Tuhihaki)' : uname,
                        role: isAdminUser ? 'admin' : 'member',
                        createdAt: new Date().toLocaleDateString('vi-VN'),
                        history: []
                    };
                    await setDoc(userRef, initialProfile);
                    this.currentUser = initialProfile;
                    this.history = [];
                } else {
                    const data = userSnap.data();
                    this.currentUser = {
                        uid: fbUser.uid,
                        username: data.username || uname,
                        fullName: data.fullName || uname,
                        role: isAdminUser ? 'admin' : 'member',
                        createdAt: data.createdAt || '—'
                    };
                    this.history = Array.isArray(data.history) ? data.history : [];
                }
            } catch (err) {
                console.error('Lỗi tải hồ sơ người dùng:', err);
                this.currentUser = {
                    uid: fbUser.uid,
                    username: uname,
                    fullName: uname,
                    role: isAdminUser ? 'admin' : 'member',
                    createdAt: '—'
                };
                this.history = [];
            }

            const bankRef = doc(db, 'shared_data', 'subjects_bank');
            let firstLoadDone = false;

            this.unsubSharedSubjects = onSnapshot(bankRef, async (docSnap) => {
                if (!docSnap.exists()) {
                    this.subjects = JSON.parse(JSON.stringify(DEFAULT_SUBJECTS));
                    if (this.isAdmin()) {
                        try {
                            await setDoc(bankRef, {
                                subjects: this.subjects,
                                updatedAt: new Date().toISOString()
                            });
                        } catch (e) { /* Chờ quyền ghi */ }
                    }
                } else {
                    const data = docSnap.data();
                    this.subjects = Array.isArray(data.subjects) ? data.subjects : [];
                }

                if (!firstLoadDone) {
                    firstLoadDone = true;
                    this.checkAuthAndRender();
                } else if (this.currentView === 'dashboard') {
                    this.renderDashboard();
                } else if (this.currentView === 'manage-questions') {
                    this.renderManageQuestions();
                }
            }, (err) => {
                console.error('Lỗi đồng bộ Firestore:', err);
                this.showToast('Lỗi đồng bộ đám mây: Hãy kiểm tra Quy tắc (Rules) trong Firestore!', 'error');
                if (!firstLoadDone) {
                    firstLoadDone = true;
                    this.subjects = JSON.parse(JSON.stringify(DEFAULT_SUBJECTS));
                    this.checkAuthAndRender();
                }
            });
        });
    },

    async saveSubjects() {
        if (!this.requireAdmin()) return;
        try {
            const bankRef = doc(db, 'shared_data', 'subjects_bank');
            await setDoc(bankRef, {
                subjects: this.subjects,
                updatedAt: new Date().toISOString()
            });
        } catch (err) {
            console.error('Lỗi lưu môn học lên Cloud:', err);
            this.showToast('Không thể lưu lên Cloud (kiểm tra kích thước file < 900KB hoặc Rules Firebase)!', 'error');
        }
    },

    async saveHistory() {
        if (!this.currentUser || !this.currentUser.uid) return;
        try {
            const userRef = doc(db, 'users', this.currentUser.uid);
            await setDoc(userRef, {
                uid: this.currentUser.uid,
                username: this.currentUser.username,
                fullName: this.currentUser.fullName,
                role: this.currentUser.role,
                createdAt: this.currentUser.createdAt,
                history: this.history
            }, { merge: true });
        } catch (err) {
            console.error('Lỗi lưu lịch sử lên Cloud:', err);
        }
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

    isAdmin() {
        return Boolean(
            this.currentUser &&
            this.currentUser.username &&
            this.currentUser.username.toLowerCase() === ADMIN_USERNAME
        );
    },

    requireAdmin() {
        if (!this.isAdmin()) {
            this.showToast('Truy cập bị từ chối: Chức năng chỉ dành cho Quản trị viên!', 'error');
            return false;
        }
        return true;
    },

    checkAuthAndRender() {
        const authScreen = document.getElementById('auth-screen');
        const appHeader = document.getElementById('app-header');

        if (!this.currentUser) {
            authScreen.classList.remove('hidden');
            authScreen.classList.add('flex');
            appHeader.classList.add('hidden');
            document.getElementById('main-container').innerHTML = '';
            if (this.aiAssistant) this.aiAssistant.onAuthChange(null);
            return;
        }

        authScreen.classList.add('hidden');
        authScreen.classList.remove('flex');
        appHeader.classList.remove('hidden');

        document.getElementById('header-user-fullname').textContent = this.currentUser.fullName || this.currentUser.username;
        const roleBadge = document.getElementById('header-role-badge');
        if (this.isAdmin()) {
            roleBadge.textContent = 'ADMIN';
            roleBadge.className = 'text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800 uppercase tracking-wider mt-0.5';
        } else {
            roleBadge.textContent = 'MEMBER';
            roleBadge.className = 'text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800 uppercase tracking-wider mt-0.5';
        }

        document.querySelectorAll('.admin-only').forEach(el => {
            if (this.isAdmin()) el.classList.remove('hidden');
            else el.classList.add('hidden');
        });

        if (this.aiAssistant) this.aiAssistant.onAuthChange(this.currentUser);
        this.navigate('dashboard');
    },

    switchAuthTab(tab) {
        const loginForm = document.getElementById('login-form');
        const regForm = document.getElementById('register-form');
        const loginBtn = document.getElementById('tab-login-btn');
        const regBtn = document.getElementById('tab-register-btn');

        if (tab === 'login') {
            loginForm.classList.remove('hidden');
            regForm.classList.add('hidden');
            loginBtn.className = 'py-2 rounded-lg text-sm font-semibold bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-sm transition-all';
            regBtn.className = 'py-2 rounded-lg text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all';
        } else {
            loginForm.classList.add('hidden');
            regForm.classList.remove('hidden');
            regBtn.className = 'py-2 rounded-lg text-sm font-semibold bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm transition-all';
            loginBtn.className = 'py-2 rounded-lg text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all';
        }
    },

    togglePasswordVisibility(inputId, btn) {
        const input = document.getElementById(inputId);
        if (!input) return;
        const icon = btn.querySelector('i');
        if (input.type === 'password') {
            input.type = 'text';
            if (icon) { icon.classList.remove('fa-eye'); icon.classList.add('fa-eye-slash'); }
        } else {
            input.type = 'password';
            if (icon) { icon.classList.remove('fa-eye-slash'); icon.classList.add('fa-eye'); }
        }
    },

    async handleLogin(e) {
        e.preventDefault();
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;
        const btn = document.getElementById('btn-login-submit');

        if (!username || !password) return;

        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang đăng nhập...';

        try {
            const email = usernameToEmail(username);
            await signInWithEmailAndPassword(auth, email, password);
            document.getElementById('login-form').reset();
            this.showToast(`Đăng nhập thành công!`, 'success');
        } catch (err) {
            let msg = 'Tên đăng nhập hoặc mật khẩu không chính xác!';
            if (err.code === 'auth/too-many-requests') {
                msg = 'Thử đăng nhập sai quá nhiều lần. Vui lòng đợi ít phút!';
            } else if (err.code === 'auth/network-request-failed') {
                msg = 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet!';
            }
            this.showToast(msg, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Đăng nhập hệ thống';
        }
    },

    async handleRegister(e) {
        e.preventDefault();
        const fullName = document.getElementById('reg-fullname').value.trim();
        const username = document.getElementById('reg-username').value.trim();
        const password = document.getElementById('reg-password').value;
        const confirmPw = document.getElementById('reg-confirm-password').value;
        const btn = document.getElementById('btn-register-submit');

        if (!fullName || !username) {
            this.showToast('Vui lòng nhập đầy đủ họ tên và tên đăng nhập!', 'error');
            return;
        }
        if (/\s/.test(username) || !/^[a-zA-Z0-9._-]+$/.test(username)) {
            this.showToast('Tên đăng nhập chỉ gồm chữ cái không dấu, số, dấu chấm hoặc gạch dưới!', 'error');
            return;
        }
        if (password.length < 6) {
            this.showToast('Mật khẩu phải có ít nhất 6 ký tự!', 'error');
            return;
        }
        if (password !== confirmPw) {
            this.showToast('Mật khẩu xác nhận không khớp!', 'error');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Đang tạo tài khoản...';

        try {
            const email = usernameToEmail(username);
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            const isAdminUser = username.toLowerCase() === ADMIN_USERNAME;

            const profileData = {
                uid: cred.user.uid,
                username: username.toLowerCase(),
                fullName: isAdminUser ? 'Quản trị viên (Tuhihaki)' : fullName,
                role: isAdminUser ? 'admin' : 'member',
                createdAt: new Date().toLocaleDateString('vi-VN'),
                history: []
            };

            await setDoc(doc(db, 'users', cred.user.uid), profileData);
            document.getElementById('register-form').reset();
            this.showToast(`Đăng ký thành công! Chào mừng ${profileData.fullName}.`, 'success');
        } catch (err) {
            let msg = 'Không thể tạo tài khoản. Vui lòng thử lại!';
            if (err.code === 'auth/email-already-in-use') {
                msg = 'Tên đăng nhập này đã được đăng ký, vui lòng chọn tên khác!';
            } else if (err.code === 'auth/weak-password') {
                msg = 'Mật khẩu quá yếu (cần tối thiểu 6 ký tự)!';
            }
            this.showToast(msg, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Tạo tài khoản Thành viên';
        }
    },

    async logout() {
        if (this.quizState.timerInterval) {
            clearInterval(this.quizState.timerInterval);
            this.quizState.timerInterval = null;
        }
        try {
            await signOut(auth);
            this.switchAuthTab('login');
            this.showToast('Đã đăng xuất khỏi hệ thống.', 'info');
        } catch (e) {
            this.showToast('Lỗi khi đăng xuất!', 'error');
        }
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
        const rawQuestions = [];
        let current = null;
        let bulkAnswers = [];
        const letterToIdx = { A: 0, B: 1, C: 2, D: 3 };

        const pushCurrent = () => {
            if (!current) return;
            rawQuestions.push(current);
            current = null;
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // 1. Nhận diện dòng giải thích
            const expMatch = line.match(/^(?:Giải\s*thích|Lời\s*giải|Explanation)\s*[:\.\-]\s*(.+)$/i);
            if (expMatch && current) {
                current.explanation = expMatch[1].trim();
                continue;
            }

            // 2. Nhận diện dòng Đáp án (1 đáp án lẻ HOẶC danh sách đáp án cuối đề: Đáp án : A B C B D C)
            const ansLineMatch = line.match(/^(?:Bảng\s*)?(?:Đáp\s*án(?:\s*đúng)?|Answer|Key)\s*[:\.\-]\s*(.+)$/i);
            if (ansLineMatch) {
                const ansBody = ansLineMatch[1].trim();
                // Tách toàn bộ chữ cái A, B, C, D độc lập (hỗ trợ cả "A B C D", "A, B, C, D", "1.A 2.B 3.C 4.D")
                const tokens = ansBody.match(/(?:^|[\s,;|\-\.])(?:\d+\s*[\.\:\-\)]?\s*)?([A-D])(?=$|[\s,;|\-\.])/gi);

                if (tokens && tokens.length > 1) {
                    pushCurrent();
                    tokens.forEach(tok => {
                        const letterMatch = tok.match(/([A-D])\s*$/i);
                        if (letterMatch) {
                            bulkAnswers.push(letterToIdx[letterMatch[1].toUpperCase()]);
                        }
                    });
                    continue;
                } else if (tokens && tokens.length === 1 && current) {
                    const letterMatch = tokens[0].match(/([A-D])\s*$/i);
                    if (letterMatch) {
                        current.correctIndex = letterToIdx[letterMatch[1].toUpperCase()];
                    }
                    continue;
                }
            }

            // 3. Nếu đang ở cuối đề (đã có dòng Đáp án tổng hợp) mà còn các dòng A B C D nối tiếp bên dưới
            if (!current && bulkAnswers.length > 0 && /^(?:(?:\d+\s*[\.\:\-\)]?\s*)?[A-D][\s,;|\-\.]*)+$/i.test(line)) {
                const extraTokens = line.match(/([A-D])/gi);
                if (extraTokens) {
                    extraTokens.forEach(ch => bulkAnswers.push(letterToIdx[ch.toUpperCase()]));
                }
                continue;
            }

            // 4. Nhận diện các phương án A, B, C, D (không dùng dấu sao *)
            const optMatch = line.match(/^([A-D])[\.\)\:]\s*(.+)$/i);
            if (optMatch && current) {
                const letter = optMatch[1].toUpperCase();
                const optText = optMatch[2].trim();
                const idx = letterToIdx[letter];

                const inlineSplit = line.split(/(?=[A-D][\.\)\:]\s+)/);
                if (inlineSplit.length > 1) {
                    inlineSplit.forEach(part => {
                        const m = part.trim().match(/^([A-D])[\.\)\:]\s*(.+)$/i);
                        if (m) {
                            const pIdx = letterToIdx[m[1].toUpperCase()];
                            current.options[pIdx] = m[2].trim();
                        }
                    });
                } else {
                    current.options[idx] = optText;
                }
                continue;
            }

            // 5. Nhận diện bắt đầu câu hỏi (hỗ trợ cả "Câu 1: ...", "Câu 1. ...", "Câu 1 ...", "1. ...")
            const qStartMatch = line.match(/^(?:Câu(?:\s*hỏi)?|Question|Bài)\s*\d+(?:\s*[:\.\)\-]\s*|\s+)(.+)$/i) ||
                                line.match(/^\d+\s*[\.\)\:]\s*(.+)$/);

            if (qStartMatch) {
                pushCurrent();
                current = { question: qStartMatch[1].trim(), options: [], correctIndex: -1, explanation: '' };
                continue;
            }

            // 6. Các dòng văn bản nối tiếp của câu hỏi hiện tại
            if (!current) {
                current = { question: line, options: [], correctIndex: -1, explanation: '' };
            } else if (current.options.length === 0) {
                current.question += ' ' + line;
            } else if (current.options.length >= 4) {
                pushCurrent();
                current = { question: line, options: [], correctIndex: -1, explanation: '' };
            }
        }

        pushCurrent();

        // Ghép đáp án từ bảng đáp án cuối đề (nếu câu hỏi chưa có đáp án riêng)
        if (bulkAnswers.length > 0) {
            rawQuestions.forEach((q, idx) => {
                if (q.correctIndex === -1 && idx < bulkAnswers.length) {
                    q.correctIndex = bulkAnswers[idx];
                }
            });
        }

        // Kiểm tra tính hợp lệ từng câu
        return rawQuestions.map(q => {
            const hasEnoughOpts = q.options.filter(Boolean).length === 4;
            const hasValidCorrect = q.correctIndex >= 0 && q.correctIndex < 4;
            const isValid = Boolean(q.question && hasEnoughOpts && hasValidCorrect);

            let errorMsg = '';
            if (!q.question) errorMsg = 'Thiếu nội dung câu hỏi';
            else if (!hasEnoughOpts) errorMsg = `Mới có ${q.options.filter(Boolean).length}/4 phương án A, B, C, D`;
            else if (!hasValidCorrect) errorMsg = 'Chưa có đáp án đúng (thiếu dòng Đáp án)';

            return {
                question: q.question,
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
                isValid,
                errorMsg
            };
        });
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
    },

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

window.addEventListener('DOMContentLoaded', () => {
    app.init();
});
