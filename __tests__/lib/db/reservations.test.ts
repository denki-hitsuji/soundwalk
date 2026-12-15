const mockServiceFrom = jest.fn();
const mockUserFrom = jest.fn();
jest.mock('@/lib/supabase/service', () => ({ createSupabaseServiceClient: () => ({ from: mockServiceFrom }) }));
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ from: mockUserFrom }) }));
import { createPublicReservationDb, getPublicReservationTargetDb, getReservationsForPerformanceDb, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';

function query(result: object) {
  const q = { select: jest.fn(), eq: jest.fn(), maybeSingle: jest.fn(), insert: jest.fn(), update: jest.fn(), order: jest.fn(), then: (resolve: (r: object) => unknown) => Promise.resolve(result).then(resolve) };
  for (const method of ['select', 'eq', 'maybeSingle', 'insert', 'update', 'order'] as const) q[method].mockReturnValue(q);
  return q;
}
const input = { name: '客', party_size: 1, email: null, message: null };
const perf = { event_date: '2099-03-15', venue_name: '会場', open_time: '18:00', start_time: '19:00', event_id: null, reservation_enabled: true, status: 'confirmed' };
beforeEach(() => jest.resetAllMocks());
function setup(overrides = {}, count = 0) {
  const page = query({ data: { act_id: 'act' } });
  const performance = query({ data: { ...perf, ...overrides } });
  const act = query({ data: { name: 'バンド' } });
  const countQuery = query({ count });
  const insert = query({ error: null });
  mockServiceFrom.mockReturnValueOnce(page).mockReturnValueOnce(performance).mockReturnValueOnce(act).mockReturnValueOnce(countQuery).mockReturnValueOnce(insert);
  return { page, performance, insert, countQuery };
}
it('does not insert for private/missing pages', async () => {
  const page = query({ data: null }); mockServiceFrom.mockReturnValue(page);
  await expect(createPublicReservationDb('private', 'p', input)).rejects.toThrow('受付');
  expect(page.eq).toHaveBeenCalledWith('is_public', true);
  expect(mockServiceFrom).toHaveBeenCalledTimes(1);
  expect(page.insert).not.toHaveBeenCalled();
});
it('scopes the performance to the public act, rejecting another band', async () => {
  const page = query({ data: { act_id: 'act' } }); const p = query({ data: null });
  mockServiceFrom.mockReturnValueOnce(page).mockReturnValueOnce(p);
  await expect(createPublicReservationDb('slug', 'other-band', input)).rejects.toThrow('受付');
  expect(p.eq).toHaveBeenCalledWith('id', 'other-band');
  expect(p.eq).toHaveBeenCalledWith('act_id', 'act');
  expect(p.insert).not.toHaveBeenCalled();
});
it.each([{ reservation_enabled: false }, { event_date: '2000-01-01' }, { status: 'canceled' }])('does not insert when closed: %s', async overrides => {
  const { insert } = setup(overrides);
  await expect(createPublicReservationDb('slug', 'p', input)).rejects.toThrow('受付');
  expect(insert.insert).not.toHaveBeenCalled();
  expect(mockServiceFrom).not.toHaveBeenCalledWith('performance_reservations');
});
it.each([299, 300, 301])('enforces active count %s', async count => {
  const { insert, countQuery } = setup({}, count);
  if (count >= 300) await expect(createPublicReservationDb('slug', 'p', input)).rejects.toThrow('受付');
  else await expect(createPublicReservationDb('slug', 'p', input)).resolves.toBeUndefined();
  expect(insert.insert).toHaveBeenCalledTimes(count < 300 ? 1 : 0);
  expect(countQuery.eq).toHaveBeenCalledWith('status', 'active');
});
it('reads dates beyond the view range and applies event COALESCE', async () => {
  mockServiceFrom.mockReturnValueOnce(query({ data: { act_id: 'act' } }))
    .mockReturnValueOnce(query({ data: { ...perf, event_id: 'event' } }))
    .mockReturnValueOnce(query({ data: { name: 'バンド' } }))
    .mockReturnValueOnce(query({ data: { open_time: '17:00', start_time: null, title: 'イベント', charge: 0 } }));
  expect(await getPublicReservationTargetDb('slug', 'p')).toEqual({ act_name: 'バンド', event_date: perf.event_date, venue_name: '会場', open_time: '17:00', start_time: '19:00', event_title: 'イベント', charge: 0, reservation_enabled: true, status: 'confirmed' });
  expect(mockServiceFrom).not.toHaveBeenCalledWith('v_act_public_page_payload');
});
it('rejects zero-row enabled updates', async () => {
  mockUserFrom.mockReturnValueOnce(query({ data: { act_id: 'act', reservation_enabled: true } }))
    .mockReturnValueOnce(query({ data: { slug: 'slug' } })).mockReturnValueOnce(query({ data: null }));
  await expect(setReservationEnabledDb('p', false)).rejects.toThrow('権限');
  expect(mockServiceFrom).not.toHaveBeenCalled();
});
it('rejects enabling without a public page', async () => {
  mockUserFrom.mockReturnValue(query({ data: null }));
  await expect(setReservationEnabledDb('p', true)).rejects.toThrow('公開ページ');
  expect(mockUserFrom).toHaveBeenCalledTimes(1);
});
it('rejects zero-row status updates', async () => {
  mockUserFrom.mockReturnValue(query({ data: null }));
  await expect(setReservationStatusDb('r', 'canceled')).rejects.toThrow('権限');
});
it('lists in creation order through RLS', async () => {
  const q = query({ data: [] }); mockUserFrom.mockReturnValue(q);
  expect(await getReservationsForPerformanceDb('p')).toEqual([]);
  expect(q.order).toHaveBeenCalledWith('created_at', { ascending: true });
  expect(mockServiceFrom).not.toHaveBeenCalled();
});
it('treats a malformed performance id as not found', async () => {
  const page = query({ data: { act_id: 'act' } }); const p = query({ data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid' } });
  mockServiceFrom.mockReturnValueOnce(page).mockReturnValueOnce(p);
  expect(await getPublicReservationTargetDb('slug', 'not-a-uuid')).toBeNull();
});
it.each([false, true])('falls back to personal title and charge (array=%s)', async array => {
  setup({ title: 'ソロ', details: array ? [{ customer_charge_yen: 0 }] : { customer_charge_yen: 0 } });
  expect(await getPublicReservationTargetDb('slug', 'p')).toMatchObject({ event_title: 'ソロ', charge: 0 });
});
it('keeps event title and free charge ahead of personal values', async () => {
  mockServiceFrom.mockReturnValueOnce(query({ data: { act_id: 'act' } }))
    .mockReturnValueOnce(query({ data: { ...perf, event_id: 'event', title: '個人', details: { customer_charge_yen: 2000 } } }))
    .mockReturnValueOnce(query({ data: { name: 'バンド' } }))
    .mockReturnValueOnce(query({ data: { title: '企画', charge: 0 } }));
  expect(await getPublicReservationTargetDb('slug', 'p')).toMatchObject({ event_title: '企画', charge: 0 });
});
