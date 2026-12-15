const mockServiceFrom = jest.fn();
const mockUserFrom = jest.fn();
const mockGetUserById = jest.fn();
jest.mock('@/lib/supabase/service', () => ({ createSupabaseServiceClient: () => ({ from: mockServiceFrom, auth: { admin: { getUserById: mockGetUserById } } }) }));
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ from: mockUserFrom }) }));
import { createPublicReservationDb, getPublicReservationTargetDb, getReservationNotificationRecipientsDb, getReservationsForPerformanceDb, setReservationEnabledDb, setReservationStatusDb } from '@/lib/db/reservations';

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

describe('notification recipients', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGetUserById.mockImplementation(async id => ({ data: { user: { email: `${id}@example.com` } }, error: null }));
  });
  afterEach(() => jest.restoreAllMocks());
  function recipients(creator = 'creator', member = 'member', owner = 'owner') {
    const performance = query({ data: { profile_id: creator, act_id: 'act' } });
    const members = query({ data: [{ profile_id: member }] });
    const act = query({ data: { owner_profile_id: owner } });
    mockServiceFrom.mockImplementation(table => ({ musician_performances: performance, act_members: members, acts: act })[table as 'acts']);
    return { performance, members, act };
  }
  it('includes creator, active members and owner, scoped to the performance act', async () => {
    const { performance, members, act } = recipients();
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['creator@example.com', 'member@example.com', 'owner@example.com']);
    expect(performance.select).toHaveBeenCalledWith('profile_id, act_id');
    expect(performance.eq).toHaveBeenCalledWith('id', 'p');
    expect(members.select).toHaveBeenCalledWith('profile_id');
    expect(members.eq).toHaveBeenCalledWith('act_id', 'act');
    expect(members.eq).toHaveBeenCalledWith('status', 'active');
    expect(act.select).toHaveBeenCalledWith('owner_profile_id');
    expect(act.eq).toHaveBeenCalledWith('id', 'act');
  });
  it('excludes inactive members through the status filter', async () => {
    const { members } = recipients();
    const rows = [{ profile_id: 'member', status: 'active' }, { profile_id: 'inactive', status: 'inactive' }];
    members.eq.mockImplementation((column, value) => column === 'status'
      ? query({ data: rows.filter(row => row.status === value) }) : members);
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['creator@example.com', 'member@example.com', 'owner@example.com']);
    expect(mockGetUserById).not.toHaveBeenCalledWith('inactive');
  });
  it('deduplicates profiles before auth lookup across all three roles', async () => {
    recipients('same', 'same', 'same');
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['same@example.com']);
    expect(mockGetUserById).toHaveBeenCalledTimes(1);
  });
  it('deduplicates emails case insensitively, preserving the first spelling', async () => {
    recipients();
    mockGetUserById.mockResolvedValueOnce({ data: { user: { email: 'Shared@example.com' } } })
      .mockResolvedValueOnce({ data: { user: { email: 'shared@example.com' } } });
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['Shared@example.com', 'owner@example.com']);
  });
  it('only looks up the creator for a null act_id', async () => {
    mockServiceFrom.mockReturnValue(query({ data: { profile_id: 'creator', act_id: null } }));
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['creator@example.com']);
    expect(mockServiceFrom).toHaveBeenCalledTimes(1);
    expect(mockGetUserById).toHaveBeenCalledTimes(1);
  });
  it.each(['returned', 'thrown', '404'])('continues after a %s auth failure without logging private data', async mode => {
    recipients();
    const error = Object.assign(new Error('SECRET creator@example.com'), { status: mode === '404' ? 404 : 500 });
    if (mode === 'thrown') mockGetUserById.mockRejectedValueOnce(error);
    else mockGetUserById.mockResolvedValueOnce({ data: { user: null }, error });
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['member@example.com', 'owner@example.com']);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify((console.error as jest.Mock).mock.calls)).not.toMatch(/SECRET|@/);
  });
  it.each([null, { email: null }, { email: '' }])('skips a user without email: %s', async user => {
    recipients();
    mockGetUserById.mockResolvedValueOnce({ data: { user }, error: null });
    expect(await getReservationNotificationRecipientsDb('p')).toEqual(['member@example.com', 'owner@example.com']);
  });
  it('returns an empty array without querying auth when the performance is missing', async () => {
    mockServiceFrom.mockReturnValue(query({ data: null }));
    expect(await getReservationNotificationRecipientsDb('missing')).toEqual([]);
    expect(mockGetUserById).not.toHaveBeenCalled();
  });
  it('propagates database lookup failures', async () => {
    mockServiceFrom.mockReturnValue(query({ error: new Error('database') }));
    await expect(getReservationNotificationRecipientsDb('p')).rejects.toThrow('database');
  });
});
