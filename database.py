
import sqlite3
from datetime import date, datetime
from pathlib import Path


# データベースの保存場所
BASE_DIR = Path(__file__).resolve().parent
DATABASE = BASE_DIR / "database.db"


# バックアップの保存場所
BACKUP_DIR = BASE_DIR / "backups"


# データベースに接続
def get_connection():
    conn = sqlite3.connect(str(DATABASE))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


# 現在の年度を取得
def get_current_fiscal_year():
    today = date.today()

    if today.month >= 4:
        return today.year
    else:
        return today.year - 1


# データベースのバックアップ
def backup_database(fiscal_year):

    # バックアップフォルダを作成
    BACKUP_DIR.mkdir(exist_ok=True)

    # バックアップファイル名
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

    backup_path = (
        BACKUP_DIR /
        f"attendance_{fiscal_year}年度_{timestamp}.db"
    )

    # SQLiteのバックアップ機能を使用
    source = get_connection()
    destination = sqlite3.connect(str(backup_path))

    try:
        source.backup(destination)
    finally:
        destination.close()
        source.close()

    return str(backup_path)

# データベースに接続
def get_connection():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


# テーブルを作成
def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    # 部員情報
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS members (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            is_admin INTEGER NOT NULL DEFAULT 0
        )
    """)

    # 既存データベースに管理者権限の列があるか確認
    cursor.execute("PRAGMA table_info(members)")
    columns = [column["name"] for column in cursor.fetchall()]

    if "is_admin" not in columns:
        cursor.execute("""
            ALTER TABLE members
            ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0
        """)

    # 出欠情報
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS attendances (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            member_id TEXT NOT NULL,
            date TEXT NOT NULL,
            status TEXT NOT NULL,
            reason TEXT,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (member_id) REFERENCES members(id),
            UNIQUE(member_id, date)
        )
    """)

    conn.commit()
    conn.close()


# 部員を登録
def add_member(member_id, name, is_admin=0):
    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            INSERT INTO members (id, name, is_admin)
            VALUES (?, ?, ?)
        """, (member_id, name, is_admin))

        conn.commit()
        return True

    except sqlite3.IntegrityError:
        return False

    finally:
        conn.close()

# 部員情報を更新
def update_member(member_id, name):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        UPDATE members
        SET name = ?
        WHERE id = ?
    """, (name, member_id))

    success = cursor.rowcount > 0

    conn.commit()
    conn.close()

    return success

def update_member_admin(member_id, is_admin):
    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            UPDATE members
            SET is_admin = ?
            WHERE id = ?
        """, (is_admin, member_id))

        conn.commit()
        return cursor.rowcount > 0

    finally:
        conn.close()

# 部員を削除
def delete_member(member_id):
    conn = get_connection()
    cursor = conn.cursor()

    # 出欠記録がある部員は削除しない
    cursor.execute("""
        SELECT COUNT(*)
        FROM attendances
        WHERE member_id = ?
    """, (member_id,))

    attendance_count = cursor.fetchone()[0]

    if attendance_count > 0:
        conn.close()
        return False

    cursor.execute("""
        DELETE FROM members
        WHERE id = ?
    """, (member_id,))

    success = cursor.rowcount > 0

    conn.commit()
    conn.close()

    return success


# 部員一覧を取得
def get_members():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, name, is_admin
        FROM members
        ORDER BY id
    """)

    members = cursor.fetchall()
    conn.close()

    return members


# 出欠を登録・更新
def save_attendance(member_id, date, status, reason=""):
    from datetime import datetime

    conn = get_connection()
    cursor = conn.cursor()

    try:
        cursor.execute("""
            INSERT INTO attendances
                (member_id, date, status, reason, updated_at)
            VALUES (?, ?, ?, ?, ?)

            ON CONFLICT(member_id, date)
            DO UPDATE SET
                status = excluded.status,
                reason = excluded.reason,
                updated_at = excluded.updated_at
        """, (
            member_id,
            date,
            status,
            reason,
            datetime.now().isoformat(timespec="seconds")
        ))

        conn.commit()
        return True

    except sqlite3.IntegrityError:
        return False

    finally:
        conn.close()


# 指定日の出欠一覧を取得
def get_attendances(date):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            members.id,
            members.name,
            attendances.status,
            attendances.reason
        FROM attendances
        JOIN members
            ON members.id = attendances.member_id
        WHERE attendances.date = ?
        ORDER BY members.id
    """, (date,))

    attendances = cursor.fetchall()
    conn.close()

    return attendances

# 指定日の全部員の出欠状況を取得
def get_daily_member_statuses(date):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            members.id,
            members.name,
            attendances.status,
            attendances.reason
        FROM members
        LEFT JOIN attendances
            ON members.id = attendances.member_id
            AND attendances.date = ?
        ORDER BY members.id
    """, (date,))

    result = cursor.fetchall()
    conn.close()

    return result

# 指定日の出欠人数を集計
def get_attendance_summary(date):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            status,
            COUNT(*) AS count
        FROM attendances
        WHERE date = ?
        GROUP BY status
    """, (date,))

    summary = {
        row["status"]: row["count"]
        for row in cursor.fetchall()
    }

    conn.close()
    return summary


# テスト実行
if __name__ == "__main__":
    init_db()

    # テスト用部員を登録
    add_member("BR001", "山田太郎", 0)
    add_member("BR002", "佐藤花子", 0)
    add_member("BR003", "鈴木一郎", 1)
    add_member("AD001", "管理者", 1)

    print("部員一覧")

    for member in get_members():
        print(member["id"], member["name"])

    print("データベースの準備ができました！")


# 月ごとの参加人数を取得
def get_monthly_summary(year, month):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            date,
            SUM(CASE WHEN status = '参加' THEN 1 ELSE 0 END) AS participants,
            COUNT(*) AS responses
        FROM attendances
        WHERE strftime('%Y', date) = ?
          AND strftime('%m', date) = ?
        GROUP BY date
    """, (str(year), f"{month:02d}"))

    result = cursor.fetchall()
    conn.close()

    return {
        row["date"]: {
            "participants": row["participants"],
            "responses": row["responses"]
        }
        for row in result
    }


# 指定日の特定部員の出欠を取得
def get_member_attendance(member_id, date):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT status, reason
        FROM attendances
        WHERE member_id = ? AND date = ?
    """, (member_id, date))

    attendance = cursor.fetchone()
    conn.close()

    return attendance

# 前年度以前の出欠データを削除
def delete_old_attendances(current_fiscal_year):
    fiscal_year_start = f"{current_fiscal_year}-04-01"

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        DELETE FROM attendances
        WHERE date < ?
    """, (fiscal_year_start,))

    deleted_count = cursor.rowcount

    conn.commit()
    conn.close()

    return deleted_count

# 年度更新時のデータ整理
def run_fiscal_year_maintenance():
    today = date.today()
    current_fiscal_year = get_current_fiscal_year()

    # 5月1日になるまでは削除しない
    if today < date(current_fiscal_year, 5, 1):
        print("データ整理の時期ではありません。")
        return

    fiscal_year_start = f"{current_fiscal_year}-04-01"

    conn = get_connection()
    cursor = conn.cursor()

    # 削除対象のデータ数を確認
    cursor.execute("""
        SELECT COUNT(*)
        FROM attendances
        WHERE date < ?
    """, (fiscal_year_start,))

    old_count = cursor.fetchone()[0]
    conn.close()

    if old_count == 0:
        print("削除対象の出欠データはありません。")
        return

    # 前年度の名前でバックアップ
    backup_path = backup_database(current_fiscal_year - 1)

    # バックアップの正常性を確認
    backup_conn = sqlite3.connect(backup_path)

    try:
        result = backup_conn.execute(
            "PRAGMA integrity_check"
        ).fetchone()[0]

        backup_cursor = backup_conn.cursor()
        backup_cursor.execute("""
            SELECT COUNT(*)
            FROM attendances
            WHERE date < ?
        """, (fiscal_year_start,))

        backup_count = backup_cursor.fetchone()[0]

    finally:
        backup_conn.close()

    if result != "ok" or backup_count != old_count:
        print("バックアップの確認に失敗しました。削除を中止します。")
        return

    # バックアップ確認後に削除
    deleted_count = delete_old_attendances(current_fiscal_year)

    print(f"バックアップ完了: {backup_path}")
    print(f"古い出欠データを {deleted_count} 件削除しました。")