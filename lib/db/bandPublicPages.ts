import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function getBandPublicPageDb(slug: string) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('v_act_public_page_payload').select('*').eq('slug', slug).maybeSingle();
  if (error) {
    console.error('public page load error', error);
    return null;
  }
  return data;
}
