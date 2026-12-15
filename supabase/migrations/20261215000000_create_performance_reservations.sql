ALTER TABLE public.musician_performances
  ADD COLUMN IF NOT EXISTS reservation_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.performance_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  performance_id uuid NOT NULL REFERENCES public.musician_performances(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  party_size integer NOT NULL CHECK (party_size BETWEEN 1 AND 10),
  email text CHECK (char_length(email) <= 254),
  message text CHECK (char_length(message) <= 500),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceled')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS performance_reservations_performance_id_idx ON public.performance_reservations(performance_id);
ALTER TABLE public.performance_reservations ENABLE ROW LEVEL SECURITY;

-- 公演自体のSELECT RLSにはオーナー条件がないため、権限判定だけを専用関数で行う。
-- 呼び出し元がユーザーIDを指定できないよう auth.uid() を関数内で評価する。
CREATE OR REPLACE FUNCTION public.can_manage_performance_reservations(target_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.musician_performances p
    WHERE p.id = target_id AND (
      p.profile_id = auth.uid()
      OR EXISTS (SELECT 1 FROM public.act_members m WHERE m.act_id = p.act_id AND m.profile_id = auth.uid() AND m.status = 'active')
      OR EXISTS (SELECT 1 FROM public.acts a WHERE a.id = p.act_id AND a.owner_profile_id = auth.uid())
    )
  );
$$;
REVOKE ALL ON FUNCTION public.can_manage_performance_reservations(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_performance_reservations(uuid) TO authenticated;
DROP POLICY IF EXISTS performance_reservations_select ON public.performance_reservations;
CREATE POLICY performance_reservations_select ON public.performance_reservations
  FOR SELECT TO authenticated USING (public.can_manage_performance_reservations(performance_id));
DROP POLICY IF EXISTS performance_reservations_update ON public.performance_reservations;
CREATE POLICY performance_reservations_update ON public.performance_reservations
  FOR UPDATE TO authenticated USING (public.can_manage_performance_reservations(performance_id))
  WITH CHECK (public.can_manage_performance_reservations(performance_id));
REVOKE ALL ON public.performance_reservations FROM anon, authenticated;
GRANT SELECT, UPDATE(status) ON public.performance_reservations TO authenticated;
GRANT ALL ON public.performance_reservations TO service_role;

-- 同時送信でも300件を超えないよう、公演単位で直列化して再確認する。
CREATE OR REPLACE FUNCTION public.enforce_performance_reservation_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'active' THEN
    PERFORM 1 FROM public.musician_performances WHERE id = NEW.performance_id FOR UPDATE;
    IF (SELECT count(*) FROM public.performance_reservations
        WHERE performance_id = NEW.performance_id AND status = 'active' AND id <> NEW.id) >= 300 THEN
      RAISE EXCEPTION 'Reservation limit reached';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_performance_reservation_limit() FROM PUBLIC;
DROP TRIGGER IF EXISTS performance_reservation_limit ON public.performance_reservations;
CREATE TRIGGER performance_reservation_limit BEFORE INSERT OR UPDATE OF status ON public.performance_reservations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_performance_reservation_limit();

CREATE OR REPLACE VIEW public.v_act_public_page_payload AS
 SELECT app.act_id,
    app.slug,
    app.is_public,
    jsonb_build_object('headline', app.headline, 'body', app.body, 'updated_at', app.updated_at, 'act_name', a.name, 'photo_url', a.photo_url, 'profile_link_url', a.profile_link_url, 'performances', ( SELECT COALESCE(jsonb_agg(jsonb_build_object('performance_id', p.id, 'event_id', p.event_id, 'event_date', p.event_date, 'venue_name', p.venue_name, 'open_time', COALESCE(e.open_time, p.open_time), 'start_time', COALESCE(e.start_time, p.start_time), 'charge', e.charge, 'event_title', COALESCE(e.title, ''::text), 'status', p.status, 'reservation_enabled', p.reservation_enabled) ORDER BY p.event_date), '[]'::jsonb) AS "coalesce"
           FROM musician_performances p
             LEFT JOIN events e ON e.id = p.event_id
          WHERE p.act_id = app.act_id AND p.event_date >= (now() AT TIME ZONE 'Asia/Tokyo'::text)::date AND p.event_date < (date_trunc('month'::text, (now() AT TIME ZONE 'Asia/Tokyo'::text)::date::timestamp with time zone) + '2 mons'::interval)::date AND (p.status = ANY (ARRAY['confirmed'::text, 'pending_reconfirm'::text])))) AS payload
   FROM act_public_pages app
     JOIN acts a ON a.id = app.act_id
  WHERE app.is_public = true;
