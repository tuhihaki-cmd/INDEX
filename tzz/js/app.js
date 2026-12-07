(function () {
  const SUBJECTS_KEY = "qm_subjects_v1";
  const QUESTIONS_KEY = "qm_questions_v1";
  const HISTORY_KEY = "qm_history_v1";
  const DEFAULT_SUBJECTS = ["Toán học", "Tiếng Anh", "Lịch sử", "Tin học"];

  let pendingImport = [];

  function getSubjects() {
    const list = SafeStorage.get(SUBJECTS_KEY, null);
    if (!Array.isArray(list) || list.length === 0) {
      SafeStorage.set(SUBJECTS_KEY, DEFAULT_SUBJECTS);
      return DEFAULT_SUBJECTS.slice();
    }
    return list;
  }

  function saveSubjects(list) {
    SafeStorage.set(SUBJECTS_KEY, list);
  }

  function getQuestions() {
    return SafeStorage.get(QUESTIONS_KEY, []);
  }

  function saveQuestions(list) {
    SafeStorage.set(QUESTIONS_KEY, list);
  }

  function getHistory(username) {
    const all = SafeStorage.get(HISTORY_KEY, {});
    return all[username] || [];
  }

  function appendHistory(username, record) {
    const all = SafeStorage.get(HISTORY_KEY, {});
    if (!all[username]) all[username] = [];
    all[username].unshift(record);
    SafeStorage.set(HISTORY_KEY, all);
  }

  function showAuthMessage(text, isSuccess) {
    const box = document.getElementById("auth-message");
    box.textContent = text;
    box.classList.remove("hidden", "success");
    if (isSuccess) box.classList.add("success");
  }

  function syncUI() {
    const user = AuthModule.getCurrentUser();
    const authScreen = document.getElementById("auth-screen");
    const appShell = document.getElementById("app-shell");

    if (!user) {
      authScreen.classList.remove("hidden");
      appShell.classList.add("hidden");
      return;
    }

    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    const isAdmin = user.role === "admin";
    document.getElementById("user-badge").textContent =
      `${user.fullname} (${isAdmin ? "Admin" : "Thành viên"})`;

    document.querySelectorAll(".admin-only").forEach((el) => {
      el.classList.toggle("hidden", !isAdmin);
    });

    renderSubjects();
    populateSubjectSelects();
    renderHistory();
    if (isAdmin) {
      renderAdminQuestions();
      renderAdminUsers();
    }
  }

  function switchView(viewName) {
    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("hidden", sec.id !== `view-${viewName}`);
    });
    document.querySelectorAll(".nav-btn[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
  }

  function renderSubjects() {
    const subjects = getSubjects();
    const questions = getQuestions();
    const grid = document.getElementById("subject-grid");
    const user = AuthModule.getCurrentUser();
    const isAdmin = user && user.role === "admin";

    grid.innerHTML = subjects
      .map((sub) => {
        const count = questions.filter((q) => q.subject === sub).length;
        const delBtn = isAdmin
          ? `<button type="button" class="btn btn-danger-outline" data-action="delete-subject" data-subject="${sub}">Xóa</button>`
          : "";
        return `
          <div class="subject-card">
            <div>
              <h3>${sub}</h3>
              <p class="subject-meta">${count} câu hỏi</p>
            </div>
            <div class="btn-group">
              <button type="button" class="btn btn-primary" data-action="quick-quiz" data-subject="${sub}">Luyện ngay</button>
              ${delBtn}
            </div>
          </div>
        `;
      })
      .join("");
  }

  function populateSubjectSelects() {
    const subjects = getSubjects();
    const optionsHtml = subjects.map((s) => `<option value="${s}">${s}</option>`).join("");
    ["quiz-subject-select", "import-subject-select", "filter-subject-select"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        const prev = el.value;
        el.innerHTML = optionsHtml;
        if (subjects.includes(prev)) el.value = prev;
      }
    });
  }

  function renderActiveQuiz() {
    const session = QuizModule.getSession();
    if (!session) return;

    const answered = session.questions.filter((q) => q.selectedIndex !== null).length;
    document.getElementById("quiz-progress-text").textContent =
      `Môn: ${session.subject} | Đã chọn: ${answered}/${session.questions.length}`;

    const container = document.getElementById("quiz-questions-container");
    container.innerHTML = session.questions
      .map((q, qIdx) => {
        const optsHtml = q.options
          .map((opt, oIdx) => {
            const letter = String.fromCharCode(65 + oIdx);
            const selected = q.selectedIndex === oIdx ? "selected" : "";
            return `
              <div class="option-item ${selected}" data-action="pick-option" data-q="${qIdx}" data-o="${oIdx}">
                <strong>${letter}.</strong>
                <span>${opt}</span>
              </div>
            `;
          })
          .join("");
        return `
          <div class="question-box">
            <div class="question-title">Câu ${qIdx + 1}: ${q.question}</div>
            ${optsHtml}
          </div>
        `;
      })
      .join("");
  }

  function renderQuizResult(result) {
    document.getElementById("quiz-active").classList.add("hidden");
    const box = document.getElementById("quiz-result");
    box.classList.remove("hidden");

    const reviewHtml = result.questions
      .map((q, idx) => {
        const opts = q.options
          .map((opt, oIdx) => {
            let cls = "";
            if (oIdx === q.correctIndex) cls = "correct";
            else if (oIdx === q.selectedIndex) cls = "wrong";
            const letter = String.fromCharCode(65 + oIdx);
            return `<div class="option-item ${cls}"><strong>${letter}.</strong><span>${opt}</span></div>`;
          })
          .join("");
        return `<div class="question-box"><div class="question-title">Câu ${idx + 1}: ${q.question}</div>${opts}</div>`;
      })
      .join("");

    box.innerHTML = `
      <h2>Kết quả bài làm - ${result.subject}</h2>
      <p style="margin: 0.5rem 0 1rem; font-size: 1.1rem;">
        Điểm số: <strong>${result.score10}/10</strong> (${result.correctCount}/${result.total} câu đúng)
      </p>
      <button type="button" class="btn btn-primary" data-action="reset-quiz-view" style="margin-bottom: 1rem;">Làm đề khác</button>
      ${reviewHtml}
    `;
  }

  function renderHistory() {
    const user = AuthModule.getCurrentUser();
    if (!user) return;
    const records = getHistory(user.username);
    const container = document.getElementById("history-list");
    if (records.length === 0) {
      container.innerHTML = "<p>Chưa có lịch sử làm bài.</p>";
      return;
    }
    container.innerHTML = records
      .map(
        (r) => `
        <div class="list-row">
          <div>
            <strong>${r.subject}</strong> - Điểm: <strong>${r.score10}/10</strong> (${r.correctCount}/${r.total} câu)
          </div>
          <span class="subject-meta">${new Date(r.finishedAt).toLocaleString("vi-VN")}</span>
        </div>
      `
      )
      .join("");
  }

  function renderAdminQuestions() {
    const filterSub = document.getElementById("filter-subject-select").value;
    const questions = getQuestions().filter((q) => !filterSub || q.subject === filterSub);
    const container = document.getElementById("admin-question-list");

    if (questions.length === 0) {
      container.innerHTML = "<p>Chưa có câu hỏi nào trong mục này.</p>";
      return;
    }

    container.innerHTML = questions
      .map(
        (q, idx) => `
        <div class="list-row">
          <div>
            <strong>Câu ${idx + 1}:</strong> ${q.question}
            <div class="subject-meta">Đáp án đúng: ${String.fromCharCode(65 + q.answerIndex)}. ${q.options[q.answerIndex] || ""}</div>
          </div>
          <button type="button" class="btn btn-danger-outline" data-action="delete-question" data-id="${q.id}">Xóa</button>
        </div>
      `
      )
      .join("");
  }

  function renderAdminUsers() {
    const users = AuthModule.getAllUsers();
    const container = document.getElementById("admin-user-list");
    container.innerHTML = users
      .map((u) => {
        const isRootAdmin = u.username.toLowerCase() === AuthModule.ADMIN_USERNAME;
        const actionBtn = isRootAdmin
          ? `<span class="badge">Admin gốc</span>`
          : `<button type="button" class="btn btn-danger-outline" data-action="delete-user" data-username="${u.username}">Xóa</button>`;
        return `
          <div class="list-row">
            <div><strong>${u.fullname}</strong> (@${u.username})</div>
            ${actionBtn}
          </div>
        `;
      })
      .join("");
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // Event Listeners
  document.getElementById("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const u = document.getElementById("login-username").value;
    const p = document.getElementById("login-password").value;
    const res = AuthModule.login(u, p);
    if (!res.ok) {
      showAuthMessage(res.message, false);
      return;
    }
    document.getElementById("auth-message").classList.add("hidden");
    syncUI();
  });

  document.getElementById("register-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fn = document.getElementById("reg-fullname").value;
    const u = document.getElementById("reg-username").value;
    const p = document.getElementById("reg-password").value;
    const res = AuthModule.register(fn, u, p);
    if (!res.ok) {
      showAuthMessage(res.message, false);
      return;
    }
    showAuthMessage("Đăng ký thành công! Hãy đăng nhập.", true);
    document.querySelector('[data-tab="login"]').click();
  });

  document.getElementById("import-file-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById("import-raw-text").value = reader.result;
      document.getElementById("import-raw-text").dataset.filename = file.name;
    };
    reader.readAsText(file, "UTF-8");
  });

  document.getElementById("restore-json-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (Array.isArray(data.subjects)) saveSubjects(data.subjects);
        if (Array.isArray(data.questions)) saveQuestions(data.questions);
        syncUI();
        alert("Khôi phục dữ liệu thành công!");
      } catch (err) {
        alert("Tệp JSON không hợp lệ.");
      }
    };
    reader.readAsText(file, "UTF-8");
  });

  document.getElementById("filter-subject-select").addEventListener("change", renderAdminQuestions);

  document.getElementById("ai-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("ai-prompt");
    const text = input.value.trim();
    if (!text) return;

    const msgBox = document.getElementById("ai-messages");
    msgBox.innerHTML += `<div class="ai-msg user">${text}</div>`;
    input.value = "";

    const answer = AIAssistantModule.reply(text, { questions: getQuestions() });
    msgBox.innerHTML += `<div class="ai-msg bot">${answer}</div>`;
    msgBox.scrollTop = msgBox.scrollHeight;
  });

  // Event Delegation toàn cục
  document.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    if (action === "switch-auth-tab") {
      const tab = target.dataset.tab;
      document.querySelectorAll(".auth-tab").forEach((b) => b.classList.toggle("active", b === target));
      document.getElementById("login-form").classList.toggle("hidden", tab !== "login");
      document.getElementById("register-form").classList.toggle("hidden", tab !== "register");
    }

    if (action === "nav") {
      switchView(target.dataset.view);
    }

    if (action === "logout") {
      QuizModule.stopTimer();
      AuthModule.logout();
      syncUI();
    }

    if (action === "toggle-ai") {
      document.getElementById("ai-drawer").classList.toggle("hidden");
    }

    if (action === "add-subject") {
      const input = document.getElementById("new-subject-name");
      const name = input.value.trim();
      if (!name) return;
      const list = getSubjects();
      if (!list.includes(name)) {
        list.push(name);
        saveSubjects(list);
        input.value = "";
        syncUI();
      }
    }

    if (action === "delete-subject") {
      const sub = target.dataset.subject;
      saveSubjects(getSubjects().filter((s) => s !== sub));
      saveQuestions(getQuestions().filter((q) => q.subject !== sub));
      syncUI();
    }

    if (action === "quick-quiz") {
      switchView("quiz");
      document.getElementById("quiz-subject-select").value = target.dataset.subject;
    }

    if (action === "start-quiz") {
      const subject = document.getElementById("quiz-subject-select").value;
      const pool = getQuestions().filter((q) => q.subject === subject);
      if (pool.length === 0) {
        alert("Môn học này chưa có câu hỏi nào.");
        return;
      }
      const limit = parseInt(document.getElementById("quiz-limit").value, 10) || 0;
      const durationMinutes = parseInt(document.getElementById("quiz-duration").value, 10) || 0;
      const shuffleQuestions = document.getElementById("quiz-shuffle-q").checked;
      const shuffleOptions = document.getElementById("quiz-shuffle-opt").checked;

      document.getElementById("quiz-setup").classList.add("hidden");
      document.getElementById("quiz-result").classList.add("hidden");
      document.getElementById("quiz-active").classList.remove("hidden");

      QuizModule.startQuiz(pool, {
        subject,
        limit,
        durationMinutes,
        shuffleQuestions,
        shuffleOptions,
        onTick(sec) {
          const m = String(Math.floor(sec / 60)).padStart(2, "0");
          const s = String(sec % 60).padStart(2, "0");
          document.getElementById("quiz-timer").textContent = `${m}:${s}`;
        },
        onTimeUp() {
          const res = QuizModule.submitQuiz();
          if (res) {
            const u = AuthModule.getCurrentUser();
            if (u) appendHistory(u.username, res);
            renderQuizResult(res);
            renderHistory();
          }
        }
      });

      if (durationMinutes === 0) {
        document.getElementById("quiz-timer").textContent = "Không giới hạn";
      }
      renderActiveQuiz();
    }

    if (action === "pick-option") {
      const qIdx = parseInt(target.dataset.q, 10);
      const oIdx = parseInt(target.dataset.o, 10);
      QuizModule.selectAnswer(qIdx, oIdx);
      renderActiveQuiz();
    }

    if (action === "submit-quiz") {
      const res = QuizModule.submitQuiz();
      if (!res) return;
      const u = AuthModule.getCurrentUser();
      if (u) appendHistory(u.username, res);
      renderQuizResult(res);
      renderHistory();
    }

    if (action === "reset-quiz-view") {
      document.getElementById("quiz-result").classList.add("hidden");
      document.getElementById("quiz-active").classList.add("hidden");
      document.getElementById("quiz-setup").classList.remove("hidden");
    }

    if (action === "preview-import") {
      const raw = document.getElementById("import-raw-text").value;
      const fileName = document.getElementById("import-raw-text").dataset.filename || "";
      const subject = document.getElementById("import-subject-select").value;
      pendingImport = ParserModule.parseAny(raw, fileName, subject);

      const box = document.getElementById("import-preview-box");
      box.classList.remove("hidden");
      if (pendingImport.length === 0) {
        box.innerHTML = "<p>Không nhận diện được câu hỏi hợp lệ.</p>";
        return;
      }
      box.innerHTML =
        `<p><strong>Nhận diện được ${pendingImport.length} câu hỏi:</strong></p>` +
        pendingImport
          .map(
            (q, i) =>
              `<div style="margin-top:0.5rem;">${i + 1}. ${q.question} (Đúng: ${String.fromCharCode(65 + q.answerIndex)})</div>`
          )
          .join("");
    }

    if (action === "confirm-import") {
      const raw = document.getElementById("import-raw-text").value;
      const fileName = document.getElementById("import-raw-text").dataset.filename || "";
      const subject = document.getElementById("import-subject-select").value;
      const parsed = pendingImport.length > 0 ? pendingImport : ParserModule.parseAny(raw, fileName, subject);

      if (parsed.length === 0) {
        alert("Không có câu hỏi hợp lệ để lưu.");
        return;
      }
      const existing = getQuestions();
      saveQuestions(existing.concat(parsed));
      pendingImport = [];
      document.getElementById("import-raw-text").value = "";
      document.getElementById("import-preview-box").classList.add("hidden");
      syncUI();
      alert(`Đã lưu ${parsed.length} câu hỏi vào môn ${subject}.`);
    }

    if (action === "delete-question") {
      const id = target.dataset.id;
      saveQuestions(getQuestions().filter((q) => q.id !== id));
      syncUI();
    }

    if (action === "delete-subject-questions") {
      const sub = document.getElementById("filter-subject-select").value;
      saveQuestions(getQuestions().filter((q) => q.subject !== sub));
      syncUI();
    }

    if (action === "export-json") {
      const payload = JSON.stringify({ subjects: getSubjects(), questions: getQuestions() }, null, 2);
      downloadFile("quizmaster-backup.json", payload, "application/json");
    }

    if (action === "export-html") {
      const html = ParserModule.exportToHTML(getQuestions());
      downloadFile("quizmaster-questions.html", html, "text/html");
    }

    if (action === "delete-user") {
      AuthModule.deleteUser(target.dataset.username);
      renderAdminUsers();
    }

    if (action === "clear-history") {
      const u = AuthModule.getCurrentUser();
      if (!u) return;
      const all = SafeStorage.get(HISTORY_KEY, {});
      all[u.username] = [];
      SafeStorage.set(HISTORY_KEY, all);
      renderHistory();
    }
  });

  syncUI();
})();
