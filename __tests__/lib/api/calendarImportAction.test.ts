jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: jest.fn() }));
jest.mock("@/lib/db/performances", () => ({ getPerformancesInRangeDb: jest.fn() }));
jest.mock("@/lib/google/calendar", () => ({ fetchCalendarLiveEvents: jest.fn(), CalendarAccessError: class extends Error {} }));
import { getCurrentUser } from "@/lib/auth/session.server";
import { getPerformancesInRangeDb } from "@/lib/db/performances";
import { fetchCalendarLiveEvents, CalendarAccessError } from "@/lib/google/calendar";
import { scanCalendarAction, getCalendarRegistrationsAction } from "@/lib/api/calendarImportAction";
const range = { startDate: "2026-01-01", endDate: "2026-12-31" };
beforeEach(() => { jest.clearAllMocks(); (getCurrentUser as jest.Mock).mockResolvedValue({ id: "soundwalk-user" }); });
it("requires Soundwalk authentication for scanning and registration lookup", async () => {
  (getCurrentUser as jest.Mock).mockResolvedValue(null);
  await expect(scanCalendarAction(range, "google-token")).rejects.toThrow("ログイン");
  await expect(getCalendarRegistrationsAction(range)).rejects.toThrow("ログイン");
  expect(fetchCalendarLiveEvents).not.toHaveBeenCalled();
  expect(getPerformancesInRangeDb).not.toHaveBeenCalled();
});
it("uses the separately selected Google token and returns an actionable expiration error", async () => {
  (fetchCalendarLiveEvents as jest.Mock).mockRejectedValue(new CalendarAccessError("再接続してください"));
  await expect(scanCalendarAction(range, "other-account-token")).resolves.toEqual({ needsConnection: true, message: "再接続してください" });
  expect(fetchCalendarLiveEvents).toHaveBeenCalledWith("other-account-token", range);
});
it("includes canceled registrations and reduces DB results to display fields", async () => {
  (getPerformancesInRangeDb as jest.Mock).mockResolvedValue([{ id: "p1", event_date: "2026-09-08", venue_name: "会場", status: "canceled", acts: [{ name: "バンド" }], memo: "private" }]);
  await expect(getCalendarRegistrationsAction(range)).resolves.toEqual([{ id: "p1", event_date: "2026-09-08", venue_name: "会場", act_name: "バンド", status: "canceled" }]);
  expect(getPerformancesInRangeDb).toHaveBeenCalledWith({ ...range, includeCanceled: true });
});
