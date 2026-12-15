import { validateReservationInput, isReservationOpen, todayJst } from '@/lib/utils/reservations';
const valid = { name: ' お客さん ', party_size: 1 };
it.each([0, 1, 10, 11, 1.5, NaN, '1', true])('validates party size %s', party_size => {
  expect(validateReservationInput({ ...valid, party_size }).ok).toBe(party_size === 1 || party_size === 10);
});
it.each([' ', 'あ'.repeat(51)])('rejects invalid names', name => {
  expect(validateReservationInput({ ...valid, name })).toMatchObject({ ok: false, fieldErrors: { name: expect.any(String) } });
});
it('normalizes input and accepts limits', () => {
  expect(validateReservationInput(valid)).toEqual({ ok: true, data: { name: 'お客さん', party_size: 1, email: null, message: null } });
  expect(validateReservationInput({ ...valid, name: 'あ'.repeat(50), message: 'あ'.repeat(500) }).ok).toBe(true);
});
it.each(['invalid', 'a@b', 'a @b.com', `${'a'.repeat(249)}@b.com`])('rejects invalid email %s', email => {
  expect(validateReservationInput({ ...valid, email })).toMatchObject({ ok: false, fieldErrors: { email: expect.any(String) } });
});
it('accepts email at 254 chars and rejects oversized message', () => {
  expect(validateReservationInput({ ...valid, email: `${'a'.repeat(248)}@b.com` }).ok).toBe(true);
  expect(validateReservationInput({ ...valid, message: 'あ'.repeat(501) }).ok).toBe(false);
});
it.each([
  ['2026-12-14T14:59:59Z', '2026-12-14'], ['2026-12-14T15:00:00Z', '2026-12-15'],
  ['2026-12-14T23:59:59Z', '2026-12-15'], ['2026-12-31T15:00:00Z', '2027-01-01'],
])('uses JST at %s', (now, expected) => expect(todayJst(new Date(now))).toBe(expected));
it.each([
  [true, 'confirmed', '2026-12-15', true], [true, 'pending_reconfirm', '2026-12-16', true],
  [true, 'confirmed', '2026-12-14', false], [false, 'confirmed', '2026-12-15', false],
  [true, 'canceled', '2026-12-15', false], [true, null, '2026-12-15', false],
])('checks enabled/status/date', (reservation_enabled, status, event_date, expected) => {
  expect(isReservationOpen({ reservation_enabled, status, event_date }, '2026-12-15')).toBe(expected);
});
