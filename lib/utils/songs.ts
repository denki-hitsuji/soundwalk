export const SONG_STATUSES = ['ready', 'practicing', 'shelved'] as const;
export type SongStatus = typeof SONG_STATUSES[number];
export function songStatusLabel(status: SongStatus): string {
  return { ready: '持ち曲', practicing: '練習中', shelved: 'お休み' }[status];
}

export const SONG_KEY_MAX = 20;
export function normalizeSongKey(raw: string): string | null {
  return raw.trim() || null;
}
export function validateSongKey(key: string | null): string | null {
  return key !== null && Array.from(key).length > SONG_KEY_MAX
    ? 'キーは20文字以内で入力してください' : null;
}

export type SongSort = 'title' | 'newest' | 'oldest';
type SortableSong = { title: string; created_at: string | null };
export function sortSongs<T extends SortableSong>(songs: T[], sort: SongSort): T[] {
  const byDate = (a: T, b: T, ascending: boolean) => {
    if (a.created_at === null) return b.created_at === null ? 0 : 1;
    if (b.created_at === null) return -1;
    const difference = Date.parse(a.created_at) - Date.parse(b.created_at);
    return ascending ? difference : -difference;
  };
  return [...songs].sort((a, b) => sort === 'title'
    ? a.title.localeCompare(b.title, 'ja') || byDate(a, b, false)
    : byDate(a, b, sort === 'oldest'));
}

export function filterSongs<T extends { title: string; memo: string | null; status: SongStatus }>(
  songs: T[], { q, status }: { q: string; status: 'all' | SongStatus },
): T[] {
  const query = q.trim().toLowerCase();
  return songs.filter(song => (status === 'all' || song.status === status) &&
    (song.title.toLowerCase().includes(query) || (song.memo ?? '').toLowerCase().includes(query)));
}
