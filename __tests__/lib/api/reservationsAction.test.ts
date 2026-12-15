jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/db/reservations', () => ({
  createPublicReservationDb: jest.fn(), getReservationsForPerformanceDb: jest.fn(),
  setReservationEnabledDb: jest.fn(), setReservationStatusDb: jest.fn(),
  ReservationClosedError: class extends Error {},
}));
import { revalidatePath } from 'next/cache';
import { createPublicReservationDb, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';
import { createReservationAction, setReservationEnabledAction, cancelReservationAction, restoreReservationAction } from '@/lib/api/reservationsAction';
const input = { slug: 'band', performanceId: 'p', name: ' 客 ', partySize: 1 };
beforeEach(() => jest.clearAllMocks());
it('returns fake success for honeypot without DB calls', async () => {
  expect(await createReservationAction({ ...input, name: '', website: 'spam' })).toEqual({ ok: true });
  expect(createPublicReservationDb).not.toHaveBeenCalled();
});
it('returns field errors without DB calls', async () => {
  expect(await createReservationAction({ ...input, name: ' ' })).toMatchObject({ ok: false, error: expect.any(String), fieldErrors: { name: expect.any(String) } });
  expect(createPublicReservationDb).not.toHaveBeenCalled();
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
