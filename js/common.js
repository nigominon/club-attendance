import { auth } from "./firebase.js";
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export async function ensureAnonymousAuth() {
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser;
}

export function requireMember() {
  const memberId = sessionStorage.getItem("memberId");
  if (!memberId) {
    window.location.replace("login.html");
    return null;
  }
  return {
    id: memberId,
    name: sessionStorage.getItem("memberName") || "",
    role: sessionStorage.getItem("memberRole") || "member"
  };
}

export function setupLogout() {
  const button = document.getElementById("logout-button");
  if (button) button.addEventListener("click", () => {
    sessionStorage.clear();
    window.location.replace("login.html");
  });
}

export function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

export function schoolYearFor(dateString) {
  const d = new Date(`${dateString}T00:00:00`);
  return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
}
