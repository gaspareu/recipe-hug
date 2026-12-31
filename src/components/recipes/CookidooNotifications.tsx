import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import type { CookidooState } from '@/hooks/useCookidooExport';
import { toast } from '@/components/ui/sonner';

export function CookidooNotifications() {
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const pending = new Map<string, string>();
    const cache = client.getQueryCache();
    function observe(recipeId: string, value?: CookidooState) {
      const current = value?.adaptation;
      if (current?.status === 'preparing') {
        pending.set(recipeId, current.id);
        return;
      }
      const tracked = pending.get(recipeId);
      pending.delete(recipeId);
      if (!current || tracked !== current.id) return;
      const options = {
        description: current.recipe?.title,
        action: { label: 'Voir la recette', onClick: () => navigate('/recipes/' + recipeId) },
      };
      if (current.status === 'ready') toast.success('Version Cookidoo prête', options);
      else toast.warning(current.status === 'needs_input' ? 'Cookidoo demande une précision' : 'Adaptation Cookidoo à reprendre', options);
    }
    const prefix = ['cookidoo-recipe', userId];
    for (const [key, data] of client.getQueriesData<CookidooState>({ queryKey: prefix })) {
      observe(String(key[2]), data);
    }
    const unsubscribe = cache.subscribe(event => {
      const [name, owner, id] = event.query.queryKey;
      if (name !== prefix[0] || owner !== userId || typeof id !== 'string') return;
      if (event.type === 'removed') pending.delete(id);
      if (event.type === 'updated' && event.action.type === 'success') {
        observe(id, event.query.state.data as CookidooState);
      }
    });
    // Sur la fiche, le hook assure déjà le suivi toutes les deux secondes.
    const timer = window.setInterval(() => {
      for (const id of pending.keys()) {
        void client.refetchQueries({ queryKey: [...prefix, id], type: 'inactive', exact: true }, { cancelRefetch: false });
      }
    }, 4000);
    return () => { unsubscribe(); window.clearInterval(timer); };
  }, [client, navigate, userId]);
  return null;
}
