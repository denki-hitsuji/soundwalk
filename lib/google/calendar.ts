import "server-only";
import { validateCalendarRange, type CalendarLiveEvent, type CalendarRange } from "@/lib/utils/calendarImport";

export class CalendarAccessError extends Error {}

type GoogleEvent = {
  id?: string;
  summary?: string;
  status?: string;
  start?: { date?: string; dateTime?: string };
  location?: string;
  description?: string;
};

export async function fetchCalendarLiveEvents(token: string, range: CalendarRange): Promise<{ events: CalendarLiveEvent[]; calendarName: string }> {
  validateCalendarRange(range);
  const end = new Date(`${range.endDate}T00:00:00+09:00`);
  end.setUTCDate(end.getUTCDate() + 1);
  const events = new Map<string, CalendarLiveEvent>();
  let pageToken: string | undefined;
  let calendarName = "メインカレンダー";
  do {
    const params = new URLSearchParams({
      timeMin: `${range.startDate}T00:00:00+09:00`,
      timeMax: end.toISOString(),
      timeZone: "Asia/Tokyo",
      singleEvents: "true",
      showDeleted: "false",
      orderBy: "startTime",
      maxResults: "2500",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    if (response.status === 401) throw new CalendarAccessError("Googleカレンダーへの接続期限が切れています。再接続してください。");
    if (response.status === 403) {
      const body = await response.json();
      const reasons = body.error?.errors?.map((error: { reason?: string }) => error.reason) ?? [];
      if (reasons.includes("accessNotConfigured")) throw new Error("Google Calendar APIが有効になっていません。管理者にお問い合わせください。");
      if (reasons.some((reason: string) => /[Rr]ateLimit|quota/.test(reason))) throw new Error("Googleの利用制限に達しました。時間をおいて再試行してください。");
      throw new CalendarAccessError("カレンダーの読み取り許可が必要です。Googleに接続して許可してください。");
    }
    if (!response.ok) throw new Error("カレンダーを取得できませんでした。時間をおいて再試行してください。");
    const body: { items?: GoogleEvent[]; nextPageToken?: string; summary?: string } = await response.json();
    if (body.summary) calendarName = body.summary;
    for (const event of body.items ?? []) {
      // q は説明や場所も検索するため、タイトルの部分一致をここで判定する。
      if (!event.id || !event.summary?.includes("ライブ") || event.status === "cancelled") continue;
      const date = event.start?.date ?? (event.start?.dateTime
        ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(event.start.dateTime))
        : null);
      // Google の timeMin は終了時刻に作用するため、期間前に始まったイベントを除く。
      if (!date || date < range.startDate || date > range.endDate) continue;
      events.set(event.id, { id: event.id, title: event.summary, date, location: event.location ?? "", description: event.description ?? "" });
    }
    pageToken = body.nextPageToken;
  } while (pageToken);
  return { events: [...events.values()].sort((a, b) => a.date.localeCompare(b.date)), calendarName };
}
