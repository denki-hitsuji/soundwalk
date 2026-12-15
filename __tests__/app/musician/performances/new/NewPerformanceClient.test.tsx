import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import NewPerformanceClient from "@/app/musician/performances/new/NewPerformanceClient";
import { upsertPerformance } from "@/lib/api/performancesAction";
import type { ActRow } from "@/lib/utils/acts";
const mockPush = jest.fn();
const mockRefresh = jest.fn();
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush, refresh: mockRefresh }), useSearchParams: () => mockParams }));
jest.mock("@/lib/api/performancesAction", () => ({ upsertPerformance: jest.fn() }));
const returnTo = "/musician/calendar/import?startDate=2026-01-01&endDate=2026-12-31";
const acts = [{ id: "a1", name: "バンド", act_type: "band" }] as ActRow[];
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = new URLSearchParams({ date: "2026-09-08", actId: "a1", venue: "会場", memo: "ライブ\n詳細", returnTo });
  (upsertPerformance as jest.Mock).mockResolvedValue("p1");
});
it("prefills and saves with the existing writer, then returns to the same import list", async () => {
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  expect(screen.getByDisplayValue("2026-09-08")).toBeInTheDocument();
  expect(screen.getByDisplayValue("会場")).toBeInTheDocument();
  fireEvent.click(screen.getByText("このライブを記録する"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(returnTo));
  expect(upsertPerformance).toHaveBeenCalledWith({ id: null, profile_id: "u1", act_id: "a1", event_date: "2026-09-08", venue_name: "会場", memo: "ライブ\n詳細" });
});
it("cancel returns without saving", () => {
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("キャンセル"));
  expect(mockPush).toHaveBeenCalledWith(returnTo);
  expect(upsertPerformance).not.toHaveBeenCalled();
});
it("keeps the form on save failure", async () => {
  (upsertPerformance as jest.Mock).mockRejectedValue(new Error("failed"));
  const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("このライブを記録する"));
  await waitFor(() => expect(alert).toHaveBeenCalled());
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.getByText("このライブを記録する")).toBeEnabled();
  alert.mockRestore(); log.mockRestore();
});
it("uses the normal list as fallback for external return URLs", () => {
  mockParams.set("returnTo", "https://example.com");
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("キャンセル"));
  expect(mockPush).toHaveBeenCalledWith("/musician/performances");
});
