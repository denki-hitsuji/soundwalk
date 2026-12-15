export function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, "");
}

export function buildPerformanceManageUrl(origin: string, performanceId: string): string {
  const base = normalizeOrigin(origin);
  return base && performanceId ? `${base}/musician/performances/${performanceId}` : '';
}

export function buildBandPageUrl(origin: string, slug: string): string {
  const base = normalizeOrigin(origin);
  return base && slug ? `${base}/bands/${encodeURIComponent(slug)}` : "";
}

export function buildReservationUrl(origin: string, slug: string, performanceId: string): string {
  const pageUrl = buildBandPageUrl(origin, slug);
  return pageUrl ? `${pageUrl}/reserve/${performanceId}` : "";
}
