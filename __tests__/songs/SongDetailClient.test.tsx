import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SongDetailClient from "../../app/musician/songs/[songId]/SongDetailClient";
import type { SongRow } from "../../lib/db/songs";
import type { ActRow } from "../../lib/utils/acts";

jest.mock("../../lib/utils/templates", () => ({
  makeSongMemoTemplate: () => "",
}));
jest.mock("../../components/songs/SongMemoEditor", () => ({
  __esModule: true,
  default: ({ onSave }: { onSave: (text: string) => void }) => <button onClick={() => onSave("新しいメモ")}>メモ保存</button>,
}));
jest.mock("../../components/songs/SongAssetsBox", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("../../lib/api/songsAction", () => ({
  deleteSong: jest.fn(),
  updateSong: jest.fn(),
  updateSongAttributesAction: jest.fn(),
}));

const baseSong: SongRow = {
  id: "song-1",
  act_id: "act-1",
  title: "テスト曲",
  memo: null,
  status: "ready",
  song_key: "G",
  created_at: "2026-01-01T00:00:00Z",
} as SongRow;

const baseAct: ActRow = {
  id: "act-1",
  name: "テストバンド",
  act_type: "band",
  owner_profile_id: "user-1",
} as ActRow;

describe("SongDetailClient – 一覧へリンク", () => {
  it("act がある場合、actページへのリンクになる", () => {
    render(<SongDetailClient songId="song-1" song={baseSong} act={baseAct} />);

    const link = screen.getByRole("link", { name: "一覧へ" });
    expect(link).toHaveAttribute("href", "/musician/acts/act-1");
  });

  it("act がない場合、曲一覧ページへのリンクになる", () => {
    render(<SongDetailClient songId="song-1" song={baseSong} act={undefined} />);

    const link = screen.getByRole("link", { name: "一覧へ" });
    expect(link).toHaveAttribute("href", "/musician/songs");
  });
});


import { updateSong, updateSongAttributesAction } from "@/lib/api/songsAction";
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, "alert").mockImplementation(() => {});
  jest.mocked(updateSongAttributesAction).mockImplementation(async (_id, attributes) => ({ ...baseSong, ...attributes }));
});
it("saves status immediately and displays success", async () => {
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  fireEvent.change(screen.getByLabelText("状態"), { target: { value: "practicing" } });
  expect(updateSongAttributesAction).toHaveBeenCalledWith("song-1", { status: "practicing", song_key: "G" });
  expect(await screen.findByRole("status")).toHaveTextContent("保存しました");
  expect(screen.getByLabelText("状態")).toHaveValue("practicing");
});
it("saves changed key on blur but skips unchanged normalized keys", async () => {
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  const input = screen.getByLabelText("キー");
  fireEvent.blur(input);
  expect(updateSongAttributesAction).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: " G " } }); fireEvent.blur(input);
  expect(updateSongAttributesAction).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: " Am " } }); fireEvent.blur(input);
  await screen.findByRole("status");
  expect(updateSongAttributesAction).toHaveBeenCalledWith("song-1", { status: "ready", song_key: "Am" });
  expect(input).toHaveValue("Am");
});
it("saves Enter only once and disables controls during save", async () => {
  let finish!: (song: SongRow) => void;
  jest.mocked(updateSongAttributesAction).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  const input = screen.getByLabelText("キー");
  input.focus();
  fireEvent.change(input, { target: { value: "C" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toBeDisabled(); expect(screen.getByLabelText("状態")).toBeDisabled();
  expect(updateSongAttributesAction).toHaveBeenCalledTimes(1);
  finish({ ...baseSong, song_key: "C" });
  await screen.findByRole("status");
});
it.each(["状態", "キー"])("restores %s on failure with inline error", async label => {
  jest.mocked(updateSongAttributesAction).mockRejectedValue(new Error("保存できません"));
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  const input = screen.getByLabelText(label);
  fireEvent.change(input, { target: { value: label === "状態" ? "shelved" : "Am" } });
  if (label === "キー") fireEvent.blur(input);
  expect(await screen.findByRole("alert")).toHaveTextContent("保存できません");
  expect(screen.getByLabelText("状態")).toHaveValue("ready");
  expect(screen.getByLabelText("キー")).toHaveValue("G");
  expect(window.alert).not.toHaveBeenCalled();
});
it("preserves attributes when memo action returns only title/memo fields", async () => {
  jest.mocked(updateSong).mockResolvedValue({ id: baseSong.id, title: baseSong.title, memo: "新しいメモ" } as SongRow);
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  fireEvent.change(screen.getByLabelText("状態"), { target: { value: "shelved" } });
  await screen.findByRole("status");
  fireEvent.click(screen.getByRole("button", { name: "メモ保存" }));
  await waitFor(() => expect(window.alert).toHaveBeenCalled());
  expect(screen.getByLabelText("状態")).toHaveValue("shelved");
  expect(screen.getByLabelText("キー")).toHaveValue("G");
});
it("does not revert attributes when an earlier memo save finishes later", async () => {
  let finish!: (song: SongRow) => void;
  jest.mocked(updateSong).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<SongDetailClient songId="song-1" song={baseSong} />);
  fireEvent.click(screen.getByRole("button", { name: "メモ保存" }));
  fireEvent.change(screen.getByLabelText("状態"), { target: { value: "practicing" } });
  await screen.findByRole("status");
  finish({ ...baseSong, memo: "新しいメモ" });
  await waitFor(() => expect(window.alert).toHaveBeenCalled());
  expect(screen.getByLabelText("状態")).toHaveValue("practicing");
  expect(screen.getByLabelText("キー")).toHaveValue("G");
});
