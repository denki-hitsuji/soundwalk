import { addDaysYmd, buildTasksFromTemplates, daysBetweenYmd, dueDateFor, dueStatus, offsetLabel, selectTemplatesFor, sortTasks, taskLabel, validateTemplateInput, type PrepTemplate } from "@/lib/utils/prepTasks";

it.each([
  ["2026-01-31", 1, "2026-02-01"], ["2026-01-01", -1, "2025-12-31"],
  ["2024-03-01", -1, "2024-02-29"], ["2025-03-01", -1, "2025-02-28"],
  ["2026-12-31", 1, "2027-01-01"], ["2026-03-08", 1, "2026-03-09"],
])("calendar arithmetic %s + %s", (ymd, n, expected) => {
  expect(addDaysYmd(ymd, n)).toBe(expected); expect(dueDateFor(ymd, n)).toBe(expected);
  expect(daysBetweenYmd(ymd, expected)).toBe(n);
});
it.each(["2026-02-29", "2026-13-01", "2026-1-01", "invalid"])("rejects invalid date %s", date => expect(() => addDaysYmd(date, 0)).toThrow());
it.each([[-14, "2週間前"], [-7, "1週間前"], [-3, "3日前"], [-1, "前日"], [0, "当日"], [1, "翌日"], [3, "3日後"], [7, "1週間後"]])("offset %s", (n, label) => expect(offsetLabel(n)).toBe(label));
it.each([["2026-12-14", false, "期限超過", "overdue"], ["2026-12-15", false, "今日", "soon"], ["2026-12-18", false, "あと3日", "soon"], ["2026-12-19", false, "あと4日", "normal"], ["2026-12-14", true, "完了", "done"]])("status %s %s", (due, done, text, tone) => expect(dueStatus(due, "2026-12-15", done)).toEqual({ text, tone }));
it("uses new labels, legacy labels, then keys", () => {
  expect(taskLabel({ label: "独自", task_key: "announce_2w" })).toBe("独自");
  expect(taskLabel({ label: null, task_key: "announce_2w" })).toBe("告知（2週前）");
  expect(taskLabel({ task_key: "unknown" })).toBe("unknown");
});
it("sorts without mutation, unfinished first then chronological", () => {
  const rows = [{ due_date: "2026-01-01", is_done: true }, { due_date: "2026-02-01", is_done: false }, { due_date: "2026-01-01", is_done: false }];
  expect(sortTasks(rows)).toEqual([rows[2], rows[1], rows[0]]); expect(rows[0].is_done).toBe(true);
});
const templates = [{ id: "all", act_id: null, label: "共通", offset_days: -14 }, { id: "a", act_id: "a", label: "名義", offset_days: 1 }] as PrepTemplate[];
it("selects common plus exact act and never defaults merely because none match", () => {
  expect(selectTemplatesFor(templates, "a")).toHaveLength(2);
  expect(selectTemplatesFor(templates, null)).toEqual([templates[0]]);
  const p = { id: "p", act_id: "b", event_date: "2026-01-01" };
  expect(buildTasksFromTemplates(p, templates)).toEqual([expect.objectContaining({ task_key: "tpl:all", due_date: "2025-12-18", label: "共通", offset_days: -14, template_id: "all" })]);
  expect(buildTasksFromTemplates(p, [templates[1]])).toEqual([]);
  expect(buildTasksFromTemplates(p, [])).toHaveLength(3);
});
it.each([[-366, "a"], [31, "a"], [1.5, "a"], [NaN, "a"], [0, " "], [0, "あ".repeat(61)]])("rejects %s / %s", (offset_days, label) => expect(() => validateTemplateInput({ label, offset_days, act_id: null })).toThrow());
it.each([-365, 0, 30])("allows boundary %s and trims", offset_days => expect(validateTemplateInput({ label: " 告知 ", offset_days, act_id: null }).label).toBe("告知"));
