import { revalidatePath } from 'next/cache';
import { createActPublicPageDb, getActPublicPageDb, setActPublicPageVisibilityDb, updateActPublicPageProfileDb } from '@/lib/db/bandPublicPages';
import { createActPublicPageAction, getActPublicPageAction, saveActPublicPageProfileAction, setActPublicPageVisibilityAction } from '@/lib/api/actPublicPagesAction';
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/db/bandPublicPages', () => ({ createActPublicPageDb: jest.fn(), getActPublicPageDb: jest.fn(), setActPublicPageVisibilityDb: jest.fn(), updateActPublicPageProfileDb: jest.fn() }));
const page = { act_id: 'a', slug: 'band', is_public: false, headline: null, body: null };
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  for (const fn of [createActPublicPageDb, getActPublicPageDb, setActPublicPageVisibilityDb, updateActPublicPageProfileDb]) jest.mocked(fn).mockResolvedValue(page);
});
afterEach(() => jest.restoreAllMocks());
it('returns the loaded page or absence', async () => {
  expect(await getActPublicPageAction('a')).toEqual({ ok: true, page });
  jest.mocked(getActPublicPageDb).mockResolvedValue(null);
  expect(await getActPublicPageAction('a')).toEqual({ ok: true, page: null });
});
it.each(['ab', '_abc', 'ABC', 'a-b', 'a'.repeat(31), '', ' abc', '日本語'])('validates slug %s on the server', async slug => {
  expect(await createActPublicPageAction({ actId: 'a', slug })).toEqual({ ok: false, error: expect.any(String) });
  expect(createActPublicPageDb).not.toHaveBeenCalled();
});
it.each(['abc', 'a_1', 'a'.repeat(30)])('accepts valid slug %s', async slug => {
  expect(await createActPublicPageAction({ actId: 'a', slug })).toEqual({ ok: true, page });
  expect(createActPublicPageDb).toHaveBeenCalledWith({ actId: 'a', slug });
});
it('translates duplicate errors', async () => {
  jest.mocked(createActPublicPageDb).mockRejectedValue({ code: '23505', message: 'private detail' });
  expect(await createActPublicPageAction({ actId: 'a', slug: 'band' })).toEqual({ ok: false, error: 'このURLの末尾は既に使われています。' });
});
it.each(['true', 1, null])('rejects non-boolean visibility %s', async isPublic => {
  expect(await setActPublicPageVisibilityAction({ actId: 'a', isPublic: isPublic as unknown as boolean })).toEqual({ ok: false, error: expect.any(String) });
  expect(setActPublicPageVisibilityDb).not.toHaveBeenCalled();
});
it('saves only normalized profile fields and revalidates the returned slug', async () => {
  expect(await saveActPublicPageProfileAction({ actId: 'a', headline: ' Hi ', body: ' Body ' })).toEqual({ ok: true, page });
  expect(updateActPublicPageProfileDb).toHaveBeenCalledWith({ actId: 'a', headline: 'Hi', body: ' Body ' });
  expect(revalidatePath).toHaveBeenCalledWith('/bands/band');
  await saveActPublicPageProfileAction({ actId: 'a', headline: ' ', body: ' ' });
  expect(updateActPublicPageProfileDb).toHaveBeenLastCalledWith({ actId: 'a', headline: null, body: null });
});
it.each([true, false])('saves visibility %s and revalidates', async isPublic => {
  expect(await setActPublicPageVisibilityAction({ actId: 'a', isPublic })).toEqual({ ok: true, page });
  expect(setActPublicPageVisibilityDb).toHaveBeenCalledWith({ actId: 'a', isPublic });
  expect(revalidatePath).toHaveBeenCalledWith('/bands/band');
});
it.each(['get', 'create', 'profile', 'visibility'])('returns unexpected %s failures as safe values', async kind => {
  const error = new Error('private detail');
  for (const fn of [createActPublicPageDb, getActPublicPageDb, setActPublicPageVisibilityDb, updateActPublicPageProfileDb]) jest.mocked(fn).mockRejectedValue(error);
  const result = await (kind === 'get' ? getActPublicPageAction('a') : kind === 'create' ? createActPublicPageAction({ actId: 'a', slug: 'band' }) : kind === 'profile' ? saveActPublicPageProfileAction({ actId: 'a', headline: '', body: '' }) : setActPublicPageVisibilityAction({ actId: 'a', isPublic: true }));
  expect(result).toEqual({ ok: false, error: expect.not.stringContaining('private detail') });
  expect(console.error).toHaveBeenCalled();
  expect(revalidatePath).not.toHaveBeenCalled();
});
