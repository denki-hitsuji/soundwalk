import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session.server";
import { todayJst } from "@/lib/utils/reservations";
import { buildTasksFromTemplates, daysBetweenYmd, validateTaskLabel, validateTemplateInput, type PrepTemplate, type TemplateInput } from "@/lib/utils/prepTasks";
import type { PrepMap, PrepTaskRow } from "@/lib/utils/performance";

async function userIdDb() {
  const user = await getCurrentUser();
  if (!user) throw new Error("ログインしてください");
  return user.id;
}
export async function getPrepTemplatesDb(): Promise<PrepTemplate[]> {
  const id = await userIdDb();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("prep_task_templates").select("*").eq("profile_id", id).order("sort_order").order("created_at").order("id");
  if (error) throw error;
  return data ?? [];
}
export async function ensurePrepTasksDb(performances: { id: string }[]): Promise<void> {
  if (!performances.length) return;
  const id = await userIdDb();
  const db = await createSupabaseServerClient();
  // 呼び出し元の部分的な公演データに依存せず、所有者と生成状態をDBで確認する。
  const { data, error } = await db.from("musician_performances").select("id,event_date,act_id")
    .in("id", performances.map(p => p.id)).eq("profile_id", id).is("prep_generated_at", null).gte("event_date", todayJst());
  if (error) throw error;
  if (!data?.length) return;
  const templates = await getPrepTemplatesDb();
  for (const performance of data) {
    const rows = buildTasksFromTemplates(performance, templates);
    if (rows.length) {
      const { error: insertError } = await db.from("performance_prep_tasks").upsert(rows, { onConflict: "performance_id,task_key", ignoreDuplicates: true });
      if (insertError) throw insertError;
    }
    // INSERT失敗時はここに到達せず、次の閲覧で重複なしに再試行できる。
    const { data: updated, error: updateError } = await db.from("musician_performances").update({ prep_generated_at: new Date().toISOString() }).eq("id", performance.id).eq("profile_id", id).select("id").single();
    if (updateError) throw updateError;
    if (!updated) throw new Error("公演を更新する権限がありません");
  }
}
export async function getPrepTasksMapDb(ids: string[]): Promise<PrepMap> {
  if (!ids.length) return {};
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("performance_prep_tasks").select("*").in("performance_id", ids);
  if (error) throw error;
  const map: PrepMap = {};
  for (const task of (data ?? []) as PrepTaskRow[]) {
    map[task.performance_id] ??= {};
    map[task.performance_id][task.task_key] = task;
  }
  return map;
}
export async function addTemplateToUpcomingDb(template: PrepTemplate): Promise<void> {
  const id = await userIdDb();
  if (template.profile_id !== id) throw new Error("権限がありません");
  const db = await createSupabaseServerClient();
  let query = db.from("musician_performances").select("id,event_date,act_id").eq("profile_id", id)
    .gte("event_date", todayJst()).not("prep_generated_at", "is", null);
  if (template.act_id) query = query.eq("act_id", template.act_id);
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []).flatMap(p => buildTasksFromTemplates(p, [template], false));
  if (!rows.length) return;
  const { error: insertError } = await db.from("performance_prep_tasks").upsert(rows, { onConflict: "performance_id,task_key", ignoreDuplicates: true });
  if (insertError) throw insertError;
}
export async function addPrepTemplateDb(input: TemplateInput, addToUpcoming = false, templateId = crypto.randomUUID()): Promise<PrepTemplate> {
  const values = validateTemplateInput(input);
  const id = await userIdDb();
  const db = await createSupabaseServerClient();
  const existing = await getPrepTemplatesDb();
  // 同じフォームの再試行では同じIDを使用し、後続の追加失敗でひな型を重複させない。
  const { error } = await db.from("prep_task_templates").upsert({ ...values, id: templateId, profile_id: id, sort_order: Math.max(-1, ...existing.map(t => t.sort_order)) + 1 }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
  const { data, error: readError } = await db.from("prep_task_templates").select("*").eq("id", templateId).eq("profile_id", id).single();
  if (readError) throw readError;
  if (!data) throw new Error("ひな型を追加する権限がありません");
  if (addToUpcoming) await addTemplateToUpcomingDb(data);
  return data;
}
export async function updatePrepTemplateDb(id: string, input: TemplateInput): Promise<void> {
  const values = validateTemplateInput(input);
  const profileId = await userIdDb();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("prep_task_templates").update(values).eq("id", id).eq("profile_id", profileId).select("id").single();
  if (error?.code === "PGRST116" || (!error && !data)) throw new Error("ひな型を更新する権限がありません");
  if (error) throw error;
}
export async function deletePrepTemplateDb(id: string): Promise<void> {
  const profileId = await userIdDb();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("prep_task_templates").delete().eq("id", id).eq("profile_id", profileId).select("id").single();
  if (error?.code === "PGRST116" || (!error && !data)) throw new Error("ひな型を削除する権限がありません");
  if (error) throw error;
}
export async function reorderPrepTemplatesDb(firstId: string, secondId: string): Promise<void> {
  await userIdDb();
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("swap_prep_task_templates", { first_id: firstId, second_id: secondId });
  if (error) throw error;
}
export async function addPrepTaskDb(performanceId: string, label: string, dueDate: string): Promise<PrepTaskRow> {
  const normalized = validateTaskLabel(label);
  await userIdDb();
  const db = await createSupabaseServerClient();
  const { data: p, error: pError } = await db.from("musician_performances").select("event_date,act_id").eq("id", performanceId).single();
  if (pError) throw pError;
  if (!p) throw new Error("公演を参照する権限がありません");
  const offset = daysBetweenYmd(p.event_date, dueDate);
  const { data, error } = await db.from("performance_prep_tasks").insert({ performance_id: performanceId, act_id: p.act_id, task_key: `custom:${crypto.randomUUID()}`, label: normalized, due_date: dueDate, offset_days: offset }).select("*").single();
  if (error) throw error;
  if (!data) throw new Error("項目を追加する権限がありません");
  return data;
}
export async function deletePrepTaskDb(id: string): Promise<string> {
  await userIdDb();
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("performance_prep_tasks").delete().eq("id", id).select("performance_id").single();
  if (error?.code === "PGRST116" || (!error && !data)) throw new Error("項目を削除する権限がありません");
  if (error) throw error;
  return data.performance_id;
}
