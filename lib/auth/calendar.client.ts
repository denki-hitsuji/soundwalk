"use client";

const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly";
type TokenResponse = { access_token?: string; error?: string; expires_in: number };
type GoogleWindow = Window & {
  google?: { accounts: { oauth2: { initTokenClient: (config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type: string }) => void;
  }) => { requestAccessToken: (options: { prompt: string }) => void } } } };
};

export function requestCalendarToken(): Promise<{ token: string; expiresAt: number }> {
  return new Promise((resolve, reject) => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID;
    const oauth = (window as GoogleWindow).google?.accounts.oauth2;
    if (!clientId || !oauth) {
      reject(new Error("Googleカレンダー接続の準備ができていません。"));
      return;
    }
    // Supabase のログインを切り替えず、カレンダーだけ別のアカウントに接続する。
    oauth.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      include_granted_scopes: false,
      callback: response => {
        if (response.error || !response.access_token) {
          reject(new Error("Googleカレンダーへの接続が許可されませんでした。"));
          return;
        }
        resolve({ token: response.access_token, expiresAt: Date.now() + response.expires_in * 1000 - 60000 });
      },
      error_callback: () => reject(new Error("接続を完了できませんでした。ポップアップを許可して再試行してください。")),
    }).requestAccessToken({ prompt: "select_account" });
  });
}
