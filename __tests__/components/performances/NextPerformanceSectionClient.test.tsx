import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextPerformanceSectionClient } from "@/components/performances/NextPerformanceSectionClient";
import { updatePrepTaskDone } from "@/lib/api/performancesAction";
import type { PrepTaskRow } from "@/lib/utils/performance";
jest.mock("@/lib/api/performancesAction", () => ({ updatePrepTaskDone: jest.fn() }));
const task: PrepTaskRow = { id: "t", performance_id: "p", task_key: "tpl:x", label: "予約開始", due_date: "2026-12-15", act_id: null, is_done: false, done_at: null, done_by_profile_id: null };
const props = { todayStr: "2026-12-15", initialUserId: "u", initialPerformance: { id: "p", event_date: "2026-12-20", act_id: null }, initialFlyer: null, initialDetails: null, initialPrepMap: { p: { "tpl:x": task } } };
it("optimistically completes actual tasks and rolls back a failed dashboard update", async () => {
  let reject!: (e: Error) => void;
  (updatePrepTaskDone as jest.Mock).mockImplementation(() => new Promise((_, r) => { reject = r; }));
  render(<NextPerformanceSectionClient {...props} />);
  expect(screen.queryByText("告知（2週前）")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /予約開始/ })); expect(screen.getByText("準備完了")).toBeInTheDocument();
  await act(async () => reject(new Error("failure"))); expect(screen.getByText("予約開始")).toBeInTheDocument(); expect(screen.getByRole("alert")).toBeInTheDocument();
});
it("retains a successful response on the dashboard", async () => {
  let resolve!: (row: PrepTaskRow) => void;
  (updatePrepTaskDone as jest.Mock).mockImplementation(() => new Promise(r => { resolve = r; }));
  render(<NextPerformanceSectionClient {...props} />); fireEvent.click(screen.getByRole("button", { name: /予約開始/ }));
  await act(async () => resolve({ ...task, is_done: true })); expect(screen.getByText("準備完了")).toBeInTheDocument();
});
