jest.mock("@/lib/db/acts", () => ({ saveMyActOrderDb: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
import { saveMyActOrderDb } from "@/lib/db/acts";
import { saveMyActOrderAction } from "@/lib/api/actsAction";
import { revalidatePath } from "next/cache";
beforeEach(() => jest.clearAllMocks());
it("saves before revalidating all musician descendants", async () => {
  (saveMyActOrderDb as jest.Mock).mockResolvedValue(undefined);
  await saveMyActOrderAction(["b", "a"]);
  expect(saveMyActOrderDb).toHaveBeenCalledWith(["b", "a"]);
  expect(revalidatePath).toHaveBeenCalledWith("/musician", "layout");
  expect((saveMyActOrderDb as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan((revalidatePath as jest.Mock).mock.invocationCallOrder[0]);
});
it("does not revalidate after failure", async () => {
  (saveMyActOrderDb as jest.Mock).mockRejectedValue(new Error("failed"));
  await expect(saveMyActOrderAction([])).rejects.toThrow("failed"); expect(revalidatePath).not.toHaveBeenCalled();
});
