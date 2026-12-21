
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
    serverTimestamp,
    doc,
    setDoc,
    deleteDoc,
    updateDoc,
    getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase認証
await ensureAnonymousAuth();

const member = requireMember();

if (!member) {
    throw new Error("ログイン情報を取得できません");
}

// HTML要素
const titleInput = document.getElementById("post-title");
const contentInput = document.getElementById("post-content");
const submitButton = document.getElementById("post-submit");
const postList = document.getElementById("post-list");

// 投稿フォームの開閉
const bulletinForm = document.getElementById("bulletin-form");
const openPostFormButton = document.getElementById("open-post-form");
const cancelPostFormButton = document.getElementById("cancel-post-form");

// フォームを開く
openPostFormButton.addEventListener("click", () => {
    bulletinForm.hidden = false;
    openPostFormButton.hidden = true;
});

// フォームを閉じる
cancelPostFormButton.addEventListener("click", () => {
    bulletinForm.hidden = true;
    openPostFormButton.hidden = false;
});

// 投稿コレクション
const postsRef = collection(db, "posts");

// リアクションの種類
const REACTIONS = [
    { type: "like", emoji: "👍" },
    { type: "love", emoji: "❤️" },
    { type: "laugh", emoji: "😂" },
    { type: "celebrate", emoji: "🎉" }
];

// 投稿一覧の再描画時に古い監視を解除する
let activeUnsubscribers = [];

function cleanupListeners() {
    activeUnsubscribers.forEach(unsubscribe => unsubscribe());
    activeUnsubscribers = [];
}

// 日時表示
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

// 自分の投稿・コメント用の操作ボタン
function createOwnerActions(onEdit, onDelete) {
    const area = document.createElement("div");
    area.className = "bulletin-owner-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "bulletin-edit-button";
    editButton.textContent = "編集";

    editButton.addEventListener("click", onEdit);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "bulletin-delete-button";
    deleteButton.textContent = "削除";

    deleteButton.addEventListener("click", onDelete);

    area.append(editButton, deleteButton);

    return area;
}


// 投稿の編集フォームを表示
function openPostEditor(postElement, postRef, post, ownerActions) {
    if (postElement.querySelector(".bulletin-edit-form")) return;

    const header = postElement.querySelector(".bulletin-post-header");
    const author = postElement.querySelector(".bulletin-post-author");
    const content = postElement.querySelector(".bulletin-post-content");

    const hiddenElements = [header, author, content, ownerActions];

    hiddenElements.forEach(element => {
        if (element) element.hidden = true;
    });

    const form = document.createElement("form");
    form.className = "bulletin-edit-form";

    form.innerHTML = `
        <div class="edit-field">
            <label>タイトル</label>
            <input
                type="text"
                class="edit-title"
                maxlength="100"
                required
            >
        </div>

        <div class="edit-field">
            <label>本文</label>
            <textarea
                class="edit-content"
                rows="6"
                maxlength="5000"
                required
            ></textarea>
        </div>

        <div class="bulletin-edit-form-actions">
            <button type="button" class="bulletin-cancel-button">
                キャンセル
            </button>
            <button type="submit" class="bulletin-save-button">
                保存する
            </button>
        </div>
    `;

    const titleField = form.querySelector(".edit-title");
    const contentField = form.querySelector(".edit-content");
    const saveButton = form.querySelector(".bulletin-save-button");
    const cancelButton = form.querySelector(".bulletin-cancel-button");

    titleField.value = post.title || "";
    contentField.value = post.content || "";

    // キャンセル
    cancelButton.addEventListener("click", () => {
        form.remove();

        hiddenElements.forEach(element => {
            if (element) element.hidden = false;
        });
    });

    // 保存
    form.addEventListener("submit", async event => {
        event.preventDefault();

        const newTitle = titleField.value.trim();
        const newContent = contentField.value.trim();

        if (!newTitle || !newContent) {
            alert("タイトルと本文を入力してください。");
            return;
        }

        saveButton.disabled = true;
        cancelButton.disabled = true;
        saveButton.textContent = "保存中...";

        try {
            await updateDoc(postRef, {
                title: newTitle,
                content: newContent,
                updatedAt: serverTimestamp()
            });

            // 投稿一覧のリアルタイム監視によって再描画される
        } catch (error) {
            console.error(error);
            alert("投稿の編集に失敗しました。");

            saveButton.disabled = false;
            cancelButton.disabled = false;
            saveButton.textContent = "保存する";
        }
    });

    postElement.insertBefore(form, ownerActions);
    titleField.focus();
}


// コメントの編集フォームを表示
function openCommentEditor(
    commentElement,
    commentRef,
    comment,
    ownerActions
) {
    if (commentElement.querySelector(".bulletin-edit-form")) return;

    const header = commentElement.querySelector(".comment-header");
    const content = commentElement.querySelector(".comment-content");

    const hiddenElements = [header, content, ownerActions];

    hiddenElements.forEach(element => {
        if (element) element.hidden = true;
    });

    const form = document.createElement("form");
    form.className = "bulletin-edit-form";

    form.innerHTML = `
        <div class="edit-field">
            <label>コメント</label>
            <textarea
                class="edit-content"
                rows="4"
                maxlength="1000"
                required
            ></textarea>
        </div>

        <div class="bulletin-edit-form-actions">
            <button type="button" class="bulletin-cancel-button">
                キャンセル
            </button>
            <button type="submit" class="bulletin-save-button">
                保存する
            </button>
        </div>
    `;

    const contentField = form.querySelector(".edit-content");
    const saveButton = form.querySelector(".bulletin-save-button");
    const cancelButton = form.querySelector(".bulletin-cancel-button");

    contentField.value = comment.content || "";

    // キャンセル
    cancelButton.addEventListener("click", () => {
        form.remove();

        hiddenElements.forEach(element => {
            if (element) element.hidden = false;
        });
    });

    // 保存
    form.addEventListener("submit", async event => {
        event.preventDefault();

        const newContent = contentField.value.trim();

        if (!newContent) {
            alert("コメントを入力してください。");
            return;
        }

        saveButton.disabled = true;
        cancelButton.disabled = true;
        saveButton.textContent = "保存中...";

        try {
            await updateDoc(commentRef, {
                content: newContent,
                updatedAt: serverTimestamp()
            });

            // コメント一覧のリアルタイム監視によって再描画される
        } catch (error) {
            console.error(error);
            alert("コメントの編集に失敗しました。");

            saveButton.disabled = false;
            cancelButton.disabled = false;
            saveButton.textContent = "保存する";
        }
    });

    commentElement.insertBefore(form, ownerActions);
    contentField.focus();
}


// 指定したコレクション内のドキュメントを削除
async function deleteCollectionDocuments(targetCollection) {
    const snapshot = await getDocs(targetCollection);

    await Promise.all(
        snapshot.docs.map(documentSnapshot =>
            deleteDoc(documentSnapshot.ref)
        )
    );
}

// 投稿を削除
// Firestoreでは親ドキュメントを削除しても
// サブコレクションは自動削除されないため、先に削除する
async function deletePost(postRef) {
    try {
        // コメント一覧を取得
        const commentsRef = collection(postRef, "comments");
        const commentsSnapshot = await getDocs(commentsRef);

        // コメントごとのリアクションとコメントを削除
        for (const commentSnapshot of commentsSnapshot.docs) {
            const commentRef = commentSnapshot.ref;

            await deleteCollectionDocuments(
                collection(commentRef, "reactions")
            );

            await deleteDoc(commentRef);
        }

        // 投稿へのリアクションを削除
        await deleteCollectionDocuments(
            collection(postRef, "reactions")
        );

        // 最後に投稿本体を削除
        await deleteDoc(postRef);

        alert("投稿を削除しました。");
    } catch (error) {
        console.error(error);
        alert("投稿の削除に失敗しました。");
    }
}

// コメントを削除
async function deleteComment(commentRef) {
    try {
        // コメントへのリアクションを削除
        await deleteCollectionDocuments(
            collection(commentRef, "reactions")
        );

        // コメント本体を削除
        await deleteDoc(commentRef);

        alert("コメントを削除しました。");
    } catch (error) {
        console.error(error);
        alert("コメントの削除に失敗しました。");
    }
}

// 投稿する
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
            title,
            content,
            memberId: member.id,
            memberName: member.name,
            createdAt: serverTimestamp()
        });

        // 入力内容をクリア
        titleInput.value = "";
        contentInput.value = "";

        // 投稿フォームを閉じる
        bulletinForm.hidden = true;
        openPostFormButton.hidden = false;

        alert("投稿しました！");
    } catch (error) {
        console.error(error);
        alert("投稿に失敗しました。");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "投稿する";
    }
});

// リアクション欄を作成
function createReactionArea(parentRef) {
    const area = document.createElement("div");
    area.className = "reaction-area";

    let latestSnapshot = null;
    let busy = false;
    let menuOpen = false;

    const reactionsRef = collection(parentRef, "reactions");
    const myReactionRef = doc(reactionsRef, member.id);

    async function selectReaction(reactionType, myReaction) {
        if (busy) return;

        busy = true;
        menuOpen = false;
        renderReactions();

        try {
            if (myReaction === reactionType) {
                await deleteDoc(myReactionRef);
            } else {
                await setDoc(myReactionRef, {
                    type: reactionType,
                    memberId: member.id,
                    memberName: member.name,
                    updatedAt: serverTimestamp()
                });
            }
        } catch (error) {
            console.error(error);
            alert("リアクションの更新に失敗しました。");
        } finally {
            busy = false;
            renderReactions();
        }
    }

    function renderReactions() {
        if (!latestSnapshot) {
            area.innerHTML = "";
            return;
        }

        const counts = {
            like: 0,
            love: 0,
            laugh: 0,
            celebrate: 0
        };

        let myReaction = null;

        latestSnapshot.forEach(documentSnapshot => {
            const reaction = documentSnapshot.data();

            if (counts[reaction.type] !== undefined) {
                counts[reaction.type]++;
            }

            if (documentSnapshot.id === member.id) {
                myReaction = reaction.type;
            }
        });

        area.innerHTML = "";

        REACTIONS.forEach(reaction => {
            if (counts[reaction.type] === 0) return;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "reaction-button";

            if (myReaction === reaction.type) {
                button.classList.add("is-selected");
            }

            button.disabled = busy;

            button.innerHTML = `
                <span class="reaction-emoji">${reaction.emoji}</span>
                <span class="reaction-count">${counts[reaction.type]}</span>
            `;

            button.setAttribute(
                "aria-label",
                `${reaction.emoji} ${counts[reaction.type]}人`
            );

            button.addEventListener("click", () => {
                selectReaction(reaction.type, myReaction);
            });

            area.appendChild(button);
        });

        // リアクション追加ボタン
        const addButton = document.createElement("button");
        addButton.type = "button";
        addButton.className = "reaction-add-button";
        addButton.title = "リアクションを選択";
        addButton.setAttribute("aria-label", "リアクションを選択");
        addButton.setAttribute("aria-expanded", String(menuOpen));
        addButton.disabled = busy;

        addButton.addEventListener("click", () => {
            if (busy) return;

            menuOpen = !menuOpen;
            renderReactions();
        });

        area.appendChild(addButton);

        // 選択メニュー
        if (menuOpen) {
            const menu = document.createElement("div");
            menu.className = "reaction-picker";

            REACTIONS.forEach(reaction => {
                const option = document.createElement("button");
                option.type = "button";
                option.className = "reaction-option";
                option.textContent = reaction.emoji;
                option.title = reaction.type;
                option.disabled = busy;

                if (myReaction === reaction.type) {
                    option.classList.add("is-selected");
                }

                option.addEventListener("click", () => {
                    selectReaction(reaction.type, myReaction);
                });

                menu.appendChild(option);
            });

            area.appendChild(menu);
        }
    }

    const unsubscribe = onSnapshot(reactionsRef, snapshot => {
        latestSnapshot = snapshot;
        renderReactions();
    }, error => {
        console.error(error);
        area.innerHTML = `
            <span class="reaction-error">
                リアクションを読み込めませんでした。
            </span>
        `;
    });

    return {
        element: area,
        unsubscribe
    };
}

// コメント欄を作成
function createCommentArea(postId) {
    const area = document.createElement("div");
    area.className = "bulletin-comments";

    area.innerHTML = `
        <h4>コメント</h4>

        <div class="comment-list">
            <p>コメントを読み込んでいます...</p>
        </div>

        <div class="comment-form">
            <textarea
                class="comment-input"
                placeholder="コメントを入力してください"
                rows="2"
                maxlength="1000"
            ></textarea>

            <button type="button" class="comment-submit">
                コメントする
            </button>
        </div>
    `;

    const input = area.querySelector(".comment-input");
    const button = area.querySelector(".comment-submit");
    const commentList = area.querySelector(".comment-list");

    const commentsRef = collection(
        db,
        "posts",
        postId,
        "comments"
    );

    // コメント送信
    button.addEventListener("click", async () => {
        const content = input.value.trim();

        if (!content) {
            alert("コメントを入力してください");
            input.focus();
            return;
        }

        button.disabled = true;
        button.textContent = "送信中...";

        try {
            await addDoc(commentsRef, {
                content,
                memberId: member.id,
                memberName: member.name,
                createdAt: serverTimestamp()
            });

            input.value = "";
        } catch (error) {
            console.error(error);
            alert("コメントの投稿に失敗しました。");
        } finally {
            button.disabled = false;
            button.textContent = "コメントする";
        }
    });

    // コメントごとのリアクション監視
    let commentReactionUnsubscribers = [];

    const commentsQuery = query(
        commentsRef,
        orderBy("createdAt", "asc")
    );

    const unsubscribeComments = onSnapshot(commentsQuery, snapshot => {
        commentReactionUnsubscribers.forEach(unsubscribe => unsubscribe());
        commentReactionUnsubscribers = [];

        commentList.innerHTML = "";

        if (snapshot.empty) {
            commentList.innerHTML = `
                <p class="comment-empty">
                    まだコメントはありません。
                </p>
            `;
            return;
        }

        snapshot.forEach(documentSnapshot => {
            const comment = documentSnapshot.data();
            const commentId = documentSnapshot.id;

            const commentElement = document.createElement("div");
            commentElement.className = "bulletin-comment";

            const name = escapeHtml(
                comment.memberName || "不明な部員"
            );

            const content = escapeHtml(comment.content || "");

            commentElement.innerHTML = `
                <div class="comment-header">
                    <strong>${name}</strong>
                    <span>${formatDate(comment.createdAt)}</span>
                </div>

                <div class="comment-content">
                    ${content.replace(/\n/g, "<br>")}
                </div>
            `;

            const commentRef = doc(
                db,
                "posts",
                postId,
                "comments",
                commentId
            );

            // 自分のコメントだけ編集・削除ボタンを表示
            if (comment.memberId === member.id) {
                const ownerActions = createOwnerActions(
                    () => openCommentEditor(
                        commentElement,
                        commentRef,
                        comment,
                        ownerActions
                    ),
                    () => {
                        if (confirm("このコメントを削除しますか？")) {
                            deleteComment(commentRef);
                        }
                    }
                );

                commentElement.appendChild(ownerActions);

            }

            // コメントのリアクション欄
            const reaction = createReactionArea(commentRef);

            commentElement.appendChild(reaction.element);

            commentReactionUnsubscribers.push(
                reaction.unsubscribe
            );

            commentList.appendChild(commentElement);
        });

    }, error => {
        console.error(error);

        commentList.innerHTML = `
            <p class="bulletin-error">
                コメントを読み込めませんでした。
            </p>
        `;
    });

    return {
        element: area,
        unsubscribe: () => {
            unsubscribeComments();

            commentReactionUnsubscribers.forEach(
                unsubscribe => unsubscribe()
            );

            commentReactionUnsubscribers = [];
        }
    };
}

// 投稿一覧をリアルタイム監視
const postsQuery = query(
    postsRef,
    orderBy("createdAt", "desc")
);

onSnapshot(postsQuery, snapshot => {
    cleanupListeners();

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
        const postId = documentSnapshot.id;

        const postElement = document.createElement("article");
        postElement.className = "bulletin-post";

        const title = escapeHtml(post.title || "");
        const content = escapeHtml(post.content || "");
        const memberName = escapeHtml(
            post.memberName || "不明な部員"
        );

        postElement.innerHTML = `
            <div class="bulletin-post-header">
                <h3>${title}</h3>
                <span class="bulletin-post-date">
                    ${formatDate(post.createdAt)}
                </span>
            </div>

            <p class="bulletin-post-author">
                投稿者：${memberName}
            </p>

            <div class="bulletin-post-content">
                ${content.replace(/\n/g, "<br>")}
            </div>
        `;

        const postRef = doc(db, "posts", postId);

        // 自分の投稿だけ編集・削除ボタンを表示
        if (post.memberId === member.id) {
            const ownerActions = createOwnerActions(
                () => openPostEditor(
                    postElement,
                    postRef,
                    post,
                    ownerActions
                ),
                () => {
                    if (confirm(
                        "この投稿を削除しますか？\nコメントやリアクションも削除されます。"
                    )) {
                        deletePost(postRef);
                    }
                }
            );

            postElement.appendChild(ownerActions);
        }

        // 投稿のリアクション
        const postReaction = createReactionArea(postRef);

        postElement.appendChild(postReaction.element);

        activeUnsubscribers.push(
            postReaction.unsubscribe
        );

        // コメント欄
        const commentArea = createCommentArea(postId);

        postElement.appendChild(commentArea.element);

        activeUnsubscribers.push(
            commentArea.unsubscribe
        );

        postList.appendChild(postElement);
    });

}, error => {
    console.error(error);

    cleanupListeners();

    postList.innerHTML = `
        <p class="bulletin-error">
            投稿を読み込めませんでした。
        </p>
    `;
});
