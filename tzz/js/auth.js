import {
    auth,
    db,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    onSnapshot,
    ADMIN_USERNAME,
    usernameToEmail,
    emailToUsername
} from "./firebase.js";
import { DEFAULT_SUBJECTS } from "./data.js";

export const authMethods = {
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
