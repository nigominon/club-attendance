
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
    orderBy
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const member = requireMember();

if (member) {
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
    let selectedDate = "";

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

        document.getElementById("attendance-table").innerHTML =
            '<tr><td colspan="4">データを読み込めません。Firestoreルールを確認してください。</td></tr>';

        document.getElementById("calendar").innerHTML =
            '<p>カレンダーを読み込めません。</p>';
    }

    // 月を変更
    monthPicker.addEventListener("change", () => {
        selectedDate = "";
        render();
    });

    // 出欠一覧の絞り込み
    document.getElementById("status-filter")
        .addEventListener("change", render);

    // カレンダーの日付をクリック
    document.getElementById("calendar")
        .addEventListener("click", event => {
            const cell = event.target.closest(
                ".calendar-cell[data-date]"
            );

            if (!cell) return;

            selectedDate = cell.dataset.date;
            render();
        });

    // キーボードでも日付を選択できる
    document.getElementById("calendar")
        .addEventListener("keydown", event => {
            if (event.key !== "Enter" && event.key !== " ") return;

            const cell = event.target.closest(
                ".calendar-cell[data-date]"
            );

            if (!cell) return;

            event.preventDefault();
            selectedDate = cell.dataset.date;
            render();
        });

    // 全体の表示
    function render() {
        const month = monthPicker.value;

        const filteredMonth = records.filter(r =>
            (r.date || "").startsWith(month)
        );

        const absent = filteredMonth.filter(
            r => r.status === "欠席"
        ).length;

        const late = filteredMonth.filter(
            r => r.status === "遅刻"
        ).length;

        document.getElementById("month-summary").innerHTML = `
            <div class="summary-card">
                <span>欠席</span>
                <strong>${absent}</strong>
                <small>件</small>
            </div>

            <div class="summary-card">
                <span>遅刻</span>
                <strong>${late}</strong>
                <small>件</small>
            </div>

            <div class="summary-card">
                <span>登録件数</span>
                <strong>${filteredMonth.length}</strong>
                <small>件</small>
            </div>
        `;

        renderCalendar(month, filteredMonth);

        const status =
            document.getElementById("status-filter").value;

        const rows = records.filter(r =>
            !status || r.status === status
        );

        document.getElementById("attendance-table").innerHTML =
            rows.length
                ? rows.map(r => `
                    <tr>
                        <td>${escapeHtml(r.date || "")}</td>
                        <td>${escapeHtml(members[r.member_id] || r.member_id || "")}</td>
                        <td>
                            <span class="tag ${
                                r.status === "欠席" ? "red" : "orange"
                            }">
                                ${escapeHtml(r.status || "")}
                            </span>
                        </td>
                        <td>${escapeHtml(r.reason || "—")}</td>
                    </tr>
                `).join("")
                : '<tr><td colspan="4">登録はありません。</td></tr>';
    }

    // カレンダー表示
    function renderCalendar(month, items) {
        const [year, mon] = month.split("-").map(Number);

        const first = new Date(year, mon - 1, 1);
        const start = first.getDay();
        const days = new Date(year, mon, 0).getDate();

        const byDay = {};

        items.forEach(r => {
            const day = Number(
                (r.date || "").slice(8, 10)
            );

            if (day) {
                (byDay[day] ||= []).push(r);
            }
        });

        const names = ["日", "月", "火", "水", "木", "金", "土"];

        let html = names.map(n =>
            `<div class="calendar-head">${n}</div>`
        ).join("");

        // 月初の空白
        for (let i = 0; i < start; i++) {
            html += '<div class="calendar-cell empty"></div>';
        }

        // 日付
        for (let day = 1; day <= days; day++) {
            const date =
                `${year}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

            const list = byDay[day] || [];

            const participants = list.filter(
                r => r.status === "参加"
            );

            html += `
                <div
                    class="calendar-cell selectable ${
                        selectedDate === date ? "selected" : ""
                    }"
                    data-date="${date}"
                    role="button"
                    tabindex="0"
                    aria-label="${date}、参加${participants.length}人"
                    aria-pressed="${selectedDate === date}"
                >
                    <b>${day}</b>

                    <span class="calendar-event">
                        参加 ${participants.length}人
                    </span>
                </div>
            `;
        }

        document.getElementById("calendar").innerHTML = html;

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

        title.textContent =
            `${selectedDate} の出欠状況`;

        const statuses = [
            "参加",
            "欠席",
            "遅刻",
            "早退"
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
                html += `
                    <p class="muted">該当者はいません。</p>
                `;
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

        content.innerHTML = html;
        panel.hidden = false;
    }
}
