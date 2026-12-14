
import { db } from "./firebase.js";
import {
    ensureAnonymousAuth,
    requireMember,
    setupLogout,
    escapeHtml
} from "./common.js";

import {
    collection,
    getDocs,
    query,
    orderBy,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    serverTimestamp,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const member = requireMember();

if (member) {
    await new Promise(resolve => {
        if (document.getElementById("logout-button")) {
            resolve();
        } else {
            window.addEventListener("header-loaded", resolve, {
                once: true
            });
        }
    });

    await ensureAnonymousAuth();
    setupLogout();

    document.getElementById("welcome-name").textContent =
        `${member.name} さん`;

    if (member.role === "admin") {
        document.getElementById("admin-link").hidden = false;
    }

    const now = new Date();
    const monthPicker = document.getElementById("month-picker");

    monthPicker.value =
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    let records = [];
    let members = {};
    let schedules = [];
    let selectedDate = "";

    const calendar = document.getElementById("calendar");
    const detailsContent =
        document.getElementById("day-details-content");

    // 出欠データと部員データを読み込む
    try {
        const [attendanceSnap, memberSnap] = await Promise.all([
            getDocs(
                query(
                    collection(db, "attendances"),
                    orderBy("date", "desc")
                )
            ),
            getDocs(collection(db, "members"))
        ]);

        records = attendanceSnap.docs.map(d => ({
            id: d.id,
            ...d.data()
        }));

        memberSnap.docs.forEach(d => {
            members[d.id] = d.data().name || d.id;
        });

        render();

    } catch (e) {
        console.error(e);

        calendar.innerHTML =
            '<p>カレンダーを読み込めません。</p>';
    }

    // 予定をリアルタイムで読み込む
    onSnapshot(
        collection(db, "events"),
        snapshot => {
            schedules = snapshot.docs.map(d => ({
                id: d.id,
                ...d.data()
            }));

            render();
        },
        error => {
            console.error(error);
            alert("予定を読み込めません。Firestoreのルールを確認してください。");
        }
    );

    // 月を変更
    monthPicker.addEventListener("change", () => {
        selectedDate = "";
        render();
    });

    // カレンダーの日付をクリック
    calendar.addEventListener("click", event => {
        const cell = event.target.closest(
            ".calendar-cell[data-date]"
        );

        if (!cell) return;

        selectedDate = cell.dataset.date;
        render();
    });

    // キーボードで日付を選択
    calendar.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;

        const cell = event.target.closest(
            ".calendar-cell[data-date]"
        );

        if (!cell) return;

        event.preventDefault();
        selectedDate = cell.dataset.date;
        render();
    });

    // 予定の登録・編集フォーム
    detailsContent.addEventListener("submit", async event => {
        if (event.target.id !== "schedule-form") return;

        event.preventDefault();

        const form = event.target;
        const title = form.elements["schedule-title"].value.trim();
        const detail = form.elements["schedule-detail"].value.trim();
        const editingId = form.elements["schedule-id"].value;

        if (!title) {
            alert("予定名を入力してください。");
            return;
        }

        try {
            if (editingId) {
                await updateDoc(doc(db, "events", editingId), {
                    title,
                    detail,
                    updated_at: serverTimestamp()
                });
            } else {
                await addDoc(collection(db, "events"), {
                    date: selectedDate,
                    title,
                    detail,
                    created_by: member.id,
                    updated_at: serverTimestamp()
                });
            }

            form.reset();
            alert("予定を保存しました。");

        } catch (error) {
            console.error(error);
            alert("予定を保存できませんでした。");
        }
    });

    // 予定の編集・削除
    detailsContent.addEventListener("click", async event => {
        const editButton = event.target.closest("[data-edit]");
        const deleteButton = event.target.closest("[data-delete-event]");

        if (editButton) {
            const schedule = schedules.find(
                s => s.id === editButton.dataset.edit
            );

            if (!schedule) return;

            const form = document.getElementById("schedule-form");

            form.elements["schedule-id"].value = schedule.id;
            form.elements["schedule-title"].value = schedule.title;
            form.elements["schedule-detail"].value =
                schedule.detail || "";

            form.querySelector(".schedule-submit").textContent =
                "予定を更新する";

            form.querySelector(".schedule-cancel").hidden = false;

            form.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });
        }

        if (deleteButton) {
            const id = deleteButton.dataset.deleteEvent;

            if (!confirm("この予定を削除しますか？")) return;

            try {
                await deleteDoc(doc(db, "events", id));
            } catch (error) {
                console.error(error);
                alert("予定を削除できませんでした。");
            }
        }

        if (event.target.closest(".schedule-cancel")) {
            const form = document.getElementById("schedule-form");

            form.reset();
            form.elements["schedule-id"].value = "";

            form.querySelector(".schedule-submit").textContent =
                "予定を登録する";

            form.querySelector(".schedule-cancel").hidden = true;
        }
    });

    // 全体の表示
    function render() {
        const month = monthPicker.value;

        if (!month) return;

        const filteredMonth = records.filter(r =>
            (r.date || "").startsWith(month)
        );

        renderCalendar(month, filteredMonth);
    }

    // カレンダー表示
    function renderCalendar(month, items) {
        const [year, mon] = month.split("-").map(Number);

        const first = new Date(year, mon - 1, 1);
        const start = first.getDay();
        const days = new Date(year, mon, 0).getDate();

        const byDay = {};

        items.forEach(r => {
            const day = Number(r.date.slice(8, 10));

            if (day) {
                (byDay[day] ||= []).push(r);
            }
        });

        const eventsByDate = {};

        schedules.forEach(s => {
            if (!s.date || !s.date.startsWith(month)) return;

            (eventsByDate[s.date] ||= []).push(s);
        });

        const today = new Date().toLocaleDateString("sv-SE");

        const names = ["日", "月", "火", "水", "木", "金", "土"];

        let html = names.map(n =>
            `<div class="calendar-head">${n}</div>`
        ).join("");

        for (let i = 0; i < start; i++) {
            html += '<div class="calendar-cell empty"></div>';
        }

        for (let day = 1; day <= days; day++) {
            const date =
                `${year}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

            const list = byDay[day] || [];
            const daySchedules = eventsByDate[date] || [];

            const participants = list.filter(
                r => r.status === "参加"
            );

            const isToday = date === today;
            const isSelected = selectedDate === date;

            const scheduleHtml = daySchedules.slice(0, 2).map(s => `
                <span class="calendar-event schedule-label">
                    ${escapeHtml(s.title)}
                </span>
            `).join("");

            const moreCount = daySchedules.length - 2;

            html += `
                <div
                    class="calendar-cell selectable
                        ${isToday ? "today" : ""}
                        ${isSelected ? "selected" : ""}"
                    data-date="${date}"
                    role="button"
                    tabindex="0"
                    aria-label="${date}、参加${participants.length}人"
                    aria-pressed="${isSelected}"
                >
                    <b>${day}</b>

                    <span class="calendar-event">
                        参加 ${participants.length}人
                    </span>

                    ${scheduleHtml}

                    ${
                        moreCount > 0
                            ? `<span class="calendar-event">ほか${moreCount}件</span>`
                            : ""
                    }
                </div>
            `;
        }

        calendar.innerHTML = html;

        renderDayDetails();
    }

    // 選択した日の詳細表示
    function renderDayDetails() {
        const panel = document.getElementById("day-details");

        const title =
            document.getElementById("selected-date-title");

        const content =
            document.getElementById("day-details-content");

        if (!selectedDate) {
            panel.hidden = true;
            return;
        }

        const items = records.filter(
            r => r.date === selectedDate
        );

        const daySchedules = schedules.filter(
            s => s.date === selectedDate
        );

        title.textContent =
            `${selectedDate} の出欠状況・予定`;

        const statuses = [
            "参加",
            "欠席",
            "遅刻"
        ];

        let html = '<div class="summary-grid">';

        statuses.forEach(status => {
            const count = items.filter(
                r => r.status === status
            ).length;

            html += `
                <div class="summary-card">
                    <span>${status}</span>
                    <strong>${count}</strong>
                    <small>人</small>
                </div>
            `;
        });

        html += '</div>';

        statuses.forEach(status => {
            const list = items.filter(
                r => r.status === status
            );

            html += `<h3>${status}</h3>`;

            if (list.length === 0) {
                html += '<p class="muted">該当者はいません。</p>';
                return;
            }

            html += '<ul>';

            list.forEach(r => {
                const name =
                    members[r.member_id] || r.member_id || "";

                html += `
                    <li>
                        ${escapeHtml(name)}
                        ${
                            r.reason
                                ? `：${escapeHtml(r.reason)}`
                                : ""
                        }
                    </li>
                `;
            });

            html += '</ul>';
        });

        // 予定一覧
        html += `
            <hr>
            <h3>この日の予定</h3>
        `;

        if (daySchedules.length === 0) {
            html += '<p class="muted">予定はありません。</p>';
        } else {
            daySchedules.forEach(s => {
                html += `
                    <div class="schedule-card">
                        <strong>${escapeHtml(s.title)}</strong>

                        ${
                            s.detail
                                ? `<p>${escapeHtml(s.detail).replace(/\n/g, "<br>")}</p>`
                                : ""
                        }

                        <div class="schedule-actions">
                            <button type="button"
                                class="small-button"
                                data-edit="${escapeHtml(s.id)}">
                                編集
                            </button>

                            <button type="button"
                                class="small-button danger"
                                data-delete-event="${escapeHtml(s.id)}">
                                削除
                            </button>
                        </div>
                    </div>
                `;
            });
        }

        // 予定登録フォーム
        html += `
            <hr>
            <h3>予定を登録する</h3>

            <form id="schedule-form" class="form-stack">
                <input type="hidden" name="schedule-id" value="">

                <label for="schedule-title">予定名</label>
                <input
                    type="text"
                    id="schedule-title"
                    name="schedule-title"
                    maxlength="50"
                    placeholder="例：通常練習、合奏"
                    required
                >

                <label for="schedule-detail">詳細・連絡事項</label>
                <textarea
                    id="schedule-detail"
                    name="schedule-detail"
                    rows="3"
                    maxlength="500"
                    placeholder="時間や持ち物など"
                ></textarea>

                <button type="submit" class="button full schedule-submit">
                    予定を登録する
                </button>

                <button type="button"
                    class="small-button schedule-cancel"
                    hidden>
                    編集をキャンセル
                </button>
            </form>
        `;

        content.innerHTML = html;
        panel.hidden = false;
    }
}
