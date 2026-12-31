import { fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { createQueryWrapper, renderWithQueryClient } from '@/test/query-client';
import { createQueryBuilder } from '@/test/supabase-mock';
import { useLatestTestedRecipe, useMarkCooking } from '@/hooks/useRecipeWorkflow';
import { parseRecipe } from '@/hooks/useRecipes';
import { RecipeReview } from './RecipeReview';

const { from, navigate } = vi.hoisted(() => ({ from: vi.fn(), navigate: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user' } }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => navigate }));

const recipe = parseRecipe({
  id: 'a', title: 'Tarte', status: 'tested', last_cooked_at: '2026-03-02', updated_at: '2026-03-02',
});

beforeEach(() => vi.clearAllMocks());

it('demande uniquement la dernière cuisson testée du compte connecté', async () => {
  const query = createQueryBuilder({ data: recipe, error: null });
  from.mockReturnValue(query);
  const { result } = renderHook(useLatestTestedRecipe, { wrapper: createQueryWrapper() });
  await waitFor(() => expect(result.current?.id).toBe(recipe.id));
  expect(query.eq).toHaveBeenCalledWith('user_id', 'user');
  expect(query.eq).toHaveBeenCalledWith('status', 'tested');
  expect(query.order).toHaveBeenNthCalledWith(1, 'last_cooked_at', { ascending: false, nullsFirst: false });
  expect(query.limit).toHaveBeenCalledWith(1);
});

it('date une seule fois chaque entrée en cuisine, même pour une recette déjà testée', async () => {
  const query = createQueryBuilder({ data: recipe, error: null });
  from.mockReturnValue(query);
  const view = renderHook(() => useMarkCooking(recipe.id), { wrapper: createQueryWrapper() });
  await waitFor(() => expect(query.update).toHaveBeenCalledWith({ status: 'tested', last_cooked_at: 'now' }));
  view.rerender();
  expect(query.update).toHaveBeenCalledTimes(1);
  view.unmount();
  renderHook(() => useMarkCooking(recipe.id), { wrapper: createQueryWrapper() });
  await waitFor(() => expect(query.update).toHaveBeenCalledTimes(2));
});

it.each([['Valider', 'validated'], ['Ajuster', 'draft']])('%s applique le statut %s à la cuisson affichée', async (label, status) => {
  const query = createQueryBuilder({ data: { ...recipe, status }, error: null });
  query.maybeSingle.mockResolvedValue({ data: recipe, error: null });
  from.mockReturnValue(query);
  const view = renderWithQueryClient(<RecipeReview />);
  fireEvent.click(await screen.findByRole('button', { name: label }));
  await waitFor(() => expect(view.client.getQueryData(['recipe', recipe.id])).toMatchObject({ status }));
  expect(query.update).toHaveBeenCalledWith({ status });
  expect(query.eq).toHaveBeenCalledWith('id', recipe.id);
  expect(query.eq).toHaveBeenCalledWith('status', 'tested');
  expect(query.filter).toHaveBeenCalledWith('last_cooked_at', 'eq', recipe.last_cooked_at);
  if (status === 'draft') expect(navigate).toHaveBeenCalledWith('/recipes/a/edit');
  else expect(navigate).not.toHaveBeenCalled();
  view.rerender(<RecipeReview />);
  expect(screen.queryByText('Tarte')).not.toBeInTheDocument();
});

it('laisse la question disponible si l’enregistrement échoue', async () => {
  const query = createQueryBuilder({ data: null, error: new Error('Hors ligne') });
  query.maybeSingle.mockResolvedValue({ data: recipe, error: null });
  from.mockReturnValue(query);
  renderWithQueryClient(<RecipeReview />);
  const button = await screen.findByRole('button', { name: 'Ajuster' });
  fireEvent.click(button);
  await waitFor(() => expect(query.single).toHaveBeenCalled());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ajuster' })).toBeEnabled());
  expect(navigate).not.toHaveBeenCalled();
});
