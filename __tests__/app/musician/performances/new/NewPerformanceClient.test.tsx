import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import NewPerformanceClient from "@/app/musician/performances/new/NewPerformanceClient";
import { createPerformanceWithDetailsAction } from "@/lib/api/performancesAction";
import type { ActRow } from "@/lib/utils/acts";
const mockPush = jest.fn();
const mockRefresh = jest.fn();
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush, refresh: mockRefresh }), useSearchParams: () => mockParams }));
jest.mock("@/lib/api/performancesAction", () => ({ createPerformanceWithDetailsAction: jest.fn() }));
const returnTo = "/musician/calendar/import?startDate=2026-01-01&endDate=2026-12-31";
const acts = [{ id: "a1", name: "バンド", act_type: "band" }] as ActRow[];
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockParams = new URLSearchParams({ date: "2026-09-08", actId: "a1", venue: "会場", memo: "ライブ\n詳細", returnTo });
  (createPerformanceWithDetailsAction as jest.Mock).mockResolvedValue("p1");
});
it("prefills and saves with details, then returns to the same import list", async () => {
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  expect(screen.getByDisplayValue("2026-09-08")).toBeInTheDocument();
  expect(screen.getByDisplayValue("会場")).toBeInTheDocument();
  fireEvent.click(screen.getByText("登録する"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith(returnTo));
  expect(createPerformanceWithDetailsAction).toHaveBeenCalledWith(expect.objectContaining({ profile_id: "u1", act_id: "a1", event_date: "2026-09-08", venue_name: "会場", memo: "ライブ\n詳細" }));
});
it("cancel returns without saving", () => {
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("キャンセル"));
  expect(mockPush).toHaveBeenCalledWith(returnTo);
  expect(createPerformanceWithDetailsAction).not.toHaveBeenCalled();
});
it("keeps the form on save failure", async () => {
  (createPerformanceWithDetailsAction as jest.Mock).mockRejectedValue(new Error("failed"));
  const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("登録する"));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("failed"));
  expect(alert).not.toHaveBeenCalled();
  expect(screen.getByDisplayValue("会場")).toBeInTheDocument();
  expect(screen.getByLabelText("メモ")).toHaveValue("ライブ\n詳細");
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.getByText("登録する")).toBeEnabled();
  alert.mockRestore(); log.mockRestore();
});
it("uses the normal list as fallback for external return URLs", () => {
  mockParams.set("returnTo", "https://example.com");
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.click(screen.getByText("キャンセル"));
  expect(mockPush).toHaveBeenCalledWith("/musician/performances");
});

it("opens the created performance when returnTo is absent and remembers the act", async () => {
  mockParams.delete("returnTo");
  mockParams.set("title", " ワンマン "); mockParams.set("open", "18:00"); mockParams.set("start", "19:00");
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  expect(screen.getByLabelText("イベント名")).toHaveValue(" ワンマン ");
  fireEvent.change(screen.getByLabelText("料金（円）"), { target: { value: "0" } });
  fireEvent.click(screen.getByLabelText("ワンドリンク別"));
  fireEvent.click(screen.getByText("登録する"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/musician/performances/p1"));
  expect(localStorage.getItem("soundwalk:last-performance-act:u1")).toBe("a1");
  expect(createPerformanceWithDetailsAction).toHaveBeenCalledWith(expect.objectContaining({ title: "ワンマン", open_time: "18:00", start_time: "19:00", customer_charge_yen: 0, one_drink_required: true }));
});
it.each([
  ["a1", "a2", 2, "a1"], [null, "a2", 2, "a2"], [null, null, 1, "a1"],
  [null, null, 2, ""], ["deleted", "a2", 2, "a2"], [null, "deleted", 2, ""],
  ["deleted", "deleted", 1, "a1"],
])("act defaults query=%s previous=%s count=%s", (query, previous, count, expected) => {
  mockParams.delete("actId");
  if (query) mockParams.set("actId", query);
  if (previous) localStorage.setItem("soundwalk:last-performance-act:u1", previous);
  const myActs = [...acts, { ...acts[0], id: "a2", name: "ソロ" }].slice(0, Number(count));
  const { rerender } = render(<NewPerformanceClient userId="u1" myActs={myActs} />);
  expect(screen.getByRole("combobox")).toHaveValue(expected);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "a1" } });
  rerender(<NewPerformanceClient userId="u1" myActs={[...myActs]} />);
  expect(screen.getByRole("combobox")).toHaveValue("a1");
});
it("ignores another user's remembered act", () => {
  mockParams.delete("actId");
  localStorage.setItem("soundwalk:last-performance-act:other", "a2");
  render(<NewPerformanceClient userId="u1" myActs={[...acts, { ...acts[0], id: "a2" }]} />);
  expect(screen.getByRole("combobox")).toHaveValue("");
});
it("shows validation next to the field without saving", () => {
  render(<NewPerformanceClient userId="u1" myActs={acts} />);
  fireEvent.change(screen.getByLabelText("料金（円）"), { target: { value: "-1" } });
  fireEvent.click(screen.getByText("登録する"));
  expect(screen.getByLabelText("料金（円）")).toHaveAttribute("aria-invalid", "true");
  expect(createPerformanceWithDetailsAction).not.toHaveBeenCalled();
});
