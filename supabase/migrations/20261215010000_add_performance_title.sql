ALTER TABLE public.musician_performances ADD COLUMN IF NOT EXISTS title text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'musician_performances_title_length' AND conrelid = 'public.musician_performances'::regclass) THEN
    ALTER TABLE public.musician_performances ADD CONSTRAINT musician_performances_title_length CHECK (char_length(title) <= 100);
  END IF;
END;
$$;

CREATE OR REPLACE VIEW public.v_my_performances AS
 SELECT p.id, p.profile_id, p.act_id, p.event_date, p.open_time, p.start_time, p.venue_name, p.venue_id, p.memo, p.created_at, p.status, p.status_changed_at, p.status_reason, p.event_id, p.booking_id, p.offer_id,
    a.name AS act_name,
    COALESCE(e.title, p.title, ''::text) AS event_title
   FROM musician_performances p
     JOIN acts a ON a.id = p.act_id
     LEFT JOIN events e ON e.id = p.event_id
  WHERE is_act_member(p.act_id, auth.uid()) OR a.owner_profile_id = auth.uid();

CREATE OR REPLACE VIEW public.v_act_public_page_payload AS
 SELECT app.act_id,
    app.slug,
    app.is_public,
    jsonb_build_object('headline', app.headline, 'body', app.body, 'updated_at', app.updated_at, 'act_name', a.name, 'photo_url', a.photo_url, 'profile_link_url', a.profile_link_url, 'performances', ( SELECT COALESCE(jsonb_agg(jsonb_build_object('performance_id', p.id, 'event_id', p.event_id, 'event_date', p.event_date, 'venue_name', p.venue_name, 'open_time', COALESCE(e.open_time, p.open_time), 'start_time', COALESCE(e.start_time, p.start_time), 'charge', COALESCE(e.charge, pd.customer_charge_yen), 'event_title', COALESCE(e.title, p.title, ''::text), 'status', p.status, 'reservation_enabled', p.reservation_enabled) ORDER BY p.event_date), '[]'::jsonb) AS "coalesce"
           FROM musician_performances p
             LEFT JOIN events e ON e.id = p.event_id
             LEFT JOIN performance_details pd ON pd.performance_id = p.id
          WHERE p.act_id = app.act_id AND p.event_date >= (now() AT TIME ZONE 'Asia/Tokyo'::text)::date AND p.event_date < (date_trunc('month'::text, (now() AT TIME ZONE 'Asia/Tokyo'::text)::date::timestamp with time zone) + '2 mons'::interval)::date AND (p.status = ANY (ARRAY['confirmed'::text, 'pending_reconfirm'::text])))) AS payload
   FROM act_public_pages app
     JOIN acts a ON a.id = app.act_id
  WHERE app.is_public = true;
