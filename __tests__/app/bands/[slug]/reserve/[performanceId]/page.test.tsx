import { render, screen } from '@testing-library/react';
import ReservationPage, { generateMetadata } from '@/app/bands/[slug]/reserve/[performanceId]/page';
import { getPublicReservationTargetDb } from '@/lib/db/reservations';
jest.mock('@/lib/db/reservations', () => ({ getPublicReservationTargetDb: jest.fn() }));
jest.mock('@/lib/api/reservationsAction', () => ({ createReservationAction: jest.fn() }));
jest.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));
const params = Promise.resolve({ slug: 'band', performanceId: 'p' });
const target = { act_name: 'バンド', event_date: '2099-03-15', venue_name: '会場', open_time: '18:00', start_time: '19:00', event_title: '企画', charge: 0, reservation_enabled: true, status: 'confirmed' };
beforeEach(() => jest.resetAllMocks());
it('renders a distant performance and generates its title', async () => {
  (getPublicReservationTargetDb as jest.Mock).mockResolvedValue(target);
  render(await ReservationPage({ params }));
  expect(screen.getByRole('button', { name: '予約する' })).toBeInTheDocument();
  expect(screen.getByText('OPEN 18:00')).toBeInTheDocument();
  expect(screen.getByText('CHARGE ¥0')).toBeInTheDocument();
  expect((await generateMetadata({ params })).title).toMatch(/バンド 2099\/03\/15.*ご予約/);
});
it.each([{ reservation_enabled: false }, { status: 'canceled' }, { event_date: '2000-01-01' }])('hides closed form %s', async override => {
  (getPublicReservationTargetDb as jest.Mock).mockResolvedValue({ ...target, ...override });
  render(await ReservationPage({ params }));
  expect(screen.queryByRole('button', { name: '予約する' })).not.toBeInTheDocument();
  expect(screen.getByText('この公演の予約受付は終了しました')).toBeInTheDocument();
});
it('returns notFound for unavailable targets', async () => {
  (getPublicReservationTargetDb as jest.Mock).mockResolvedValue(null);
  await expect(ReservationPage({ params })).rejects.toThrow('NOT_FOUND');
});
