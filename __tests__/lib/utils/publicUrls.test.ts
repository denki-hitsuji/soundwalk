import { normalizeOrigin, buildBandPageUrl, buildReservationUrl } from "@/lib/utils/publicUrls";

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
