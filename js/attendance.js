import { db } from "./firebase.js";
import { ensureAnonymousAuth, requireMember, setupLogout, escapeHtml } from "./common.js";
import {
  collection, doc, getDoc, getDocs, query, where, setDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const member = requireMember();
if (member) {
  await ensureAnonymousAuth();
  setupLogout();
  document.getElementById("member-name").textContent = `${member.name} さん`;
  const dateInput = document.getElementById("attendance-date");
  dateInput.value = new Date().toLocaleDateString("sv-SE");
  const form = document.getElementById("attendance-form");
  const message = document.getElementById("message");

  async function loadMine() {
    const today = new Date().toLocaleDateString("sv-SE");

    const snap = await getDocs(
        query(
            collection(db, "attendances"),
            where("member_id", "==", member.id),
            where("date", "==", today)
        )
    );

    const rows = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
    }));

    document.getElementById("my-attendance-list").innerHTML =
        rows.length
            ? rows.map(r => `
                <tr>
                    <td>${escapeHtml(r.date)}</td>
                    <td>${escapeHtml(r.status)}</td>
                    <td>${escapeHtml(r.reason || "—")}</td>
                    <td>
                        <button class="small-button danger"
                            data-delete="${escapeHtml(r.id)}">
                            削除
                        </button>
                    </td>
                </tr>
            `).join("")
            : '<tr><td colspan="4">今日の登録はありません。</td></tr>';

    document.querySelectorAll("[data-delete]").forEach(button => {
        button.addEventListener("click", async () => {
            if (!confirm("今日の出欠データを削除しますか？")) return;

            await deleteDoc(doc(db, "attendances", button.dataset.delete));
            await loadMine();
        });
    });
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const date = dateInput.value;
    const status = document.getElementById("status").value;
    const reason = document.getElementById("reason").value.trim();

    // 今日の日付を取得
    const today = new Date().toLocaleDateString("sv-SE");

    // 今日以外の日付は登録させない
    if (date !== today) {
      message.textContent = "出欠登録は今日の日付のみ可能です。";
      dateInput.value = today;
      return;
    }

    if (!date || !status) {
      message.textContent = "出欠状態を選択してください。";
      return;
    }
    const id = `${member.id}_${date}`;
    try {
      await setDoc(doc(db, "attendances", id), {
        member_id: member.id, date, status, reason, updated_at: serverTimestamp()
      });
      message.textContent = "出欠を登録・更新しました。";
      // 少し待ってからカレンダーへ移動
      setTimeout(() => {
        window.location.href = "index.html";
        alert("出欠を登録しました！")
      }, 800);
    } catch (e) {
      console.error(e);
      message.textContent = "登録できませんでした。Firestoreルールを確認してください。";
    }
  });
  try { await loadMine(); } catch(e) { console.error(e); message.textContent = "一覧を読み込めませんでした。"; }
}
