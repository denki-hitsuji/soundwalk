import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrepChecklist } from "@/components/performances/PrepChecklist";
import type { PrepTaskRow } from "@/lib/utils/performance";
const task: PrepTaskRow = { id: "t", performance_id: "p", task_key: "custom:t", label: "フライヤー", due_date: "2026-12-15", act_id: null, is_done: false, done_at: null, done_by_profile_id: null };
const base = { today: "2026-12-15", eventDate: "2026-12-20", onToggle: jest.fn(), onAdd: jest.fn(), onDelete: jest.fn() };
beforeEach(() => jest.clearAllMocks());
it("shows progress, sorted tasks, due emphasis and template link", () => {
  render(<PrepChecklist {...base} tasks={[{ ...task, id: "done", label: "済", is_done: true }, task, { ...task, id: "late", label: "遅れ", due_date: "2026-12-14" }]} />);
  expect(screen.getByText("1/3 完了")).toBeInTheDocument();
  expect(screen.getAllByRole("checkbox").map(el => (el as HTMLInputElement).checked)).toEqual([false, false, true]);
  expect(screen.getByText(/12\/14 期限超過/)).toHaveClass("text-red-700");
  expect(screen.getByRole("link", { name: "ひな型を編集" })).toHaveAttribute("href", "/musician/checklist");
});
it("immediately updates progress, blocks duplicate changes and rolls back failure", async () => {
  let reject!: (e: Error) => void; base.onToggle.mockImplementation(() => new Promise((_, r) => { reject = r; }));
  render(<PrepChecklist {...base} tasks={[task]} />);
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("checkbox")).toBeChecked(); expect(screen.getByRole("checkbox")).toBeDisabled(); expect(screen.getByText("1/1 完了")).toBeInTheDocument();
  await act(async () => reject(new Error("denied")));
  expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(screen.getByRole("alert")).toHaveTextContent("更新に失敗");
});
it("keeps successful toggle through parent callback and supports add/delete", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  function Harness() {
    const [tasks, setTasks] = useState([task]);
    return <PrepChecklist {...base} tasks={tasks} onToggle={async (_, done) => { const updated = { ...task, is_done: done }; setTasks([updated]); return updated; }}
      onAdd={async (label, due_date) => { const added = { ...task, id: "new", label, due_date }; setTasks(prev => [...prev, added]); return added; }}
      onDelete={async id => { setTasks(prev => prev.filter(t => t.id !== id)); }} />;
  }
  render(<Harness />); fireEvent.click(screen.getByRole("checkbox")); await waitFor(() => expect(screen.getByRole("checkbox")).not.toBeDisabled()); expect(screen.getByRole("checkbox")).toBeChecked();
  fireEvent.click(screen.getByText("項目を追加")); expect(screen.getByLabelText("期日")).toHaveValue("2026-12-15");
  fireEvent.change(screen.getByLabelText("ラベル"), { target: { value: "予約開始" } }); fireEvent.click(screen.getByRole("button", { name: "追加" }));
  await screen.findByText("予約開始"); expect(screen.getByText("1/2 完了")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "予約開始を削除" })); await waitFor(() => expect(screen.queryByText("予約開始")).not.toBeInTheDocument()); confirm.mockRestore();
});
it("hides empty past checklists but preserves past tasks", () => {
  const { rerender } = render(<PrepChecklist {...base} eventDate="2026-01-01" tasks={[]} />); expect(screen.queryByText("準備チェックリスト")).not.toBeInTheDocument();
  rerender(<PrepChecklist {...base} eventDate="2026-01-01" tasks={[task]} />); expect(screen.getByText("準備チェックリスト")).toBeInTheDocument();
});
