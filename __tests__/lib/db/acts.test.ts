const mockFrom = jest.fn(); const mockRpc = jest.fn(); const mockUser = jest.fn();
jest.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: mockFrom, rpc: mockRpc }) }));
jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: () => mockUser() }));
import { getMyActsDb, getMyOwnerActsDb, getMyMemberActsDb, saveMyActOrderDb } from "@/lib/db/acts";
function query(result: object) {
  const q = { select: jest.fn(), eq: jest.fn(), neq: jest.fn(), order: jest.fn(), then: (resolve: (r: object) => unknown) => Promise.resolve(result).then(resolve) };
  for (const key of ["select", "eq", "neq", "order"] as const) q[key].mockReturnValue(q);
  return q;
}
beforeEach(() => { jest.clearAllMocks(); mockUser.mockResolvedValue({ id: "u" }); });
it.each([getMyActsDb, getMyOwnerActsDb, getMyMemberActsDb])("fetches with shared ordering and preserves scope: %p", async get => {
  const rows = [{ id: "b" }, { id: "a" }]; const q = query({ data: rows }); mockFrom.mockReturnValue(q);
  expect(await get()).toEqual(rows);
  expect(mockFrom).toHaveBeenCalledWith("v_my_acts");
  expect(q.order.mock.calls).toEqual([["sort_order", { ascending: true, nullsFirst: false }], ["name", { ascending: true }], ["id", { ascending: true }]]);
  if (get === getMyOwnerActsDb) expect(q.eq).toHaveBeenCalledWith("owner_profile_id", "u");
  else expect(q.eq).not.toHaveBeenCalled();
  if (get === getMyMemberActsDb) expect(q.neq).toHaveBeenCalledWith("owner_profile_id", "u");
  else expect(q.neq).not.toHaveBeenCalled();
});
it.each([getMyActsDb, getMyOwnerActsDb, getMyMemberActsDb])("propagates query errors: %p", async get => {
  mockFrom.mockReturnValue(query({ error: new Error("query failed") })); await expect(get()).rejects.toThrow("query failed");
});
it("sends full order and propagates RPC failure", async () => {
  mockRpc.mockResolvedValue({}); await saveMyActOrderDb(["b", "a"]);
  expect(mockRpc).toHaveBeenCalledWith("set_my_act_order", { act_ids: ["b", "a"] });
  mockRpc.mockResolvedValue({ error: new Error("denied") }); await expect(saveMyActOrderDb([])).rejects.toThrow("denied");
});
it.each([getMyActsDb, getMyOwnerActsDb, getMyMemberActsDb, () => saveMyActOrderDb(["a"])])("rejects unauthenticated requests: %p", async action => {
  mockUser.mockResolvedValue(null); await expect(action()).rejects.toThrow("ログイン"); expect(mockRpc).not.toHaveBeenCalled(); expect(mockFrom).not.toHaveBeenCalled();
});
