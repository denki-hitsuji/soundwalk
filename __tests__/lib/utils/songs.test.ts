import { SONG_STATUSES, songStatusLabel, normalizeSongKey, validateSongKey, sortSongs, filterSongs } from '@/lib/utils/songs';
const songs = [
  { id: 'a', title: '朝', memo: 'Capo 2', status: 'ready' as const, created_at: '2026-01-01' },
  { id: 'b', title: '朝', memo: null, status: 'practicing' as const, created_at: '2026-02-01' },
  { id: 'c', title: '夜', memo: '練習', status: 'shelved' as const, created_at: null },
  { id: 'd', title: '朝', memo: null, status: 'ready' as const, created_at: null },
];
it('labels all statuses and normalizes keys', () => {
  expect(SONG_STATUSES.map(songStatusLabel)).toEqual(['持ち曲', '練習中', 'お休み']);
  expect(normalizeSongKey('  G  ')).toBe('G');
  expect(normalizeSongKey(' \n ')).toBeNull();
  expect(validateSongKey(null)).toBeNull();
  expect(validateSongKey('a'.repeat(20))).toBeNull();
  expect(validateSongKey('a'.repeat(21))).toBe('キーは20文字以内で入力してください');
  expect(validateSongKey('🎵'.repeat(20))).toBeNull();
});
it('sorts titles with newest ties and puts null dates last without mutation', () => {
  const original = [...songs];
  expect(sortSongs(songs, 'title').filter(s => s.title === '朝').map(s => s.id)).toEqual(['b', 'a', 'd']);
  expect(sortSongs(songs, 'title').map(s => s.title)).toEqual(songs.map(s => s.title).sort((a, b) => a.localeCompare(b, 'ja')));
  expect(sortSongs(songs, 'newest').map(s => s.id)).toEqual(['b', 'a', 'c', 'd']);
  expect(sortSongs(songs, 'oldest').map(s => s.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(sortSongs([songs[1], { ...songs[0], created_at: songs[1].created_at }], 'newest').map(s => s.id)).toEqual(['b', 'a']);
  expect(songs).toEqual(original);
});
it('combines case insensitive title/memo search and status', () => {
  expect(filterSongs(songs, { q: ' 朝 ', status: 'all' })).toHaveLength(3);
  expect(filterSongs(songs, { q: ' CAPO ', status: 'ready' })).toEqual([songs[0]]);
  expect(filterSongs(songs, { q: 'capo', status: 'practicing' })).toEqual([]);
  expect(filterSongs(songs, { q: '', status: 'shelved' })).toEqual([songs[2]]);
  expect(filterSongs(songs, { q: '', status: 'all' })).toEqual(songs);
});
