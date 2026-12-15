jest.mock('@/lib/db/songs', () => ({ updateSongAttributesDb: jest.fn() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('next/navigation', () => ({ redirect: jest.fn() }));
import { updateSongAttributesAction } from '@/lib/api/songsAction';
import { updateSongAttributesDb } from '@/lib/db/songs';
import { revalidatePath } from 'next/cache';
import type { SongStatus } from '@/lib/utils/songs';
beforeEach(() => jest.clearAllMocks());
it.each(['unknown', '', null])('rejects invalid status %s', async status => {
  await expect(updateSongAttributesAction('s', { status: status as SongStatus, song_key: null })).rejects.toThrow('状態');
  expect(updateSongAttributesDb).not.toHaveBeenCalled();
});
it.each([['  G  ', 'G'], ['   ', null], [null, null]])('normalizes %s', async (raw, expected) => {
  await updateSongAttributesAction('s', { status: 'practicing', song_key: raw });
  expect(updateSongAttributesDb).toHaveBeenCalledWith('s', { status: 'practicing', song_key: expected });
  expect(revalidatePath).toHaveBeenCalledWith('/musician/songs');
});
it('validates normalized key length', async () => {
  await expect(updateSongAttributesAction('s', { status: 'ready', song_key: 'x'.repeat(21) })).rejects.toThrow('キーは20文字以内で入力してください');
  expect(updateSongAttributesDb).not.toHaveBeenCalled();
  await updateSongAttributesAction('s', { status: 'ready', song_key: ' ' + 'x'.repeat(20) + ' ' });
  expect(updateSongAttributesDb).toHaveBeenCalled();
});
