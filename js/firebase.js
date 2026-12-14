import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase Console > プロジェクトの設定 > マイアプリ の値に置き換えてください。
const firebaseConfig = {
  apiKey: "AIzaSyDhiELBD4YYFmIir9JOJq7dgwxl7rFksJM",
  authDomain: "club-attendance-web.firebaseapp.com",
  projectId: "club-attendance-web",
  storageBucket: "club-attendance-web.firebasestorage.app",
  messagingSenderId: "420390702949",
  appId: "1:420390702949:web:c894e66297ba3b906adb8c"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
