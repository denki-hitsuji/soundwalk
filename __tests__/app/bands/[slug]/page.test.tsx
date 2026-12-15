import { render, screen } from '@testing-library/react';
import BandPublicPage from '@/app/bands/[slug]/page';
import { getBandPublicPageDb } from '@/lib/db/bandPublicPages';
jest.mock('@/lib/db/bandPublicPages', () => ({ getBandPublicPageDb: jest.fn() }));
jest.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));
it('links only enabled future performances and tolerates pre-migration payloads', async () => {
  const base = { event_date: '2099-03-15', status: 'confirmed', venue_name: '会場', open_time: null, start_time: null, charge: null };
  (getBandPublicPageDb as jest.Mock).mockResolvedValue({ payload: { act_name: 'バンド', performances: [
    { ...base, performance_id: 'enabled', reservation_enabled: true },
    { ...base, performance_id: 'disabled', reservation_enabled: false },
    { ...base, performance_id: 'old-payload' },
    { ...base, performance_id: 'past', reservation_enabled: true, event_date: '2000-01-01' },
  ] } });
  render(await BandPublicPage({ params: Promise.resolve({ slug: 'band' }) }));
  const links = screen.getAllByRole('link', { name: '予約する' });
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', '/bands/band/reserve/enabled');
});
