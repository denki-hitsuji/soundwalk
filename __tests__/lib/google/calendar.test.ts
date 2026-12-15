/** @jest-environment node */
jest.mock("server-only", () => ({}));
import { fetchCalendarLiveEvents, CalendarAccessError } from "@/lib/google/calendar";

const range = { startDate: "2026-01-01", endDate: "2026-12-31" };
const mockFetch = jest.fn();
const event = (id: string, summary: string, start: object, extra = {}) => ({ id, summary, start, ...extra });
beforeEach(() => { mockFetch.mockReset(); global.fetch = mockFetch; });
const page = (body: object) => ({ ok: true, status: 200, json: async () => body });

it("walks all pages, matches titles only, expands recurrences, and uses Japan dates", async () => {
  mockFetch.mockResolvedValueOnce(page({ summary: "calendar@example.com", nextPageToken: "page2", items: [
    event("all-day", "終日ライブ", { date: "2026-02-01" }),
    event("description-only", "練習", { date: "2026-02-02" }, { description: "ライブ" }),
    event("deleted", "ライブ", { date: "2026-02-03" }, { status: "cancelled" }),
    event("before", "ライブ", { dateTime: "2025-12-31T00:00:00+09:00" }),
  ] })).mockResolvedValueOnce(page({ items: [
    event("recurring_1", "深夜ライブ", { dateTime: "2026-01-01T16:00:00Z" }, { location: "会場A", description: "詳細" }),
    event("recurring_2", "深夜ライブ", { dateTime: "2026-01-08T16:00:00Z" }),
    event("after", "ライブ", { dateTime: "2026-12-31T16:00:00Z" }),
  ] }));
  const result = await fetchCalendarLiveEvents("secret", range);
  expect(result.calendarName).toBe("calendar@example.com");
  expect(result.events.map(e => [e.id, e.date])).toEqual([
    ["recurring_1", "2026-01-02"], ["recurring_2", "2026-01-09"], ["all-day", "2026-02-01"],
  ]);
  expect(result.events[0]).toMatchObject({ location: "会場A", description: "詳細" });
  const url = new URL(mockFetch.mock.calls[1][0]);
  expect(url.searchParams.get("pageToken")).toBe("page2");
  expect(url.searchParams.get("singleEvents")).toBe("true");
  expect(url.searchParams.get("timeMax")).toBe("2026-12-31T15:00:00.000Z");
  expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe("Bearer secret");
});

it.each([401, 403])("requests reconnection on %s", async status => {
  mockFetch.mockResolvedValue({ status, ok: false, json: async () => ({}) });
  await expect(fetchCalendarLiveEvents("secret", range)).rejects.toBeInstanceOf(CalendarAccessError);
});

it("does not return a partial scan if a later page fails", async () => {
  mockFetch.mockResolvedValueOnce(page({ nextPageToken: "next", items: [event("1", "ライブ", { date: "2026-01-01" })] }))
    .mockResolvedValueOnce({ status: 500, ok: false });
  await expect(fetchCalendarLiveEvents("secret", range)).rejects.toThrow("取得できませんでした");
});

it.each([
  { startDate: "2026-02-30", endDate: "2026-03-01" },
  { startDate: "2026-03-01", endDate: "2026-01-01" },
])("rejects invalid ranges before contacting Google", async invalid => {
  await expect(fetchCalendarLiveEvents("secret", invalid)).rejects.toThrow("正しく指定");
  expect(mockFetch).not.toHaveBeenCalled();
});
