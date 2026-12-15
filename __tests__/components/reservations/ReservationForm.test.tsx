import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReservationForm } from '@/components/reservations/ReservationForm';
import { createReservationAction } from '@/lib/api/reservationsAction';
jest.mock('@/lib/api/reservationsAction', () => ({ createReservationAction: jest.fn() }));
beforeEach(() => jest.clearAllMocks());
const props = { slug: 'band', performanceId: 'p', performanceLabel: 'バンド 12/15 @ 会場' };
it('rejects missing required input', async () => {
  render(<ReservationForm {...props} />);
  fireEvent.click(screen.getByRole('button', { name: '予約する' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('お名前');
  expect(createReservationAction).not.toHaveBeenCalled();
});
it('shows receipt on success and prevents duplicate submission', async () => {
  let resolve!: (result: { ok: true }) => void;
  (createReservationAction as jest.Mock).mockReturnValue(new Promise(r => { resolve = r; }));
  const { container } = render(<ReservationForm {...props} />);
  fireEvent.change(screen.getByLabelText('お名前（必須）'), { target: { value: ' 観客 ' } });
  fireEvent.change(screen.getByLabelText('人数（必須）'), { target: { value: '2' } });
  fireEvent.submit(container.querySelector('form')!);
  expect(screen.getByRole('button', { name: '送信中…' })).toBeDisabled();
  fireEvent.submit(container.querySelector('form')!);
  expect(createReservationAction).toHaveBeenCalledTimes(1);
  await act(async () => { resolve({ ok: true }); });
  expect(screen.getByRole('status')).toHaveTextContent('ご予約を受け付けました');
  expect(screen.getByRole('status')).toHaveTextContent('観客 様 / 2名');
  expect(screen.getByRole('status')).toHaveTextContent(props.performanceLabel);
  expect(screen.getByRole('status')).toHaveTextContent('当日、受付でお名前をお伝えください');
  expect(container.querySelector('form')).toBeNull();
});
it('displays server errors and allows retry after network failure', async () => {
  (createReservationAction as jest.Mock).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ ok: false, error: '受付終了' });
  render(<ReservationForm {...props} />);
  fireEvent.change(screen.getByLabelText('お名前（必須）'), { target: { value: '客' } });
  fireEvent.click(screen.getByRole('button', { name: '予約する' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('通信');
  fireEvent.click(screen.getByRole('button', { name: '予約する' }));
  expect(await screen.findByText('受付終了')).toBeInTheDocument();
});
