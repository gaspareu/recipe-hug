-- Réserver une place pendant le calcul. Les limites de débit et de coût global
-- continuent à protéger le service même lorsqu’une adaptation échoue.
ALTER TABLE public.recipe_cookidoo_adaptations
  ADD COLUMN attempt_times timestamptz[] NOT NULL DEFAULT '{}',
  ADD COLUMN quota_window timestamptz;

CREATE FUNCTION public.reserve_cookidoo_adaptation(p_user_id uuid, p_attempt_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE a public.recipe_cookidoo_adaptations;
BEGIN
  SELECT * INTO a FROM public.recipe_cookidoo_adaptations
    WHERE user_id = p_user_id AND attempt_id = p_attempt_id AND status = 'preparing' FOR UPDATE;
  IF NOT FOUND OR a.quota_window IS NOT NULL THEN RETURN false; END IF;
  IF NOT public.consume_cookidoo_preparation_quota(p_user_id) THEN RETURN false; END IF;
  UPDATE public.recipe_cookidoo_adaptations SET quota_window = (
    SELECT window_started_at FROM public.cookidoo_preparation_rate_limit_buckets
    WHERE bucket_key = 'user:' || p_user_id::text AND scope = 'day'
  ) WHERE id = a.id;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.reserve_cookidoo_adaptation(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cookidoo_adaptation(uuid,uuid) TO service_role;

CREATE FUNCTION public.finish_cookidoo_reservation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.attempt_id <> OLD.attempt_id THEN NEW.attempt_times := '{}'; END IF;
  IF OLD.quota_window IS NOT NULL AND (NEW.status <> 'preparing' OR NEW.attempt_id <> OLD.attempt_id) THEN
    IF NEW.status <> 'ready' THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('recipe-hug:cookidoo-preparation', 0));
      UPDATE public.cookidoo_preparation_rate_limit_buckets
        SET request_count = greatest(0, request_count - 1)
        WHERE bucket_key = 'user:' || OLD.user_id::text AND scope = 'day'
          AND window_started_at = OLD.quota_window;
    END IF;
    NEW.quota_window := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.finish_cookidoo_reservation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER cookidoo_finish_reservation BEFORE UPDATE OF status, attempt_id
ON public.recipe_cookidoo_adaptations FOR EACH ROW EXECUTE FUNCTION public.finish_cookidoo_reservation();
