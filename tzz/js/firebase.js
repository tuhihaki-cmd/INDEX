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

// Cấu hình Firebase dự án INDERX (inderx-a5c48)
export const firebaseConfig = {
    apiKey: "AIzaSyBh2p4REQYE7Pr4kBHH4X4xe9GXNGb1yRQ",
    authDomain: "inderx-a5c48.firebaseapp.com",
    projectId: "inderx-a5c48",
    storageBucket: "inderx-a5c48.firebasestorage.app",
    messagingSenderId: "1018311845588",
    appId: "1:1018311845588:web:9ebce67c6c4edebcc83d41",
    measurementId: "G-WQLF2C2TZJ"
};

export const fbApp = initializeApp(firebaseConfig);
export const auth = getAuth(fbApp);
export const db = getFirestore(fbApp);

export {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    doc,
    getDoc,
    setDoc,
    onSnapshot
};

export const ADMIN_USERNAME = 'tuhihaki';
export const USERNAME_DOMAIN = '@quizmaster.vn';

export function usernameToEmail(username) {
    const clean = String(username || '').trim().toLowerCase();
    return clean.includes('@') ? clean : `${clean}${USERNAME_DOMAIN}`;
}

export function emailToUsername(email) {
    const clean = String(email || '').trim().toLowerCase();
    return clean.endsWith(USERNAME_DOMAIN) ? clean.slice(0, -USERNAME_DOMAIN.length) : clean;
}

export class SafeStorage {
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

export const storage = new SafeStorage();
