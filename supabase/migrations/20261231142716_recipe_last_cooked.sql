-- La mise à jour des favoris ou des métadonnées ne change pas l'ordre des cuissons.
alter table public.recipes add column last_cooked_at timestamptz;
