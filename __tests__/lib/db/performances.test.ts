const mockGetCurrentUser = jest.fn();
const mockFrom = jest.fn();
const mockRpc = jest.fn();

jest.mock("@/lib/auth/session.server", () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
}));
jest.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: jest.fn(async () => ({ from: mockFrom, rpc: mockRpc })),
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

jest.mock("@/lib/db/reservations", () => ({ getPublicReservationSlugDb: jest.fn() }));
import { getPublicReservationSlugDb } from "@/lib/db/reservations";
import { reassignPerformanceActDb } from "@/lib/db/performances";
function reassignQuery(result: object) {
  return Object.assign(writeQuery(result), { maybeSingle: jest.fn().mockResolvedValue(result) });
}
describe("reassignPerformanceActDb", () => {
  const performance = { id: "p", profile_id: "u", event_id: null, act_id: "old", reservation_enabled: false };
  const params = { performanceId: "p", actId: "my-act" };
  beforeEach(() => {
    mockFrom.mockReset();
    mockGetCurrentUser.mockResolvedValue({ id: "u" });
    (getPublicReservationSlugDb as jest.Mock).mockReset().mockResolvedValue("new-slug");
  });
  it("requires login", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    expect(await reassignPerformanceActDb(params)).toEqual({ ok: false, error: expect.stringContaining("ログイン") });
    expect(mockFrom).not.toHaveBeenCalled();
  });
  it.each([
    [{ profile_id: "other" }, "my-act", "権限"],
    [{ event_id: "event" }, "my-act", "イベント"],
    [{}, "other-act", "自分の名義"],
    [{ reservation_enabled: true }, "my-act", "公開ページ"],
  ])("rejects disallowed changes %s", async (patch, actId, message) => {
    const q = reassignQuery({ data: { ...performance, ...patch }, error: null });
    mockFrom.mockReturnValue(q);
    (getPublicReservationSlugDb as jest.Mock).mockResolvedValue(null);
    expect(await reassignPerformanceActDb({ ...params, actId })).toEqual({ ok: false, error: expect.stringContaining(message) });
    expect(q.update).not.toHaveBeenCalled();
    expect(q.upsert).not.toHaveBeenCalled();
  });
  it("does not write for the same act, even without a public page", async () => {
    const q = reassignQuery({ data: { ...performance, act_id: "my-act", reservation_enabled: true } });
    mockFrom.mockReturnValue(q);
    expect(await reassignPerformanceActDb(params)).toMatchObject({ ok: true });
    expect(q.update).not.toHaveBeenCalled();
    expect(q.upsert).not.toHaveBeenCalled();
    expect(getPublicReservationSlugDb).not.toHaveBeenCalled();
  });
  function setup(options: { tasks?: boolean; perfZero?: boolean; taskZero?: boolean; memberError?: boolean; enabled?: boolean } = {}) {
    const tasks = options.tasks === false ? [] : [{ id: "t", act_id: "old" }];
    const read = reassignQuery({ data: { ...performance, reservation_enabled: options.enabled ?? false, status: "canceled" } });
    const taskRead = reassignQuery({ data: tasks });
    const members = reassignQuery({ error: options.memberError ? new Error("membership") : null });
    const taskUpdate = reassignQuery({ data: options.taskZero ? [] : tasks });
    const perfUpdate = reassignQuery({ data: options.perfZero ? null : { id: "p" } });
    const restore = reassignQuery({ data: { id: "t" } });
    mockFrom.mockReturnValueOnce(read).mockReturnValueOnce(taskRead).mockReturnValueOnce(members)
      .mockReturnValueOnce(taskUpdate);
    if (!options.taskZero) mockFrom.mockReturnValueOnce(perfUpdate);
    mockFrom.mockReturnValueOnce(restore);
    return { members, taskUpdate, perfUpdate, restore };
  }
  it.each([false, true])("updates tasks and performance regardless of status (reservations %s)", async enabled => {
    const { members, taskUpdate, perfUpdate } = setup({ enabled });
    expect(await reassignPerformanceActDb(params)).toMatchObject({ ok: true, act: { id: "my-act" }, previousActId: "old" });
    expect(members.upsert).toHaveBeenCalledWith({ act_id: "my-act", profile_id: "u", status: "active", is_admin: false }, { onConflict: "act_id,profile_id", ignoreDuplicates: true });
    expect(taskUpdate.update).toHaveBeenCalledWith({ act_id: "my-act" });
    expect(taskUpdate.eq).toHaveBeenCalledWith("performance_id", "p");
    expect(perfUpdate.update).toHaveBeenCalledWith({ act_id: "my-act" });
    expect(perfUpdate.eq).toHaveBeenCalledWith("profile_id", "u");
    expect(perfUpdate.eq).toHaveBeenCalledWith("act_id", "old");
    expect(perfUpdate.is).toHaveBeenCalledWith("event_id", null);
    expect(mockFrom.mock.calls.map(call => call[0])).toEqual(["musician_performances", "performance_prep_tasks", "act_members", "performance_prep_tasks", "musician_performances"]);
    if (enabled) expect(getPublicReservationSlugDb).toHaveBeenCalledWith("my-act");
  });
  it("allows a performance with no prep tasks", async () => {
    setup({ tasks: false });
    expect(await reassignPerformanceActDb(params)).toMatchObject({ ok: true });
  });
  it.each([{ perfZero: true }, { taskZero: true }])("rejects zero updates and restores prep tasks %s", async options => {
    const { restore } = setup(options);
    await expect(reassignPerformanceActDb(params)).rejects.toThrow("更新できません");
    expect(restore.update).toHaveBeenCalledWith({ act_id: "old" });
    expect(restore.eq).toHaveBeenCalledWith("id", "t");
  });
  it("still reassigns when adding the membership row is refused (RLS allows admins only)", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const { taskUpdate } = setup({ memberError: true });
    await expect(reassignPerformanceActDb(params)).resolves.toMatchObject({ ok: true });
    expect(taskUpdate.update).toHaveBeenCalledWith({ act_id: "my-act" });
    warn.mockRestore();
  });
});

import { acceptOfferDb } from "@/lib/db/performances";
describe("acceptOfferDb", () => {
  const params = { performanceId: "p1", eventId: "e1", actId: "a1" };
  function setupWrites() {
    const booking = Object.assign(writeQuery({ error: null }), { maybeSingle: jest.fn().mockResolvedValue({ data: { id: "b1", status: "pending" }, error: null }) });
    const bookingUpdate = writeQuery({ error: null });
    const eventActs = writeQuery({ error: null });
    const perfUpdate = writeQuery({ error: null });
    mockFrom.mockReturnValueOnce(booking).mockReturnValueOnce(bookingUpdate).mockReturnValueOnce(eventActs).mockReturnValueOnce(perfUpdate);
  }
  beforeEach(() => { mockFrom.mockReset(); mockRpc.mockReset(); });
  it("leaves the matched check to the DB function instead of updating events directly", async () => {
    setupWrites();
    mockRpc.mockResolvedValue({ data: true, error: null });
    await acceptOfferDb(params);
    expect(mockRpc).toHaveBeenCalledWith("mark_event_matched_if_full", { p_event_id: "e1" });
    expect(mockFrom).not.toHaveBeenCalledWith("events");
  });
  it("throws when the DB function refuses", async () => {
    setupWrites();
    mockRpc.mockResolvedValue({ data: null, error: { message: "forbidden" } });
    await expect(acceptOfferDb(params)).rejects.toThrow("forbidden");
  });
});
