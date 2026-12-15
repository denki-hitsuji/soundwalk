CREATE TABLE IF NOT EXISTS public.prep_task_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  act_id uuid REFERENCES public.acts(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 60),
  offset_days integer NOT NULL CHECK (offset_days BETWEEN -365 AND 30),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS prep_task_templates_profile_id_idx ON public.prep_task_templates(profile_id);
ALTER TABLE public.prep_task_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS prep_task_templates_self ON public.prep_task_templates;
CREATE POLICY prep_task_templates_self ON public.prep_task_templates FOR ALL TO authenticated
  USING (profile_id = auth.uid()) WITH CHECK (profile_id = auth.uid());
REVOKE ALL ON public.prep_task_templates FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prep_task_templates TO authenticated;

ALTER TABLE public.performance_prep_tasks
  ADD COLUMN IF NOT EXISTS label text CHECK (char_length(label) <= 60),
  ADD COLUMN IF NOT EXISTS offset_days integer,
  ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES public.prep_task_templates(id) ON DELETE SET NULL;
UPDATE public.performance_prep_tasks SET offset_days = CASE task_key
  WHEN 'announce_2w' THEN -14 WHEN 'announce_1w' THEN -7 WHEN 'announce_1d' THEN -1 END
WHERE offset_days IS NULL AND task_key IN ('announce_2w', 'announce_1w', 'announce_1d');
ALTER TABLE public.musician_performances ADD COLUMN IF NOT EXISTS prep_generated_at timestamptz;
UPDATE public.musician_performances p SET prep_generated_at = now()
WHERE prep_generated_at IS NULL AND EXISTS (SELECT 1 FROM public.performance_prep_tasks t WHERE t.performance_id = p.id);

CREATE OR REPLACE FUNCTION public.sync_prep_task_due_dates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.event_date IS DISTINCT FROM OLD.event_date THEN
    UPDATE public.performance_prep_tasks SET due_date = NEW.event_date + offset_days
    WHERE performance_id = NEW.id AND offset_days IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_prep_task_due_dates() FROM PUBLIC;
DROP TRIGGER IF EXISTS trg_sync_prep_task_due_dates ON public.musician_performances;
CREATE TRIGGER trg_sync_prep_task_due_dates AFTER UPDATE OF event_date ON public.musician_performances
  FOR EACH ROW EXECUTE FUNCTION public.sync_prep_task_due_dates();

-- 既存ポリシーを保持したまま、登録者にも削除を許可する。
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'performance_prep_tasks' AND policyname = 'prep_tasks_delete_owner_or_active_member') THEN
    CREATE POLICY prep_tasks_delete_owner_or_active_member ON public.performance_prep_tasks FOR DELETE TO authenticated USING (
      EXISTS (SELECT 1 FROM public.musician_performances p WHERE p.id = performance_id AND (
        p.profile_id = auth.uid() OR EXISTS (
          SELECT 1 FROM public.act_members m WHERE m.act_id = p.act_id AND m.profile_id = auth.uid() AND m.status = 'active'
        )
      ))
    );
  END IF;
END $$;

INSERT INTO public.prep_task_templates (profile_id, label, offset_days, sort_order)
SELECT p.profile_id, d.label, d.offset_days, d.sort_order
FROM (SELECT DISTINCT profile_id FROM public.musician_performances) p
CROSS JOIN (VALUES ('告知（2週前）', -14, 0), ('告知（1週前）', -7, 1), ('告知（前日）', -1, 2)) d(label, offset_days, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.prep_task_templates t WHERE t.profile_id = p.profile_id);

-- 二つの更新の片方だけが成功しないよう、並べ替えは一つのトランザクションで行う。
CREATE OR REPLACE FUNCTION public.swap_prep_task_templates(first_id uuid, second_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE first_order integer; second_order integer;
BEGIN
  IF first_id = second_id THEN RAISE EXCEPTION 'Two different templates required'; END IF;
  PERFORM id FROM public.prep_task_templates WHERE id IN (first_id, second_id) AND profile_id = auth.uid() ORDER BY id FOR UPDATE;
  SELECT sort_order INTO first_order FROM public.prep_task_templates WHERE id = first_id AND profile_id = auth.uid();
  SELECT sort_order INTO second_order FROM public.prep_task_templates WHERE id = second_id AND profile_id = auth.uid();
  IF first_order IS NULL OR second_order IS NULL THEN RAISE EXCEPTION 'Template permission denied'; END IF;
  -- 同時追加などで同順位の場合も、上下操作で順序が変わるようにする。
  IF first_order = second_order THEN second_order := second_order + 1; END IF;
  UPDATE public.prep_task_templates SET sort_order = CASE id WHEN first_id THEN second_order ELSE first_order END
    WHERE id IN (first_id, second_id) AND profile_id = auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.swap_prep_task_templates(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.swap_prep_task_templates(uuid, uuid) TO authenticated;
