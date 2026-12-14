
import { db } from "./firebase.js";

import {
    ensureAnonymousAuth,
    requireMember,
    setupLogout,
    escapeHtml
} from "./common.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    query,
    where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const member = requireMember();

if (member) {
    await ensureAnonymousAuth();
    setupLogout();

    if (member.role !== "admin") {
        document.querySelector("main").innerHTML = `
            <section class="panel">
                <h1>管理者専用ページです</h1>
                <a href="index.html">戻る</a>
            </section>
        `;
    } else {
        const message = document.getElementById("admin-message");
        const membersTable = document.getElementById("members-table");

        let membersList = [];

        // メッセージ表示
        function showMessage(text, error = false) {
            message.textContent = text;
            message.style.color = error ? "#b42318" : "#315fd3";
        }

        // 部員一覧の読み込み
        async function loadMembers() {
            try {
                const snap = await getDocs(collection(db, "members"));

                membersList = snap.docs
                    .map(d => ({
                        id: d.id,
                        ...d.data()
                    }))
                    .sort((a, b) => a.id.localeCompare(b.id));

                renderMembers();

            } catch (error) {
                console.error(error);
                showMessage("部員情報を読み込めませんでした。", true);
            }
        }

        // 部員一覧の表示
        function renderMembers() {
            membersTable.innerHTML = membersList.length
                ? membersList.map(m => `
                    <tr>
                        <td>${escapeHtml(m.id)}</td>

                        <td>
                            <input
                                class="table-input"
                                data-name="${escapeHtml(m.id)}"
                                value="${escapeHtml(m.name || "")}"
                            >
                        </td>

                        <td>
                            <select data-role="${escapeHtml(m.id)}">
                                <option
                                    value="member"
                                    ${m.role !== "admin" ? "selected" : ""}
                                >
                                    一般部員
                                </option>

                                <option
                                    value="admin"
                                    ${m.role === "admin" ? "selected" : ""}
                                >
                                    管理者
                                </option>
                            </select>
                        </td>

                        <td>
                            ${m.active === false ? "無効" : "有効"}
                        </td>

                        <td class="actions">
                            <button
                                class="small-button"
                                data-save="${escapeHtml(m.id)}"
                            >
                                保存
                            </button>

                            <button
                                class="small-button"
                                data-toggle="${escapeHtml(m.id)}"
                            >
                                ${m.active === false ? "有効化" : "無効化"}
                            </button>

                            <button
                                class="small-button danger"
                                data-remove="${escapeHtml(m.id)}"
                            >
                                削除
                            </button>
                        </td>
                    </tr>
                `).join("")
                : '<tr><td colspan="5">部員がいません。</td></tr>';
        }

        // 有効な管理者が何人いるか確認
        function getActiveAdminCount() {
            return membersList.filter(m =>
                m.role === "admin" && m.active !== false
            ).length;
        }

        // 部員情報の保存
        membersTable.addEventListener("click", async event => {
            const saveButton = event.target.closest("[data-save]");

            if (!saveButton) return;

            const id = saveButton.dataset.save;

            const nameInput = membersTable.querySelector(
                `[data-name="${CSS.escape(id)}"]`
            );

            const roleSelect = membersTable.querySelector(
                `[data-role="${CSS.escape(id)}"]`
            );

            const name = nameInput.value.trim();
            const role = roleSelect.value;

            if (!name) {
                showMessage("名前を入力してください。", true);
                return;
            }

            const target = membersList.find(m => m.id === id);

            if (
                target &&
                target.role === "admin" &&
                target.active !== false &&
                role !== "admin" &&
                getActiveAdminCount() <= 1
            ) {
                showMessage(
                    "最後の有効な管理者の権限は解除できません。",
                    true
                );
                return;
            }

            try {
                await updateDoc(doc(db, "members", id), {
                    name,
                    role
                });

                showMessage("部員情報を更新しました。");
                await loadMembers();

            } catch (error) {
                console.error(error);
                showMessage("更新に失敗しました。", true);
            }
        });

        // 有効・無効の切り替えと削除
        membersTable.addEventListener("click", async event => {
            const toggleButton = event.target.closest("[data-toggle]");
            const removeButton = event.target.closest("[data-remove]");

            // 有効・無効の切り替え
            if (toggleButton) {
                const id = toggleButton.dataset.toggle;

                const target = membersList.find(m => m.id === id);

                if (!target) return;

                const isActive = target.active !== false;

                if (id === member.id && isActive) {
                    showMessage("自分自身を無効化することはできません。", true);
                    return;
                }

                if (
                    isActive &&
                    target.role === "admin" &&
                    getActiveAdminCount() <= 1
                ) {
                    showMessage(
                        "最後の有効な管理者は無効化できません。",
                        true
                    );
                    return;
                }

                const newActive = !isActive;

                if (!confirm(
                    `${target.name || id} を${newActive ? "有効" : "無効"}にしますか？`
                )) {
                    return;
                }

                try {
                    await updateDoc(doc(db, "members", id), {
                        active: newActive
                    });

                    showMessage(
                        newActive
                            ? "部員を有効化しました。"
                            : "部員を無効化しました。"
                    );

                    await loadMembers();

                } catch (error) {
                    console.error(error);
                    showMessage("状態の変更に失敗しました。", true);
                }

                return;
            }

            // 部員の削除
            if (removeButton) {
                const id = removeButton.dataset.remove;

                const target = membersList.find(m => m.id === id);

                if (!target) return;

                if (id === member.id) {
                    showMessage("自分自身は削除できません。", true);
                    return;
                }

                if (
                    target.role === "admin" &&
                    target.active !== false &&
                    getActiveAdminCount() <= 1
                ) {
                    showMessage(
                        "最後の有効な管理者は削除できません。",
                        true
                    );
                    return;
                }

                if (!confirm(
                    `${target.name || id} を削除しますか？\n関連する出欠データは残ります。`
                )) {
                    return;
                }

                try {
                    await deleteDoc(doc(db, "members", id));

                    showMessage("部員を削除しました。");
                    await loadMembers();

                } catch (error) {
                    console.error(error);
                    showMessage("削除に失敗しました。", true);
                }
            }
        });

        // 部員の追加
        document.getElementById("add-member-form")
            .addEventListener("submit", async event => {
                event.preventDefault();

                const id = document.getElementById("new-member-id")
                    .value.trim();

                const name = document.getElementById("new-member-name")
                    .value.trim();

                const role = document.getElementById("new-member-role")
                    .value;

                if (!id || !name) {
                    showMessage("部員IDと名前を入力してください。", true);
                    return;
                }

                try {
                    const ref = doc(db, "members", id);
                    const exists = await getDoc(ref);

                    if (exists.exists()) {
                        showMessage(
                            "その部員IDはすでに登録されています。",
                            true
                        );
                        return;
                    }

                    await setDoc(ref, {
                        name,
                        role,
                        active: true
                    });

                    event.target.reset();

                    showMessage("部員を追加しました。");

                    await loadMembers();

                } catch (error) {
                    console.error(error);
                    showMessage("部員の追加に失敗しました。", true);
                }
            });

        // バックアップ対象年度
        const yearSelect = document.getElementById("backup-year");
        const currentYear = new Date().getFullYear();

        for (let y = currentYear - 2; y <= currentYear + 1; y++) {
            const option = document.createElement("option");

            option.value = y;
            option.textContent = `${y}年度`;

            yearSelect.append(option);
        }

        // 年度バックアップ
        document.getElementById("backup-button")
            .addEventListener("click", async () => {
                const startYear = Number(yearSelect.value);

                if (!startYear) {
                    showMessage("バックアップする年度を選択してください。", true);
                    return;
                }

                const start = `${startYear}-04-01`;
                const end = `${startYear + 1}-03-31`;

                try {
                    const snap = await getDocs(
                        query(
                            collection(db, "attendances"),
                            where("date", ">=", start),
                            where("date", "<=", end)
                        )
                    );

                    const data = snap.docs.map(d => ({
                        id: d.id,
                        ...d.data()
                    }));

                    const backup = {
                        schoolYear: startYear,
                        exportedAt: new Date().toISOString(),
                        attendances: data
                    };

                    const blob = new Blob(
                        [JSON.stringify(backup, null, 2)],
                        { type: "application/json" }
                    );

                    const url = URL.createObjectURL(blob);

                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `attendance_${startYear}.json`;
                    a.click();

                    URL.revokeObjectURL(url);

                    showMessage(
                        `${startYear}年度のバックアップを作成しました。`
                    );

                } catch (error) {
                    console.error(error);
                    showMessage("バックアップに失敗しました。", true);
                }
            });

        // 初期表示
        await loadMembers();
    }
}
