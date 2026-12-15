"use server"
import { updatePrepTaskDoneAction } from "./prepTasksAction";
import { parsePerformanceForm, type PerformanceFormInput } from "@/lib/utils/performanceForm";
import { getCurrentUser } from "@/lib/auth/session.server";
import { revalidatePath } from "next/cache";
import { reassignPerformanceActDb, createPerformanceWithDetailsDb, acceptOfferDb, deletePerformanceAttachmentDb, deletePerformanceMemoDb, deletePerformanceMessageDb, deletePersonalPerformanceDb, ensureAndFetchPrepMapDb, postPerformanceMessageDb, savePerformanceDetailsFullDb, updatePerformanceMemoDb, updatePerformanceMessageDb, uploadPerformanceFlyerDb, upsertPerformanceDb, upsertPerformanceDetailsDb, withdrawFromEventDb } from "../db/performances";
import { redirect } from "next/navigation";

export async function updatePrepTaskDone(params: { taskId: string; nextDone: boolean; userId: string | null; }) {
    return await updatePrepTaskDoneAction(params);
}

export async function ensureAppFetchPrepMap(params: {
  performances: Array<{ id: string; event_date: string; act_id: string | null }>;
}) {
    return await ensureAndFetchPrepMapDb(params);
}
export async function upsertPerformance(params: {
    id: string | null;
    profile_id: string;
    event_date: string;
    venue_name: string | null;
    memo: string | null;
    act_id: string | null;
}): Promise<string> { 
    return await upsertPerformanceDb(params);
}

export async function updatePerformanceMemo(params: {
    performanceId: string;
    newMemo: string | null;
}): Promise<void> {
      return await updatePerformanceMemoDb(params);
}

export async function deletePerformanceMemo(performanceId: string): Promise<void> {
      return await deletePerformanceMemoDb(performanceId);
}

export async function upsertPerformanceDetails(params: {
    performanceId: string;
    notes: string | null;
}): Promise<void> { 
  return await upsertPerformanceDetailsDb(params);
}

const BUCKET = "performance-attachments";

export async function savePerformanceDetailsFullAction(params: {
    title?: string | null;
    performanceId: string;
    load_in_time: string | null;
    set_start_time: string | null;
    set_end_time: string | null;
    set_minutes: number | null;
    customer_charge_yen: number | null;
    one_drink_required: boolean | null;
    notes: string | null;
    open_time: string | null;
    start_time: string | null;
}) {
    const values = parsePerformanceForm(params);
    return await savePerformanceDetailsFullDb({ ...params, ...values, title: params.title === undefined ? undefined : values.title });
}

export async function postPerformanceMessageAction(params: {
  performanceId: string;
  body: string;
  source: string | null;
}) {
    return await postPerformanceMessageDb(params);
}

export async function deletePerformanceMessageAction(params: {
  messageId: string;
}) {
    return await deletePerformanceMessageDb(params);
}

export async function updatePerformanceMessageAction(params: {
  messageId: string;
  body: string;
  source: string | null;
}) {
    return await updatePerformanceMessageDb(params);
}

export async function uploadPerformanceFlyerAction(formData: FormData) {
    return await uploadPerformanceFlyerDb(formData);
}

export async function deletePerformanceAttachmentAction(params: {
  performanceId: string;
  attachmentId: string;
}) {
    return await deletePerformanceAttachmentDb(params);
}

export async function acceptOfferAction(params: {
  performanceId: string;
  eventId: string;
  actId: string;
}) {
    return await acceptOfferDb(params);
}

export async function withdrawFromEventAction(params: {
  performanceId: string;
  eventId: string;
}) {
    return await withdrawFromEventDb(params);
}

export async function deletePersonalPerformanceAction(params: { performanceId: string }) {
    await deletePersonalPerformanceDb(params);
    revalidatePath("/musician/performances");

    // 遷移をサーバー側で確定
    redirect("/musician/performances")
}

export async function createPerformanceWithDetailsAction(params: PerformanceFormInput & {
  profile_id: string; act_id: string; event_date: string;
  venue_name: string | null; memo: string | null;
}): Promise<string> {
  const values = parsePerformanceForm(params);
  const user = await getCurrentUser();
  if (!user || user.id !== params.profile_id) throw new Error("ログイン情報を取得できませんでした。");
  if (!params.act_id || !params.event_date) throw new Error("日付と出演名義を入力してください。");
  const id = await createPerformanceWithDetailsDb({ ...params, ...values, profile_id: user.id });
  revalidatePath("/musician/performances");
  revalidatePath("/musician/calendar");
  return id;
}

export async function reassignPerformanceActAction(params: { performanceId: string; actId: string }) {
  try {
    const result = await reassignPerformanceActDb(params);
    if (!result.ok) return result;
    revalidatePath(`/musician/performances/${params.performanceId}`);
    revalidatePath("/musician/performances");
    for (const id of new Set([result.previousActId, result.act.id])) {
      if (id) revalidatePath(`/musician/acts/${id}`);
    }
    return { ok: true as const, act: result.act };
  } catch (error) {
    console.error("出演名義の変更に失敗", error);
    return { ok: false as const, error: "出演名義の変更に失敗しました。再読み込みしてお試しください。" };
  }
}
