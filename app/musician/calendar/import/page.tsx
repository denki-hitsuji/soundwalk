import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session.server";
import { CalendarImportClient } from "@/components/calendar/CalendarImportClient";
import { validateCalendarRange } from "@/lib/utils/calendarImport";

export default async function CalendarImportPage({ searchParams }: {
  searchParams: Promise<{ startDate?: string; endDate?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const params = await searchParams;
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Tokyo" }).format(new Date());
  let range = { startDate: params.startDate ?? `${year}-01-01`, endDate: params.endDate ?? `${year}-12-31` };
  try { validateCalendarRange(range); } catch { range = { startDate: `${year}-01-01`, endDate: `${year}-12-31` }; }
  return <CalendarImportClient userId={user.id} initialRange={range} />;
}
