import SongDetailPage from '@/app/musician/songs/[songId]/page';
import { getSongById } from '@/lib/api/songs';
import { getMyActs } from '@/lib/api/acts';
jest.mock('@/app/musician/songs/[songId]/SongDetailClient', () => ({ __esModule: true, default: () => null }));
jest.mock('@/lib/api/songs', () => ({ getSongById: jest.fn() }));
jest.mock('@/lib/api/acts', () => ({ getMyActs: jest.fn(async () => [{ id: 'a', name: '名義' }]) }));
jest.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
beforeEach(() => jest.clearAllMocks());
it('returns 404 before looking up acts when the song is missing', async () => {
  jest.mocked(getSongById).mockResolvedValue(null);
  await expect(SongDetailPage({ params: Promise.resolve({ songId: 'missing' }) })).rejects.toThrow('NEXT_NOT_FOUND');
  expect(getMyActs).not.toHaveBeenCalled();
});
it('passes the song and its act to the client', async () => {
  const song = { id: 's', act_id: 'a', title: '曲', memo: null, status: 'ready' as const, song_key: 'G', created_at: null };
  jest.mocked(getSongById).mockResolvedValue(song);
  const result = await SongDetailPage({ params: Promise.resolve({ songId: 's' }) });
  expect(result.props.song).toEqual(song);
  expect(result.props.act).toEqual({ id: 'a', name: '名義' });
});
