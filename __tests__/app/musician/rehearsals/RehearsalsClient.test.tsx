import { fireEvent, render, screen } from "@testing-library/react";
import RehearsalsClient from "@/app/musician/rehearsals/RehearsalsClient";
import RehearsalsPage from "@/app/musician/rehearsals/page";
import { getRehearsalsForAct, getRehearsalsInRange } from "@/lib/api/rehearsals";
import type { ActRow } from "@/lib/utils/acts";
const mockReplace = jest.fn();
let mockParams = new URLSearchParams();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: mockReplace }), useSearchParams: () => mockParams, usePathname: () => "/musician/rehearsals" }));
jest.mock("@/lib/api/rehearsalsAction", () => ({ addRehearsalAction: jest.fn(), deleteRehearsalAction: jest.fn() }));
jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: jest.fn().mockResolvedValue({ id: "u" }) }));
jest.mock("@/lib/api/acts", () => ({ getMyActs: jest.fn().mockResolvedValue([{ id: "a", name: "ソロ" }, { id: "b", name: "バンド" }]) }));
jest.mock("@/lib/api/rehearsals", () => ({ getRehearsalsForAct: jest.fn().mockResolvedValue([]), getRehearsalsInRange: jest.fn().mockResolvedValue([]) }));
const acts = [{ id: "a", name: "ソロ" }, { id: "b", name: "バンド" }] as ActRow[];
beforeEach(() => { localStorage.clear(); mockParams = new URLSearchParams(); jest.clearAllMocks(); });
it("chip navigation triggers the existing per-act server fetch, all retains the date range", async () => {
  render(<RehearsalsClient rehearsals={[]} myActs={acts} currentProfileId="u" initialActId={null} />);
  fireEvent.click(screen.getByRole("button", { name: "バンド" }));
  expect(mockReplace).toHaveBeenLastCalledWith("/musician/rehearsals?actId=b", { scroll: false });
  const url = new URL(mockReplace.mock.calls.at(-1)[0], "http://localhost");
  await RehearsalsPage({ searchParams: Promise.resolve(Object.fromEntries(url.searchParams)) });
  expect(getRehearsalsForAct).toHaveBeenCalledWith("b");
  fireEvent.click(screen.getByRole("button", { name: "すべて" }));
  expect(mockReplace).toHaveBeenLastCalledWith("/musician/rehearsals", { scroll: false });
  await RehearsalsPage({ searchParams: Promise.resolve({}) });
  expect(getRehearsalsInRange).toHaveBeenCalledWith({ startDate: expect.stringMatching(/^\d{4}-\d{2}-01$/), endDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
});
it("restores a persisted act into the server-fetch URL", () => {
  localStorage.setItem("soundwalk:act-filter:u", "b");
  render(<RehearsalsClient rehearsals={[]} myActs={acts} currentProfileId="u" initialActId={null} />);
  expect(mockReplace).toHaveBeenCalledWith("/musician/rehearsals?actId=b", { scroll: false });
});
it("never requests an invalid act from the server", async () => {
  await RehearsalsPage({ searchParams: Promise.resolve({ actId: "deleted" }) });
  expect(getRehearsalsForAct).not.toHaveBeenCalled();
  expect(getRehearsalsInRange).toHaveBeenCalled();
});
