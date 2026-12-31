BEGIN;
DO $$
DECLARE
  u uuid := gen_random_uuid();
  r uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  t uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id,email) VALUES (u,'progress@example.invalid');
  INSERT INTO public.recipes(id,user_id,title) VALUES (r,u,'Test');
  INSERT INTO public.recipe_cookidoo_adaptations(id,user_id,recipe_id,source_fingerprint,adapter_version,attempt_id)
    VALUES(a,u,r,'test','test',t);
  IF NOT public.reserve_cookidoo_adaptation(u,t) THEN RAISE EXCEPTION 'reservation'; END IF;
  IF public.reserve_cookidoo_adaptation(u,t) THEN RAISE EXCEPTION 'doublon'; END IF;
  UPDATE public.recipe_cookidoo_adaptations SET attempt_times=ARRAY[now()], status='needs_input' WHERE id=a;
  IF (SELECT request_count FROM public.cookidoo_preparation_rate_limit_buckets WHERE user_id=u AND scope='day') <> 0 THEN
    RAISE EXCEPTION 'précision décomptée';
  END IF;
  t := gen_random_uuid();
  UPDATE public.recipe_cookidoo_adaptations SET status='preparing', attempt_id=t WHERE id=a;
  IF EXISTS(SELECT 1 FROM public.recipe_cookidoo_adaptations WHERE id=a AND cardinality(attempt_times)>0) THEN
    RAISE EXCEPTION 'historique périmé';
  END IF;
  IF NOT public.reserve_cookidoo_adaptation(u,t) THEN RAISE EXCEPTION 'reprise'; END IF;
  UPDATE public.recipe_cookidoo_adaptations SET status='ready', adapted_recipe='{}' WHERE id=a;
  IF (SELECT request_count FROM public.cookidoo_preparation_rate_limit_buckets WHERE user_id=u AND scope='day') <> 1 THEN
    RAISE EXCEPTION 'succès non décompté';
  END IF;
  IF public.consume_cookidoo_preparation_quota(u) THEN RAISE EXCEPTION 'limite minute absente'; END IF;
  UPDATE public.cookidoo_preparation_rate_limit_buckets SET window_started_at=now()-interval '2 minutes'
    WHERE user_id=u AND scope='minute';
  t := gen_random_uuid();
  INSERT INTO public.recipe_cookidoo_adaptations(user_id,recipe_id,source_fingerprint,adapter_version,attempt_id)
    VALUES(u,r,'autre','test',t);
  IF NOT public.reserve_cookidoo_adaptation(u,t) THEN RAISE EXCEPTION 'nouvelle réservation'; END IF;
  UPDATE public.recipe_cookidoo_adaptations SET status='failed' WHERE attempt_id=t;
  UPDATE public.recipe_cookidoo_adaptations SET status='failed' WHERE attempt_id=t;
  IF (SELECT request_count FROM public.cookidoo_preparation_rate_limit_buckets WHERE user_id=u AND scope='day') <> 1 THEN
    RAISE EXCEPTION 'remboursement incorrect';
  END IF;
END $$;
ROLLBACK;
