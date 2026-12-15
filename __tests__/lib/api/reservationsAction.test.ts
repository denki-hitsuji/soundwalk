jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/db/reservations', () => ({
  createPublicReservationDb: jest.fn(), getReservationsForPerformanceDb: jest.fn(),
  getPublicReservationTargetDb: jest.fn(), getReservationNotificationRecipientsDb: jest.fn(),
  setReservationEnabledDb: jest.fn(), setReservationStatusDb: jest.fn(),
  ReservationClosedError: class extends Error {},
}));
jest.mock('@/lib/utils/sendEmail', () => ({ sendEmail: jest.fn() }));
import { sendEmail } from '@/lib/utils/sendEmail';
import { revalidatePath } from 'next/cache';
import { createPublicReservationDb, getPublicReservationTargetDb, getReservationNotificationRecipientsDb, ReservationClosedError, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';
import { createReservationAction, setReservationEnabledAction, cancelReservationAction, restoreReservationAction } from '@/lib/api/reservationsAction';
const input = { slug: 'band', performanceId: 'p', name: ' 客 ', partySize: 1 };
const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  process.env.NEXT_PUBLIC_SITE_URL = 'https://example.com///';
  (getReservationNotificationRecipientsDb as jest.Mock).mockResolvedValue(['owner@example.com', 'member@example.com']);
  (getPublicReservationTargetDb as jest.Mock).mockResolvedValue({ act_name: 'バンド', event_date: '2026-12-15', venue_name: '会場', event_title: '' });
  (sendEmail as jest.Mock).mockResolvedValue({ ok: true });
});
afterEach(() => {
  jest.restoreAllMocks();
  if (originalSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
});
it('returns fake success for honeypot without DB calls', async () => {
  expect(await createReservationAction({ ...input, name: '', website: 'spam' })).toEqual({ ok: true });
  expect(createPublicReservationDb).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});
it('returns field errors without DB calls', async () => {
  expect(await createReservationAction({ ...input, name: ' ' })).toMatchObject({ ok: false, error: expect.any(String), fieldErrors: { name: expect.any(String) } });
  expect(createPublicReservationDb).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
});
it('normalizes before insertion', async () => {
  (createPublicReservationDb as jest.Mock).mockResolvedValue(undefined);
  expect(await createReservationAction(input)).toEqual({ ok: true });
  expect(createPublicReservationDb).toHaveBeenCalledWith('band', 'p', { name: '客', party_size: 1, email: null, message: null });
});
it('does not leak DB errors', async () => {
  (createPublicReservationDb as jest.Mock).mockRejectedValue(new Error('SECRET SQL private data'));
  const result = await createReservationAction(input);
  expect(result.ok).toBe(false);
  expect(JSON.stringify(result)).not.toContain('SECRET');
  expect(sendEmail).not.toHaveBeenCalled();
});
it('invalidates public page only after successful settings update', async () => {
  (setReservationEnabledDb as jest.Mock).mockResolvedValue('band');
  await setReservationEnabledAction('p', true);
  expect(revalidatePath).toHaveBeenCalledWith('/bands/band');
  jest.clearAllMocks();
  (setReservationEnabledDb as jest.Mock).mockRejectedValue(new Error('denied'));
  await expect(setReservationEnabledAction('p', true)).rejects.toThrow();
  expect(revalidatePath).not.toHaveBeenCalled();
});
it('supports cancel and restore', async () => {
  await cancelReservationAction('r'); await restoreReservationAction('r');
  expect(setReservationStatusDb).toHaveBeenNthCalledWith(1, 'r', 'canceled');
  expect(setReservationStatusDb).toHaveBeenNthCalledWith(2, 'r', 'active');
});

it('sends once after insertion with multiple recipients and normalized replyTo', async () => {
  (sendEmail as jest.Mock).mockImplementation(async () => {
    expect(createPublicReservationDb).toHaveBeenCalledTimes(1);
    return { ok: true };
  });
  expect(await createReservationAction({ ...input, email: ' guest@example.com ' })).toEqual({ ok: true });
  expect(getReservationNotificationRecipientsDb).toHaveBeenCalledWith('p');
  expect(getPublicReservationTargetDb).toHaveBeenCalledWith('band', 'p');
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith({
    to: ['owner@example.com', 'member@example.com'], replyTo: 'guest@example.com', subject: '【予約】客様 1名（12/15 会場）',
    text: expect.stringContaining('管理画面URL: https://example.com/musician/performances/p'),
  });
});
it('omits replyTo and management URL when unconfigured', async () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  await createReservationAction(input);
  expect((sendEmail as jest.Mock).mock.calls[0][0]).not.toHaveProperty('replyTo');
  expect((sendEmail as jest.Mock).mock.calls[0][0].text).not.toContain('管理画面URL');
});
it('does not notify a closed reservation', async () => {
  (createPublicReservationDb as jest.Mock).mockRejectedValue(new ReservationClosedError());
  expect(await createReservationAction(input)).toMatchObject({ ok: false });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(getReservationNotificationRecipientsDb).not.toHaveBeenCalled();
});
it('skips delivery when the recipient is missing', async () => {
  (getReservationNotificationRecipientsDb as jest.Mock).mockResolvedValue([]);
  expect(await createReservationAction(input)).toEqual({ ok: true });
  expect(sendEmail).not.toHaveBeenCalled();
});
it('retains success when the target disappears', async () => {
  (getPublicReservationTargetDb as jest.Mock).mockResolvedValue(null);
  expect(await createReservationAction(input)).toEqual({ ok: true });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalled();
});
it('retains success and logs the safe reason when delivery fails', async () => {
  (sendEmail as jest.Mock).mockResolvedValue({ ok: false, reason: 'Email HTTP error (503)' });
  expect(await createReservationAction(input)).toEqual({ ok: true });
  expect(console.error).toHaveBeenCalledWith('Reservation notification failed:', 'Email HTTP error (503)');
});
it.each([getReservationNotificationRecipientsDb, getPublicReservationTargetDb, sendEmail])('contains notification exceptions without logging private details', async operation => {
  (operation as jest.Mock).mockRejectedValue(new Error('SECRET guest@example.com'));
  expect(await createReservationAction(input)).toEqual({ ok: true });
  expect(console.error).toHaveBeenCalled();
  expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toMatch(/SECRET|guest@example.com/);
});
it('awaits both persistence and email delivery before returning', async () => {
  let finishInsert!: () => void;
  let finishDelivery!: (result: { ok: true }) => void;
  (createPublicReservationDb as jest.Mock).mockReturnValue(new Promise<void>(resolve => { finishInsert = resolve; }));
  (sendEmail as jest.Mock).mockReturnValue(new Promise(resolve => { finishDelivery = resolve; }));
  let completed = false;
  const result = createReservationAction(input).then(value => { completed = true; return value; });
  await Promise.resolve();
  expect(getReservationNotificationRecipientsDb).not.toHaveBeenCalled();
  finishInsert();
  // 宛先・公演概要の非同期取得を経て送信が始まるまで待つ。
  for (let i = 0; i < 10; i++) await Promise.resolve();
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(completed).toBe(false);
  finishDelivery({ ok: true });
  expect(await result).toEqual({ ok: true });
});
