import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ActsClient from "@/app/musician/acts/ActsClient";
import { saveMyActOrderAction } from "@/lib/api/actsAction";
import { notifyActsUpdated } from "@/lib/db/actEvents";
import type { ActRow } from "@/lib/utils/acts";
const mockRefresh = jest.fn(); const mockPush = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh, push: mockPush }) }));
jest.mock("@/lib/api/actsAction", () => ({ saveMyActOrderAction: jest.fn(), insertAct: jest.fn() }));
jest.mock("@/lib/api/profiles", () => ({ getMyProfile: async () => ({ display_name: "名前" }) }));
jest.mock("@/lib/db/actEvents", () => ({ notifyActsUpdated: jest.fn() }));
const rows = ["o1", "m1", "o2", "m2"].map(id => ({ id, name: id, owner_profile_id: id[0] === "o" ? "u" : "other", act_type: "band", description: null, icon_url: null, photo_url: null, profile_link_url: null, is_temporary: false } satisfies ActRow));
const props = { userId: "u", myActs: rows, myOwnerActs: [rows[0], rows[2]], myMemberActs: [rows[1], rows[3]] };
const button = (name: string) => screen.getByRole("button", { name });
const names = () => screen.getAllByRole("link").filter(a => /\/acts\/[om]\d$/.test(a.getAttribute("href") ?? "")).map(a => a.textContent?.slice(0, 2));
beforeEach(() => { jest.clearAllMocks(); (saveMyActOrderAction as jest.Mock).mockResolvedValue(undefined); });
it("shows reorder controls only while the shared mode is active", async () => {
  render(<ActsClient {...props} />); await screen.findByText("o1");
  expect(screen.queryAllByRole("button", { name: /を(上|下)へ$/ })).toHaveLength(0);
  expect(button("並べ替え")).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByText("o1").closest("a")?.parentElement).not.toHaveClass("space-y-2");
  const explanation = "↑↓で並び順を変えられます。変更はすぐに保存されます。";
  expect(screen.queryByText(explanation)).not.toBeInTheDocument();
  fireEvent.click(button("並べ替え"));
  expect(button("完了")).toHaveAttribute("aria-pressed", "true");
  expect(screen.getAllByRole("button", { name: /を(上|下)へ$/ })).toHaveLength(8);
  expect(screen.getByText(explanation)).toBeInTheDocument();
  const card = screen.getByText("o1").closest("a");
  expect(card).toHaveClass("min-w-0", "flex-1");
  expect(card?.parentElement).toHaveClass("flex", "items-center", "gap-2");
  expect(button("o1を上へ").parentElement).toHaveClass("flex", "shrink-0", "gap-2");
  fireEvent.click(button("完了"));
  expect(button("並べ替え")).toHaveAttribute("aria-pressed", "false");
  expect(screen.queryAllByRole("button", { name: /を(上|下)へ$/ })).toHaveLength(0);
  expect(screen.queryByText(explanation)).not.toBeInTheDocument();
  expect(saveMyActOrderAction).not.toHaveBeenCalled();
});
it.each(["owner", "member"])("hides controls for a single act while the %s section can reorder", async kind => {
  render(<ActsClient {...props}
    myOwnerActs={kind === "owner" ? props.myOwnerActs : [rows[0]]}
    myMemberActs={kind === "member" ? props.myMemberActs : [rows[1]]}
  />);
  await screen.findByText("o1"); fireEvent.click(button("並べ替え"));
  expect(screen.getAllByRole("button", { name: /を(上|下)へ$/ })).toHaveLength(4);
  expect(screen.queryByRole("button", { name: `${kind === "owner" ? "m1" : "o1"}を上へ` })).not.toBeInTheDocument();
});
it("hides the mode button for empty sections", async () => {
  render(<ActsClient {...props} myActs={[]} myOwnerActs={[]} myMemberActs={[]} />);
  await screen.findByText("まずはソロ名義を作りましょう");
  expect(screen.queryByRole("button", { name: "並べ替え" })).not.toBeInTheDocument();
});
it("renders boundaries in both sections and buttons outside links with touch targets", async () => {
  render(<ActsClient {...props} />); await screen.findByText("o1"); fireEvent.click(button("並べ替え"));
  for (const prefix of ["o", "m"]) {
    expect(button(`${prefix}1を上へ`)).toBeDisabled(); expect(button(`${prefix}2を下へ`)).toBeDisabled();
    expect(button(`${prefix}1を下へ`)).toBeEnabled(); expect(button(`${prefix}2を上へ`)).toBeEnabled();
  }
  for (const b of screen.getAllByRole("button")) { expect(b.closest("a")).toBeNull(); expect(b).toHaveClass("min-h-11", "min-w-11"); }
});
it("hides buttons for single-act sections", async () => {
  render(<ActsClient {...props} myActs={rows.slice(0, 2)} myOwnerActs={[rows[0]]} myMemberActs={[rows[1]]} />);
  await screen.findByText("o1"); expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
it.each([["o1を下へ", ["o2", "m1", "o1", "m2"], ["o2", "o1", "m1", "m2"]], ["m2を上へ", ["o1", "m2", "o2", "m1"], ["o1", "o2", "m2", "m1"]]])("optimistically swaps %s and saves the interleaved order", async (label, expected, displayed) => {
  let resolve!: () => void;
  (saveMyActOrderAction as jest.Mock).mockReturnValue(new Promise<void>(r => { resolve = r; }));
  render(<ActsClient {...props} />); await screen.findByText("o1"); fireEvent.click(button("並べ替え"));
  fireEvent.click(button(label as string));
  expect(button("完了")).toBeDisabled();
  expect(button("完了")).toHaveAttribute("aria-pressed", "true");
  expect(names()).toEqual(displayed); expect(saveMyActOrderAction).toHaveBeenCalledWith(expected);
  for (const b of screen.getAllByRole("button")) { expect(b).toBeDisabled(); fireEvent.click(b); }
  expect(saveMyActOrderAction).toHaveBeenCalledTimes(1); expect(mockPush).not.toHaveBeenCalled(); expect(mockRefresh).not.toHaveBeenCalled();
  await act(async () => resolve());
  expect(notifyActsUpdated).toHaveBeenCalledTimes(1); expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(button("完了")).toBeEnabled();
  expect(button("完了")).toHaveAttribute("aria-pressed", "true");
});
it("rolls back a failed save and displays the error", async () => {
  (saveMyActOrderAction as jest.Mock).mockRejectedValue(new Error("保存できません"));
  render(<ActsClient {...props} />); await screen.findByText("o1"); fireEvent.click(button("並べ替え")); fireEvent.click(button("o1を下へ"));
  expect(names()).toEqual(["o2", "o1", "m1", "m2"]);
  expect(await screen.findByRole("alert")).toHaveTextContent("並び順を保存できませんでした");
  expect(names()).toEqual(["o1", "o2", "m1", "m2"]); expect(button("o1を下へ")).toBeEnabled();
  expect(notifyActsUpdated).not.toHaveBeenCalled(); expect(mockRefresh).not.toHaveBeenCalled();
  fireEvent.click(button("完了"));
  expect(screen.getByRole("alert")).toBeInTheDocument();
  fireEvent.click(button("並べ替え"));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("follows refreshed props after a local reorder", async () => {
  const { rerender } = render(<ActsClient {...props} />); await screen.findByText("o1"); fireEvent.click(button("並べ替え"));
  fireEvent.click(button("o1を下へ")); await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  rerender(<ActsClient {...props} myActs={[...rows]} myOwnerActs={[...props.myOwnerActs]} myMemberActs={[rows[3], rows[1]]} />);
  expect(names()).toEqual(["o1", "o2", "m2", "m1"]);
  expect(button("完了")).toHaveAttribute("aria-pressed", "true");
  expect(button("m2を上へ")).toBeDisabled();
  expect(button("m1を上へ")).toBeEnabled();
});
it("does not restore stale props if a pending save fails after refresh", async () => {
  let reject!: (e: Error) => void;
  (saveMyActOrderAction as jest.Mock).mockReturnValue(new Promise((_, r) => { reject = r; }));
  const { rerender } = render(<ActsClient {...props} />); await screen.findByText("o1"); fireEvent.click(button("並べ替え")); fireEvent.click(button("o1を下へ"));
  rerender(<ActsClient {...props} myActs={rows.slice(0, 2)} myOwnerActs={[rows[0]]} myMemberActs={[rows[1]]} />);
  await act(async () => reject(new Error("failed")));
  expect(names()).toEqual(["o1", "m1"]);
});
