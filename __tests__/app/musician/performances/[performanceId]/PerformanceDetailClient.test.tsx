jest.mock("@/lib/api/prepTasksAction", () => ({ addPrepTaskAction: jest.fn(), deletePrepTaskAction: jest.fn(), updatePrepTaskDoneAction: jest.fn() }));
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PerformanceDetailClient from "@/app/musician/performances/[performanceId]/PerformanceDetailClient";
import { savePerformanceDetailsFullAction } from "@/lib/api/performancesAction";
import { toPerformanceRowPlain } from "@/lib/utils/performance";
import type { EventRow } from "@/lib/utils/events";
import type { ComponentProps } from "react";
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("@/lib/api/performancesAction", () => ({ reassignPerformanceActAction: jest.fn(), savePerformanceDetailsFullAction: jest.fn() }));
jest.mock("@/lib/api/reservationsAction", () => ({ setReservationEnabledAction: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/components/performances/PerformanceMemoEditor", () => ({ PerformanceMemoEditor: () => null }));
jest.mock("@/components/CoreInfoEditor", () => ({ CoreInfoEditor: () => null }));
jest.mock("@/components/PersonalPerformanceCoreEditor", () => ({ PersonalPerformanceCoreEditor: () => null }));
jest.mock("@/components/setlist/SetlistSection", () => ({ SetlistSection: () => null }));
jest.mock("@/components/flyers/FlyerSection", () => ({ FlyerSection: () => null }));
const props: ComponentProps<typeof PerformanceDetailClient> = {
  reservationSettings: { slug: null, enabled: false }, reservations: [], performanceId: "p", currentProfileId: "u",
  performance: toPerformanceRowPlain({ id: "p", title: "個人ライブ", event_date: "2026-12-20", open_time: "18:00:00", start_time: "19:00:00" }),
  act: null, event: null, venues: [], details: null, attachments: [], messages: [], open_time: "18:00", start_time: "19:00",
  setlist: null, setlistItems: [], actSongs: [], eventAttachments: [], eventActNames: [], rehearsals: [],
};
beforeEach(() => jest.clearAllMocks());
it("switches the generated URL when reservation acceptance changes", async () => {
  render(<PerformanceDetailClient {...props} prepToday="2026-12-20"
    performance={{ ...props.performance, profile_id: "u", status: "confirmed" }}
    reservationSettings={{ slug: "my band", enabled: false }} />);
  const input = screen.getByRole("textbox", { name: "告知文" }) as HTMLTextAreaElement;
  expect(input.value).toContain("詳細: http://localhost/bands/my%20band");
  fireEvent.click(screen.getByRole("checkbox", { name: "予約受付 ON/OFF" }));
  await waitFor(() => expect(input.value).toContain("ご予約: http://localhost/bands/my%20band/reserve/p"));
  expect(input.value).not.toContain("詳細:");
  fireEvent.click(screen.getByRole("checkbox", { name: "予約受付 ON/OFF" }));
  await waitFor(() => expect(input.value).toContain("詳細:"));
});
it.each([
  ["confirmed", "2026-12-19", "band", true, false],
  ["canceled", "2026-12-21", "band", true, false],
  ["pending_reconfirm", "2026-12-20", "band", true, true],
  ["confirmed", "2026-12-21", null, true, false],
  ["confirmed", "2026-12-21", "band", false, false],
] as const)("uses public acceptance rules for %s / %s / %s / %s", (status, event_date, slug, enabled, open) => {
  render(<PerformanceDetailClient {...props} prepToday="2026-12-20"
    performance={{ ...props.performance, status, event_date }} reservationSettings={{ slug, enabled }} />);
  const text = (screen.getByLabelText("告知文") as HTMLTextAreaElement).value;
  expect(text.includes("ご予約:")).toBe(open);
  expect(text.includes("詳細:")).toBe(Boolean(slug) && !open);
});
it("discards edits when switching individual and event posts", () => {
  render(<PerformanceDetailClient {...props} performance={{ ...props.performance, event_id: "e" }}
    event={{ title: "企画名", event_date: "2026-12-20" } as EventRow} />);
  const original = (screen.getByLabelText("告知文") as HTMLTextAreaElement).value;
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "個別の編集" } });
  fireEvent.click(screen.getByRole("button", { name: "企画全体の告知文" }));
  expect(screen.getByLabelText("告知文")).not.toHaveValue("個別の編集");
  expect(screen.queryByText("自動生成に戻す")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "企画の編集" } });
  fireEvent.click(screen.getByRole("button", { name: "個別告知文" }));
  expect(screen.getByLabelText("告知文")).toHaveValue(original);
  expect(screen.queryByText("自動生成に戻す")).not.toBeInTheDocument();
});
it("saves title, charge, drink and set start with existing confirmation button", async () => {
  render(<PerformanceDetailClient {...props} />);
  fireEvent.change(screen.getByLabelText("イベント名"), { target: { value: " 新タイトル " } });
  fireEvent.change(screen.getByLabelText("料金（円）"), { target: { value: "2000" } });
  fireEvent.click(screen.getByLabelText("ワンドリンク別"));
  fireEvent.change(screen.getByLabelText("出演開始"), { target: { value: "20:00" } });
  fireEvent.click(screen.getByText("確認事項を保存"));
  await waitFor(() => expect(savePerformanceDetailsFullAction).toHaveBeenCalledWith(expect.objectContaining({ title: "新タイトル", customer_charge_yen: 2000, one_drink_required: true, set_start_time: "20:00", open_time: "18:00", start_time: "19:00" })));
});
it("shows event title read-only and omits personal title from save", async () => {
  render(<PerformanceDetailClient {...props} performance={{ ...props.performance, event_id: "e" }} event={{ title: "企画名", event_date: "2026-12-20" } as EventRow} />);
  expect(screen.getByText("企画名")).toBeInTheDocument();
  expect(screen.queryByDisplayValue("個人ライブ")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("確認事項を保存"));
  await waitFor(() => expect(savePerformanceDetailsFullAction).toHaveBeenCalledWith(expect.objectContaining({ title: undefined })));
});
it("rejects invalid charge before saving", () => {
  render(<PerformanceDetailClient {...props} />);
  fireEvent.change(screen.getByLabelText("料金（円）"), { target: { value: "-1" } });
  fireEvent.click(screen.getByText("確認事項を保存"));
  expect(savePerformanceDetailsFullAction).not.toHaveBeenCalled();
  expect(screen.getByText(/料金は0〜/)).toBeInTheDocument();
});

import { addPrepTaskAction, deletePrepTaskAction, updatePrepTaskDoneAction } from "@/lib/api/prepTasksAction";
import type { PrepTaskRow } from "@/lib/utils/performance";
it("connects detail checklist callbacks to actions and keeps returned tasks", async () => {
  const task: PrepTaskRow = { id: "t", performance_id: "p", task_key: "tpl:t", label: "予約開始", due_date: "2026-12-15", act_id: null, is_done: false, done_at: null, done_by_profile_id: null };
  (updatePrepTaskDoneAction as jest.Mock).mockResolvedValue({ ...task, is_done: true });
  (addPrepTaskAction as jest.Mock).mockResolvedValue({ ...task, id: "new", label: "告知投稿" });
  (deletePrepTaskAction as jest.Mock).mockResolvedValue(undefined);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<PerformanceDetailClient {...props} prepTasks={[task]} prepToday="2026-12-15" />);
  fireEvent.click(screen.getByRole("checkbox", { name: /予約開始/ }));
  await waitFor(() => expect(updatePrepTaskDoneAction).toHaveBeenCalledWith({ taskId: "t", nextDone: true }));
  expect(screen.getByText("1/1 完了")).toBeInTheDocument();
  fireEvent.click(screen.getByText("項目を追加")); fireEvent.change(screen.getByLabelText("ラベル"), { target: { value: "告知投稿" } }); fireEvent.click(screen.getByRole("button", { name: "追加" }));
  await screen.findByText("告知投稿"); expect(addPrepTaskAction).toHaveBeenCalledWith("p", "告知投稿", "2026-12-15");
  fireEvent.click(screen.getByRole("button", { name: "告知投稿を削除" })); await waitFor(() => expect(screen.queryByText("告知投稿")).not.toBeInTheDocument()); expect(deletePrepTaskAction).toHaveBeenCalledWith("new"); confirm.mockRestore();
});

import { reassignPerformanceActAction } from "@/lib/api/performancesAction";
import type { ActRow } from "@/lib/utils/acts";
it("updates the header and keeps the new act after server refresh", async () => {
  const acts = [{ id: "a", name: "A" }, { id: "b", name: "B" }] as ActRow[];
  const performance = { ...props.performance, profile_id: "u", act_id: "a" };
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  (reassignPerformanceActAction as jest.Mock).mockResolvedValue({ ok: true, act: acts[1] });
  const { rerender } = render(<PerformanceDetailClient {...props} performance={performance} act={acts[0]} myActs={acts} />);
  fireEvent.click(screen.getByText("名義を変更"));
  fireEvent.click(screen.getByRole("radio", { name: "B" }));
  fireEvent.click(screen.getByText("この名義に変更する"));
  await waitFor(() => expect(screen.getByRole("link", { name: "B" })).toHaveAttribute("href", "/musician/acts/b"));
  rerender(<PerformanceDetailClient {...props} performance={{ ...performance, act_id: "b" }} act={acts[1]} myActs={acts}
    reservationSettings={{ slug: "new-band", enabled: false }} />);
  expect(screen.getByRole("link", { name: "B" })).toHaveAttribute("href", "/musician/acts/b");
  expect((screen.getByLabelText("告知文") as HTMLTextAreaElement).value).toContain("/bands/new-band");
  fireEvent.click(screen.getByText("名義を変更"));
  expect(screen.getByRole("radio", { name: "B 現在" })).toBeDisabled();
  expect(screen.queryByText("この名義に変更する")).not.toBeInTheDocument();
  expect(confirm).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});
