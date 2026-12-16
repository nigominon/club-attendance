# News Bot

NHKニュースのRSSから最新記事を取得し、毎朝Slackに通知するBotです。

## 機能

- NHKのRSSから最新ニュースを取得
- 同じ記事を二度通知しない(重複排除)
- GitHub Actionsで毎朝7時に自動実行

## 構成

RSS → Python → Firestore → Slack
(GitHub Actionsで毎朝実行)

## 使用技術

- Python 3.12 / feedparser / requests
- Firebase Firestore
- Slack Incoming Webhooks
- GitHub Actions

## 工夫した点

- **状態をFirestoreに保存**:GitHub Actionsは実行ごとに環境が初期化されるため、通知済みの記事をクラウドDBで管理しました
- **重複排除**:URLのハッシュをドキュメントIDにして、書き込み時に重複を防いでいます
- **失敗時に再送される順序**:Slackへ送信できた記事だけを通知済みにしています


## 苦労した点

- 最初に使ったNHKのRSSが更新停止していたため、現行のURLに切り替えました。今後は更新停止を検知する仕組みを追加予定です。

## セットアップ

```bash
pip install -r requirements.txt
```

`.env` に `SLACK_WEBHOOK_URL` を設定し、`serviceAccountKey.json` を配置して、次を実行します。

```bash
python src/main.py
```

## 今後の改善

- フィード更新停止の検知
- テストの追加
- 失敗時のSlack通知
