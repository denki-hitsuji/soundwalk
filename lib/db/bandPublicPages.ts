import type { ActPublicPageRow } from '@/lib/utils/actPublicPages';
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

const actPageColumns = 'act_id, slug, is_public, headline, body, updated_at';

export async function getActPublicPageDb(actId: string) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('act_public_pages').select(actPageColumns).eq('act_id', actId).maybeSingle();
  if (error) throw error;
  return data as ActPublicPageRow | null;
}

export async function createActPublicPageDb({ actId, slug }: { actId: string; slug: string }) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('act_public_pages')
    .insert({ act_id: actId, slug, is_public: false, headline: null, body: null })
    .select(actPageColumns).single();
  if (error) throw error;
  if (!data) throw new Error('Public page was not created');
  return data as ActPublicPageRow;
}

export async function updateActPublicPageProfileDb({ actId, headline, body }: {
  actId: string; headline: string | null; body: string | null;
}) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('act_public_pages').update({ headline, body })
    .eq('act_id', actId).select(actPageColumns).single();
  if (error) throw error;
  // RLSで更新対象が見えない場合も、保存成功として返してはいけない。
  if (!data) throw new Error('Public page was not updated');
  return data as ActPublicPageRow;
}

export async function setActPublicPageVisibilityDb({ actId, isPublic }: { actId: string; isPublic: boolean }) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from('act_public_pages').update({ is_public: isPublic })
    .eq('act_id', actId).select(actPageColumns).single();
  if (error) throw error;
  if (!data) throw new Error('Public page was not updated');
  return data as ActPublicPageRow;
}
