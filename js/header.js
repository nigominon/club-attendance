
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

// =========================
// ヘッダー読み込み
// =========================

const headerArea = document.getElementById("header-area");

if (headerArea) {

    const response = await fetch("header.html");

    if (!response.ok) {
        throw new Error("ヘッダーを読み込めませんでした");
    }

    headerArea.innerHTML = await response.text();

    // =========================
    // 現在のページのタブを強調表示
    // =========================

    const currentPage =
        location.pathname.split("/").pop() || "index.html";

    document.querySelectorAll(".topbar nav a[data-page]").forEach(link => {

        if (link.dataset.page === currentPage) {
            link.classList.add("active");
            link.setAttribute("aria-current", "page");
        }

    });

    // =========================
    // Firebase認証
    // =========================

    await ensureAnonymousAuth();

    const member = requireMember();

    // =========================
    // Firestore設定
    // =========================

    const keyRef = doc(db, "settings", "roomKey");
    const logsRef = collection(db, "roomKeyLogs");

    const statusElement =
        document.getElementById("room-key-status");

    const toggleButton =
        document.getElementById("room-key-toggle");

    // 丸の中に表示する文字
    const switchLabel =
        toggleButton.querySelector(".power-switch-label");

    let currentIsOpen = false;

    // =========================
    // 部室状態の表示更新
    // =========================

    function updateRoomKeyUI(isOpen) {

        currentIsOpen = isOpen;

        // 状態表示
        statusElement.textContent =
            isOpen ? "部室：" : "部室：";

        // スイッチの色と位置
        toggleButton.classList.toggle("is-open", isOpen);

        // 白い丸の中の文字
        switchLabel.textContent =
            isOpen ? "開" : "閉";

        // アクセシビリティ
        toggleButton.setAttribute(
            "aria-pressed",
            String(isOpen)
        );

        toggleButton.setAttribute(
            "aria-label",
            isOpen ? "部室を閉める" : "部室を開ける"
        );

        // スイッチを表示
        toggleButton.hidden = false;
    }

    // =========================
    // 部室状態のリアルタイム監視
    // =========================

    onSnapshot(keyRef, async snapshot => {

        if (!snapshot.exists()) {

            try {

                await setDoc(keyRef, {
                    isOpen: false,
                    updatedAt: serverTimestamp()
                });

            } catch (error) {

                console.error(error);

                statusElement.textContent =
                    "状態を取得できません";

            }

            return;
        }

        const data = snapshot.data();

        updateRoomKeyUI(data.isOpen === true);

    }, error => {

        console.error(error);

        statusElement.textContent =
            "状態を取得できません";

    });

    // =========================
    // 最新の開閉履歴を監視
    // =========================

    const latestLogQuery = query(
        logsRef,
        orderBy("createdAt", "desc"),
        limit(1)
    );

    onSnapshot(latestLogQuery, snapshot => {

        let logElement =
            document.getElementById("room-key-latest-log");

        if (!logElement) {

            logElement = document.createElement("span");

            logElement.id = "room-key-latest-log";

            document
                .getElementById("room-key-area")
                .appendChild(logElement);

        }

        if (snapshot.empty) {

            logElement.textContent = "履歴はありません";

            return;
        }

        const log = snapshot.docs[0].data();

        const date = log.createdAt?.toDate
            ? log.createdAt.toDate()
            : null;

        const dateText = date
            ? `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
            : "日時取得中";

        logElement.textContent =
            `${log.memberName} / ${dateText}`;

    }, error => {

        console.error(error);

    });

    // =========================
    // スイッチ操作
    // =========================

    toggleButton.addEventListener("click", async () => {

        if (!member) return;

        toggleButton.disabled = true;

        try {

            const nextIsOpen = !currentIsOpen;

            // 部室状態を更新
            await setDoc(keyRef, {
                isOpen: nextIsOpen,
                updatedAt: serverTimestamp()
            });

            // 開閉履歴を追加
            await addDoc(logsRef, {
                isOpen: nextIsOpen,
                memberId: member.id,
                memberName: member.name,
                createdAt: serverTimestamp()
            });

        } catch (error) {

            console.error(error);

            alert(
                "部室の状態または履歴を更新できませんでした。"
            );

        } finally {

            toggleButton.disabled = false;

        }

    });

}

// =========================
// ヘッダー読み込み完了通知
// =========================

window.dispatchEvent(new Event("header-loaded"));
