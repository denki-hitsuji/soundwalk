import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AddSetlistItemForm } from '@/components/setlist/AddSetlistItemForm';
import { addSetlistItemAction } from '@/lib/api/setlistsAction';
import type { SongRow } from '@/lib/db/songs';
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/lib/api/setlistsAction', () => ({ addSetlistItemAction: jest.fn() }));
it('shows keys and keeps shelved songs selectable at the end with other order unchanged', async () => {
  const songs = [
    { id: 's', title: '休み', status: 'shelved', song_key: 'G' },
    { id: 'r', title: '持ち曲', status: 'ready', song_key: null },
    { id: 'p', title: '練習', status: 'practicing', song_key: 'Am' },
  ] as SongRow[];
  render(<AddSetlistItemForm performanceId="p" setlistId="l" actSongs={songs} />);
  expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['曲を選択...', '持ち曲', '練習（Am）', '休み（G）']);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 's' } });
  fireEvent.click(screen.getByRole('button', { name: '追加' }));
  await waitFor(() => expect(addSetlistItemAction).toHaveBeenCalledWith({ performanceId: 'p', setlistId: 'l', songId: 's', memo: null }));
  expect(songs[0].id).toBe('s');
});
