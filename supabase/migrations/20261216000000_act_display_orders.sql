CREATE TABLE IF NOT EXISTS public.act_display_orders (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  act_id uuid NOT NULL REFERENCES public.acts(id) ON DELETE CASCADE,
  sort_order integer NOT NULL,
  PRIMARY KEY (profile_id, act_id)
);
ALTER TABLE public.act_display_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS act_display_orders_self ON public.act_display_orders;
CREATE POLICY act_display_orders_self ON public.act_display_orders FOR ALL TO authenticated
  USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());
REVOKE ALL ON public.act_display_orders FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.act_display_orders TO authenticated;

-- 既存列と所有者権限を維持し、依存ビューを壊さず末尾にだけ列を追加する。
CREATE OR REPLACE VIEW public.v_my_acts AS
WITH mine AS (
  SELECT a.id AS act_id, a.name, a.act_type, a.owner_profile_id,
    true AS is_owner, true AS is_admin, 'owner'::text AS my_role
  FROM public.acts a
  WHERE a.owner_profile_id = auth.uid() AND a.deleted_at IS NULL
  UNION ALL
  SELECT a.id AS act_id, a.name, a.act_type, a.owner_profile_id,
    false AS is_owner, COALESCE(m.is_admin, false) AS is_admin, COALESCE(m.role, 'member'::text) AS my_role
  FROM public.act_members m JOIN public.acts a ON a.id = m.act_id
  WHERE m.profile_id = auth.uid() AND a.deleted_at IS NULL
), ranked AS (
  SELECT mine.*, row_number() OVER (PARTITION BY mine.act_id ORDER BY mine.is_owner DESC, mine.is_admin DESC) AS rn
  FROM mine
)
SELECT r.act_id AS id, r.name, r.act_type, r.owner_profile_id, r.is_owner, r.is_admin, r.my_role, o.sort_order
FROM ranked r
-- 所有者権限のビューではRLSに頼れないため、本人の順位だけを結合する。
LEFT JOIN public.act_display_orders o ON o.act_id = r.act_id AND o.profile_id = auth.uid()
WHERE r.rn = 1;

CREATE OR REPLACE FUNCTION public.set_my_act_order(act_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE current_profile_id uuid := auth.uid();
BEGIN
  IF current_profile_id IS NULL THEN RAISE EXCEPTION 'Login required'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(act_ids) id GROUP BY id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate act IDs';
  END IF;
  -- 別タブからの同時保存も、本人単位で置換全体を直列化する。
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(current_profile_id::text, 0));
  DELETE FROM public.act_display_orders WHERE profile_id = current_profile_id;
  INSERT INTO public.act_display_orders (profile_id, act_id, sort_order)
  SELECT current_profile_id, requested.id, (row_number() OVER (ORDER BY requested.position) - 1)::integer
  FROM unnest(act_ids) WITH ORDINALITY AS requested(id, position)
  JOIN public.v_my_acts mine ON mine.id = requested.id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_my_act_order(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_my_act_order(uuid[]) TO authenticated;
