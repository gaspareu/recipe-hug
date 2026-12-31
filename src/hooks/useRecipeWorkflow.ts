import { useEffect, useRef } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/components/ui/sonner';
import { useAuth } from './useAuth';
import { parseRecipe } from './useRecipes';
import type { Recipe } from '@/types/recipe';

const cookingKey = ['recipe-cooking'];

export function useLatestTestedRecipe() {
  const { user } = useAuth();
  const cooking = useIsMutating({ mutationKey: cookingKey });
  const result = useQuery({
    queryKey: ['recipes', 'latest-tested', user?.id],
    enabled: !!user && !cooking,
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase.from('recipes')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'tested')
        .order('last_cooked_at', { ascending: false, nullsFirst: false })
        // À défaut d'historique pour les anciennes recettes.
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ? parseRecipe(data) : null;
    },
  });
  return cooking || result.isFetching ? undefined : result.data ?? undefined;
}

type Transition =
  | { id: string; status: 'tested' }
  | { id: string; status: 'validated' | 'draft'; cookedAt?: string | null };

export function useRecipeWorkflow(onSaved?: (recipe: Recipe) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: cookingKey,
    mutationFn: async (change: Transition) => {
      // PostgreSQL interprète « now » avec l'horloge du serveur.
      const patch: Pick<Recipe, 'status' | 'last_cooked_at'> = change.status === 'tested'
        ? { status: change.status, last_cooked_at: 'now' }
        : { status: change.status };
      let query = supabase.from('recipes').update<Pick<Recipe, 'status'>>(patch).eq('id', change.id);
      if (change.status !== 'tested') {
        // Ne pas valider une autre cuisson depuis une question restée ouverte.
        query = query.eq('status', 'tested');
        query = change.cookedAt
          ? query.filter('last_cooked_at', 'eq', change.cookedAt)
          : query.filter('last_cooked_at', 'is', 'null');
      }
      const { data, error } = await query.select().single();
      if (error) throw error;
      return parseRecipe(data);
    },
    onSuccess: recipe => {
      onSaved?.(recipe);
      client.setQueryData(['recipe', recipe.id], recipe);
      client.setQueryData<Recipe[]>(['recipes'], list =>
        list?.map(item => item.id === recipe.id ? recipe : item));
    },
    onError: () => toast('Impossible de mettre à jour le statut de la recette.'),
    onSettled: () => client.invalidateQueries({ queryKey: ['recipes'] }),
  });
}

export function useMarkCooking(id?: string, onSaved?: (recipe: Recipe) => void) {
  const { mutate } = useRecipeWorkflow(onSaved);
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!id || previous.current === id) return;
    previous.current = id;
    mutate({ id, status: 'tested' });
  }, [id, mutate]);
}
