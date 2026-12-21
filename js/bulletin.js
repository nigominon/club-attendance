
import { db } from "./firebase.js";

import {
    ensureAnonymousAuth,
    requireMember,
    escapeHtml
} from "./common.js";

import {
    collection,
    addDoc,
    query,
    orderBy,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// =========================
// Firebase認証
// =========================

await ensureAnonymousAuth();

const member = requireMember();

if (!member) {
    throw new Error("ログイン情報を取得できません");
}

// =========================
// HTML要素
// =========================

const titleInput = document.getElementById("post-title");
const contentInput = document.getElementById("post-content");
const submitButton = document.getElementById("post-submit");
const postList = document.getElementById("post-list");

// =========================
// Firestore設定
// =========================

const postsRef = collection(db, "posts");

// =========================
// 投稿日時の表示
// =========================

function formatDate(timestamp) {

    if (!timestamp?.toDate) {
        return "日時取得中";
    }

    const date = timestamp.toDate();

    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hour = String(date.getHours()).padStart(2, "0");
    const minute = String(date.getMinutes()).padStart(2, "0");

    return `${month}/${day} ${hour}:${minute}`;
}

// =========================
// 投稿する
// =========================

submitButton.addEventListener("click", async () => {

    const title = titleInput.value.trim();
    const content = contentInput.value.trim();

    if (!title) {
        alert("タイトルを入力してください");
        titleInput.focus();
        return;
    }

    if (!content) {
        alert("本文を入力してください");
        contentInput.focus();
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "投稿中...";

    try {

        await addDoc(postsRef, {
            title: title,
            content: content,
            memberId: member.id,
            memberName: member.name,
            createdAt: serverTimestamp()
        });

        titleInput.value = "";
        contentInput.value = "";

        alert("投稿しました！");

    } catch (error) {

        console.error(error);

        alert("投稿に失敗しました。もう一度試してください。");

    } finally {

        submitButton.disabled = false;
        submitButton.textContent = "投稿する";

    }

});

// =========================
// 投稿一覧のリアルタイム監視
// =========================

const postsQuery = query(
    postsRef,
    orderBy("createdAt", "desc")
);

onSnapshot(postsQuery, snapshot => {

    postList.innerHTML = "";

    if (snapshot.empty) {

        postList.innerHTML = `
            <p class="bulletin-empty">
                まだ投稿はありません。
            </p>
        `;

        return;
    }

    snapshot.forEach(documentSnapshot => {

        const post = documentSnapshot.data();

        const postElement = document.createElement("article");

        postElement.className = "bulletin-post";

        const title = escapeHtml(post.title || "");
        const content = escapeHtml(post.content || "");
        const memberName = escapeHtml(post.memberName || "不明な部員");
        const date = formatDate(post.createdAt);

        postElement.innerHTML = `
            <div class="bulletin-post-header">

                <h3>${title}</h3>

                <span class="bulletin-post-date">
                    ${date}
                </span>

            </div>

            <p class="bulletin-post-author">
                投稿者：${memberName}
            </p>

            <div class="bulletin-post-content">
                ${content.replace(/\n/g, "<br>")}
            </div>
        `;

        postList.appendChild(postElement);

    });

}, error => {

    console.error(error);

    postList.innerHTML = `
        <p class="bulletin-error">
            投稿を読み込めませんでした。
        </p>
    `;

});
