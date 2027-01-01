import type { Tables } from '@/integrations/supabase/types';
import { useDeferredValue } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { recipeMinutes } from '@/lib/recipe-duration';
import type { RecipeStatus, Step } from '@/types/recipe';

import { cravings } from '@/lib/book';

interface RecipeCardFilters {
  craving?: typeof cravings[number];
  search: string;
  entryKind?: 'preparation' | 'complete_dish' | null;
  status?: RecipeStatus;
  season?: string;
  favoritesOnly?: boolean;
  sort?: 'recent' | 'alpha' | 'favorites';
  titleOnly?: boolean;
}

const PAGE_SIZE = 24;

export function useRecipeCards(filters: RecipeCardFilters, enabled = true) {
  const { user } = useAuth();
  const search = useDeferredValue(filters.search.trim());
  const criteria = { ...filters, search };

  const result = useInfiniteQuery({
    queryKey: ['recipes', 'cards', user?.id, criteria],
    enabled: enabled && !!user,
    initialPageParam: 0,
    staleTime: 30_000,
    queryFn: async ({ pageParam, signal }) => {
      if (!user) throw new Error('Non authentifié');
      const columns = 'id,title,source_image_url,is_favorite';
      const table = supabase.from('recipes');
      const selection = criteria.titleOnly ? table.select(columns) : table.select(`${columns},status,steps,season,last_cooked_at`);
      let query = selection.eq('user_id', user.id);
      if (criteria.craving === 'Végétal') query = query.overlaps('nutrition_tags', ['végétarien', 'végan', 'vegan', 'végétalien']);
      if (criteria.craving === 'Mijoté') query = query.or('title.imatch.mijot|ragoût|daube|tajine|bourguignon|blanquette,ai_summary.imatch.mijot');
      if (criteria.craving === 'Sucré') query = query.or('title.imatch.gâteau|biscuit|clafoutis|brownie|chocolat|cookie|tiramisu|dessert|compote|muffin|pâtisserie,ai_summary.imatch.dessert|sucrée|pâtisserie');
      if (criteria.entryKind === null) query = query.is('entry_kind', null);
      else if (criteria.entryKind) query = query.eq('entry_kind', criteria.entryKind);
      if (criteria.status) query = query.eq('status', criteria.status);
      if (criteria.season) query = query.in('season', [criteria.season, 'toutes saisons']);
      if (criteria.favoritesOnly) query = query.eq('is_favorite', true);

      if (search) {
        // Construire le littéral PostgREST et son motif PostgreSQL en un passage.
        const encoded = search.replace(/[.*+?^${}()|[\]\\"]/g, character => {
          if (character === '\\') return '\\\\\\\\';
          if (character === '"') return '\\"';
          return '\\\\' + character;
        });
        const quoted = '"' + encoded + '"';
        const columns = criteria.titleOnly ? ['title'] : ['title', 'ai_summary', 'recipe_ingredient_names'];
        query = query.or(columns.map(column => `${column}.imatch.${quoted}`).join(','));
      }
      if (criteria.sort === 'alpha') query = query.order('title');
      if (criteria.sort === 'favorites') query = query.order('is_favorite', { ascending: false, nullsFirst: false });
      if (criteria.sort !== 'alpha') query = query.order('updated_at', { ascending: false, nullsFirst: false });

      const { data, error } = await query.order('id').range(pageParam, pageParam + PAGE_SIZE).abortSignal(signal);
      if (error) throw error;
      const rows = data.slice(0, PAGE_SIZE).map(row => {
        const details: Partial<Tables<'recipes'>> & { last_cooked_at?: string | null } = row;
        const minutes = recipeMinutes(Array.isArray(details?.steps) ? details.steps as unknown as Step[] : []);
        return {
          id: row.id, title: row.title, is_favorite: row.is_favorite, source_image_url: row.source_image_url,
          minutes, season: details?.season, status: details?.status, last_cooked_at: details.last_cooked_at,
        };
      }).filter(row => criteria.craving !== 'Express' || (row.minutes !== null && row.minutes <= 30));
      return { rows, next: data.length > PAGE_SIZE ? pageParam + PAGE_SIZE : undefined };
    },
    getNextPageParam: page => page.next,
  });

  return { ...result, isSearchPending: search !== filters.search.trim() };
}
