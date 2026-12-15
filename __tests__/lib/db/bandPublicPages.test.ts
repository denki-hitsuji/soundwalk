const mockFrom = jest.fn();
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ from: mockFrom }) }));
import { getBandPublicPageDb } from '@/lib/db/bandPublicPages';
it('reads public view by slug', async () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { slug: 'band' }, error: null });
  const eq = jest.fn().mockReturnValue({ maybeSingle });
  mockFrom.mockReturnValue({ select: jest.fn().mockReturnValue({ eq }) });
  expect(await getBandPublicPageDb('band')).toEqual({ slug: 'band' });
  expect(mockFrom).toHaveBeenCalledWith('v_act_public_page_payload');
  expect(eq).toHaveBeenCalledWith('slug', 'band');
});

import { getActPublicPageDb, createActPublicPageDb, updateActPublicPageProfileDb, setActPublicPageVisibilityDb } from '@/lib/db/bandPublicPages';
const page = { act_id: 'a', slug: 'band', is_public: false, headline: null, body: null };
function query(data: unknown = page, error: unknown = null) {
  const q = { select: jest.fn(), eq: jest.fn(), insert: jest.fn(), update: jest.fn(), single: jest.fn(), maybeSingle: jest.fn() };
  for (const method of ['select', 'eq', 'insert', 'update'] as const) q[method].mockReturnValue(q);
  q.single.mockResolvedValue({ data, error });
  q.maybeSingle.mockResolvedValue({ data, error });
  mockFrom.mockReturnValue(q);
  return q;
}
it('reads an act page, including an absent page', async () => {
  const q = query();
  expect(await getActPublicPageDb('a')).toEqual(page);
  expect(mockFrom).toHaveBeenLastCalledWith('act_public_pages');
  expect(q.eq).toHaveBeenCalledWith('act_id', 'a');
  query(null);
  expect(await getActPublicPageDb('a')).toBeNull();
});
it('creates a private page', async () => {
  const q = query();
  expect(await createActPublicPageDb({ actId: 'a', slug: 'band' })).toEqual(page);
  expect(q.insert).toHaveBeenCalledWith({ act_id: 'a', slug: 'band', is_public: false, headline: null, body: null });
});
it('updates only the profile', async () => {
  const q = query();
  await updateActPublicPageProfileDb({ actId: 'a', headline: 'Hi', body: 'Body' });
  expect(q.update).toHaveBeenCalledWith({ headline: 'Hi', body: 'Body' });
  expect(q.eq).toHaveBeenCalledWith('act_id', 'a');
});
it('updates only visibility', async () => {
  const q = query();
  await setActPublicPageVisibilityDb({ actId: 'a', isPublic: true });
  expect(q.update).toHaveBeenCalledWith({ is_public: true });
  expect(q.eq).toHaveBeenCalledWith('act_id', 'a');
});
it.each(['profile', 'visibility'])('rejects zero-row %s updates', async kind => {
  query(null);
  await expect(kind === 'profile' ? updateActPublicPageProfileDb({ actId: 'a', headline: null, body: null }) : setActPublicPageVisibilityDb({ actId: 'a', isPublic: false })).rejects.toThrow();
});
it('propagates database errors', async () => {
  const error = { code: '42501' };
  query(null, error);
  await expect(getActPublicPageDb('a')).rejects.toEqual(error);
  await expect(createActPublicPageDb({ actId: 'a', slug: 'band' })).rejects.toEqual(error);
  await expect(updateActPublicPageProfileDb({ actId: 'a', headline: null, body: null })).rejects.toEqual(error);
  await expect(setActPublicPageVisibilityDb({ actId: 'a', isPublic: false })).rejects.toEqual(error);
});
