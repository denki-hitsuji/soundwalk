import { fireEvent, render, screen } from "@testing-library/react";
import { PerformancesClient } from "@/app/musician/performances/PerformancesClient";
import type { ActRow } from "@/lib/utils/acts";
import type { PerformanceWithActs } from "@/lib/utils/performance";
let mockParams = new URLSearchParams();
const mockReplace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: mockReplace }), useSearchParams: () => mockParams, usePathname: () => "/musician/performances" }));
jest.mock("@/lib/api/performancesAction", () => ({ updatePrepTaskDone: jest.fn() }));
const acts = [{ id: "a", name: "ソロ" }, { id: "b", name: "バンド" }] as ActRow[];
const performances = [{ id: "p", act_id: "a", acts: acts[0], event_date: "2020-01-01", venue_name: "ソロ会場" }] as PerformanceWithActs[];
const props = { userId: "u", acts, performances, flyerByPerformanceId: {}, detailsByPerformanceId: {}, prep: {}, profileName: "本人" };
beforeEach(() => { localStorage.clear(); mockParams = new URLSearchParams(); });
it("filters cards and links registration to the selected act", () => {
  render(<PerformancesClient {...props} />);
  expect(screen.getByText(/ソロ会場/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "バンド" }));
  expect(screen.queryByText(/ソロ会場/)).not.toBeInTheDocument();
  expect(screen.getByText("この名義のライブはまだありません")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "+ 新規登録" })).toHaveAttribute("href", "/musician/performances/new?actId=b");
  expect(screen.getByRole("link", { name: "この名義でライブを登録" })).toHaveAttribute("href", "/musician/performances/new?actId=b");
  fireEvent.click(screen.getByRole("button", { name: "すべて" }));
  expect(screen.getByText(/ソロ会場/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "+ 新規登録" })).toHaveAttribute("href", "/musician/performances/new");
});
it("honors links from act details and shows a color mark on cards", () => {
  mockParams.set("actId", "a");
  const { container } = render(<PerformancesClient {...props} />);
  expect(screen.getByRole("button", { name: "ソロ" })).toHaveAttribute("aria-pressed", "true");
  expect(container.querySelector('a[href="/musician/performances/p"] [aria-hidden="true"]')).toHaveClass("bg-blue-700");
});

import { act, waitFor } from "@testing-library/react";
import { updatePrepTaskDone } from "@/lib/api/performancesAction";
import { todayJst } from "@/lib/utils/reservations";
import type { PrepTaskRow } from "@/lib/utils/performance";
it("renders real task chips and +N, optimistically changes appearance and rolls back", async () => {
  const tasks: PrepTaskRow[] = Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, performance_id: "p", task_key: `custom:${i}`, label: `準備${i}`, due_date: `2099-01-0${i + 1}`, act_id: "a", is_done: false, done_at: null, done_by_profile_id: null }));
  let reject!: (e: Error) => void; (updatePrepTaskDone as jest.Mock).mockImplementation(() => new Promise((_, r) => { reject = r; }));
  render(<PerformancesClient {...props} performances={[{ ...performances[0], event_date: todayJst() }]} prep={{ p: Object.fromEntries(tasks.map(t => [t.task_key, t])) }} />);
  expect(screen.getByText("+2")).toBeInTheDocument(); expect(screen.queryByText("準備3")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /準備0/ })); expect(screen.queryByText("準備0")).not.toBeInTheDocument(); expect(screen.getByText("準備3")).toBeInTheDocument(); expect(screen.getByText("+1")).toBeInTheDocument();
  await act(async () => reject(new Error("failed"))); expect(screen.getByText("準備0")).toBeInTheDocument(); expect(screen.getByRole("alert")).toBeInTheDocument();
});
it("shows preparation complete after successful chip update", async () => {
  const task: PrepTaskRow = { id: "t", performance_id: "p", task_key: "tpl:x", label: "予約開始", due_date: todayJst(), act_id: "a", is_done: false, done_at: null, done_by_profile_id: null };
  (updatePrepTaskDone as jest.Mock).mockResolvedValue({ ...task, is_done: true });
  render(<PerformancesClient {...props} performances={[{ ...performances[0], event_date: todayJst() }]} prep={{ p: { "tpl:x": task } }} />);
  fireEvent.click(screen.getByRole("button", { name: /予約開始/ })); await waitFor(() => expect(screen.getByText("準備完了")).toBeInTheDocument()); expect(screen.queryByText("告知（2週前）")).not.toBeInTheDocument();
});
