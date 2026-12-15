jest.mock("@/lib/api/prepTasksAction", () => ({ addPrepTaskAction: jest.fn(), deletePrepTaskAction: jest.fn(), updatePrepTaskDoneAction: jest.fn() }));
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PerformanceDetailClient from "@/app/musician/performances/[performanceId]/PerformanceDetailClient";
import { savePerformanceDetailsFullAction } from "@/lib/api/performancesAction";
import { toPerformanceRowPlain } from "@/lib/utils/performance";
import type { EventRow } from "@/lib/utils/events";
import type { ComponentProps } from "react";
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("@/lib/api/performancesAction", () => ({ savePerformanceDetailsFullAction: jest.fn() }));
jest.mock("@/lib/api/reservationsAction", () => ({}));
jest.mock("@/components/reservations/ReservationManager", () => ({ ReservationManager: () => null }));
jest.mock("@/components/performances/PerformanceMemoEditor", () => ({ PerformanceMemoEditor: () => null }));
jest.mock("@/components/CoreInfoEditor", () => ({ CoreInfoEditor: () => null }));
jest.mock("@/components/PersonalPerformanceCoreEditor", () => ({ PersonalPerformanceCoreEditor: () => null }));
jest.mock("@/components/setlist/SetlistSection", () => ({ SetlistSection: () => null }));
jest.mock("@/components/flyers/FlyerSection", () => ({ FlyerSection: () => null }));
jest.mock("@/components/share/SharePostPreview", () => ({ SharePostPreview: () => null }));
const props: ComponentProps<typeof PerformanceDetailClient> = {
  reservationSettings: { slug: null, enabled: false }, reservations: [], performanceId: "p", currentProfileId: "u",
  performance: toPerformanceRowPlain({ id: "p", title: "個人ライブ", event_date: "2026-12-20", open_time: "18:00:00", start_time: "19:00:00" }),
  act: null, event: null, venues: [], details: null, attachments: [], messages: [], open_time: "18:00", start_time: "19:00",
  setlist: null, setlistItems: [], actSongs: [], eventAttachments: [], eventActNames: [], rehearsals: [],
};
beforeEach(() => jest.clearAllMocks());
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
