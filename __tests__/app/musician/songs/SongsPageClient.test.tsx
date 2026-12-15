import { fireEvent, render, screen, within } from "@testing-library/react";
import SongsPageClient from "@/app/musician/songs/SongsPageClient";
import type { ActRow } from "@/lib/utils/acts";
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn() }), useSearchParams: () => mockParams, usePathname: () => "/musician/songs" }));
jest.mock("@/lib/api/songs", () => ({ getSongsByActIds: jest.fn().mockResolvedValue([{ id: "s1", act_id: "a", title: "朝の曲", memo: "Capoのメモ", status: "ready", song_key: "G", created_at: "2026-01-01" }, { id: "s2", act_id: "b", title: "夜の曲", memo: null, status: "practicing", song_key: null, created_at: "2026-02-01" }]) }));
jest.mock("@/lib/api/songsAction", () => ({ addSong: jest.fn() }));
const acts = [{ id: "a", name: "ソロ", owner_profile_id: "u" }, { id: "b", name: "バンド" }, { id: "c", name: "空名義", owner_profile_id: "u" }] as ActRow[];
beforeEach(() => { localStorage.clear(); mockParams = new URLSearchParams(); });
it("opens only the selected section and combines with title search", async () => {
  mockParams.set("actId", "a");
  const { container } = render(<SongsPageClient userId="u" acts={acts} memberActIds={new Set()} />);
  expect(await screen.findByText("朝の曲")).toBeInTheDocument();
  expect(screen.queryByText("夜の曲")).not.toBeInTheDocument();
  expect(container.querySelectorAll("section")).toHaveLength(1);
  fireEvent.change(screen.getByPlaceholderText("曲名・メモで検索"), { target: { value: "夜" } });
  expect(screen.getByText("該当する曲がありません。")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "バンド" }));
  expect(screen.getByText("夜の曲")).toBeInTheDocument();
  expect(screen.queryByText("朝の曲")).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText("曲名・メモで検索"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "空名義" }));
  expect(screen.getByText("まだ曲が登録されていません。")).toBeInTheDocument();
  expect(screen.getByPlaceholderText("曲名を追加")).toBeInTheDocument();
});

const mount = () => render(<SongsPageClient userId="u" acts={acts} memberActIds={new Set()} />);
it("displays memo/key and status counts before search, and filters by memo/status", async () => {
  mount();
  expect(await screen.findByText("Capoのメモ")).toBeInTheDocument();
  expect(screen.getByText("Key: G")).toBeInTheDocument();
  const chips = within(screen.getByRole("group", { name: "状態で絞り込み" }));
  expect(chips.getByRole("button", { name: "すべて (2)" })).toBeInTheDocument();
  fireEvent.click(chips.getByRole("button", { name: "練習中 (1)" }));
  expect(screen.queryByText("朝の曲")).not.toBeInTheDocument();
  expect(screen.getByText("夜の曲")).toBeInTheDocument();
  expect(screen.queryByText("まだ曲が登録されていません。")).not.toBeInTheDocument();
  fireEvent.click(chips.getByRole("button", { name: "すべて (2)" }));
  fireEvent.change(screen.getByPlaceholderText("曲名・メモで検索"), { target: { value: "CAPO" } });
  expect(screen.getByText("朝の曲")).toBeInTheDocument();
  expect(screen.queryByText("夜の曲")).not.toBeInTheDocument();
  expect(chips.getByRole("button", { name: "すべて (2)" })).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("group", { name: "名義で絞り込み" })).getByRole("button", { name: "ソロ" }));
  expect(chips.getByRole("button", { name: "すべて (1)" })).toBeInTheDocument();
  expect(chips.getByRole("button", { name: "練習中 (0)" })).toBeInTheDocument();
});
it("flattens to one named list, sorts, hides add/collapse and persists selections", async () => {
  mount(); await screen.findByText("朝の曲");
  fireEvent.click(screen.getByRole("button", { name: "まとめて" }));
  expect(screen.getAllByRole("list")).toHaveLength(1);
  expect(screen.getByText("全 2 曲")).toBeInTheDocument();
  const list = screen.getByRole("list");
  expect(within(list).getByText("ソロ")).toBeInTheDocument();
  expect(within(list).getByText("バンド")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "全部ひらく" })).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText("曲名を追加")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("並べ替え"), { target: { value: "newest" } });
  expect(within(list).getAllByRole("link")[0]).toHaveTextContent("夜の曲");
  fireEvent.change(screen.getByLabelText("並べ替え"), { target: { value: "oldest" } });
  expect(within(list).getAllByRole("link")[0]).toHaveTextContent("朝の曲");
  expect(JSON.parse(localStorage.getItem("soundwalk:songs-view:u")!)).toEqual({ status: "all", sort: "oldest", mode: "flat" });
});
it("restores saved selections after mount", async () => {
  localStorage.setItem("soundwalk:songs-view:u", JSON.stringify({ status: "practicing", sort: "newest", mode: "flat" }));
  mount(); await screen.findByText("夜の曲");
  expect(screen.getByLabelText("並べ替え")).toHaveValue("newest");
  expect(screen.getByRole("button", { name: "まとめて" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "練習中 (1)" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText("朝の曲")).not.toBeInTheDocument();
});
it.each(['broken', JSON.stringify({ status: 'unknown', sort: 'newest', mode: 'flat' })])("defaults invalid stored values %s", async saved => {
  localStorage.setItem("soundwalk:songs-view:u", saved);
  mount(); await screen.findByText("朝の曲");
  expect(screen.getByLabelText("並べ替え")).toHaveValue("title");
  expect(screen.getByRole("button", { name: "名義ごと" })).toHaveAttribute("aria-pressed", "true");
});

import { getSongsByActIds } from "@/lib/api/songs";
it("sorts inside each act and preserves add/collapse controls", async () => {
  jest.mocked(getSongsByActIds).mockResolvedValueOnce([
    { id: "one", act_id: "a", title: "A", memo: null, status: "ready", song_key: null, created_at: "2026-01-01" },
    { id: "two", act_id: "a", title: "B", memo: null, status: "ready", song_key: null, created_at: "2026-02-01" },
  ]);
  mount(); await screen.findByText("A");
  expect(within(screen.getByRole("list")).getAllByRole("link")[0]).toHaveTextContent("A");
  fireEvent.change(screen.getByLabelText("並べ替え"), { target: { value: "newest" } });
  expect(within(screen.getByRole("list")).getAllByRole("link")[0]).toHaveTextContent("B");
  expect(screen.getByPlaceholderText("曲名を追加")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "全部たたむ" }));
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "全部ひらく" }));
  expect(screen.getByRole("list")).toBeInTheDocument();
});
