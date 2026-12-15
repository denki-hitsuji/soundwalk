const mockFrom = jest.fn();
jest.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ from: mockFrom }) }));
import { getBandPublicPageDb } from '@/lib/db/bandPublicPages';
it('reads public view by slug', async () => {
  const maybeSingle = jest.fn().mockResolvedValue({ data: { slug: 'band' }, error: null });
  const eq = jest.fn().mockReturnValue({ maybeSingle });
  mockFrom.mockReturnValue({ select: jest.fn().mockReturnValue({ eq }) });
  expect(await getBandPublicPageDb('band')).toEqual({ slug: 'band' });
  expect(mockFrom).toHaveBeenCalledWith('v_act_public_page_payload');
  expect(eq).toHaveBeenCalledWith('slug', 'band');
});
