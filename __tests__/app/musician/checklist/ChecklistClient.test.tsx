import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ChecklistClient } from "@/app/musician/checklist/ChecklistClient";
import { addPrepTemplateAction, deletePrepTemplateAction, importDefaultPrepTemplatesAction, reorderPrepTemplatesAction, updatePrepTemplateAction } from "@/lib/api/prepTasksAction";
import type { PrepTemplate } from "@/lib/utils/prepTasks";
jest.mock("@/lib/api/prepTasksAction", () => ({ addPrepTemplateAction: jest.fn(), deletePrepTemplateAction: jest.fn(), importDefaultPrepTemplatesAction: jest.fn(), reorderPrepTemplatesAction: jest.fn(), updatePrepTemplateAction: jest.fn() }));
const templates: PrepTemplate[] = [{ id: "t", profile_id: "u", act_id: null, label: "告知", offset_days: -14, sort_order: 0, created_at: "" }, { id: "t2", profile_id: "u", act_id: "a", label: "フライヤー", offset_days: -7, sort_order: 1, created_at: "" }];
const props = { initialTemplates: templates, acts: [{ id: "a", name: "ソロ" }] };
beforeEach(() => jest.clearAllMocks());
it("explains defaults and imports them", async () => {
  (importDefaultPrepTemplatesAction as jest.Mock).mockResolvedValue(templates);
  render(<ChecklistClient {...props} initialTemplates={[]} />); expect(screen.getByText(/いまは標準の 3 項目/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("標準の項目を取り込んで編集する")); await screen.findByText("告知"); expect(importDefaultPrepTemplatesAction).toHaveBeenCalledWith(expect.arrayContaining([expect.any(String)]));
});
it("adds with preset, act and default-on backfill", async () => {
  (addPrepTemplateAction as jest.Mock).mockResolvedValue([...templates, { ...templates[0], id: "new", label: "予約開始" }]); render(<ChecklistClient {...props} />);
  expect(screen.getByRole("checkbox")).toBeChecked();
  fireEvent.change(screen.getByLabelText("ラベル"), { target: { value: "予約開始" } }); fireEvent.click(screen.getByRole("button", { name: "前日" }));
  fireEvent.change(screen.getByLabelText("対象"), { target: { value: "a" } }); fireEvent.click(screen.getByRole("button", { name: "追加" }));
  await screen.findByText("予約開始"); expect(addPrepTemplateAction).toHaveBeenCalledWith({ label: "予約開始", offset_days: -1, act_id: "a" }, true, expect.any(String));
});
it("swaps adjacent rows and confirms deletion leaves existing shows unchanged", async () => {
  (reorderPrepTemplatesAction as jest.Mock).mockResolvedValue([...templates].reverse()); (deletePrepTemplateAction as jest.Mock).mockResolvedValue([templates[1]]);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true); render(<ChecklistClient {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "告知を下へ" })); await waitFor(() => expect(screen.getByRole("button", { name: "フライヤーを上へ" })).toBeDisabled());
  expect(reorderPrepTemplatesAction).toHaveBeenCalledWith("t", "t2"); fireEvent.click(screen.getAllByText("削除")[1]);
  await waitFor(() => expect(screen.queryByText("告知")).not.toBeInTheDocument()); expect(confirm).toHaveBeenCalledWith(expect.stringContaining("登録済みのライブのチェックリストは変わりません")); confirm.mockRestore();
});
it("edits templates without offering backfill and displays errors", async () => {
  (updatePrepTemplateAction as jest.Mock).mockRejectedValue(new Error("保存できません")); render(<ChecklistClient {...props} />);
  fireEvent.click(screen.getAllByText("編集")[0]); expect(screen.queryByRole("checkbox")).not.toBeInTheDocument(); fireEvent.click(screen.getByText("保存"));
  expect(await screen.findByRole("alert")).toHaveTextContent("保存できません"); expect(screen.getByLabelText("ラベル")).toHaveValue("告知");
});
