
const memberSelect = document.getElementById("member_id");

const statusBox = document.getElementById("attendance-status");
const answerBadge = document.getElementById("answer-badge");
const currentStatus = document.getElementById("current-status");
const currentReason = document.getElementById("current-reason");

const reasonInput = document.getElementById("reason");


// 部員IDを選択したとき
memberSelect.addEventListener("change", async function () {

    const memberId = memberSelect.value;

    // 初期化
    statusBox.classList.add("hidden");
    answerBadge.textContent = "";
    currentStatus.textContent = "";
    currentReason.textContent = "";
    reasonInput.value = "";

    document.querySelectorAll('input[name="status"]').forEach(input => {
        input.checked = false;
    });

    if (!memberId) {
        return;
    }

    try {
        const response = await fetch(
            `/attendance-status?member_id=${encodeURIComponent(memberId)}`
        );

        const data = await response.json();

        if (!response.ok) {
            alert(data.error || "回答状況を取得できませんでした。");
            return;
        }

        statusBox.classList.remove("hidden");

        // 未回答の場合
        if (!data.answered) {
            answerBadge.textContent = "未回答";
            currentStatus.textContent = "まだ回答していません。";
            return;
        }

        // 回答済みの場合
        answerBadge.textContent = "回答済み";
        currentStatus.textContent = `現在の回答：${data.status}`;

        currentReason.textContent = data.reason
            ? `理由：${data.reason}`
            : "理由：なし";

        // フォームに既存の回答を反映
        document.querySelectorAll('input[name="status"]').forEach(input => {
            if (input.value === data.status) {
                input.checked = true;
            }
        });

        reasonInput.value = data.reason;

    } catch (error) {
        console.error(error);
        alert("通信エラーが発生しました。");
    }
});
