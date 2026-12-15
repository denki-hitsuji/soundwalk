const mockGetCurrentUser = jest.fn();
const mockFrom = jest.fn();

jest.mock("@/lib/auth/session.server", () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
}));
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(async () => ({ from: mockFrom })),
}));

import { getNextPerformanceServerDb } from "@/lib/db/performances";

describe("getNextPerformanceServerDb", () => {
  it("actIds が渡された場合は v_my_acts を再照会しない", async () => {
    const query = {
      select: jest.fn(),
      in: jest.fn(),
      gte: jest.fn(),
      neq: jest.fn(),
      order: jest.fn(),
      limit: jest.fn(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(resolve({ data: [], error: null })),
    };
    for (const method of ["select", "in", "gte", "neq", "order", "limit"] as const) {
      query[method].mockReturnValue(query);
    }
    mockFrom.mockReturnValue(query);

    await expect(getNextPerformanceServerDb("2026-07-12", ["act-1"])).resolves.toBeNull();

    expect(mockFrom).toHaveBeenCalledWith("musician_performances");
    expect(mockFrom).not.toHaveBeenCalledWith("v_my_acts");
    expect(mockGetCurrentUser).not.toHaveBeenCalled();
  });
});

jest.mock("@/lib/db/acts", () => ({ getMyActsDb: jest.fn(async () => [{ id: "my-act" }]) }));
import { getPerformancesInRangeDb } from "@/lib/db/performances";
it.each([false, true])("range lookup preserves scope and optionally includes canceled records (%s)", async includeCanceled => {
  const query = {
    select: jest.fn(), in: jest.fn(), gte: jest.fn(), lte: jest.fn(), neq: jest.fn(),
    order: jest.fn().mockResolvedValue({ data: [], error: null }),
  };
  for (const method of ["select", "in", "gte", "lte", "neq"] as const) query[method].mockReturnValue(query);
  mockFrom.mockReturnValue(query);
  await getPerformancesInRangeDb({ startDate: "2026-01-01", endDate: "2026-12-31", includeCanceled });
  expect(query.in).toHaveBeenCalledWith("act_id", ["my-act"]);
  expect(query.gte).toHaveBeenCalledWith("event_date", "2026-01-01");
  expect(query.lte).toHaveBeenCalledWith("event_date", "2026-12-31");
  expect(query.neq).toHaveBeenCalledTimes(includeCanceled ? 0 : 1);
});

import { createPerformanceWithDetailsDb, savePerformanceDetailsFullDb } from "@/lib/db/performances";
const createParams = {
  profile_id: "u1", act_id: "a1", event_date: "2026-12-20", venue_name: null, memo: null,
  title: "ワンマン", open_time: "18:00", start_time: "19:00", load_in_time: null,
  set_start_time: null, set_minutes: null, customer_charge_yen: null, one_drink_required: null,
};
function writeQuery(result: object) {
  const q = { insert: jest.fn(), select: jest.fn(), upsert: jest.fn(), delete: jest.fn(), update: jest.fn(), eq: jest.fn(), is: jest.fn(),
    then: (resolve: (r: object) => unknown) => Promise.resolve(result).then(resolve) };
  for (const method of ["insert", "select", "upsert", "delete", "update", "eq", "is"] as const) q[method].mockReturnValue(q);
  return q;
}
describe("create with details", () => {
  beforeEach(() => mockFrom.mockReset());
  it("inserts title/times, skips empty details, and keeps membership behavior", async () => {
    const perf = writeQuery({ data: [{ id: "p1" }], error: null });
    const members = writeQuery({ error: null });
    mockFrom.mockReturnValueOnce(perf).mockReturnValueOnce(members);
    expect(await createPerformanceWithDetailsDb(createParams)).toBe("p1");
    expect(perf.insert).toHaveBeenCalledWith(expect.objectContaining({ title: "ワンマン", open_time: "18:00", start_time: "19:00" }));
    expect(mockFrom).not.toHaveBeenCalledWith("performance_details");
    expect(members.upsert).toHaveBeenCalledWith({ act_id: "a1", profile_id: "u1", status: "active", is_admin: false }, { onConflict: "act_id,profile_id", ignoreDuplicates: true });
  });
  it.each([{ customer_charge_yen: 0 }, { one_drink_required: true }, { one_drink_required: false }, { load_in_time: "15:00" }, { set_start_time: "20:00" }, { set_minutes: 30 }])("writes populated details %s", async extra => {
    const perf = writeQuery({ data: [{ id: "p1" }] }); const detail = writeQuery({ error: null });
    mockFrom.mockReturnValueOnce(perf).mockReturnValueOnce(detail).mockReturnValueOnce(writeQuery({}));
    await createPerformanceWithDetailsDb({ ...createParams, ...extra });
    expect(detail.upsert).toHaveBeenCalledWith(expect.objectContaining({ performance_id: "p1", ...extra }), { onConflict: "performance_id" });
  });
  it("deletes the new performance before rejecting failed details", async () => {
    const failure = new Error("details failed");
    const perf = writeQuery({ data: [{ id: "p1" }] }); const detail = writeQuery({ error: failure }); const cleanup = writeQuery({ error: null });
    mockFrom.mockReturnValueOnce(perf).mockReturnValueOnce(detail).mockReturnValueOnce(cleanup);
    await expect(createPerformanceWithDetailsDb({ ...createParams, set_minutes: 30 })).rejects.toBe(failure);
    expect(cleanup.delete).toHaveBeenCalled(); expect(cleanup.eq).toHaveBeenCalledWith("id", "p1");
    expect(mockFrom).not.toHaveBeenCalledWith("act_members");
  });
  it("reports cleanup failure with the id instead of hiding a remaining row", async () => {
    mockFrom.mockReturnValueOnce(writeQuery({ data: [{ id: "p1" }] })).mockReturnValueOnce(writeQuery({ error: new Error("details") })).mockReturnValueOnce(writeQuery({ error: new Error("delete") }));
    await expect(createPerformanceWithDetailsDb({ ...createParams, set_minutes: 30 })).rejects.toThrow("公演ID: p1");
  });
  it("guards title update in SQL so event-linked performances cannot be changed", async () => {
    const q = writeQuery({ error: null }); mockFrom.mockReturnValue(q);
    await savePerformanceDetailsFullDb({ ...createParams, performanceId: "p1", title: "変更", set_end_time: null, notes: null });
    expect(q.update).toHaveBeenNthCalledWith(1, { open_time: "18:00", start_time: "19:00" });
    expect(q.update).toHaveBeenNthCalledWith(2, { title: "変更" });
    expect(q.is).toHaveBeenCalledWith("event_id", null);
    expect(q.eq).toHaveBeenCalledWith("id", "p1");
  });
});
