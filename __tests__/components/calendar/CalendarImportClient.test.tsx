import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { CalendarImportClient } from "@/components/calendar/CalendarImportClient";
import { getCalendarRegistrationsAction, scanCalendarAction } from "@/lib/api/calendarImportAction";
import { requestCalendarToken } from "@/lib/auth/calendar.client";
import { calendarImportPath } from "@/lib/utils/calendarImport";
jest.mock("@/lib/api/calendarImportAction", () => ({ getCalendarRegistrationsAction: jest.fn(), scanCalendarAction: jest.fn() }));
jest.mock("@/lib/auth/calendar.client", () => ({ requestCalendarToken: jest.fn() }));
jest.mock("next/script", () => ({ __esModule: true, default: function Script({ onReady }: { onReady: () => void }) {
  return <button onClick={onReady}>load Google</button>;
} }));
const range = { startDate: "2026-01-01", endDate: "2026-12-31" };
const events = [
  { id: "a", date: "2026-09-01", title: "未登録ライブ", location: "会場 A", description: "詳細 & 内容" },
  { id: "b", date: "2026-09-02", title: "登録済ライブ", location: "", description: "" },
];
const cacheKey = "soundwalk:calendar-import:v1:user1";
const getRegistrations = getCalendarRegistrationsAction as jest.Mock;
beforeEach(() => {
  jest.clearAllMocks(); sessionStorage.clear();
  process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_CLIENT_ID = "client";
  sessionStorage.setItem(cacheKey, JSON.stringify({ range, events, calendarName: "account-A" }));
  getRegistrations.mockResolvedValue([{ id: "p1", event_date: "2026-09-02", act_name: "バンド", venue_name: "会場B", status: "confirmed" }]);
});

it("restores the same events and fetches fresh registrations on every return", async () => {
  const view = render(<CalendarImportClient userId="user1" initialRange={range} />);
  const link = await screen.findByRole("link", { name: "未登録ライブ" });
  const params = new URL(link.getAttribute("href")!, "http://localhost").searchParams;
  expect(params.get("date")).toBe("2026-09-01");
  expect(params.get("venue")).toBe("会場 A");
  expect(params.get("memo")).toBe("未登録ライブ\n\n詳細 & 内容");
  expect(params.get("returnTo")).toBe(calendarImportPath(range));
  expect(screen.queryByRole("link", { name: "登録済ライブ" })).not.toBeInTheDocument();
  expect(scanCalendarAction).not.toHaveBeenCalled();
  view.unmount();
  getRegistrations.mockResolvedValue([{ id: "p2", event_date: "2026-09-01", act_name: "新規バンド", venue_name: "会場 A", status: "confirmed" }]);
  render(<CalendarImportClient userId="user1" initialRange={range} />);
  await screen.findByRole("link", { name: /新規バンド/ });
  expect(screen.queryByRole("link", { name: "未登録ライブ" })).not.toBeInTheDocument();
  expect(getRegistrations).toHaveBeenCalledTimes(2);
});

it("never presents DB failures as unregistered dates and permits retry", async () => {
  getRegistrations.mockRejectedValueOnce(new Error("DB failure"));
  render(<CalendarImportClient userId="user1" initialRange={range} />);
  await screen.findByRole("alert");
  expect(screen.queryByRole("link", { name: "未登録ライブ" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("登録状況を再取得"));
  await screen.findByRole("link", { name: "未登録ライブ" });
});

it("replaces cached results when switching Google accounts without altering Soundwalk login", async () => {
  (requestCalendarToken as jest.Mock).mockResolvedValue({ token: "account-B-token", expiresAt: Date.now() + 3600000 });
  (scanCalendarAction as jest.Mock).mockResolvedValue({ needsConnection: false, events: [], calendarName: "account-B" });
  render(<CalendarImportClient userId="user1" initialRange={range} />);
  await screen.findByRole("link", { name: "未登録ライブ" });
  fireEvent.click(screen.getByText("load Google"));
  fireEvent.click(screen.getByText("Googleアカウントを切り替える"));
  await screen.findByText("予定名に「ライブ」を含むイベントはありません。");
  expect(scanCalendarAction).toHaveBeenCalledWith(range, "account-B-token");
  expect(JSON.parse(sessionStorage.getItem(cacheKey)!)).toMatchObject({ calendarName: "account-B", events: [] });
  expect(sessionStorage.getItem(cacheKey)).not.toContain("token");
});

it("does not restore a different Soundwalk user's cache", async () => {
  render(<CalendarImportClient userId="user2" initialRange={range} />);
  await waitFor(() => expect(getRegistrations).not.toHaveBeenCalled());
  expect(screen.queryByText("未登録ライブ")).not.toBeInTheDocument();
});

it("ignores an old restoration request that completes after a new scan", async () => {
  let resolveOld!: (rows: unknown[]) => void;
  getRegistrations.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  getRegistrations.mockResolvedValueOnce([{ id: "new", event_date: "2026-09-01", act_name: "新しい登録", venue_name: "会場", status: "confirmed" }]);
  (requestCalendarToken as jest.Mock).mockResolvedValue({ token: "new-token", expiresAt: Date.now() + 3600000 });
  (scanCalendarAction as jest.Mock).mockResolvedValue({ needsConnection: false, events, calendarName: "new-account" });
  render(<CalendarImportClient userId="user1" initialRange={range} />);
  fireEvent.click(screen.getByText("load Google"));
  fireEvent.click(screen.getByText("カレンダーを走査"));
  await screen.findByRole("link", { name: /新しい登録/ });
  const { act } = await import("@testing-library/react");
  await act(async () => { resolveOld([]); });
  expect(screen.getByRole("link", { name: /新しい登録/ })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "未登録ライブ" })).not.toBeInTheDocument();
});

it("retains the existing account results when account selection is canceled", async () => {
  (requestCalendarToken as jest.Mock).mockRejectedValue(new Error("接続をキャンセルしました"));
  render(<CalendarImportClient userId="user1" initialRange={range} />);
  await screen.findByRole("link", { name: "未登録ライブ" });
  fireEvent.click(screen.getByText("load Google"));
  fireEvent.click(screen.getByText("Googleアカウントを切り替える"));
  await screen.findByRole("alert");
  expect(scanCalendarAction).not.toHaveBeenCalled();
  expect(JSON.parse(sessionStorage.getItem(cacheKey)!)).toMatchObject({ calendarName: "account-A" });
  expect(screen.getByRole("link", { name: "未登録ライブ" })).toBeInTheDocument();
});

// Server Action 完了直後に replaceState → 別の Server Action と続けると、Next.js のルーターが
// 後続の呼び出しを取りこぼし「取得中…」のまま止まる。URLの書き換えは登録状況の取得後に行う。
describe("URL rewrite ordering after a scan", () => {
  let replaceState: jest.SpyInstance;
  beforeEach(() => {
    replaceState = jest.spyOn(window.history, "replaceState").mockImplementation(() => {});
    (requestCalendarToken as jest.Mock).mockResolvedValue({ token: "token", expiresAt: Date.now() + 3600000 });
    (scanCalendarAction as jest.Mock).mockResolvedValue({ needsConnection: false, events, calendarName: "account" });
  });
  afterEach(() => replaceState.mockRestore());

  it("rewrites the URL only after the registrations request has settled", async () => {
    let resolveRows!: (rows: unknown[]) => void;
    getRegistrations.mockReturnValueOnce(new Promise(resolve => { resolveRows = resolve; }));
    render(<CalendarImportClient userId="user2" initialRange={range} />);
    fireEvent.click(screen.getByText("load Google"));
    fireEvent.click(screen.getByText("カレンダーを走査"));
    await waitFor(() => expect(getRegistrations).toHaveBeenCalledTimes(1));
    expect(screen.getByText("取得中…")).toBeInTheDocument();
    expect(replaceState).not.toHaveBeenCalled();
    const { act } = await import("@testing-library/react");
    await act(async () => { resolveRows([]); });
    await screen.findByRole("link", { name: "未登録ライブ" });
    expect(replaceState).toHaveBeenCalledWith(null, "", calendarImportPath(range));
    expect(screen.getByText("カレンダーを走査")).toBeEnabled();
  });

  it("still rewrites the URL and releases the button when the registrations request fails", async () => {
    getRegistrations.mockRejectedValueOnce(new Error("DB failure"));
    render(<CalendarImportClient userId="user2" initialRange={range} />);
    fireEvent.click(screen.getByText("load Google"));
    fireEvent.click(screen.getByText("カレンダーを走査"));
    await screen.findByRole("alert");
    expect(replaceState).toHaveBeenCalledWith(null, "", calendarImportPath(range));
    expect(screen.getByText("カレンダーを走査")).toBeEnabled();
    expect(screen.queryByRole("link", { name: "未登録ライブ" })).not.toBeInTheDocument();
  });
});
