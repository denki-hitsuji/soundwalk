import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SharePostPreview } from "@/components/share/SharePostPreview";

it("copies and shares the edited text on X and LINE", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  render(<SharePostPreview text="自動生成" />);
  const edited = "ぜひ来てください！\nhttps://example.com";
  fireEvent.change(screen.getByRole("textbox", { name: "告知文" }), { target: { value: edited } });
  fireEvent.click(screen.getByRole("button", { name: "告知文をコピー" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(edited));
  for (const name of ["X で共有", "LINE で共有"]) {
    const href = screen.getByRole("link", { name }).getAttribute("href")!;
    expect(new URL(href).searchParams.get("text")).toBe(edited);
  }
});
const setDevice = (userAgent: string, maxTouchPoints = 0) => {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: userAgent });
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: maxTouchPoints });
};
it("opens the LINE app share URL with the text on mobile", () => {
  setDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)");
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  render(<SharePostPreview text={"告知\nhttps://example.com/a?b=1"} />);
  const link = screen.getByRole("link", { name: "LINE で共有" });
  expect(link.getAttribute("href")).toBe("https://line.me/R/share?text=" + encodeURIComponent("告知\nhttps://example.com/a?b=1"));
  // リンクの既定動作を止めない（LINEアプリが開く）
  expect(fireEvent.click(link)).toBe(true);
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
it("copies the text and explains instead of navigating on PC", async () => {
  setDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)");
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  render(<SharePostPreview text="自動生成" />);
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "編集後" } });
  expect(fireEvent.click(screen.getByRole("link", { name: "LINE で共有" }))).toBe(false);
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("LINEに貼り付けてください"));
  expect(writeText).toHaveBeenCalledWith("編集後");
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "さらに編集" } });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
it("follows generated text until edited, retains edits and resets to latest text", () => {
  const { rerender } = render(<SharePostPreview text="最初" />);
  const input = screen.getByRole("textbox", { name: "告知文" });
  expect(screen.queryByText("自動生成に戻す")).not.toBeInTheDocument();
  rerender(<SharePostPreview text="更新" />);
  expect(input).toHaveValue("更新");
  fireEvent.change(input, { target: { value: "編集済み" } });
  rerender(<SharePostPreview text="最新" />);
  expect(input).toHaveValue("編集済み");
  fireEvent.click(screen.getByRole("button", { name: "自動生成に戻す" }));
  expect(input).toHaveValue("最新");
  expect(screen.queryByText("自動生成に戻す")).not.toBeInTheDocument();
  rerender(<SharePostPreview text="再更新" />);
  expect(input).toHaveValue("再更新");
});
it("preserves an empty edit and displays the non-persistence note in bare mode", () => {
  const { rerender } = render(<SharePostPreview text="最初" bare />);
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "" } });
  rerender(<SharePostPreview text="更新" bare />);
  expect(screen.getByLabelText("告知文")).toHaveValue("");
  expect(screen.getByText("編集内容は保存されません")).toBeInTheDocument();
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
it("shows weighted length in red only above 280 and preserves custom title", () => {
  render(<SharePostPreview text={"あ".repeat(140)} title="まとめ告知文" />);
  expect(screen.getByRole("heading", { name: "まとめ告知文" })).toBeInTheDocument();
  expect(screen.getByText("X換算 280 / 280")).not.toHaveClass("text-red-600");
  fireEvent.change(screen.getByLabelText("告知文"), { target: { value: "あ".repeat(140) + "a" } });
  expect(screen.getByText("X換算 281 / 280")).toHaveClass("text-red-600");
});
