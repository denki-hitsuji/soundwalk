jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/db/performances", () => ({ reassignPerformanceActDb: jest.fn(), createPerformanceWithDetailsDb: jest.fn(), savePerformanceDetailsFullDb: jest.fn() }));
jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: jest.fn() }));
import { createPerformanceWithDetailsAction, savePerformanceDetailsFullAction } from "@/lib/api/performancesAction";
import { createPerformanceWithDetailsDb, savePerformanceDetailsFullDb } from "@/lib/db/performances";
import { getCurrentUser } from "@/lib/auth/session.server";
const base = { profile_id: "u", act_id: "a", event_date: "2026-12-20", venue_name: null, memo: null };
beforeEach(() => { jest.clearAllMocks(); (getCurrentUser as jest.Mock).mockResolvedValue({ id: "u" }); });
it("validates and normalizes before creation", async () => {
  (createPerformanceWithDetailsDb as jest.Mock).mockResolvedValue("p");
  expect(await createPerformanceWithDetailsAction({ ...base, title: " ソロ ", customer_charge_yen: "0" })).toBe("p");
  expect(createPerformanceWithDetailsDb).toHaveBeenCalledWith(expect.objectContaining({ title: "ソロ", customer_charge_yen: 0, set_minutes: null }));
});
it.each([{ set_minutes: 601 }, { customer_charge_yen: -1 }, { title: "あ".repeat(101) }, { open_time: "25:00" }])("rejects invalid server input %s", async extra => {
  await expect(createPerformanceWithDetailsAction({ ...base, ...extra })).rejects.toThrow();
  expect(createPerformanceWithDetailsDb).not.toHaveBeenCalled();
});
it("does not trust the client profile id", async () => {
  await expect(createPerformanceWithDetailsAction({ ...base, profile_id: "other" })).rejects.toThrow("ログイン");
  expect(createPerformanceWithDetailsDb).not.toHaveBeenCalled();
});
it("also validates detail updates before DB access", async () => {
  await expect(savePerformanceDetailsFullAction({ performanceId: "p", title: null, open_time: "19:00", start_time: "18:00", load_in_time: null, set_start_time: null, set_end_time: null, set_minutes: null, customer_charge_yen: null, one_drink_required: null, notes: null })).rejects.toThrow("開演時間");
  expect(savePerformanceDetailsFullDb).not.toHaveBeenCalled();
});

import { reassignPerformanceActAction } from "@/lib/api/performancesAction";
import { reassignPerformanceActDb } from "@/lib/db/performances";
import { revalidatePath } from "next/cache";
it("returns expected failures as values", async () => {
  (reassignPerformanceActDb as jest.Mock).mockResolvedValue({ ok: false, error: "公開ページがありません" });
  expect(await reassignPerformanceActAction({ performanceId: "p", actId: "a" })).toEqual({ ok: false, error: "公開ページがありません" });
  expect(revalidatePath).not.toHaveBeenCalled();
});
it("logs unexpected failures and returns a generic message", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  const error = new Error("private database detail");
  (reassignPerformanceActDb as jest.Mock).mockRejectedValue(error);
  expect(await reassignPerformanceActAction({ performanceId: "p", actId: "a" })).toEqual({ ok: false, error: "出演名義の変更に失敗しました。再読み込みしてお試しください。" });
  expect(log).toHaveBeenCalledWith("出演名義の変更に失敗", error);
  log.mockRestore();
});
it("revalidates detail, list and both acts after success", async () => {
  const act = { id: "new", name: "B" };
  (reassignPerformanceActDb as jest.Mock).mockResolvedValue({ ok: true, act, previousActId: "old" });
  expect(await reassignPerformanceActAction({ performanceId: "p", actId: "new" })).toEqual({ ok: true, act });
  expect(revalidatePath).toHaveBeenCalledWith("/musician/performances/p");
  expect(revalidatePath).toHaveBeenCalledWith("/musician/performances");
  expect(revalidatePath).toHaveBeenCalledWith("/musician/acts/old");
  expect(revalidatePath).toHaveBeenCalledWith("/musician/acts/new");
});
