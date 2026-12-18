
import { db } from "./firebase.js";
import {
    ensureAnonymousAuth,
    requireMember
} from "./common.js";

import {
    doc,
    onSnapshot,
    setDoc,
    collection,
    addDoc,
    query,
    orderBy,
    limit,
    serverTimestamp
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

    const member = requireMember();

    const keyRef = doc(db, "settings", "roomKey");
    const logsRef = collection(db, "roomKeyLogs");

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
                    updatedAt: serverTimestamp()
                });
            } catch (error) {
                console.error(error);
                statusElement.textContent = "状態を取得できません";
            }
            return;
        }

        currentIsOpen = snapshot.data().isOpen === true;

        statusElement.textContent =
            currentIsOpen ? "🔓 部室あいてます" : "🔒 部室しまってます";

        toggleButton.textContent =
            currentIsOpen ? "施錠する" : "開錠する";

        toggleButton.hidden = false;
    }, error => {
        console.error(error);
        statusElement.textContent = "状態を取得できません";
    });

    // 最新の開閉履歴をリアルタイム監視
    const latestLogQuery = query(
        logsRef,
        orderBy("createdAt", "desc"),
        limit(1)
    );

    onSnapshot(latestLogQuery, snapshot => {
        let logElement = document.getElementById("room-key-latest-log");

        if (!logElement) {
            logElement = document.createElement("span");
            logElement.id = "room-key-latest-log";
            document.getElementById("room-key-area").appendChild(logElement);
        }

        if (snapshot.empty) {
            logElement.textContent = "履歴はありません";
            return;
        }

        const log = snapshot.docs[0].data();
        const action = log.isOpen ? "開錠" : "施錠";

        const date = log.createdAt?.toDate
            ? log.createdAt.toDate()
            : null;

        const dateText = date
            ? `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
            : "日時取得中";

        logElement.textContent =
            `${log.memberName}${dateText}`;
    }, error => {
        console.error(error);
    });

    // カギの状態を変更
    toggleButton.addEventListener("click", async () => {
        if (!member) return;

        toggleButton.disabled = true;

        try {
            const nextIsOpen = !currentIsOpen;

            // 現在の状態を更新
            await setDoc(keyRef, {
                isOpen: nextIsOpen,
                updatedAt: serverTimestamp()
            });

            // 履歴を追加
            await addDoc(logsRef, {
                isOpen: nextIsOpen,
                memberId: member.id,
                memberName: member.name,
                createdAt: serverTimestamp()
            });

        } catch (error) {
            console.error(error);
            alert("カギの状態または履歴を更新できませんでした。");
        } finally {
            toggleButton.disabled = false;
        }
    });
}

window.dispatchEvent(new Event("header-loaded"));
