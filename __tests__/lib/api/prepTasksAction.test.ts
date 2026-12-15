jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: jest.fn(async () => ({ id: "real-user" })) }));
jest.mock("@/lib/db/performances", () => ({ updatePrepTaskDoneDb: jest.fn() }));
jest.mock("@/lib/db/prepTasks", () => ({ addPrepTemplateDb: jest.fn(), getPrepTemplatesDb: jest.fn(async () => []), deletePrepTaskDb: jest.fn(async () => "p"), addPrepTaskDb: jest.fn() }));
import { revalidatePath } from "next/cache";
import { updatePrepTaskDoneDb } from "@/lib/db/performances";
import { addPrepTemplateDb, getPrepTemplatesDb } from "@/lib/db/prepTasks";
import { deletePrepTaskAction, importDefaultPrepTemplatesAction, updatePrepTaskDoneAction } from "@/lib/api/prepTasksAction";
beforeEach(() => jest.clearAllMocks());
it("uses authenticated identity and revalidates all relevant surfaces", async () => {
  (updatePrepTaskDoneDb as jest.Mock).mockResolvedValue({ performance_id: "p" });
  await updatePrepTaskDoneAction({ taskId: "t", nextDone: true });
  expect(updatePrepTaskDoneDb).toHaveBeenCalledWith({ taskId: "t", nextDone: true, userId: "real-user" });
  for (const path of ["/musician", "/musician/performances", "/musician/performances/p"]) expect(revalidatePath).toHaveBeenCalledWith(path);
});
it("revalidates the actual deleted task's performance", async () => { await deletePrepTaskAction("t"); expect(revalidatePath).toHaveBeenCalledWith("/musician/performances/p"); });
it("imports three default templates without modifying existing shows", async () => {
  await importDefaultPrepTemplatesAction(["a", "b", "c"]); expect(addPrepTemplateDb).toHaveBeenCalledTimes(3); expect(addPrepTemplateDb).toHaveBeenNthCalledWith(1, { label: "告知（2週前）", offset_days: -14, act_id: null }, false, "a");
});
it("does not import into a nonempty personal template set", async () => { (getPrepTemplatesDb as jest.Mock).mockResolvedValueOnce([{ id: "other" }]); await importDefaultPrepTemplatesAction(["a", "b", "c"]); expect(addPrepTemplateDb).not.toHaveBeenCalled(); });
