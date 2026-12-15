"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session.server";
import { addPrepTaskDb, addPrepTemplateDb, deletePrepTaskDb, deletePrepTemplateDb, getPrepTemplatesDb, reorderPrepTemplatesDb, updatePrepTemplateDb } from "@/lib/db/prepTasks";
import { updatePrepTaskDoneDb } from "@/lib/db/performances";
import { PREP_DEFS } from "@/lib/utils/performance";
import type { TemplateInput } from "@/lib/utils/prepTasks";

function refresh(performanceId?: string) {
  revalidatePath("/musician");
  revalidatePath("/musician/performances");
  revalidatePath("/musician/performances/[performanceId]", "page");
  if (performanceId) revalidatePath(`/musician/performances/${performanceId}`);
  revalidatePath("/musician/checklist");
}
export async function addPrepTemplateAction(input: TemplateInput, addToUpcoming: boolean, id: string) {
  await addPrepTemplateDb(input, addToUpcoming, id);
  refresh();
  return getPrepTemplatesDb();
}
export async function updatePrepTemplateAction(id: string, input: TemplateInput) {
  await updatePrepTemplateDb(id, input); refresh(); return getPrepTemplatesDb();
}
export async function deletePrepTemplateAction(id: string) {
  await deletePrepTemplateDb(id); refresh(); return getPrepTemplatesDb();
}
export async function reorderPrepTemplatesAction(firstId: string, secondId: string) {
  await reorderPrepTemplatesDb(firstId, secondId); refresh(); return getPrepTemplatesDb();
}
export async function importDefaultPrepTemplatesAction(ids: string[]) {
  if (ids.length !== PREP_DEFS.length || new Set(ids).size !== ids.length) throw new Error("ひな型IDが不正です");
  const existing = await getPrepTemplatesDb();
  if (existing.some(t => !ids.includes(t.id))) return existing;
  for (const [i, def] of PREP_DEFS.entries()) await addPrepTemplateDb({ label: def.label, offset_days: def.offsetDays, act_id: null }, false, ids[i]);
  refresh(); return getPrepTemplatesDb();
}
export async function addPrepTaskAction(performanceId: string, label: string, dueDate: string) {
  const task = await addPrepTaskDb(performanceId, label, dueDate); refresh(performanceId); return task;
}
export async function deletePrepTaskAction(id: string) {
  const performanceId = await deletePrepTaskDb(id); refresh(performanceId);
}
export async function updatePrepTaskDoneAction(params: { taskId: string; nextDone: boolean }) {
  const user = await getCurrentUser();
  if (!user) throw new Error("ログインしてください");
  const task = await updatePrepTaskDoneDb({ ...params, userId: user.id });
  refresh(task.performance_id); return task;
}
