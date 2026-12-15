export function sanitizeNextPath(
  raw: string | null,
  fallback = "/musician"
): string {
  return raw?.startsWith("/") && !raw.startsWith("//") && !/[\\\u0000-\u001f\u007f]/.test(raw) ? raw : fallback;
}
