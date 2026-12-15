"use server";

import { revalidatePath } from 'next/cache';
import { createPublicReservationDb, getPublicReservationTargetDb, getReservationNotificationRecipientsDb, getReservationsForPerformanceDb, ReservationClosedError, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';
import { validateReservationInput, type ReservationResult } from '@/lib/utils/reservations';
import { sendEmail } from '@/lib/utils/sendEmail';
import { buildReservationNotificationEmail } from '@/lib/utils/reservationNotification';
import { buildPerformanceManageUrl } from '@/lib/utils/publicUrls';

export async function createReservationAction(input: {
  slug: string; performanceId: string; name: string; partySize: number; email?: string; message?: string; website?: string;
}): Promise<ReservationResult> {
  if (input?.website) return { ok: true };
  const validated = validateReservationInput({ name: input?.name, party_size: input?.partySize, email: input?.email, message: input?.message });
  if (!validated.ok) return { ok: false, error: '入力内容をご確認ください', fieldErrors: validated.fieldErrors };
  try {
    await createPublicReservationDb(input.slug, input.performanceId, validated.data);
  } catch (error) {
    return { ok: false, error: error instanceof ReservationClosedError ? error.message : '予約を受け付けられませんでした。時間をおいてお試しください' };
  }
  // 保存後の通知失敗で再送を促すと二重予約になるため、予約結果とは分離する。
  let stage = 'recipient lookup';
  try {
    const to = await getReservationNotificationRecipientsDb(input.performanceId);
    if (to.length === 0) return { ok: true };
    stage = 'performance lookup';
    const target = await getPublicReservationTargetDb(input.slug, input.performanceId);
    if (!target) {
      console.error('Reservation notification failed: performance not found');
      return { ok: true };
    }
    stage = 'email preparation or delivery';
    const email = buildReservationNotificationEmail({
      target, reservation: validated.data,
      manageUrl: buildPerformanceManageUrl(process.env.NEXT_PUBLIC_SITE_URL ?? '', input.performanceId),
    });
    const result = await sendEmail({ to, ...email, ...(validated.data.email ? { replyTo: validated.data.email } : {}) });
    if (!result.ok) console.error('Reservation notification failed:', result.reason);
  } catch {
    console.error(`Reservation notification failed: ${stage}`);
  }
  return { ok: true };
}

export async function cancelReservationAction(reservationId: string) {
  await setReservationStatusDb(reservationId, 'canceled');
}
export async function restoreReservationAction(reservationId: string) {
  await setReservationStatusDb(reservationId, 'active');
}
export async function setReservationEnabledAction(performanceId: string, enabled: boolean) {
  const slug = await setReservationEnabledDb(performanceId, enabled);
  if (slug) revalidatePath(`/bands/${slug}`);
  revalidatePath(`/musician/performances/${performanceId}`);
}
export async function getReservationsForPerformanceAction(performanceId: string) {
  return getReservationsForPerformanceDb(performanceId);
}
