import { normalizeOrigin, buildBandPageUrl, buildReservationUrl, buildPerformanceManageUrl } from "@/lib/utils/publicUrls";

it('builds a management URL with normalized origin or omits it without origin', () => {
  expect(buildPerformanceManageUrl('https://example.com///', 'p')).toBe('https://example.com/musician/performances/p');
  expect(buildPerformanceManageUrl('', 'p')).toBe('');
  expect(buildPerformanceManageUrl('https://example.com', '')).toBe('');
});

it("removes trailing slashes and encodes the slug", () => {
  expect(normalizeOrigin("https://example.com///")).toBe("https://example.com");
  expect(normalizeOrigin("https://example.com")).toBe("https://example.com");
  expect(buildBandPageUrl("https://example.com/", "日本 /?"))
    .toBe(`https://example.com/bands/${encodeURIComponent("日本 /?")}`);
  expect(buildReservationUrl("https://example.com///", "日本 /?", "p"))
    .toBe(`https://example.com/bands/${encodeURIComponent("日本 /?")}/reserve/p`);
});
it.each([["", "band"], ["https://example.com", ""], ["", ""]])("returns empty for missing origin or slug", (origin, slug) => {
  expect(buildBandPageUrl(origin, slug)).toBe("");
  expect(buildReservationUrl(origin, slug, "p")).toBe("");
});
