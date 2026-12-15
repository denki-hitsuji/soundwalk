const mockFrom = jest.fn(); const mockRpc = jest.fn();
jest.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: mockFrom, rpc: mockRpc }) }));
jest.mock("@/lib/auth/session.server", () => ({ getCurrentUser: async () => ({ id: "u" }) }));
jest.mock("@/lib/utils/reservations", () => ({ todayJst: () => "2026-12-15" }));
import { addPrepTaskDb, addPrepTemplateDb, addTemplateToUpcomingDb, deletePrepTaskDb, deletePrepTemplateDb, ensurePrepTasksDb, getPrepTasksMapDb, reorderPrepTemplatesDb, updatePrepTemplateDb } from "@/lib/db/prepTasks";
import { updatePrepTaskDoneDb } from "@/lib/db/performances";
import type { PrepTemplate } from "@/lib/utils/prepTasks";
function query(result: object) {
  const q = { select: jest.fn(), eq: jest.fn(), in: jest.fn(), is: jest.fn(), not: jest.fn(), gte: jest.fn(), order: jest.fn(), single: jest.fn(), upsert: jest.fn(), update: jest.fn(), delete: jest.fn(), insert: jest.fn(),
    then: (resolve: (r: object) => unknown) => Promise.resolve(result).then(resolve) };
  for (const key of ["select", "eq", "in", "is", "not", "gte", "order", "single", "upsert", "update", "delete", "insert"] as const) q[key].mockReturnValue(q);
  return q;
}
const p = { id: "p", event_date: "2026-12-20", act_id: "a" };
const t = { id: "t", profile_id: "u", label: "告知", offset_days: -7, act_id: "a", sort_order: 0, created_at: "" } satisfies PrepTemplate;
beforeEach(() => jest.clearAllMocks());
it("makes no queries for an empty input", async () => { await ensurePrepTasksDb([]); expect(mockFrom).not.toHaveBeenCalled(); });
it("filters generated, past and other owners in DB and makes zero writes when none qualify", async () => {
  const q = query({ data: [] }); mockFrom.mockReturnValue(q);
  await ensurePrepTasksDb([p]);
  expect(q.in).toHaveBeenCalledWith("id", ["p"]); expect(q.eq).toHaveBeenCalledWith("profile_id", "u");
  expect(q.is).toHaveBeenCalledWith("prep_generated_at", null); expect(q.gte).toHaveBeenCalledWith("event_date", "2026-12-15");
  expect(q.upsert).not.toHaveBeenCalled(); expect(q.update).not.toHaveBeenCalled(); expect(mockFrom).toHaveBeenCalledTimes(1);
});
it("generates default three with labels/offsets then marks generated", async () => {
  const write = query({}); const mark = query({ data: { id: "p" } });
  mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [] })).mockReturnValueOnce(write).mockReturnValueOnce(mark);
  await ensurePrepTasksDb([p]);
  expect(write.upsert).toHaveBeenCalledWith([
    expect.objectContaining({ task_key: "announce_2w", due_date: "2026-12-06", offset_days: -14, label: "告知（2週前）" }),
    expect.objectContaining({ task_key: "announce_1w", due_date: "2026-12-13" }), expect.objectContaining({ task_key: "announce_1d", due_date: "2026-12-19" }),
  ], { onConflict: "performance_id,task_key", ignoreDuplicates: true });
  expect(mark.update).toHaveBeenCalledWith({ prep_generated_at: expect.any(String) });
  expect(write.upsert.mock.invocationCallOrder[0]).toBeLessThan(mark.update.mock.invocationCallOrder[0]);
});
it("selects common and matching templates only", async () => {
  const write = query({}); mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [t, { ...t, id: "common", act_id: null }, { ...t, id: "other", act_id: "b" }] })).mockReturnValueOnce(write).mockReturnValueOnce(query({ data: { id: "p" } }));
  await ensurePrepTasksDb([p]); expect(write.upsert.mock.calls[0][0].map((r: { task_key: string }) => r.task_key)).toEqual(["tpl:t", "tpl:common"]);
});
it("marks an empty matching snapshot without inserting defaults", async () => {
  const mark = query({ data: { id: "p" } }); mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [{ ...t, act_id: "b" }] })).mockReturnValueOnce(mark);
  await ensurePrepTasksDb([p]); expect(mark.upsert).not.toHaveBeenCalled(); expect(mark.update).toHaveBeenCalled();
});
it("does not mark generated after insert failure, retries with ignoreDuplicates", async () => {
  const failed = query({ error: new Error("insert") }); mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [] })).mockReturnValueOnce(failed);
  await expect(ensurePrepTasksDb([p])).rejects.toThrow("insert"); expect(mockFrom).toHaveBeenCalledTimes(3); expect(failed.update).not.toHaveBeenCalled();
});
it.each(["a", null])("upcoming addition scopes owner/date/generated/act %s", async act_id => {
  const read = query({ data: [p] }); const write = query({}); mockFrom.mockReturnValueOnce(read).mockReturnValueOnce(write);
  await addTemplateToUpcomingDb({ ...t, act_id });
  expect(read.eq).toHaveBeenCalledWith("profile_id", "u"); expect(read.gte).toHaveBeenCalledWith("event_date", "2026-12-15"); expect(read.not).toHaveBeenCalledWith("prep_generated_at", "is", null);
  if (act_id) expect(read.eq).toHaveBeenCalledWith("act_id", "a"); else expect(read.eq).not.toHaveBeenCalledWith("act_id", expect.anything());
  expect(write.upsert).toHaveBeenCalledWith([expect.objectContaining({ task_key: "tpl:t", due_date: "2026-12-13" })], expect.objectContaining({ ignoreDuplicates: true }));
});
it("does not insert when no upcoming performances match", async () => { const q = query({ data: [] }); mockFrom.mockReturnValue(q); await addTemplateToUpcomingDb(t); expect(q.upsert).not.toHaveBeenCalled(); });
it("add option off only saves the template, preserving request ID", async () => {
  const write = query({}); mockFrom.mockReturnValueOnce(query({ data: [] })).mockReturnValueOnce(write).mockReturnValueOnce(query({ data: t }));
  await addPrepTemplateDb(t, false, "t"); expect(write.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: "t", profile_id: "u", sort_order: 0 }), expect.objectContaining({ ignoreDuplicates: true })); expect(mockFrom).not.toHaveBeenCalledWith("musician_performances");
});
it("add option on invokes scoped backfill after saving", async () => {
  const read = query({ data: [] }); mockFrom.mockReturnValueOnce(query({ data: [] })).mockReturnValueOnce(query({})).mockReturnValueOnce(query({ data: t })).mockReturnValueOnce(read);
  await addPrepTemplateDb(t, true, "t"); expect(read.not).toHaveBeenCalledWith("prep_generated_at", "is", null);
});
it.each([() => updatePrepTemplateDb("t", t), () => deletePrepTemplateDb("t"), () => deletePrepTaskDb("task"), () => updatePrepTaskDoneDb({ taskId: "task", nextDone: true, userId: "u" })])("rejects a zero-row mutation", async action => { mockFrom.mockReturnValue(query({ data: null })); await expect(action()).rejects.toThrow("権限"); });
it("propagates RLS errors and reorder RPC errors", async () => { mockRpc.mockResolvedValue({ error: new Error("denied") }); await expect(reorderPrepTemplatesDb("a", "b")).rejects.toThrow("denied"); expect(mockRpc).toHaveBeenCalledWith("swap_prep_task_templates", { first_id: "a", second_id: "b" }); });
it("manual tasks keep calendar offset and use custom keys", async () => {
  const write = query({ data: { id: "task" } }); mockFrom.mockReturnValueOnce(query({ data: p })).mockReturnValueOnce(write);
  await addPrepTaskDb("p", " フライヤー ", "2026-12-15"); expect(write.insert).toHaveBeenCalledWith(expect.objectContaining({ label: "フライヤー", task_key: expect.stringMatching(/^custom:/), offset_days: -5 }));
});
it("fetches dynamic keys without fixed definitions", async () => { mockFrom.mockReturnValue(query({ data: [{ id: "x", performance_id: "p", task_key: "custom:x" }] })); expect(await getPrepTasksMapDb(["p"])).toEqual({ p: { "custom:x": expect.objectContaining({ id: "x" }) } }); });
it("retries after marking fails, keeping the same conflict keys", async () => {
  const firstInsert = query({}); const secondInsert = query({});
  mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [t] })).mockReturnValueOnce(firstInsert).mockReturnValueOnce(query({ error: new Error("mark") }));
  await expect(ensurePrepTasksDb([p])).rejects.toThrow("mark");
  mockFrom.mockReturnValueOnce(query({ data: [p] })).mockReturnValueOnce(query({ data: [t] })).mockReturnValueOnce(secondInsert).mockReturnValueOnce(query({ data: { id: "p" } }));
  await ensurePrepTasksDb([p]); expect(secondInsert.upsert.mock.calls[0]).toEqual(firstInsert.upsert.mock.calls[0]);
});
it.each([() => updatePrepTemplateDb("t", t), () => deletePrepTemplateDb("t"), () => deletePrepTaskDb("task"), () => updatePrepTaskDoneDb({ taskId: "task", nextDone: false, userId: "u" })])("reports PostgREST's no-row response as a permission error", async action => {
  mockFrom.mockReturnValue(query({ data: null, error: { code: "PGRST116", message: "Cannot coerce to single JSON object" } })); await expect(action()).rejects.toThrow("権限");
});
