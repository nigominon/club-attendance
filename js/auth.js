import { db } from "./firebase.js";
import { ensureAnonymousAuth } from "./common.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("login-form");
const error = document.getElementById("error-message");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";
  const memberId = document.getElementById("member-id").value.trim();
  if (!memberId) return;

  try {
    await ensureAnonymousAuth();
    const snapshot = await getDoc(doc(db, "members", memberId));
    if (!snapshot.exists()) {
      error.textContent = "部員IDが登録されていません。";
      return;
    }
    const member = snapshot.data();
    if (member.active === false) {
      error.textContent = "このアカウントは無効です。";
      return;
    }
    sessionStorage.setItem("memberId", memberId);
    sessionStorage.setItem("memberName", member.name || "");
    sessionStorage.setItem("memberRole", member.role || "member");
    window.location.replace("attendance.html");
  } catch (e) {
    console.error(e);
    error.textContent = "ログインに失敗しました。Firebase設定とFirestoreルールを確認してください。";
  }
});
