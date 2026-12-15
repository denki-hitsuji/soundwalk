"use server";

import { revalidatePath } from 'next/cache';
import { createPublicReservationDb, getReservationsForPerformanceDb, ReservationClosedError, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';
import { validateReservationInput, type ReservationResult } from '@/lib/utils/reservations';

export async function createReservationAction(input: {
  slug: string; performanceId: string; name: string; partySize: number; email?: string; message?: string; website?: string;
}): Promise<ReservationResult> {
  if (input?.website) return { ok: true };
  const validated = validateReservationInput({ name: input?.name, party_size: input?.partySize, email: input?.email, message: input?.message });
  if (!validated.ok) return { ok: false, error: '入力内容をご確認ください', fieldErrors: validated.fieldErrors };
  try {
    await createPublicReservationDb(input.slug, input.performanceId, validated.data);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof ReservationClosedError ? error.message : '予約を受け付けられませんでした。時間をおいてお試しください' };
  }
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
