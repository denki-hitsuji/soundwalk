"use server"
import "server-only";
import { getPublicReservationSlugDb } from "./reservations";
import { ensurePrepTasksDb, getPrepTasksMapDb } from "./prepTasks";
import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session.server";
import type {
  PerformanceWithActs,
  FlyerMap,
  DetailsMap,
  PrepMap,
  DetailsRow,
  PrepTaskRow,
  FlyerRow,
  PerformanceRow,
} from "@/lib/utils/performance";
import { toPerformanceWithActsArrayPlain, toPerformanceWithActsPlain } from "@/lib/utils/performance";
import { toYmdLocal } from "@/lib/utils/date";
import { getMyActsDb } from "@/lib/db/acts";
import { ActRow } from "@/lib/utils/acts"
import { toStringOrNull, toBoolean, toString, toPlainError } from "../utils/convert";
export type {
  PerformanceRow,
  PerformanceWithActs,
  FlyerMap,
  DetailsMap,
  PrepMap,
  DetailsRow,
  PrepTaskRow,
  FlyerRow,
} from "@/lib/utils/performance"; 



export async function getMyUpcomingPerformancesDb(todayStr?: string) {
  const supabase = await createSupabaseServerClient();
  const t = todayStr ?? toYmdLocal();
  const myActs = await getMyActsDb().then((acts) => acts.map((a) => a.id));
  const { data, error } = await supabase
    .from("musician_performances")
    .select(
      `
      id,
      event_date,
      venue_name,
      memo,
      act_id,
      status,
      status_reason,
      status_changed_at,
      acts:acts ( id, name, act_type )
    `
    )
    .in("act_id", myActs)
    .gte("event_date", t)
    .neq("status", "canceled")
    .order("event_date", { ascending: true })

  if (error) throw error;
  return toPerformanceWithActsArrayPlain(data);
}

export async function getPerformancesInRangeDb(params: {
  startDate: string;  // YYYY-MM-DD
  endDate: string;    // YYYY-MM-DD
  includeCanceled?: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const myActs = await getMyActsDb().then((acts) => acts.map((a) => a.id));

  if (myActs.length === 0) return [];

  let query = supabase
    .from("musician_performances")
    .select(
      `
      id,
      event_date,
      event_id,
      title,
      venue_name,
      memo,
      act_id,
      status,
      status_reason,
      status_changed_at,
      start_time,
      open_time,
      acts:acts ( id, name, act_type ),
      events:events ( title )
    `
    )
    .in("act_id", myActs)
    .gte("event_date", params.startDate)
    .lte("event_date", params.endDate);
  if (!params.includeCanceled) query = query.neq("status", "canceled");
  const { data, error } = await query.order("event_date", { ascending: true });

  if (error) throw error;
  return toPerformanceWithActsArrayPlain(data);
}

export async function getFlyerMapForPerformancesDb(performanceIds: string[]) {
  const supabase = await createSupabaseServerClient();
  if (performanceIds.length === 0) return {} as FlyerMap;

  const { data, error } = await supabase
    .from("performance_attachments")
    .select("performance_id, file_url, created_at")
    .eq("file_type", "flyer")
    .in("performance_id", performanceIds)
    .order("created_at", { ascending: false });

  if (error) throw error;

  const map: FlyerMap = {};
  for (const a of (data ?? []) as unknown as FlyerRow[]) {
    if (!map[a.performance_id]) {
      map[a.performance_id] = { file_url: a.file_url, created_at: a.created_at };
    }
  }
  return map;
}

export async function getDetailsMapForPerformancesDb(performanceIds: string[]) : Promise<DetailsMap> {
  const supabase = await createSupabaseServerClient();
  if (performanceIds.length === 0) return {} as DetailsMap;

  const { data, error } = await supabase
    .from("performance_details")
    .select(
      "performance_id, load_in_time, set_start_time, set_end_time, set_minutes, customer_charge_yen, one_drink_required"
    )
    .in("performance_id", performanceIds);

  if (error) throw error;

  const dmap: DetailsMap = {};
  for (const d of (data ?? []) as unknown as DetailsRow[]) {
    dmap[d.performance_id] = d;
  }
  return dmap;
}

export async function ensureAndFetchPrepMapDb(params: {
  performances: Array<{ id: string; event_date: string; act_id: string | null }>;
}): Promise<PrepMap> {
  await ensurePrepTasksDb(params.performances);
  return getPrepTasksMapDb(params.performances.map(p => p.id));
}

export async function upsertPerformanceDb(params: {
  id: string | null;
  profile_id: string;
  event_date: string;
  venue_name: string | null;
  memo: string | null;
  act_id: string | null;
}): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { id, profile_id, event_date, venue_name, memo, act_id } = params;

  const payload = {
    event_date,
    venue_name: venue_name?.trim() ? venue_name.trim() : null,
    memo: memo?.trim() ? memo.trim() : null,
    act_id,
    profile_id ,
  };

  let perfId = id;
  if (perfId) {
    const { error } = await supabase
      .from("musician_performances")
      .update(payload)
      .eq("id", perfId);

    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from("musician_performances")
      .insert(payload)
      .select("id");

    if (error) throw error;
    perfId = data?.[0]?.id;
  }

  // act_id がある場合、act_members に自動追加（未登録時のみ）
  if (act_id && profile_id) {
    await supabase
      .from("act_members")
      .upsert(
        { act_id, profile_id, status: "active", is_admin: false },
        { onConflict: "act_id,profile_id", ignoreDuplicates: true }
      );
  }

  return perfId ?? "";
}

export async function createPerformanceWithDetailsDb(params: {
  profile_id: string;
  act_id: string;
  event_date: string;
  venue_name: string | null;
  memo: string | null;
  title: string | null;
  open_time: string | null;
  start_time: string | null;
  load_in_time: string | null;
  set_start_time: string | null;
  set_minutes: number | null;
  customer_charge_yen: number | null;
  one_drink_required: boolean | null;
}): Promise<string> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("musician_performances").insert({
    profile_id: params.profile_id, act_id: params.act_id, event_date: params.event_date,
    venue_name: params.venue_name?.trim() || null, memo: params.memo?.trim() || null,
    title: params.title, open_time: params.open_time, start_time: params.start_time,
  }).select("id");
  if (error) throw error;
  const id = data?.[0]?.id;
  if (!id) throw new Error("登録した公演のIDを取得できませんでした");
  const details = {
    load_in_time: params.load_in_time, set_start_time: params.set_start_time,
    set_minutes: params.set_minutes, customer_charge_yen: params.customer_charge_yen,
    one_drink_required: params.one_drink_required,
  };
  try {
    if (Object.values(details).some(value => value !== null)) {
      const { error: detailsError } = await supabase.from("performance_details")
        .upsert({ performance_id: id, ...details }, { onConflict: "performance_id" });
      if (detailsError) throw detailsError;
    }
  } catch (detailsError) {
    // 詳細の保存失敗後の再試行で、半端な公演が重複しないように戻す。
    const { error: cleanupError } = await supabase.from("musician_performances").delete().eq("id", id);
    if (cleanupError) throw new Error(`詳細の保存と公演の取り消しに失敗しました（公演ID: ${id}）。一覧を確認してください。`, { cause: detailsError });
    throw detailsError;
  }
  await supabase.from("act_members").upsert(
    { act_id: params.act_id, profile_id: params.profile_id, status: "active", is_admin: false },
    { onConflict: "act_id,profile_id", ignoreDuplicates: true }
  );
  return id;
}

export async function updatePerformanceMemoDb(params: {
  performanceId: string;
  newMemo: string | null;
}): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { performanceId, newMemo } = params;

  const patch = {
    memo: newMemo?.trim() ? newMemo.trim() : null,
  };

  const { error } = await supabase
    .from("musician_performances")
    .update(patch)
    .eq("id", performanceId);

  if (error) throw error;
} 
  
export async function updatePrepTaskDoneDb(params: {
  taskId: string;
  nextDone: boolean;
  userId: string | null;
}): Promise<PrepTaskRow> {
  const { taskId, nextDone, userId } = params;
  const supabase = await createSupabaseServerClient();
  const payload = nextDone
    ? { is_done: true, done_at: new Date().toISOString(), done_by_profile_id: userId }
    : { is_done: false, done_at: null, done_by_profile_id: null };

  const { data, error } = await supabase
    .from("performance_prep_tasks")
    .update(payload)
    .eq("id", taskId)
    .select("*")
    .single();

  if (error?.code === "PGRST116" || (!error && !data)) throw new Error("項目を更新する権限がありません");
  if (error) throw error;
  return data as PrepTaskRow;
}

export async function deletePerformanceMemoDb(performanceId: string): Promise<void> { 
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("musician_performances")
    .update({ memo: null })
    .eq("id", performanceId);

  if (error) throw error;
}   

export async function upsertPerformanceDetailsDb(params: {
  performanceId: string;
  notes: string | null;
}): Promise<void> {
  const { performanceId, notes } = params;
  const supabase = await createSupabaseServerClient();
  const payload = {
    performance_id: performanceId,
    notes: notes?.trim() ? notes.trim() : null,
  };

  const { error } = await supabase
    .from("performance_details")
    .upsert(payload, { onConflict: "performance_id" });

  if (error) throw error;
}


const BUCKET = "performance-attachments";

export async function savePerformanceDetailsFullDb(params: {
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
  const supabase = await createSupabaseServerClient();
  const { error :p_error } = await supabase.from("musician_performances").update({
    open_time: params.open_time,
    start_time: params.start_time
  }).eq("id", params.performanceId);
  
  if (p_error) throw new Error(p_error.message);
  // DB側でも条件を付け、企画に紐づく公演の個人タイトルは更新しない。
  if (params.title !== undefined) {
    const { error } = await supabase.from("musician_performances")
      .update({ title: params.title }).eq("id", params.performanceId).is("event_id", null);
    if (error) throw new Error(error.message);
  }
  const { error:d_error } = await supabase.from("performance_details").upsert({
    performance_id: params.performanceId,
    load_in_time: params.load_in_time,
    set_start_time: params.set_start_time,
    set_end_time: params.set_end_time,
    set_minutes: params.set_minutes,
    customer_charge_yen: params.customer_charge_yen,
    one_drink_required: params.one_drink_required,
    notes: params.notes,
  });

  if (d_error) throw new Error(d_error.message);
}

export async function postPerformanceMessageDb(params: {
  performanceId: string;
  body: string;
  source: string | null;
}) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("performance_messages").insert({
    performance_id: params.performanceId,
    body: params.body,
    source: params.source,
  });
  if (error) throw new Error(error.message);
}

export async function deletePerformanceMessageDb(params: {
  messageId: string;
}) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("performance_messages")
    .delete()
    .eq("id", params.messageId);
  if (error) throw new Error(error.message);
}

export async function updatePerformanceMessageDb(params: {
  messageId: string;
  body: string;
  source: string | null;
}) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("performance_messages")
    .update({ body: params.body, source: params.source })
    .eq("id", params.messageId);
  if (error) throw new Error(error.message);
}

export async function uploadPerformanceFlyerDb(formData: FormData) {
  const supabase = await createSupabaseServerClient();

  const performanceId = String(formData.get("performanceId") ?? "");
  const actId = String(formData.get("actId") ?? "");
  const file = formData.get("file");

  if (!performanceId || !actId) throw new Error("Invalid params");
  if (!(file instanceof File)) throw new Error("File missing");

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
  const safeExt = ["png", "jpg", "jpeg", "webp"].includes(ext) ? ext : "bin";
  const path = `${actId}/${performanceId}/${crypto.randomUUID()}.${safeExt}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type });

  if (upErr) throw new Error(upErr.message);

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const fileUrl = pub.publicUrl;

  const { error: insErr } = await supabase.from("performance_attachments").insert({
    performance_id: performanceId,
    file_url: fileUrl,
    file_path: path,
    file_type: "flyer",
    caption: null,
  });

  if (insErr) throw new Error(insErr.message);
}

export async function deletePerformanceAttachmentDb(params: {
  performanceId: string;
  attachmentId: string;
}) {
  const supabase = await createSupabaseServerClient();

  // まずfile_pathを取る
  const { data: row, error: selErr } = await supabase
    .from("performance_attachments")
    .select("id, file_path")
    .eq("id", params.attachmentId)
    .eq("performance_id", params.performanceId)
    .single();

  if (selErr) throw new Error(selErr.message);

  // DB削除
  const { error: delErr } = await supabase
    .from("performance_attachments")
    .delete()
    .eq("id", params.attachmentId)
    .eq("performance_id", params.performanceId);

  if (delErr) throw new Error(delErr.message);

  // storage削除（失敗は致命じゃない）
  if (row?.file_path) {
    const { error: stErr } = await supabase.storage.from(BUCKET).remove([row.file_path]);
    if (stErr) console.warn("storage remove failed", stErr);
  }
}

export async function acceptOfferDb(params: {
  performanceId: string;
  eventId: string;
  actId: string;
}) {
  const supabase = await createSupabaseServerClient();

  // 1) booking を探す
  const { data: bk, error: bkErr } = await supabase
    .from("venue_bookings")
    .select("id, status")
    .eq("event_id", params.eventId)
    .eq("act_id", params.actId)
    .maybeSingle();

  if (bkErr) throw new Error(bkErr.message);
  if (!bk) throw new Error("booking が見つかりませんでした。");

  // 2) booking accepted
  {
    const { error } = await supabase.from("venue_bookings").update({ status: "accepted" }).eq("id", bk.id);
    if (error) throw new Error(error.message);
  }

  // 3) event_acts accepted
  {
    const { error } = await supabase
      .from("event_acts")
      .upsert({ event_id: params.eventId, act_id: params.actId, status: "accepted" }, { onConflict: "event_id,act_id" });
    if (error) throw new Error(error.message);
  }

  // 4) performance confirmed
  {
    const { error } = await supabase
      .from("musician_performances")
      .update({ status: "confirmed", status_reason: "ACCEPTED_BY_MUSICIAN", status_changed_at: new Date().toISOString() })
      .eq("id", params.performanceId);
    if (error) throw new Error(error.message);
  }

  // 5) max_artists reached => events.status matched
  const { data: ev, error: evErr } = await supabase.from("events").select("id,status,max_artists").eq("id", params.eventId).single();
  if (evErr) throw new Error(evErr.message);

  const max = (ev.max_artists as number | null) ?? null;
  if (max && max > 0 && ev.status === "open") {
    const { count, error: cntErr } = await supabase
      .from("event_acts")
      .select("*", { count: "exact", head: true })
      .eq("event_id", params.eventId)
      .eq("status", "accepted");

    if (cntErr) throw new Error(cntErr.message);

    if ((count ?? 0) >= max) {
      const { error: upErr } = await supabase.from("events").update({ status: "matched" }).eq("id", params.eventId).eq("status", "open");
      if (upErr) throw new Error(upErr.message);
    }
  }
}

export async function withdrawFromEventDb(params: {
  performanceId: string;
  eventId: string;
}) {
  const supabase = await createSupabaseServerClient();

  // 認証必須（自分のperformanceだけ更新する安全柵）
  const user = await getCurrentUser();
  const uid = user?.id;
  if (!uid) throw new Error("Not authenticated");

  const { error } = await supabase
    .from("musician_performances")
    .update({ status: "canceled", status_reason: "WITHDRAWN_BY_MUSICIAN", status_changed_at: new Date().toISOString() })
    .eq("id", params.performanceId)
    .eq("profile_id", uid);

  if (error) throw new Error(error.message);

  // 任意：通知イベント
  await supabase.from("notification_events").insert({
    type: "PERFORMANCE_WITHDRAWN",
    event_id: params.eventId,
    payload: { performance_id: params.performanceId, profile_id: uid, reason: "WITHDRAWN_BY_MUSICIAN" },
  });
}

export async function deletePersonalPerformanceDb(params: { performanceId: string }) {
  const supabase = await createSupabaseServerClient();

  const user = await getCurrentUser();
  const uid = user?.id;
  if (!uid) throw new Error("Not authenticated");

  // performance を読んで event_id が無いことを確認（安全）
  const { data: perf, error: perfErr } = await supabase
    .from("musician_performances")
    .select("id, event_id")
    .eq("id", params.performanceId)
    .single();

  if (perfErr) throw new Error(perfErr.message);
  if (perf.event_id) throw new Error("イベント連動の出演は削除できません。");

  // attachments の file_path を取得
  const { data: attRows, error: attErr } = await supabase
    .from("performance_attachments")
    .select("file_path")
    .eq("performance_id", params.performanceId);

  if (attErr) throw new Error(attErr.message);

  const paths = (attRows ?? [])
    .map((a: any) => a.file_path)
    .filter((p: any): p is string => typeof p === "string" && p.length > 0);

  // DB削除（順序は現状あなたのロジック踏襲）
  {
    const { error } = await supabase.from("performance_attachments").delete().eq("performance_id", params.performanceId);
    if (error) throw new Error(error.message);
  }
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(BUCKET).remove(paths);
    if (error) console.warn("storage remove failed", error);
  }
  {
    const { error } = await supabase.from("performance_messages").delete().eq("performance_id", params.performanceId);
    if (error) throw new Error(error.message);
  }
  {
    const { error } = await supabase.from("performance_details").delete().eq("performance_id", params.performanceId);
    if (error) throw new Error(error.message);
  }
  {
    const { error } = await supabase
      .from("musician_performances")
      .delete()
      .eq("id", params.performanceId)
      .eq("profile_id", uid);
    if (error) throw new Error(error.message);
  }
}

export async function getPerformanceAttachmentsDb(params: { performanceId: string }) {
  const { performanceId } = params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("performance_attachments")
    .select("id, file_url, file_path, file_type, caption, created_at")
    .eq("performance_id", performanceId)
    .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
  return data;
}

export async function getPerformanceMessagesDb(params: { performanceId: string }) {
  const { performanceId } = params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("performance_messages")
    .select("id, body, source, created_at")
    .eq("performance_id", performanceId)
    .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
  return data;
}
export async function getPerformanceByIdDb(params: { performanceId: string }) {
  const { performanceId } = params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("musician_performances")
    .select("*" )
    .eq("id", performanceId)
    .maybeSingle()

  if (error) throw new Error(error.message);
  return data satisfies PerformanceRow;
}

export async function getDetailsForPerformanceDb(params: { performanceId: string }) {
  const { performanceId } = params;
  const supabase = await createSupabaseServerClient();
    // 認証必須（自分のperformanceだけ更新する安全柵）
  const user = await getCurrentUser();
  const uid = user?.id;
  if (!uid) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("performance_details")
    .select(`*` )
    .eq("performance_id", performanceId)
    .maybeSingle()

  if (error) throw new Error(error.message);
  return data;
}

export async function getMyPerformancesDb(): Promise<{ data: PerformanceWithActs[]; error: any }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_my_performances")
    .select(`
      id, event_date, venue_name, memo, act_id, status, status_reason,
      status_changed_at, created_at, profile_id, event_id, venue_id,
      booking_id, offer_id, open_time, start_time, event_title,
      details:performance_details (
        performance_id, load_in_time, set_start_time, set_end_time,
        set_minutes, customer_charge_yen, one_drink_required
      ),
      attachments:performance_attachments (performance_id, file_url, created_at),
      acts:acts (
        id, name, act_type, owner_profile_id, is_temporary, description,
        icon_url, photo_url, profile_link_url
      ),
      events:events (title)
    `)
    .not("acts", "is", null)
    .neq("status", "canceled")
    .order("event_date", { ascending: false });

  if (error) throw error;

  const normalizedData = data.map((p) => {
    const rawDetails = Array.isArray(p.details) ? (p.details[0] ?? null) : (p.details ?? null);
    const details = rawDetails == null ? null : { ...rawDetails, notes: (rawDetails as any).notes ?? null };
    const toActRow = (a: any): ActRow => ({
      id: a.id,
      name: a.name,
      act_type: a.act_type,
      owner_profile_id: a.owner_profile_id ?? null,
      is_temporary: a.is_temporary ?? null,
      description: a.description ?? null,
      icon_url: a.icon_url ?? null,
      photo_url: a.photo_url ?? null,
      profile_link_url: a.profile_link_url ?? null,
    });

    let acts: ActRow | ActRow[] | null = null;
    if (Array.isArray(p.acts)) acts = p.acts.map(toActRow);
    else if (p.acts) acts = toActRow(p.acts);

    const event_title = p.event_title ?? null;
    const act_name = Array.isArray(acts) ? (acts[0]?.name ?? null) : (acts?.name ?? null);
    const flyer_url = Array.isArray((p as any).attachments)
      ? ((p as any).attachments[0]?.file_url ?? null)
      : ((p as any).attachments?.file_url ?? null);

    return { ...p, details, acts, event_title, act_name, flyer_url };
  });

  return { data: normalizedData, error };
}

export async function getFutureFlyersDb(flyerIds: string[]): Promise<{ data: FlyerRow[]; error: any }> {
  if (flyerIds.length === 0) return { data: [] as FlyerRow[], error: null };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("performance_attachments")
    .select("performance_id, file_url, created_at")
    .in("performance_id", flyerIds)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return { data: data as FlyerRow[], error };
}

export const getMyActsServerDb = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const user = await getCurrentUser();
  const userId = user?.id;
  if (!userId) return { userId: null, actIds: [] as string[] };

  const { data, error } = await supabase.from("v_my_acts").select("id");
  if (error) throw new Error(`v_my_acts select failed: ${toPlainError(error).message}`);
  return { userId, actIds: (data ?? []).map((r: any) => String(r.id)) };
});

export async function getNextPerformanceServerDb(todayStr?: string, actIds?: string[]) {
  const t = todayStr ?? toYmdLocal();
  const resolvedActIds = actIds ?? (await getMyActsServerDb()).actIds;
  if (resolvedActIds.length === 0) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("musician_performances")
    .select(`
      id, event_date, venue_name, memo, act_id, status, status_reason,
      status_changed_at, acts:acts ( id, name, act_type )
    `)
    .in("act_id", resolvedActIds)
    .gte("event_date", t)
    .neq("status", "canceled")
    .order("event_date", { ascending: true })
    .limit(1);

  if (error) throw new Error(`musician_performances select failed: ${toPlainError(error).message}`);
  return (data?.[0] ?? null) as PerformanceWithActs | null;
}

export async function reassignPerformanceActDb(params: { performanceId: string; actId: string }) {
  const fail = (error: string) => ({ ok: false as const, error });
  const user = await getCurrentUser();
  if (!user) return fail("ログインが必要です。");
  const db = await createSupabaseServerClient();
  const { data: performance, error } = await db.from("musician_performances")
    .select("id, profile_id, event_id, act_id, reservation_enabled").eq("id", params.performanceId).maybeSingle();
  if (error) throw error;
  if (!performance || performance.profile_id !== user.id) return fail("このライブの名義を変更する権限がありません。");
  if (performance.event_id !== null) return fail("イベント経由の出演は名義を変更できません。");
  const act = (await getMyActsDb()).find(a => a.id === params.actId);
  if (!act) return fail("自分の名義を選択してください。");
  const success = { ok: true as const, act, previousActId: performance.act_id as string | null };
  if (performance.act_id === act.id) return success;
  if (performance.reservation_enabled && !await getPublicReservationSlugDb(act.id)) {
    return fail("付け替え先の名義に公開ページがありません。先に予約受付を止めるか、付け替え先の公開ページを有効にしてください");
  }
  const { data: tasks, error: tasksError } = await db.from("performance_prep_tasks")
    .select("id, act_id").eq("performance_id", params.performanceId);
  if (tasksError) throw tasksError;
  // act_members の INSERT は管理者だけに許可されている（RLS）。付け替えの権限は公演の所有で足りるので、
  // 既存の登録処理と同じく、メンバー追加の失敗では付け替えを止めない。
  const { error: memberError } = await db.from("act_members").upsert(
    { act_id: act.id, profile_id: user.id, status: "active", is_admin: false },
    { onConflict: "act_id,profile_id", ignoreDuplicates: true }
  );
  if (memberError) console.warn("出演名義変更時のメンバー追加をスキップ", memberError.message);
  // メンバー登録→タスク→本体の順にし、失敗時はタスクを戻して本体だけ変更済みになる状態を避ける。
  try {
    const { data: updatedTasks, error: updateTasksError } = await db.from("performance_prep_tasks")
      .update({ act_id: act.id }).eq("performance_id", params.performanceId).select("id");
    if (updateTasksError) throw updateTasksError;
    if ((tasks ?? []).some(task => !updatedTasks?.some(updated => updated.id === task.id))) {
      throw new Error("準備タスクを更新できませんでした。");
    }
    let query = db.from("musician_performances").update({ act_id: act.id })
      .eq("id", params.performanceId).eq("profile_id", user.id).is("event_id", null)
      .eq("reservation_enabled", performance.reservation_enabled);
    query = performance.act_id === null ? query.is("act_id", null) : query.eq("act_id", performance.act_id);
    const { data: updated, error: updateError } = await query.select("id").maybeSingle();
    if (updateError) throw updateError;
    if (!updated) throw new Error("ライブを更新できませんでした。再読み込みしてお試しください。");
  } catch (updateError) {
    for (const task of tasks ?? []) {
      const { data: restored, error: restoreError } = await db.from("performance_prep_tasks")
        .update({ act_id: task.act_id }).eq("id", task.id).eq("act_id", act.id).select("id").maybeSingle();
      if (restoreError || !restored) console.error("出演名義変更後の準備タスク復元に失敗", task.id, restoreError);
    }
    throw updateError;
  }
  return success;
}
