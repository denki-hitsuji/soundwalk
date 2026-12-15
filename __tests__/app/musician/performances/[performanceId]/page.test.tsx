jest.mock("@/lib/db/performances", () => ({ ensureAndFetchPrepMapDb: jest.fn(async () => ({})) }));
import PerformanceDetailPage from '@/app/musician/performances/[performanceId]/page';
import { getMyPerformanceById } from '@/lib/api/performances';
import { getActById } from '@/lib/api/acts';
import { getReservationSettingsDb, getReservationsForPerformanceDb } from '@/lib/db/reservations';
jest.mock('@/app/musician/performances/[performanceId]/PerformanceDetailClient', () => ({ __esModule: true, default: () => null }));
jest.mock('@/lib/auth/session.server', () => ({ getCurrentUser: async () => ({ id: 'user' }) }));
jest.mock('@/lib/api/venues', () => ({ getMyOwnerVenues: async () => [] }));
jest.mock('@/lib/api/events', () => ({ getEventActs: jest.fn(), getEventById: jest.fn() }));
jest.mock('@/lib/api/acts', () => ({ getMyActs: jest.fn(async () => [{ id: "my-act", name: "My act" }]), getActById: jest.fn(), getAllActs: jest.fn() }));
jest.mock('@/lib/api/performances', () => ({ getMyPerformanceById: jest.fn(), getDetailsForPerformance: async () => null, getPerformanceAttachments: async () => [], getPerformanceMessages: async () => [] }));
jest.mock('@/lib/api/setlistsAction', () => ({ getSetlistByPerformanceId: async () => null, getSetlistItems: jest.fn() }));
jest.mock('@/lib/db/songs', () => ({ getSongsByActIdsDb: jest.fn() }));
jest.mock('@/lib/db/eventAttachments', () => ({ getEventAttachmentsDb: jest.fn() }));
jest.mock('@/lib/api/rehearsals', () => ({ getRehearsalsForPerformance: jest.fn() }));
jest.mock('@/lib/db/reservations', () => ({ getReservationSettingsDb: jest.fn(), getReservationsForPerformanceDb: jest.fn() }));
it('loads reservation settings separately and supports performances without an act', async () => {
  (getMyPerformanceById as jest.Mock).mockResolvedValue({ id: 'p', act_id: null, event_id: null, profile_id: 'user', event_date: '2026-12-15' });
  (getReservationSettingsDb as jest.Mock).mockResolvedValue({ slug: null, enabled: false });
  (getReservationsForPerformanceDb as jest.Mock).mockResolvedValue([]);
  const element = await PerformanceDetailPage({ params: Promise.resolve({ performanceId: 'p' }) });
  expect(element.props.reservationSettings).toEqual({ slug: null, enabled: false });
  expect(element.props.reservations).toEqual([]);
  expect(element.props.myActs).toEqual([{ id: "my-act", name: "My act" }]);
  expect(getActById).not.toHaveBeenCalled();
  expect(getReservationsForPerformanceDb).toHaveBeenCalledWith('p');
});

import { ensureAndFetchPrepMapDb } from "@/lib/db/performances";
it('loads generated or existing dynamic tasks for the detail props', async () => {
  const task = { id: 'task', task_key: 'custom:task', performance_id: 'p', label: '予約開始' };
  (ensureAndFetchPrepMapDb as jest.Mock).mockResolvedValue({ p: { 'custom:task': task } });
  const element = await PerformanceDetailPage({ params: Promise.resolve({ performanceId: 'p' }) });
  expect(ensureAndFetchPrepMapDb).toHaveBeenCalledWith({ performances: [expect.objectContaining({ id: 'p', profile_id: 'user' })] });
  expect(element.props.prepTasks).toEqual([task]);
});
