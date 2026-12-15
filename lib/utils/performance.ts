// lib/utils/performance.ts
import { ActRow, normalizeAct as normalizeActRow } from "@/lib/utils/acts"
import { diffDays } from "@/lib/utils/date";
import { toString, toBoolean, toStringOrNull } from "./convert";
export type PerformanceRow = {
  title?: string | null;
  // DBにないプロパティ
  act_name: string | null
  details: DetailsRow | null;
  flyer_url: string | null;
  event_title: string | null;
  // DBにないプロパティ ここまで

  act_id: string | null
  booking_id: string | null
  created_at: string | null
  event_date: string
  event_id: string | null
  id: string
  memo: string | null
  offer_id: string | null
  open_time: string | null
  profile_id: string
  start_time: string | null
  status: string | null
  status_changed_at: string | null
  status_reason: string | null
  venue_id: string | null
  venue_name: string | null
};

/**
 * “plain object化”の最後の砦。
 * - Date / Map / Set / Error / null prototype が混ざっていても plain になる
 * - ただし BigInt は落ちる（必要なら事前に文字列化する）
 */


/**
 * Supabaseの data を、Client Component に渡して安全な形へ詰め直す
 */


export function toPlainPerformance(row: any) {
  return {
    id: row.id,
    title: row.title ?? null,
    event_date: row.event_date,
    venue_name: row.venue_name ?? null,
    profile_id: row.profile_id,
    act_id: row.act_id,
    act_name: row.act_name,
    event_id: row.event_id,
    venue_id: row.venue_id ?? null,
    memo: row.memo ?? null,
    details: row.details ?? null,
    flyer_url: row.flyer_url,
    status: row.status ?? null,
    event_title: row.event_title ?? null,
    status_reason: row.status_reason ?? null,
    status_changed_at: row.status_changed_at ?? null,
    booking_id: row.booking_id ?? null,
    created_at: row.created_at ?? null,
    offer_id: row.offer_id ?? null,
    open_time: row.open_time ?? null,
    start_time: row.start_time ?? null,
    acts: row.acts ? row.acts.map((a: { id: any; name: any; }) => {
      return {
        id: a.id,
        name: a.name
      }
    }) : null,
    prep: row.prep ?? [],
  };
}

export const toPlainJSON = <T>(v: unknown): T =>
  v == null ? (v as T) : (JSON.parse(JSON.stringify(v)) as T);

export function toActRowPlain(a: any): ActRow {
  return {
    id: toString(a?.id),
    name: toString(a?.name),
    act_type: toStringOrNull(a?.act_type),
    owner_profile_id: toString(a?.owner_profile_id),
    is_temporary: toBoolean(a?.is_temporary),
    description: toStringOrNull(a?.description),
    icon_url: toStringOrNull(a?.icon_url),
    photo_url: toStringOrNull(a?.photo_url),
    profile_link_url: toStringOrNull(a?.profile_link_url),
  };
}

export function toPerformanceRowPlain(p: any): PerformanceRow {
  return {
    id: toString(p?.id),
    title: toStringOrNull(p?.title),
    profile_id: toString(p?.profile_id),
    act_id: toStringOrNull(p?.act_id),
    act_name: toStringOrNull(p?.act_name),
    event_id: toStringOrNull(p?.event_id),
    venue_id: toStringOrNull(p?.venue_id),
    event_date: toString(p?.event_date),
    venue_name: toStringOrNull(p?.venue_name),
    memo: toStringOrNull(p?.memo),
    booking_id: (p?.booking_id) ,
    created_at: (p?.created_at) ,
    offer_id: (p?.offer_id) ,
    open_time: (p?.open_time),
    start_time: (p?.start_time),
    // DetailsRow の中身が不明なので “plain化”して保持（危険なプロトタイプ排除）
    details: p?.details == null ? null : toPlainJSON<DetailsRow>(p.details),

    flyer_url: toStringOrNull(p?.flyer_url),
    event_title: toStringOrNull(p?.event_title ?? (Array.isArray(p?.events) ? p.events[0]?.title : p?.events?.title) ?? p?.title),

    status: toStringOrNull(p?.status),
    status_reason: toStringOrNull(p?.status_reason),
    status_changed_at: toStringOrNull(p?.status_changed_at),
  };
}

export function toPerformanceWithActsPlain(p: any): PerformanceWithActs {
  const actsRaw = p?.acts;

  const acts: ActRow | ActRow[] | null =
    actsRaw == null
      ? null
      : Array.isArray(actsRaw)
        ? actsRaw.map(toActRowPlain)
        : toActRowPlain(actsRaw);

  // PerformanceRow部分を明示的に詰め直した上で、acts を載せる
  return {
    ...toPerformanceRowPlain(p),
    acts,
  };
}

export function toPerformanceWithActsArrayPlain(data: unknown): PerformanceWithActs[] {
  if (!Array.isArray(data)) return [];
  return data.map(toPerformanceWithActsPlain);
}

export type PerformanceWithActs = PerformanceRow & {
  // join が単体/配列で揺れるのに両対応
  acts: ActRow | ActRow[] | null;
};

export type FlyerRow = {
  performance_id: string;
  file_url: string;
  created_at: string;
};

export type FlyerMap = Record<string, { file_url: string; created_at: string }>;

export type DetailsRow = {
  performance_id: string;
  load_in_time: string | null;
  set_start_time: string | null;
  set_end_time: string | null;
  set_minutes: number | null;
  customer_charge_yen: number | null;
  one_drink_required: boolean | null;
  notes: string | null;
};
export type DetailsMap = Record<string, DetailsRow>;

export type PrepTaskRow = {
  label?: string | null;
  offset_days?: number | null;
  template_id?: string | null;
  id: string;
  performance_id: string;
  task_key: string;
  act_id: string | null;
  due_date: string; // YYYY-MM-DD
  is_done: boolean;
  done_at: string | null;
  done_by_profile_id: string | null;
};
export type PrepMap = Record<string, Record<string, PrepTaskRow>>;

export function padTimeHHMM(t: string | null) {
  if (!t) return null;
  return t.slice(0, 5);
}

export function detailsSummary(d?: DetailsRow | null, p?: PerformanceRow | null) {
  if (!p) return "未登録（開場/開演/チャージ）";

  if (d && p.id !== d.performance_id) {
    throw Error("ライブと詳細のIDが相違しています。");
  }

  const open = padTimeHHMM(p.open_time);
  const start = padTimeHHMM(p.start_time);

  const set_start = d ? padTimeHHMM(d.set_start_time) : null;
  const minutes = d?.set_minutes ?? null;
  const charge = d?.customer_charge_yen ?? null;
  const oneDrink = d?.one_drink_required ?? null;

  const parts: string[] = [];

  // Performance由来（dが無くてもOK）
  if (open) parts.push(`開場 ${open}`);
  if (start) parts.push(`開演 ${start}`);

  // Details由来（あれば）
  if (set_start) parts.push(`出演 ${set_start}`);
  if (minutes !== null) parts.push(`${minutes}分`);
  if (charge !== null) parts.push(`¥${charge.toLocaleString()}`);
  if (oneDrink === true) parts.push("1Dあり");
  if (oneDrink === false) parts.push("1Dなし");

  return parts.length > 0
    ? parts.join(" / ")
    : "未登録（開場/開演/チャージ）";
}

export function statusText(target: Date, today: Date) {
  const dd = diffDays(target, today);
  if (dd < 0) return "期限超過";
  if (dd === 0) return "今日";
  return `あと${dd}日`;
}

export const PREP_DEFS = [
  { key: "announce_2w", label: "告知（2週前）", offsetDays: -14 },
  { key: "announce_1w", label: "告知（1週前）", offsetDays: -7 },
  { key: "announce_1d", label: "告知（前日）", offsetDays: -1 },
] as const;

export type PrepDef = (typeof PREP_DEFS)[number];

export function normalizeAct(p: PerformanceWithActs): ActRow | null {
  return normalizeActRow(p.acts);
}
