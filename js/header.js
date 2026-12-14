
import { db } from "./firebase.js";
import { ensureAnonymousAuth } from "./common.js";

import {
    doc,
    onSnapshot,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ヘッダーを読み込む
const headerArea = document.getElementById("header-area");

if (headerArea) {
    const response = await fetch("header.html");

    if (!response.ok) {
        throw new Error("ヘッダーを読み込めませんでした");
    }

    headerArea.innerHTML = await response.text();

    // 現在のページのタブを強調表示
const currentPage = location.pathname.split("/").pop() || "index.html";

document.querySelectorAll(".topbar nav a[data-page]").forEach(link => {
    if (link.dataset.page === currentPage) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
    }
});

    // Firebase匿名認証
    await ensureAnonymousAuth();

    const keyRef = doc(db, "settings", "roomKey");

    const statusElement =
        document.getElementById("room-key-status");

    const toggleButton =
        document.getElementById("room-key-toggle");

    let currentIsOpen = false;

    // カギの状態をリアルタイム監視
    onSnapshot(keyRef, async snapshot => {
        if (!snapshot.exists()) {
            try {
                await setDoc(keyRef, {
                    isOpen: false,
                    updatedAt: new Date()
                });
            } catch (error) {
                console.error(error);
                statusElement.textContent = "状態を取得できません";
            }
            return;
        }

        currentIsOpen = snapshot.data().isOpen === true;

        statusElement.textContent =
            currentIsOpen ? "🔓 部室あいてます" : "🔒 部室閉まってます";

        toggleButton.textContent =
            currentIsOpen ? "施錠する" : "開錠する";

        toggleButton.hidden = false;
    }, error => {
        console.error(error);
        statusElement.textContent = "状態を取得できません";
    });

    // カギの状態を変更
    toggleButton.addEventListener("click", async () => {
        toggleButton.disabled = true;

        try {
            await setDoc(keyRef, {
                isOpen: !currentIsOpen,
                updatedAt: new Date()
            });
        } catch (error) {
            console.error(error);
            alert("カギの状態を更新できませんでした。");
        } finally {
            toggleButton.disabled = false;
        }
    });
}

window.dispatchEvent(new Event("header-loaded"));