from flask import Flask, render_template, request, redirect, url_for, flash, jsonify, session
from datetime import date, datetime
import calendar
import database
from functools import wraps
import os

# ログイン必須の処理
def login_required(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        if "member_id" not in session:
            flash("ログインしてください。")
            return redirect(url_for("login"))

        return func(*args, **kwargs)

    return wrapper

# 管理者専用の処理
def admin_required(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        if "member_id" not in session:
            flash("ログインしてください。")
            return redirect(url_for("login"))

        # データベースから最新の権限を取得
        members = database.get_members()

        member = next(
            (m for m in members if m["id"] == session["member_id"]),
            None
        )

        if member is None:
            session.clear()
            flash("部員情報が見つかりません。")
            return redirect(url_for("login"))

        if member["is_admin"] != 1:
            flash("管理者権限が必要です。")
            return redirect(url_for("index"))

        return func(*args, **kwargs)

    return wrapper

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "local-development-key")


# ログイン処理
@app.route("/login", methods=["GET", "POST"])

def login():
    if request.method == "POST":
        member_id = request.form.get("member_id", "").strip()

        members = database.get_members()

        # 入力されたIDの部員を探す
        member = next(
            (m for m in members if m["id"] == member_id),
            None
        )

        if member is None:
            flash("ログインIDが見つかりません。")
            return redirect(url_for("login"))

        # ログイン状態を保存
        session.clear()
        session["member_id"] = member["id"]
        session["is_admin"] = member["is_admin"]

        flash("ログインしました！")

        if member["is_admin"] == 1:
            return redirect(url_for("dashboard"))
        else:
            return redirect(url_for("index"))

    return render_template("login.html")


# ログアウト処理
@app.route("/logout")
def logout():
    session.clear()
    flash("ログアウトしました。")
    return redirect(url_for("login"))


@app.route("/")

@login_required
def index():
    today = date.today().isoformat()

    # ログイン中の部員IDを取得
    member_id = session["member_id"]

    # ログイン中の部員情報を取得
    members = database.get_members()
    member = next(
        (m for m in members if m["id"] == member_id),
        None
    )

    # 部員が削除されていた場合
    if member is None:
        session.clear()
        flash("部員情報が見つかりません。再度ログインしてください。")
        return redirect(url_for("login"))

    return render_template(
    "index.html",
    today=today,
    member=member
)

@app.route("/attendance-status")
def attendance_status():
    member_id = session["member_id"]
    today = date.today().isoformat()

    members = database.get_members()
    member_ids = [member["id"] for member in members]

    if member_id not in member_ids:
        return jsonify({"error": "部員IDが見つかりません。"}), 404

    attendance = database.get_member_attendance(member_id, today)

    if attendance is None:
        return jsonify({"answered": False})

    return jsonify({
        "answered": True,
        "status": attendance["status"],
        "reason": attendance["reason"] or ""
    })


@app.route("/attendance", methods=["POST"])
def attendance():
    member_id = request.form.get("member_id", "").strip()
    status = request.form.get("status", "")
    reason = request.form.get("reason", "").strip()

    today = date.today().isoformat()

    members = database.get_members()
    member_ids = [member["id"] for member in members]

    if member_id not in member_ids:
        flash("部員IDが見つかりません。")
        return redirect(url_for("index"))

    allowed_statuses = ["参加", "欠席", "遅刻", "早退"]

    if status not in allowed_statuses:
        flash("正しい出欠区分を選択してください。")
        return redirect(url_for("index"))

    if status == "参加":
        reason = ""

    success = database.save_attendance(member_id, today, status, reason)

    if success:
        if status == "参加":
            flash("「参加」で提出しました！")
        elif status == "欠席":
            flash(f"「欠席」で提出しました。理由：{reason or '未入力'}")
        elif status == "遅刻":
            flash(f"「遅刻」で提出しました。理由：{reason or '未入力'}")
        elif status == "早退":
            flash(f"「早退」で提出しました。理由：{reason or '未入力'}")
    else:
        flash("登録に失敗しました。")

    return redirect(url_for("index"))


# 管理者トップページ
@app.route("/dashboard")
@admin_required
def dashboard():
    return render_template("dashboard.html")


# 出欠管理画面
@app.route("/admin")
@login_required
def admin():
    today = date.today()

    # 現在の年度を取得
    fiscal_year = database.get_current_fiscal_year()

    # 年度の開始日と終了日
    start_date = date(fiscal_year, 4, 1)
    end_date = date(fiscal_year + 1, 4, 30)

    selected_date = request.args.get("date", today.isoformat())

    try:
        selected_date = date.fromisoformat(selected_date)
    except ValueError:
        selected_date = today

    # 年度外の日付が指定された場合は今日に戻す
    if not (start_date <= selected_date <= end_date):
        selected_date = today

    selected_date = selected_date.isoformat()

    # 全部員の出欠状況を取得
    attendances = database.get_daily_member_statuses(selected_date)

    # 人数を集計
    summary = {
        "参加": 0,
        "欠席": 0,
        "遅刻": 0,
        "早退": 0,
        "未回答": 0
    }

    for item in attendances:
        if item["status"] is None:
            summary["未回答"] += 1
        else:
            summary[item["status"]] += 1

    return render_template(
        "admin.html",
        selected_date=selected_date,
        attendances=attendances,
        summary=summary,
        start_date=start_date.isoformat(),
        end_date=end_date.isoformat()
    )

# 部員管理画面
@app.route("/members")
@admin_required
def members_page():
    members = database.get_members()

    return render_template(
        "members.html",
        members=members
    )


# 部員を追加
@app.route("/members/add", methods=["POST"])
@admin_required
def add_member_page():
    member_id = request.form.get("member_id", "").strip()
    name = request.form.get("name", "").strip()

    if not member_id or not name:
        flash("部員IDと名前を入力してください。")
        return redirect(url_for("members_page"))

    # 新しく追加する部員は一般部員にする
    success = database.add_member(member_id, name, 0)

    if success:
        flash("部員を登録しました。")
    else:
        flash("その部員IDはすでに登録されています。")

    return redirect(url_for("members_page"))


# 部員情報を編集
@app.route("/members/edit", methods=["POST"])
@admin_required
def edit_member_page():
    member_id = request.form.get("member_id", "").strip()
    name = request.form.get("name", "").strip()

    if not member_id or not name:
        flash("名前を入力してください。")
        return redirect(url_for("members_page"))

    success = database.update_member(member_id, name)

    if success:
        flash("部員情報を更新しました。")
    else:
        flash("更新する部員が見つかりません。")

    return redirect(url_for("members_page"))

@app.route("/members/admin", methods=["POST"])
@admin_required
def members_admin():
    member_id = request.form.get("member_id", "").strip()
    is_admin = request.form.get("is_admin", "")

    if is_admin not in ["0", "1"]:
        flash("正しい権限を選択してください。")
        return redirect(url_for("members_page"))

    success = database.update_member_admin(
        member_id,
        int(is_admin)
    )

    if success:
        flash("管理者権限を更新しました。")
    else:
        flash("権限の更新に失敗しました。")

    return redirect(url_for("members_page"))

# 部員を削除
@app.route("/members/delete", methods=["POST"])
@admin_required
def delete_member_page():
    member_id = request.form.get("member_id", "").strip()

    success = database.delete_member(member_id)

    if success:
        flash("部員を削除しました。")
    else:
        flash("出欠記録がある部員、または存在しない部員は削除できません。")

    return redirect(url_for("members_page"))


@app.route("/calendar")
@login_required
def calendar_page():
    today = date.today()

    # 現在の年度を取得
    fiscal_year = database.get_current_fiscal_year()

    # 年度の開始・終了
    start_date = date(fiscal_year, 4, 1)
    end_date = date(fiscal_year + 1, 4, 30)

    year = request.args.get("year", today.year, type=int)
    month = request.args.get("month", today.month, type=int)

    # 不正な年月を補正
    if not (1 <= month <= 12 and 1900 <= year <= 9999):
        year, month = today.year, today.month

    # 年度の範囲外なら現在の月に戻す
    selected_date = date(year, month, 1)

    if selected_date < start_date or selected_date > end_date:
        year, month = today.year, today.month

    if not (1 <= month <= 12 and 1900 <= year <= 9999):
        year, month = today.year, today.month

    cal = calendar.Calendar(firstweekday=6)
    weeks = cal.monthdayscalendar(year, month)

    monthly_summary = database.get_monthly_summary(year, month)

    return render_template(
        "calendar.html",
        year=year,
        month=month,
        weeks=weeks,
        monthly_summary=monthly_summary,
        fiscal_year=fiscal_year
    )


if __name__ == "__main__":
    database.init_db()

    # 削除対象の出欠データ数を確認
    current_fiscal_year = database.get_current_fiscal_year()
    fiscal_year_start = f"{current_fiscal_year}-04-01"

    conn = database.get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT COUNT(*)
        FROM attendances
        WHERE date < ?
    """, (fiscal_year_start,))

    old_count = cursor.fetchone()[0]
    conn.close()

    print(f"現在の年度：{current_fiscal_year}年度")
    print(f"削除対象の出欠データ：{old_count}件")

    # 年度更新処理
    database.run_fiscal_year_maintenance()

    app.run(host="0.0.0.0", port=5000, debug=True)