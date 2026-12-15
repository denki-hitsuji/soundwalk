import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReservationManager, type ReservationManagerProps } from '@/components/reservations/ReservationManager';
const props: ReservationManagerProps = {
  performanceId: 'p', slug: 'band', enabled: true, canEditEnabled: true,
  reservations: [
    { id: 'c', performance_id: 'p', name: '取消客', party_size: 10, email: null, message: null, status: 'canceled', created_at: '2026-12-15T01:00:00Z' },
    { id: 'a', performance_id: 'p', name: '観客A', party_size: 2, email: 'a@b.com', message: 'よろしく', status: 'active', created_at: '2026-12-15T02:00:00Z' },
    { id: 'b', performance_id: 'p', name: '観客B', party_size: 3, email: null, message: null, status: 'active', created_at: '2026-12-15T03:00:00Z' },
  ], onSetEnabled: jest.fn(), onSetStatus: jest.fn(),
};
beforeEach(() => jest.clearAllMocks());
it('counts only active reservations and places canceled rows last', () => {
  render(<ReservationManager {...props} />);
  expect(screen.getByText('合計 2 組 5 名')).toBeInTheDocument();
  const rows = screen.getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('観客A'); expect(rows[2]).toHaveTextContent('取消客');
  expect(screen.getByText('取消客 / 10名').parentElement).toHaveClass('line-through');
});
it('disables settings without public page and shows empty state', () => {
  render(<ReservationManager {...props} slug={null} reservations={[]} />);
  expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText('予約フォームを使うには、この名義の公開ページを有効にしてください')).toBeInTheDocument();
  expect(screen.queryByText('URLをコピー')).not.toBeInTheDocument();
  expect(screen.getByText('まだ予約はありません')).toBeInTheDocument();
});
it('restricts toggle to performance creator', () => {
  render(<ReservationManager {...props} canEditEnabled={false} />);
  expect(screen.getByRole('checkbox')).toBeDisabled();
});
it('calls callbacks for cancellation, restore and toggle', async () => {
  render(<ReservationManager {...props} />);
  fireEvent.click(screen.getAllByText('取り消し')[0]);
  await waitFor(() => expect(props.onSetStatus).toHaveBeenCalledWith('a', 'canceled'));
  fireEvent.click(screen.getByText('復元'));
  await waitFor(() => expect(props.onSetStatus).toHaveBeenCalledWith('c', 'active'));
  fireEvent.click(screen.getByRole('checkbox'));
  await waitFor(() => expect(props.onSetEnabled).toHaveBeenCalledWith(false));
});
it('copies configured public URL', async () => {
  process.env.NEXT_PUBLIC_SITE_URL = 'https://soundwalk.example/';
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<ReservationManager {...props} />);
  fireEvent.click(screen.getByText('URLをコピー'));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://soundwalk.example/bands/band/reserve/p'));
  delete process.env.NEXT_PUBLIC_SITE_URL;
});
