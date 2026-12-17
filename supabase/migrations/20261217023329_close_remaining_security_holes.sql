-- Soundwalk: 残りのセキュリティの穴をふさぐ（2026-12-17 本番適用済み: migration close_remaining_security_holes）
-- 対象: Supabase project tteglutuynkcapoqjipa
-- 方針:
--   * 「渡されたユーザーID」ではなく auth.uid() で本人確認する（アプリは常に自分のIDを渡しているので、アプリ側の変更は不要）
--   * 未ログイン(anon)からは操作系の関数を呼べなくする
--   * アプリが使っていない・中身が壊れている関数は、誰からも呼べなくする（削除はしない）
--   * v_my_* などのビューは「呼んだ人の権限」で動かし、表の RLS を効かせる
--   * 公開バンドページ用ビューは、未ログインの訪問者が読む前提なので現状のまま（書き込み権限だけ外す）


------------------------------------------------------------------------------
-- 1. 所有者チェックのないアクト削除
------------------------------------------------------------------------------
create or replace function public.soft_delete_act(p_act_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_performance_ids uuid[];
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  -- 画面と同じく、削除できるのはオーナーだけ
  if not exists (
    select 1 from public.acts a
    where a.id = p_act_id and a.owner_profile_id = auth.uid()
  ) then
    raise exception 'forbidden';
  end if;

  update offers set status = 'canceled'
   where act_id = p_act_id and status not in ('canceled', 'rejected', 'withdrawn');

  delete from bookings where act_id = p_act_id;

  select array_agg(id) into v_performance_ids
  from musician_performances where act_id = p_act_id and event_id is null;

  if v_performance_ids is not null then
    delete from setlists where performance_id = any(v_performance_ids);
    delete from performance_prep_tasks where performance_id = any(v_performance_ids);
    delete from performance_attachments where performance_id = any(v_performance_ids);
    delete from performance_messages where performance_id = any(v_performance_ids);
    delete from performance_details where performance_id = any(v_performance_ids);
    delete from musician_performances where id = any(v_performance_ids);
  end if;

  update setlist_items set song_id = null
   where song_id in (select id from act_songs where act_id = p_act_id);
  delete from act_song_assets
   where act_song_id in (select id from act_songs where act_id = p_act_id);
  delete from act_songs where act_id = p_act_id;

  delete from act_members where act_id = p_act_id;
  delete from act_invites where act_id = p_act_id;
  delete from act_public_pages where act_id = p_act_id;
  delete from performance_prep_tasks where act_id = p_act_id;

  update acts set deleted_at = now() where id = p_act_id;
end;
$$;

------------------------------------------------------------------------------
-- 2. 渡されたIDを信じていた関数 → auth.uid() で確認
--    引数はアプリとの互換のため残す。渡された場合は auth.uid() と一致しないと拒否。
------------------------------------------------------------------------------
create or replace function public.organizer_cancel_performance(
  p_performance_id uuid, p_actor_profile_id uuid, p_reason text default 'ORGANIZER_CANCELED'::text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_event_id uuid;
  v_organizer_profile_id uuid;
begin
  if v_actor is null then raise exception 'not authenticated'; end if;
  if p_actor_profile_id is not null and p_actor_profile_id is distinct from v_actor then
    raise exception 'forbidden';
  end if;

  select event_id into v_event_id
  from public.musician_performances where id = p_performance_id for update;
  if not found then raise exception 'performance not found: %', p_performance_id; end if;
  if v_event_id is null then raise exception 'performance is not linked to an event'; end if;

  select organizer_profile_id into v_organizer_profile_id from public.events where id = v_event_id;
  if not found then raise exception 'event not found'; end if;
  if v_organizer_profile_id is distinct from v_actor then raise exception 'forbidden'; end if;

  update public.musician_performances
     set status = 'canceled', status_reason = p_reason, status_changed_at = now()
   where id = p_performance_id and status in ('pending_reconfirm', 'confirmed');

  insert into public.notification_events(type, event_id, payload)
  values ('PERFORMANCE_CANCELED_BY_ORGANIZER', v_event_id,
          jsonb_build_object('performance_id', p_performance_id, 'reason', p_reason, 'actor_profile_id', v_actor));
end;
$$;

create or replace function public.reconfirm_performance(p_performance_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_owner_profile_id uuid;
  v_event_id uuid;
begin
  if v_actor is null then raise exception 'not authenticated'; end if;
  if p_user_id is not null and p_user_id is distinct from v_actor then raise exception 'forbidden'; end if;

  select profile_id, event_id into v_owner_profile_id, v_event_id
  from public.musician_performances where id = p_performance_id for update;
  if not found then raise exception 'performance not found: %', p_performance_id; end if;
  if v_owner_profile_id is distinct from v_actor then raise exception 'forbidden'; end if;

  update public.musician_performances
     set status = 'confirmed', status_reason = 'RECONFIRMED', status_changed_at = now()
   where id = p_performance_id and status = 'pending_reconfirm';

  if v_event_id is not null then
    insert into public.notification_events(type, event_id, payload)
    values ('PERFORMANCE_RECONFIRMED', v_event_id,
            jsonb_build_object('performance_id', p_performance_id, 'profile_id', v_actor));
  end if;
end;
$$;

create or replace function public.decline_reconfirm_performance(p_performance_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_owner_profile_id uuid;
  v_event_id uuid;
begin
  if v_actor is null then raise exception 'not authenticated'; end if;
  if p_user_id is not null and p_user_id is distinct from v_actor then raise exception 'forbidden'; end if;

  select profile_id, event_id into v_owner_profile_id, v_event_id
  from public.musician_performances where id = p_performance_id for update;
  if not found then raise exception 'performance not found: %', p_performance_id; end if;
  if v_owner_profile_id is distinct from v_actor then raise exception 'forbidden'; end if;

  update public.musician_performances
     set status = 'canceled', status_reason = 'RECONFIRM_DECLINED', status_changed_at = now()
   where id = p_performance_id and status = 'pending_reconfirm';

  if v_event_id is not null then
    insert into public.notification_events(type, event_id, payload)
    values ('PERFORMANCE_RECONFIRM_DECLINED', v_event_id,
            jsonb_build_object('performance_id', p_performance_id, 'profile_id', v_actor));
  end if;
end;
$$;

-- 本体の処理は今のまま（events.updated_at が無いため、本番では現在も更新に失敗する既存不具合あり。別対応）
create or replace function public.update_event_core(
  p_event_id uuid, p_new_date date, p_new_venue_id uuid, p_changed_by_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_before jsonb;
  v_after jsonb;
  v_old_date date;
  v_old_venue_id uuid;
  v_organizer_profile_id uuid;
begin
  if v_actor is null then raise exception 'not authenticated'; end if;
  if p_changed_by_user_id is not null and p_changed_by_user_id is distinct from v_actor then
    raise exception 'forbidden';
  end if;

  select e.event_date, e.venue_id, e.organizer_profile_id
    into v_old_date, v_old_venue_id, v_organizer_profile_id
  from public.events e where e.id = p_event_id for update;
  if not found then raise exception 'event not found: %', p_event_id; end if;
  if v_organizer_profile_id is distinct from v_actor then raise exception 'forbidden'; end if;

  if v_old_date is not distinct from p_new_date and v_old_venue_id is not distinct from p_new_venue_id then
    return;
  end if;

  v_before := jsonb_build_object('date', v_old_date, 'venue_id', v_old_venue_id);

  update public.events
     set event_date = p_new_date, venue_id = p_new_venue_id, updated_at = now()
   where id = p_event_id;

  v_after := jsonb_build_object('date', p_new_date, 'venue_id', p_new_venue_id);

  insert into public.event_change_logs(event_id, changed_by_user_id, change_type, before, after)
  values (p_event_id, v_actor, 'EVENT_CORE_UPDATED', v_before, v_after);

  update public.offers
     set status = 'canceled', canceled_at = now(), canceled_reason = 'EVENT_CORE_CHANGED', status_changed_at = now()
   where event_id = p_event_id and (status is distinct from 'canceled');

  update public.bookings
     set status = 'canceled', canceled_at = now(), canceled_reason = 'EVENT_CORE_CHANGED', status_changed_at = now()
   where event_id = p_event_id and (status is distinct from 'canceled');

  update public.musician_performances
     set status = 'pending_reconfirm', status_reason = 'EVENT_CORE_CHANGED', status_changed_at = now(),
         event_date = (p_new_date at time zone 'Asia/Tokyo')::date, venue_id = p_new_venue_id
   where event_id = p_event_id and (status is distinct from 'pending_reconfirm');

  insert into public.notification_events(type, event_id, payload)
  values ('EVENT_CORE_CHANGED', p_event_id,
          jsonb_build_object('before', v_before, 'after', v_after, 'reason', 'EVENT_CORE_CHANGED', 'actor_profile_id', v_actor));
end;
$$;

------------------------------------------------------------------------------
-- 3. アプリが使っていない・中身が壊れている関数は、誰からも呼べなくする
--    （service_role と postgres からは引き続き呼べる。削除はしない）
------------------------------------------------------------------------------
revoke execute on function public.update_event_core(uuid, timestamptz, uuid, uuid) from public, anon, authenticated;       -- 権限チェックなし・events.date 参照で常に失敗
revoke execute on function public.accept_booking_and_create_performance(uuid, uuid) from public, anon, authenticated;     -- 存在しない列参照・未使用
revoke execute on function public.accept_offer_and_create_performance(uuid, uuid) from public, anon, authenticated;       -- 存在しない列参照・未使用
revoke execute on function public.create_offer_and_inbox_performance(uuid, uuid, uuid) from public, anon, authenticated;  -- events.date 参照・未使用
revoke execute on function public.update_personal_performance_core(uuid, uuid, date, uuid, text) from public, anon, authenticated; -- 渡されたIDを信用・未使用（4引数版を使用中）

-- トリガー専用の関数（直接呼ぶ用途はない）
revoke execute on function public.set_prep_task_act_id() from public, anon, authenticated;
revoke execute on function public.sync_prep_task_due_dates() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_performance_reservation_limit() from public, anon, authenticated;

------------------------------------------------------------------------------
-- 4. ログインしてから使う関数は、未ログインからは呼べなくする
------------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.soft_delete_act(uuid)',
    'public.organizer_cancel_performance(uuid, uuid, text)',
    'public.reconfirm_performance(uuid, uuid)',
    'public.decline_reconfirm_performance(uuid, uuid)',
    'public.update_event_core(uuid, date, uuid, uuid)',
    'public.update_personal_performance_core(uuid, date, uuid, text)',
    'public.create_offer_and_inbox_performance(uuid, uuid)',
    'public.create_act_invite(uuid, text, boolean, integer, integer)',
    'public.revoke_act_invite(text)',
    'public.accept_act_invite(text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
-- get_act_invite_public は招待ページ（未ログインでも開く）で使うので anon のまま。
-- is_active_act_member / is_active_act_admin / is_setlist_owner などの判定用関数は
-- RLS ポリシーの中で使われているため anon のまま（返すのは true/false のみ）。

------------------------------------------------------------------------------
-- 5. search_path 未設定の関数に固定値を入れる（中身は変えない）
------------------------------------------------------------------------------
alter function public.accept_booking_and_create_performance(uuid, uuid) set search_path = public;
alter function public.accept_offer_and_create_performance(uuid, uuid) set search_path = public;
alter function public.create_offer_and_inbox_performance(uuid, uuid) set search_path = public;
alter function public.create_offer_and_inbox_performance(uuid, uuid, uuid) set search_path = public;
alter function public.update_event_core(uuid, timestamptz, uuid, uuid) set search_path = public;
alter function public.update_personal_performance_core(uuid, date, uuid, text) set search_path = public;
alter function public.update_personal_performance_core(uuid, uuid, date, uuid, text) set search_path = public;
alter function public.is_setlist_owner(uuid) set search_path = public;
alter function public.set_prep_task_act_id() set search_path = public;
alter function public.is_act_member(uuid, uuid) set search_path = public;
alter function public.is_act_admin(uuid, uuid) set search_path = public;
alter function public.guard_act_profile_update() set search_path = public;
alter function public.extract_act_song_id_from_object_name(text) set search_path = public;
alter function public.touch_updated_at() set search_path = public;

------------------------------------------------------------------------------
-- 6. ビュー: 呼んだ人の権限で動かし、表の RLS を効かせる
------------------------------------------------------------------------------
alter view public.v_act_members           set (security_invoker = true);
alter view public.v_my_acts               set (security_invoker = true);
alter view public.v_my_act_select_options set (security_invoker = true);
alter view public.v_my_performances       set (security_invoker = true);
alter view public.v_my_setlist_items      set (security_invoker = true);

revoke all on public.v_act_members, public.v_my_acts, public.v_my_act_select_options,
              public.v_my_performances, public.v_my_setlist_items from anon, authenticated;
grant select on public.v_act_members, public.v_my_acts, public.v_my_act_select_options,
                public.v_my_performances, public.v_my_setlist_items to authenticated;

-- 公開バンドページ: 未ログインの訪問者が読む前提。公開設定のページと確定済みの出演だけを返す作りなので
-- 作成者権限のまま残し、書き込み系の権限だけ外す。
revoke all on public.v_act_public_page_payload from anon, authenticated;
grant select on public.v_act_public_page_payload to anon, authenticated;
comment on view public.v_act_public_page_payload is
  'Intentionally SECURITY DEFINER: public band page payload (is_public pages, confirmed performances only).';

-- オーナーが act_members に入っていないアクトが本番に 9 件あるため、
-- ビューを invoker にしてもオーナーがメンバー一覧・出演一覧を見られるように SELECT ポリシーを足す。
-- is_act_admin(uuid) は SECURITY DEFINER（オーナー or 管理者メンバーなら true）なので RLS の再帰は起きない。
drop policy if exists act_members_select_if_act_admin on public.act_members;
create policy act_members_select_if_act_admin on public.act_members
  for select to authenticated using (public.is_act_admin(act_id));

drop policy if exists mp_select_act_admin on public.musician_performances;
create policy mp_select_act_admin on public.musician_performances
  for select to authenticated using (act_id is not null and public.is_act_admin(act_id));

-- 同じ理由で、オーナーがセットリストを見られるようにする（今の本番データで困るものは無いが、将来の取りこぼし防止）
drop policy if exists setlists_select_act_admin on public.setlists;
create policy setlists_select_act_admin on public.setlists
  for select to authenticated using (exists (
    select 1 from public.musician_performances mp
    where mp.id = setlists.performance_id and mp.act_id is not null and public.is_act_admin(mp.act_id)));

drop policy if exists setlist_items_select_act_admin on public.setlist_items;
create policy setlist_items_select_act_admin on public.setlist_items
  for select to authenticated using (exists (
    select 1 from public.setlists s join public.musician_performances mp on mp.id = s.performance_id
    where s.id = setlist_items.setlist_id and mp.act_id is not null and public.is_act_admin(mp.act_id)));

------------------------------------------------------------------------------
-- 7. 出演承諾で枠が埋まったとき events.status を matched にする処理
--    （ミュージシャン本人は events を更新できないため、判定を DB 側で行う関数を用意）
------------------------------------------------------------------------------
create or replace function public.mark_event_matched_if_full(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max integer;
  v_status public.event_status;
  v_accepted integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  -- 呼べるのは主催側か、そのイベントに出演が決まったアクトのメンバーだけ
  if not (
    public.can_manage_event(p_event_id)
    or exists (
      select 1 from public.event_acts ea
      where ea.event_id = p_event_id and ea.status = 'accepted' and public.can_act_as(ea.act_id)
    )
  ) then
    raise exception 'forbidden';
  end if;

  select max_artists, status into v_max, v_status from public.events where id = p_event_id for update;
  if not found then raise exception 'event not found'; end if;
  if v_max is null or v_max <= 0 or v_status <> 'open' then return false; end if;

  select count(*) into v_accepted from public.event_acts where event_id = p_event_id and status = 'accepted';
  if v_accepted < v_max then return false; end if;

  update public.events set status = 'matched' where id = p_event_id and status = 'open';
  return true;
end;
$$;
revoke execute on function public.mark_event_matched_if_full(uuid) from public, anon;
grant execute on function public.mark_event_matched_if_full(uuid) to authenticated, service_role;

