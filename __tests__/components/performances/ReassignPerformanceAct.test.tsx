import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReassignPerformanceAct } from "@/components/performances/ReassignPerformanceAct";
import { reassignPerformanceActAction } from "@/lib/api/performancesAction";
import type { ActRow } from "@/lib/utils/acts";
jest.mock("@/lib/api/performancesAction", () => ({ reassignPerformanceActAction: jest.fn() }));
const acts = [{ id: "a", name: "A" }, { id: "b", name: "B" }] as ActRow[];
const props = {
  performanceId: "p", profileId: "u", currentProfileId: "u", eventId: null, actId: "a", actName: "A", acts,
  hasSetlistSongs: false, hasLinkedRehearsals: false, reservationEnabled: false, onSuccess: jest.fn(),
};
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(window, "confirm").mockReturnValue(false);
  (reassignPerformanceActAction as jest.Mock).mockResolvedValue({ ok: true, act: acts[1] });
});
afterEach(() => jest.restoreAllMocks());
function open() {
  fireEvent.click(screen.getByRole("button", { name: "名義を変更" }));
}
function selectB() {
  open();
  fireEvent.click(screen.getByRole("radio", { name: "B" }));
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: "この名義に変更する" }));
}
it.each([{ eventId: "event" }, { currentProfileId: "other" }, { currentProfileId: null }, { profileId: null }, { acts: [acts[0]] }])("hides controls %s", patch => {
  render(<ReassignPerformanceAct {...props} {...patch} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
it("lists acts with the current act disabled and no confirmation until selection", () => {
  render(<ReassignPerformanceAct {...props} />);
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  open();
  expect(screen.getByRole("radiogroup", { name: "出演名義を選ぶ" })).toBeInTheDocument();
  expect(screen.getAllByRole("radio")).toHaveLength(2);
  const current = screen.getByRole("radio", { name: "A 現在" });
  expect(current).toBeDisabled();
  fireEvent.click(current);
  expect(screen.queryByRole("button", { name: "この名義に変更する" })).not.toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "B" })).not.toBeChecked();
});
it("allows an unset act even with one available act", async () => {
  render(<ReassignPerformanceAct {...props} actId={null} actName="なし" acts={[acts[1]]} />);
  selectB();
  expect(screen.getByText("出演名義を『なし』から『B』に変更します。")).toBeInTheDocument();
  submit();
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalledWith(acts[1]));
});
it("handles an unset act with no available acts", () => {
  render(<ReassignPerformanceAct {...props} actId={null} acts={[]} />);
  open();
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "この名義に変更する" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("キャンセル"));
  expect(reassignPerformanceActAction).not.toHaveBeenCalled();
});
it("shows a missing current act as a disabled row", () => {
  render(<ReassignPerformanceAct {...props} actId="missing" actName="旧名義" />);
  selectB();
  expect(screen.getByRole("radio", { name: "旧名義 現在" })).toBeDisabled();
  expect(screen.getByText("出演名義を『旧名義』から『B』に変更します。")).toBeInTheDocument();
});
it.each([
  [false, false, false], [true, false, false], [false, true, false], [false, false, true], [true, true, true],
])("shows only applicable consequences (%s, %s, %s)", (hasSetlistSongs, hasLinkedRehearsals, reservationEnabled) => {
  render(<ReassignPerformanceAct {...props} {...{ hasSetlistSongs, hasLinkedRehearsals, reservationEnabled }} />);
  selectB();
  expect(screen.getByRole("radio", { name: "B" })).toBeChecked();
  expect(screen.getByText("出演名義を『A』から『B』に変更します。")).toBeInTheDocument();
  expect(!!screen.queryByText("セットリストは元の名義の曲のまま残ります。")).toBe(hasSetlistSongs);
  expect(!!screen.queryByText("リハーサルの紐づけは元のまま残ります。")).toBe(hasLinkedRehearsals);
  expect(!!screen.queryByText("予約フォームのURLが変わります。告知済みのURLは使えなくなります。")).toBe(reservationEnabled);
  expect(reassignPerformanceActAction).not.toHaveBeenCalled();
});
it("submits once without window.confirm, locks controls, and closes on success", async () => {
  let finish!: (value: unknown) => void;
  (reassignPerformanceActAction as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<ReassignPerformanceAct {...props} />);
  selectB();
  submit();
  screen.getAllByRole("radio").forEach(radio => expect(radio).toBeDisabled());
  expect(screen.getByText("変更中…")).toBeDisabled();
  expect(screen.getByText("キャンセル")).toBeDisabled();
  fireEvent.click(screen.getByText("変更中…"));
  fireEvent.click(screen.getByText("キャンセル"));
  expect(reassignPerformanceActAction).toHaveBeenCalledTimes(1);
  expect(reassignPerformanceActAction).toHaveBeenCalledWith({ performanceId: "p", actId: "b" });
  expect(window.confirm).not.toHaveBeenCalled();
  finish({ ok: true, act: acts[1] });
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalledWith(acts[1]));
  expect(props.onSuccess).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  expect(screen.getByText("名義を変更")).toBeInTheDocument();
});
it("cancels without submitting and resets selection when reopened", () => {
  render(<ReassignPerformanceAct {...props} />);
  selectB();
  fireEvent.click(screen.getByText("キャンセル"));
  expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  open();
  expect(screen.getByRole("radio", { name: "B" })).not.toBeChecked();
  expect(screen.queryByRole("button", { name: "この名義に変更する" })).not.toBeInTheDocument();
  expect(reassignPerformanceActAction).not.toHaveBeenCalled();
  expect(window.confirm).not.toHaveBeenCalled();
});
it.each([false, true])("keeps the panel open on failure (exception: %s) and allows retry", async exception => {
  const message = exception ? "出演名義の変更に失敗しました。再読み込みしてお試しください。" : "公開ページがありません";
  const action = reassignPerformanceActAction as jest.Mock;
  if (exception) action.mockRejectedValueOnce(new Error("network"));
  else action.mockResolvedValueOnce({ ok: false, error: message });
  render(<ReassignPerformanceAct {...props} />);
  selectB();
  submit();
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "B" })).toBeEnabled();
  expect(screen.getByText("キャンセル")).toBeEnabled();
  expect(screen.getByText("この名義に変更する")).toBeEnabled();
  expect(props.onSuccess).not.toHaveBeenCalled();
  submit();
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalledWith(acts[1]));
  expect(action).toHaveBeenCalledTimes(2);
  expect(window.confirm).not.toHaveBeenCalled();
});
