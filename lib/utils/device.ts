/** UA文字列がスマホ・タブレット（iOS / Android）のものか。 */
export function isMobileUserAgent(ua: string): boolean {
  return /iPhone|iPad|iPod|Android/i.test(ua);
}

/** iPadOS は Mac を名乗るため、タッチ点数も合わせて判定する。 */
export function isMobileDevice(ua: string, maxTouchPoints: number): boolean {
  return isMobileUserAgent(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}
