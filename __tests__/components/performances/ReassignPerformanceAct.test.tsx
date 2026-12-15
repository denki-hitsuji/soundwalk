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
  jest.clearAllMocks();
  jest.spyOn(window, "confirm").mockReturnValue(true);
  (reassignPerformanceActAction as jest.Mock).mockResolvedValue({ ok: true, act: acts[1] });
});
afterEach(() => jest.restoreAllMocks());
function selectB() {
  fireEvent.click(screen.getByRole("button", { name: "名義を変更" }));
  expect(screen.getByRole("combobox")).toHaveValue("a");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "b" } });
}
it.each([{ eventId: "event" }, { currentProfileId: "other" }, { currentProfileId: null }, { acts: [acts[0]] }])("hides controls %s", patch => {
  render(<ReassignPerformanceAct {...props} {...patch} />);
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
it("allows an unset act even with one available act", () => {
  render(<ReassignPerformanceAct {...props} actId={null} acts={[acts[0]]} />);
  fireEvent.click(screen.getByText("名義を変更"));
  expect(screen.getByRole("combobox")).toHaveValue("");
});
it.each([
  [false, false, false], [true, false, false], [false, true, false], [false, false, true], [true, true, true],
])("confirms only applicable consequences (%s, %s, %s)", async (hasSetlistSongs, hasLinkedRehearsals, reservationEnabled) => {
  render(<ReassignPerformanceAct {...props} {...{ hasSetlistSongs, hasLinkedRehearsals, reservationEnabled }} />);
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  selectB();
  fireEvent.click(screen.getByText("変更する"));
  const message = (window.confirm as jest.Mock).mock.calls[0][0];
  expect(message).toContain("出演名義を『A』から『B』に変更します。");
  expect(message.includes("セットリストは元の名義の曲のまま残ります。")).toBe(hasSetlistSongs);
  expect(message.includes("リハーサルの紐づけは元のまま残ります。")).toBe(hasLinkedRehearsals);
  expect(message.includes("予約フォームのURLが変わります。告知済みのURLは使えなくなります。")).toBe(reservationEnabled);
  await waitFor(() => expect(props.onSuccess).toHaveBeenCalledWith(acts[1]));
  expect(reassignPerformanceActAction).toHaveBeenCalledWith({ performanceId: "p", actId: "b" });
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
});
it("does not call the action when either cancel is chosen", () => {
  render(<ReassignPerformanceAct {...props} />);
  selectB();
  fireEvent.click(screen.getByText("キャンセル"));
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  selectB();
  (window.confirm as jest.Mock).mockReturnValue(false);
  fireEvent.click(screen.getByText("変更する"));
  expect(reassignPerformanceActAction).not.toHaveBeenCalled();
});
it("disables controls while saving and displays the returned error", async () => {
  let finish!: (value: unknown) => void;
  (reassignPerformanceActAction as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<ReassignPerformanceAct {...props} />);
  selectB();
  fireEvent.click(screen.getByText("変更する"));
  expect(screen.getByRole("combobox")).toBeDisabled();
  expect(screen.getByText("変更中…")).toBeDisabled();
  expect(screen.getByText("キャンセル")).toBeDisabled();
  finish({ ok: false, error: "公開ページがありません" });
  expect(await screen.findByRole("alert")).toHaveTextContent("公開ページがありません");
  expect(props.onSuccess).not.toHaveBeenCalled();
});
