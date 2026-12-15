const mockFrom = jest.fn();
const mockClient = jest.fn(async () => ({ from: mockFrom }));
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: () => mockClient() }));
jest.mock('@/lib/auth/session.server', () => ({ getCurrentUser: jest.fn() }));
jest.mock('@/lib/api/acts', () => ({ getMyActs: jest.fn() }));
import { getMySongsDb, getSongsByActIdsDb, getSongByIdDb, updateSongAttributesDb, updateSongDb, type SongRow } from '@/lib/db/songs';
function query(result: object) {
  const q = { select: jest.fn(), eq: jest.fn(), in: jest.fn(), order: jest.fn(), maybeSingle: jest.fn(), update: jest.fn(), then: (resolve: (r: object) => unknown) => Promise.resolve(result).then(resolve) };
  for (const method of ['select', 'eq', 'in', 'order', 'maybeSingle', 'update'] as const) q[method].mockReturnValue(q);
  mockFrom.mockReturnValue(q);
  return q;
}
beforeEach(() => jest.clearAllMocks());
it('selects memo, status and key in both list queries', async () => {
  const q = query({ data: [] });
  await getSongsByActIdsDb(['a']);
  await getMySongsDb('a');
  for (const [columns] of q.select.mock.calls) {
    expect(columns.split(', ')).toEqual(expect.arrayContaining(['memo', 'status', 'song_key']));
  }
  expect(q.in).toHaveBeenCalledWith('act_id', ['a']);
  expect(q.eq).toHaveBeenCalledWith('act_id', 'a');
});
it('does not query for empty acts', async () => {
  expect(await getSongsByActIdsDb([])).toEqual([]);
  expect(mockClient).not.toHaveBeenCalled();
});
it.each([{ data: null }, { error: { code: '22P02' } }])('returns null for missing/invalid song %j', async result => {
  const q = query(result);
  expect(await getSongByIdDb('missing')).toBeNull();
  expect(q.maybeSingle).toHaveBeenCalled();
});
it('propagates other database errors', async () => {
  const error = { code: 'broken' }; query({ error });
  await expect(getSongByIdDb('s')).rejects.toEqual(error);
});
it('updates only attributes and returns the updated row', async () => {
  const row = { id: 's', status: 'ready', song_key: 'G' } as SongRow;
  const q = query({ data: row });
  expect(await updateSongAttributesDb('s', { ...row, title: 'ignored' } as SongRow)).toEqual(row);
  expect(q.update).toHaveBeenCalledWith({ status: 'ready', song_key: 'G' });
  expect(q.eq).toHaveBeenCalledWith('id', 's');
});
it('rejects zero updated rows', async () => {
  query({ data: null });
  await expect(updateSongAttributesDb('s', { status: 'ready', song_key: null })).rejects.toThrow('曲を変更する権限がありません');
});
it('writes only title and memo for existing update', async () => {
  const q = query({});
  await updateSongDb({ id: 's', title: '曲', memo: 'メモ', status: 'shelved', song_key: 'G' } as SongRow);
  expect(q.update).toHaveBeenCalledWith({ title: '曲', memo: 'メモ' });
});
