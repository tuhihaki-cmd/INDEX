(function () {
  const memoryFallback = {};
  const SafeStorage = {
    get(key, defaultValue) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : defaultValue;
      } catch (e) {
        return Object.prototype.hasOwnProperty.call(memoryFallback, key)
          ? memoryFallback[key]
          : defaultValue;
      }
    },
    set(key, value) {
      memoryFallback[key] = value;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        // Fallback giữ trong bộ nhớ phiên
      }
    }
  };

  const USERS_KEY = "qm_users_v1";
  const SESSION_KEY = "qm_session_v1";
  const ADMIN_USERNAME = "tuhihaki";

  function ensureDefaultAdmin() {
    const users = SafeStorage.get(USERS_KEY, []);
    if (!users.some((u) => u.username.toLowerCase() === ADMIN_USERNAME)) {
      users.push({
        username: ADMIN_USERNAME,
        password: "123",
        fullname: "Quản trị viên",
        role: "admin",
        createdAt: new Date().toISOString()
      });
      SafeStorage.set(USERS_KEY, users);
    }
  }

  function register(fullname, username, password) {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, message: "Vui lòng nhập đầy đủ thông tin." };
    }
    const users = SafeStorage.get(USERS_KEY, []);
    if (users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
      return { ok: false, message: "Tên đăng nhập đã tồn tại." };
    }
    const role = cleanUser.toLowerCase() === ADMIN_USERNAME ? "admin" : "member";
    const newUser = {
      username: cleanUser,
      password,
      fullname: fullname.trim() || cleanUser,
      role,
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    SafeStorage.set(USERS_KEY, users);
    return { ok: true, user: newUser };
  }

  function login(username, password) {
    ensureDefaultAdmin();
    const cleanUser = username.trim();
    const users = SafeStorage.get(USERS_KEY, []);
    const found = users.find(
      (u) => u.username.toLowerCase() === cleanUser.toLowerCase() && u.password === password
    );
    if (!found) {
      return { ok: false, message: "Sai tên đăng nhập hoặc mật khẩu." };
    }
    const sessionUser = {
      username: found.username,
      fullname: found.fullname,
      role: found.username.toLowerCase() === ADMIN_USERNAME ? "admin" : found.role
    };
    SafeStorage.set(SESSION_KEY, sessionUser);
    return { ok: true, user: sessionUser };
  }

  function logout() {
    SafeStorage.set(SESSION_KEY, null);
  }

  function getCurrentUser() {
    ensureDefaultAdmin();
    return SafeStorage.get(SESSION_KEY, null);
  }

  function getAllUsers() {
    ensureDefaultAdmin();
    return SafeStorage.get(USERS_KEY, []);
  }

  function deleteUser(username) {
    if (username.toLowerCase() === ADMIN_USERNAME) return false;
    const users = SafeStorage.get(USERS_KEY, []).filter(
      (u) => u.username.toLowerCase() !== username.toLowerCase()
    );
    SafeStorage.set(USERS_KEY, users);
    return true;
  }

  window.SafeStorage = SafeStorage;
  window.AuthModule = {
    register,
    login,
    logout,
    getCurrentUser,
    getAllUsers,
    deleteUser,
    ADMIN_USERNAME
  };
})();
