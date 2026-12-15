export const CALENDAR_IMPORT_PATH = "/musician/calendar/import";

export type CalendarRange = { startDate: string; endDate: string };
export type CalendarLiveEvent = {
  id: string;
  title: string;
  date: string;
  location: string;
  description: string;
};
export type CalendarRegistration = {
  id: string;
  event_date: string;
  venue_name: string | null;
  act_name: string | null;
  status: string | null;
};

export function validateCalendarRange(range: CalendarRange) {
  const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date;
  if (!validDate(range.startDate) || !validDate(range.endDate) || range.startDate > range.endDate) {
    throw new Error("開始日と終了日を正しく指定してください。");
  }
}

export function calendarImportPath(range: CalendarRange) {
  return `${CALENDAR_IMPORT_PATH}?${new URLSearchParams(range)}`;
}

export function calendarRegistrationPath(event: CalendarLiveEvent, range: CalendarRange) {
  return `/musician/performances/new?${new URLSearchParams({
    date: event.date,
    venue: event.location,
    memo: [event.title, event.description].filter(Boolean).join("\n\n"),
    returnTo: calendarImportPath(range),
  })}`;
}
