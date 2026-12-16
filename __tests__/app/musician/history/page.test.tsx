jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: async () => ({ id: "u" }) }));
jest.mock("@/lib/api/history", () => ({ getMyHistory: async () => [] }));
jest.mock("@/lib/api/acts", () => ({ getMyActs: jest.fn() }));
jest.mock("@/lib/utils/history", () => ({
  buildHistorySummary: () => ({ actJourneys: [{ actId: "b" }, { actId: "deleted" }, { actId: "a" }] }),
  groupIntoMemories: () => [], buildOpeningNarration: () => "", buildMemoryNarration: () => "",
}));
jest.mock("@/app/musician/history/HistoryClient", () => ({ __esModule: true, default: () => null }));
import HistoryPage from "@/app/musician/history/page";
import { getMyActs } from "@/lib/api/acts";
it("passes saved act order to the history cards instead of performance count order", async () => {
  (getMyActs as jest.Mock).mockResolvedValue([{ id: "a" }, { id: "b" }]);
  const page = await HistoryPage();
  expect(page.props.summary.actJourneys.map((j: { actId: string }) => j.actId)).toEqual(["a", "b", "deleted"]);
  expect(getMyActs).toHaveBeenCalledTimes(1);
});
