export const RESERVATION_LIMITS = { name: 50, partySize: 10, email: 254, message: 500, activeReservations: 300 } as const;
export type ReservationInput = { name: string; party_size: number; email: string | null; message: string | null };
export type ReservationFieldErrors = Partial<Record<keyof ReservationInput, string>>;
export type ReservationResult = { ok: true } | { ok: false; error: string; fieldErrors?: ReservationFieldErrors };
export type ReservationStatus = 'active' | 'canceled';
export type ReservationRow = ReservationInput & { id: string; performance_id: string; status: ReservationStatus; created_at: string };

export function validateReservationInput(raw: { name?: unknown; party_size?: unknown; email?: unknown; message?: unknown }):
  { ok: true; data: ReservationInput } | { ok: false; fieldErrors: ReservationFieldErrors } {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  const party_size = typeof raw.party_size === 'number' ? raw.party_size : NaN;
  const fieldErrors: ReservationFieldErrors = {};
  if (!name || [...name].length > RESERVATION_LIMITS.name) fieldErrors.name = 'お名前は1〜50文字で入力してください';
  if (!Number.isInteger(party_size) || party_size < 1 || party_size > RESERVATION_LIMITS.partySize) fieldErrors.party_size = '人数は1〜10名の整数で選択してください';
  if ((raw.email != null && typeof raw.email !== 'string') || email.length > RESERVATION_LIMITS.email || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) fieldErrors.email = 'メールアドレスを254文字以内の正しい形式で入力してください';
  if ((raw.message != null && typeof raw.message !== 'string') || [...message].length > RESERVATION_LIMITS.message) fieldErrors.message = 'メッセージは500文字以内で入力してください';
  return Object.keys(fieldErrors).length ? { ok: false, fieldErrors } : { ok: true, data: { name, party_size, email: email || null, message: message || null } };
}

export function todayJst(now = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function isReservationOpen(target: { reservation_enabled?: boolean; status: string | null; event_date: string }, today: string): boolean {
  return target.reservation_enabled === true && (target.status === 'confirmed' || target.status === 'pending_reconfirm') && target.event_date >= today;
}
