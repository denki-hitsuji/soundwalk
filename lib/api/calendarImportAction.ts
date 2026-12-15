"use server";

import { getCurrentUser } from "@/lib/auth/session.server";
import { getPerformancesInRangeDb } from "@/lib/db/performances";
import { CalendarAccessError, fetchCalendarLiveEvents } from "@/lib/google/calendar";
import { validateCalendarRange, type CalendarRange, type CalendarRegistration } from "@/lib/utils/calendarImport";

export async function scanCalendarAction(range: CalendarRange, token: string) {
  if (!await getCurrentUser()) throw new Error("ログインしてください。");
  validateCalendarRange(range);
  if (!token || token.length > 8192) return { needsConnection: true as const, message: "Googleカレンダーへの接続が必要です。" };
  try {
    return { needsConnection: false as const, ...await fetchCalendarLiveEvents(token, range) };
  } catch (error) {
    if (error instanceof CalendarAccessError) return { needsConnection: true as const, message: error.message };
    // Server Action の本番エラーはメッセージが隠されるため、表示可能な失敗を値で返す。
    return { needsConnection: false as const, error: error instanceof Error ? error.message : "カレンダーの取得に失敗しました。" };
  }
}

export async function getCalendarRegistrationsAction(range: CalendarRange): Promise<CalendarRegistration[]> {
  if (!await getCurrentUser()) throw new Error("ログインしてください。");
  validateCalendarRange(range);
  const performances = await getPerformancesInRangeDb({ ...range, includeCanceled: true });
  return performances.map(p => ({
    id: p.id, event_date: p.event_date, venue_name: p.venue_name,
    act_name: (Array.isArray(p.acts) ? p.acts[0]?.name : p.acts?.name) ?? null,
    status: p.status,
  }));
}
