import { PREP_DEFS, type PrepTaskRow } from "./performance";

export type PrepTemplate = {
  id: string; profile_id: string; act_id: string | null; label: string;
  offset_days: number; sort_order: number; created_at: string;
};
export type TemplateInput = Pick<PrepTemplate, "label" | "offset_days" | "act_id">;

function ymdTime(ymd: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) throw new Error("日付を正しく入力してください");
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  date.setUTCHours(0, 0, 0, 0);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) throw new Error("日付を正しく入力してください");
  return date.getTime();
}
export function addDaysYmd(ymd: string, days: number): string {
  if (!Number.isInteger(days)) throw new Error("日数は整数で入力してください");
  const d = new Date(ymdTime(ymd) + days * 86400000);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
export const dueDateFor = addDaysYmd;
export function daysBetweenYmd(from: string, to: string) { return (ymdTime(to) - ymdTime(from)) / 86400000; }
export function offsetLabel(days: number): string {
  if (days === 0) return "当日";
  if (days === -1) return "前日";
  if (days === 1) return "翌日";
  const n = Math.abs(days);
  return `${n % 7 === 0 ? `${n / 7}週間` : `${n}日`}${days < 0 ? "前" : "後"}`;
}
export function taskLabel(task: Pick<PrepTaskRow, "label" | "task_key">) {
  return task.label ?? PREP_DEFS.find(d => d.key === task.task_key)?.label ?? task.task_key;
}
export function dueStatus(dueDate: string, today: string, done: boolean): { text: string; tone: "normal" | "soon" | "overdue" | "done" } {
  if (done) return { text: "完了", tone: "done" };
  const days = daysBetweenYmd(today, dueDate);
  return days < 0 ? { text: "期限超過", tone: "overdue" } : { text: days === 0 ? "今日" : `あと${days}日`, tone: days <= 3 ? "soon" : "normal" };
}
export function sortTasks<T extends Pick<PrepTaskRow, "is_done" | "due_date">>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => Number(a.is_done) - Number(b.is_done) || a.due_date.localeCompare(b.due_date));
}
export function selectTemplatesFor<T extends { act_id: string | null }>(templates: T[], actId: string | null): T[] {
  return templates.filter(t => t.act_id === null || t.act_id === actId);
}
export function validateTemplateInput(input: TemplateInput): TemplateInput {
  const label = validateTaskLabel(input.label);
  if (!Number.isInteger(input.offset_days) || input.offset_days < -365 || input.offset_days > 30) throw new Error("タイミングは365日前〜30日後の整数で入力してください");
  return { label, offset_days: input.offset_days, act_id: input.act_id || null };
}
export function validateTaskLabel(raw: string): string {
  const label = typeof raw === "string" ? raw.trim() : "";
  if (!label || [...label].length > 60) throw new Error("ラベルは1〜60文字で入力してください");
  return label;
}
export function buildTasksFromTemplates(performance: { id: string; event_date: string; act_id: string | null }, templates: PrepTemplate[], useDefaults = templates.length === 0) {
  const defs = useDefaults
    ? PREP_DEFS.map(d => ({ key: d.key as string, label: d.label as string, offset: d.offsetDays as number, template_id: null as string | null }))
    : selectTemplatesFor(templates, performance.act_id).map(t => ({ key: `tpl:${t.id}`, label: t.label, offset: t.offset_days, template_id: t.id }));
  return defs.map(d => ({ performance_id: performance.id, act_id: performance.act_id, task_key: d.key, label: d.label, offset_days: d.offset, template_id: d.template_id, due_date: dueDateFor(performance.event_date, d.offset) }));
}
