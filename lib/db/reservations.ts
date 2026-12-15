import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isReservationOpen, todayJst, RESERVATION_LIMITS, type ReservationInput, type ReservationRow, type ReservationStatus } from '@/lib/utils/reservations';

export class ReservationClosedError extends Error {
  constructor() { super('この公演の予約受付は終了しました'); }
}
export type PublicReservationTarget = {
  act_name: string; event_date: string; venue_name: string | null;
  open_time: string | null; start_time: string | null; event_title: string;
  charge: number | null; reservation_enabled: boolean; status: string | null;
};

export async function getReservationNotificationRecipientsDb(performanceId: string): Promise<string[]> {
  const db = createSupabaseServiceClient();
  const { data: performance, error } = await db.from('musician_performances').select('profile_id, act_id').eq('id', performanceId).maybeSingle();
  if (error) throw error;
  if (!performance) return [];
  // can_manage_performance_reservations と同じ範囲に通知する。
  const profileIds = new Set<string>();
  if (performance.profile_id) profileIds.add(performance.profile_id);
  if (performance.act_id) {
    const { data: members, error: membersError } = await db.from('act_members').select('profile_id').eq('act_id', performance.act_id).eq('status', 'active');
    if (membersError) throw membersError;
    for (const member of members ?? []) if (member.profile_id) profileIds.add(member.profile_id);
    const { data: act, error: actError } = await db.from('acts').select('owner_profile_id').eq('id', performance.act_id).maybeSingle();
    if (actError) throw actError;
    if (act?.owner_profile_id) profileIds.add(act.owner_profile_id);
  }
  const emails = new Map<string, string>();
  for (const profileId of profileIds) {
    try {
      const { data, error: userError } = await db.auth.admin.getUserById(profileId);
      if (userError) throw userError;
      const email = data.user?.email;
      if (email && !emails.has(email.toLowerCase())) emails.set(email.toLowerCase(), email);
    } catch {
      // 例外にメールが含まれ得るため固定文のみ記録し、他の宛先への通知を継続する。
      console.error('Reservation notification recipient lookup failed');
    }
  }
  return [...emails.values()];
}

export async function getPublicReservationTargetDb(slug: string, performanceId: string): Promise<PublicReservationTarget | null> {
  const db = createSupabaseServiceClient();
  const { data: page, error: pageError } = await db.from('act_public_pages').select('act_id').eq('slug', slug).eq('is_public', true).maybeSingle();
  if (pageError) throw pageError;
  if (!page) return null;
  // 公開ビューの2か月制限を受けず、別名義の公演は決して公開しない。
  const { data: perf, error } = await db.from('musician_performances')
    .select('title, event_date, venue_name, open_time, start_time, event_id, reservation_enabled, status, details:performance_details(customer_charge_yen)')
    .eq('id', performanceId).eq('act_id', page.act_id).maybeSingle();
  // URLのIDがUUID形式でない場合（22P02）は「該当なし」として404にする。
  if (error?.code === '22P02') return null;
  if (error) throw error;
  if (!perf) return null;
  const { data: act, error: actError } = await db.from('acts').select('name').eq('id', page.act_id).maybeSingle();
  if (actError) throw actError;
  if (!act) return null;
  const { data: event, error: eventError } = perf.event_id
    ? await db.from('events').select('open_time, start_time, title, charge').eq('id', perf.event_id).maybeSingle()
    : { data: null, error: null };
  if (eventError) throw eventError;
  const details = Array.isArray(perf.details) ? perf.details[0] : perf.details;
  return {
    act_name: act.name, event_date: perf.event_date, venue_name: perf.venue_name,
    open_time: event?.open_time ?? perf.open_time, start_time: event?.start_time ?? perf.start_time,
    event_title: event?.title ?? perf.title ?? '', charge: event?.charge ?? details?.customer_charge_yen ?? null,
    reservation_enabled: perf.reservation_enabled, status: perf.status,
  };
}

export async function createPublicReservationDb(slug: string, performanceId: string, input: ReservationInput): Promise<void> {
  const target = await getPublicReservationTargetDb(slug, performanceId);
  if (!target || !isReservationOpen(target, todayJst())) throw new ReservationClosedError();
  const db = createSupabaseServiceClient();
  const { count, error: countError } = await db.from('performance_reservations').select('id', { count: 'exact', head: true }).eq('performance_id', performanceId).eq('status', 'active');
  if (countError) throw countError;
  if (count == null) throw new Error('Reservation count unavailable');
  if (count >= RESERVATION_LIMITS.activeReservations) throw new ReservationClosedError();
  const { error } = await db.from('performance_reservations').insert({ ...input, performance_id: performanceId });
  if (error) throw error;
}

export async function getReservationsForPerformanceDb(performanceId: string): Promise<ReservationRow[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('performance_reservations').select('id, performance_id, name, party_size, email, message, status, created_at').eq('performance_id', performanceId).order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ReservationRow[];
}

export async function setReservationStatusDb(reservationId: string, status: ReservationStatus): Promise<void> {
  if (status !== 'active' && status !== 'canceled') throw new Error('Invalid status');
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('performance_reservations').update({ status }).eq('id', reservationId).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('予約を変更する権限がありません');
}

export async function getPublicReservationSlugDb(actId: string | null): Promise<string | null> {
  if (!actId) return null;
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('act_public_pages').select('slug').eq('act_id', actId).eq('is_public', true).maybeSingle();
  if (error) throw error;
  return data?.slug ?? null;
}

export async function getReservationSettingsDb(performanceId: string) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('musician_performances').select('act_id, reservation_enabled').eq('id', performanceId).maybeSingle();
  if (error) throw error;
  return { enabled: data?.reservation_enabled === true, slug: await getPublicReservationSlugDb(data?.act_id ?? null) };
}

export async function setReservationEnabledDb(performanceId: string, enabled: boolean): Promise<string | null> {
  if (typeof enabled !== 'boolean') throw new Error('Invalid enabled value');
  const { slug } = await getReservationSettingsDb(performanceId);
  if (enabled && !slug) throw new Error('公開ページを有効にしてください');
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('musician_performances').update({ reservation_enabled: enabled }).eq('id', performanceId).select('id').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('受付設定を変更する権限がありません');
  return slug;
}
