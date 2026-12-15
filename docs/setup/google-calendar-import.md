# Googleカレンダーからライブを登録する

## 設定

1. Google Cloudのプロジェクトで **Google Calendar API** を有効化する。
2. OAuth同意画面に `https://www.googleapis.com/auth/calendar.events.readonly` を追加する。テスト公開の場合、利用するカレンダーアカウントをテストユーザーに追加する。外部向けの公開時にはGoogleが求めるOAuth審査を完了する。
3. ウェブアプリケーション用のOAuthクライアントを作成し、「承認済みのJavaScript生成元」に開発環境（例 `http://localhost:3000`）と本番環境のオリジンを登録する。パスは付けない。
4. ローカルの `.env.local` とデプロイ環境に次の値を設定し、再ビルドする。

```dotenv
NEXT_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

クライアントIDは公開用の識別子。クライアントシークレットは不要で、フロントエンドには設定しない。
Google Identity Servicesのトークン方式を使うため、この機能専用のリダイレクトURIは不要。既存のSupabaseログイン設定はそのまま使う。

## 利用手順

1. Soundwalkにログインし、「カレンダー」または「ライブタイムライン」の「Googleカレンダーから登録」を開く。
2. 期間を指定して「カレンダーを走査」を押す。初期値は日本時間での今年1月1日〜12月31日。
3. Googleのアカウント選択画面で、カレンダーに使うアカウント（今回の利用例: `sat1501@gmail.com`）を選び、読み取りを許可する。Soundwalkログインとは独立した接続で、アプリにアカウントを固定していない。
4. イベント一覧の右側が空欄の予定名を押す。既存の新規登録画面に日付・場所・予定名と説明（メモ）が入る。出演名義を選択して登録する。
5. 保存またはキャンセルすると、同じ検索期間・イベント一覧に戻る。登録状況はDBから再取得される。
6. 別のGoogleアカウントに変更するには「Googleアカウントを切り替える」を押す。

## 実装上の判断

- 対象は選択したGoogleアカウントのメインカレンダー。共有カレンダーやサブカレンダーの選択は含めない。
- `summary` に「ライブ」を含むイベントだけを採用する。説明だけに「ライブ」がある予定は対象外。
- ページ末尾まで取得し、繰り返し予定は各回に展開する。Googleで削除・キャンセル済みの予定は除外する。
- 時刻付き予定は日本時間での開始日、終日・複数日予定は開始日で照合する。終了日も検索に含む。
- 右側の対象は既存の `getPerformancesInRangeDb` と同じ出演名義スコープ。キャンセル済みのSoundwalk登録も登録状況として表示する（既存カレンダー画面の除外動作は変えない）。同日に複数登録があればすべて表示する。
- 照合は日付だけ。同日の別イベントが登録されていれば右側は埋まる。この一覧からは登録できないため、別イベントの追加が必要な場合は通常の新規登録を使う。
- イベントIDによる永続的な同期や重複防止制約は追加しない。他タブや複数利用者の同時登録は日付照合だけでは排除できない。
- Googleアクセストークンはコンポーネントのメモリにだけ保持する。URL、DB、ブラウザストレージに保存しない。期限切れ・画面再読み込み後の再走査ではアカウントを選び直す。
- 復帰用のイベント一覧はタブ内の `sessionStorage` にSoundwalkユーザー別で保存し、登録状況は保存しない。タブを閉じた場合、ストレージが利用不可の場合は再走査が必要。
- Googleアカウント切り替え成功時には前の結果を破棄する。接続をキャンセルした場合は元の結果を保持する。
- 登録状況取得が失敗・処理中の場合は「確認中」と表示し、新規登録リンクを出さない。

## 手動確認

- 設定済み環境でSoundwalkログインと異なるGoogleアカウントを選び、対象カレンダー名とイベントを確認する。
- 未登録予定を保存して同じ一覧に戻り、右側に登録が表示されることを確認する。キャンセル時は登録が増えないことを確認する。
- Googleアカウント切り替え、権限拒否、ポップアップを閉じる操作、期限切れ後の再接続を確認する。

## 参照

- [Google Calendar Events: list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list)
- [Google Identity Services Token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
- [Google OAuth JavaScript API reference](https://developers.google.com/identity/oauth2/web/reference/js-reference)
