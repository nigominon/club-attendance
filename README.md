# 吹奏楽部 出欠確認Web（Firebase版）

## 構成
- GitHub Pages：HTML/CSS/JavaScriptの公開
- Firebase Authentication：匿名認証（アクセス時のFirebase接続用）
- Cloud Firestore：部員・出欠データの保存

## セットアップ
1. `js/firebase.js` の `firebaseConfig` を自分のFirebaseプロジェクトの値に置き換える。
2. Firebase Authenticationで匿名認証を有効にする。
3. Firestore Databaseを作成する。
4. `firestore.rules` を確認してFirebase Consoleに反映する。
5. Firestoreの `members` コレクションに部員ドキュメントを作成する。
   - ドキュメントID：部員ID（例 `BR001`）
   - `name`：文字列（例 `テスト部員`）
   - `role`：文字列（`member` または `admin`）
   - `active`：真偽値（`true`）
6. Live ServerなどのローカルWebサーバーで `login.html` を開く。

## 注意
このプロジェクトはID入力だけの簡易ログインです。入力された部員IDと本人の身元は結びついていません。
現在のFirestoreルールは匿名認証済みの誰でも部員・出欠データを読み書きできる開発用です。管理者画面の表示制御もブラウザ側だけであり、セキュリティ上の権限管理ではありません。
実際の部員情報・理由・個人情報を保存する前に、本人認証とFirestore Security Rulesを設計し直してください。

## 年度バックアップ
管理者画面から4月1日〜翌年3月31日の出欠データをJSONでダウンロードできます。古いデータの自動削除は行いません。バックアップを別の場所に保管し、内容を確認してから削除してください。
