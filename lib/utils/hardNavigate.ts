// ログイン直後など、サーバー側にもクッキーを読ませたいときに画面ごと読み直して移動する。
export function hardNavigate(path: string): void {
  window.location.assign(path);
}
