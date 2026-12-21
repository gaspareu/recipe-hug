import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Recipe } from '@/types/recipe';
import { CookingMode } from './CookingMode';

const { mockUseRecipeChat, mockRequestWakeLock, mockCookingChatSheet } = vi.hoisted(() => ({
  mockUseRecipeChat: vi.fn(),
  mockRequestWakeLock: vi.fn(),
  mockCookingChatSheet: vi.fn(),
}));

vi.mock('@/hooks/useWakeLock', () => ({
  useWakeLock: () => ({ request: mockRequestWakeLock }),
}));

vi.mock('@/hooks/useRecipeChat', () => ({ useRecipeChat: mockUseRecipeChat }));
vi.mock('@/lib/playChime', () => ({ playChime: vi.fn() }));
vi.mock('./CookingChatSheet', () => ({
  CookingChatSheet: (props: { resetChat: () => void; onStartCooking?: (recipeId: string, servings: number) => void }) => {
    mockCookingChatSheet(props);
    return (
      <div>
        <button type="button" onClick={() => props.onStartCooking?.('r1', 4)}>Relancer avec Chef</button>
        <button type="button" onClick={props.resetChat}>Réinitialiser Chef</button>
        <button type="button" onClick={() => props.onStartCooking?.('r2', 3)}>Cuisiner une autre recette</button>
      </div>
    );
  },
}));

const recipe: Recipe = {
  id: 'r1',
  user_id: 'u1',
  title: 'Pain maison',
  status: 'validated',
  entry_kind: null,
  is_favorite: false,
  servings: 4,
  ingredients: [
    { name: 'Farine', quantity: 200, unit: 'g' },
    { name: 'Eau', quantity: 120, unit: 'ml' },
  ],
  steps: [{
    order: 1,
    title: 'Former la pâte',
    text: 'Mélangez la farine et l’eau.',
    ingredient_names: ['Farine', 'Eau'],
  }],
  season: null,
  nutrition_tags: null,
  calorie_score: null,
  ai_summary: null,
  source_type: 'manual',
  source_image_url: null,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
};

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  mockRequestWakeLock.mockResolvedValue(undefined);
  mockUseRecipeChat.mockReturnValue({
    messages: [],
    isStreaming: false,
    toolActivity: null,
    isSavingRecipe: false,
    sendMessage: vi.fn(),
    createProposedRecipe: vi.fn(),
    resetChat: vi.fn(),
    regenerateResponse: vi.fn(),
    stopGeneration: vi.fn(),
    syncContext: vi.fn(),
  });
});

describe('CookingMode — quantités', () => {
  it('restaure la cuisson interrompue et confirme sa suppression explicite', () => {
    const close = vi.fn();
    const timed = { ...recipe, steps: [...recipe.steps, { order: 2, text: 'Cuire 10 min.' }] };
    const view = <CookingMode recipe={timed} onClose={close} />;
    const first = render(view);
    fireEvent.click(screen.getByRole('button', { name: 'Étape suivante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Minuteur 10:00' }));
    first.unmount();
    const second = render(view);
    expect(screen.getByText('Étape 2 sur 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Annuler le minuteur/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quitter le mode cuisine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuer à cuisiner' }));
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Quitter le mode cuisine' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quitter' }));
    expect(close).toHaveBeenCalledOnce();
    second.unmount();
    render(view);
    expect(screen.getByText('Étape 1 sur 2')).toBeInTheDocument();
  });

  it('relance la recette terminée depuis Chef', () => {
    render(<CookingMode recipe={recipe} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Relancer avec Chef' }));
    expect(screen.getByText('Étape 1 sur 1')).toBeInTheDocument();
  });

  it('retient les portions seules dès la première étape', () => {
    const view = <CookingMode recipe={recipe} onClose={vi.fn()} />;
    const first = render(view);
    fireEvent.click(screen.getByRole('button', { name: /Ingrédients · Ajuster/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter les portions' }));
    first.unmount();
    render(view);
    expect(screen.getByText('5 portions')).toBeInTheDocument();
  });

  it('reprend les portions ajustées même si la fiche proposait une autre valeur', () => {
    const view = <CookingMode recipe={recipe} initialServings={6} onClose={vi.fn()} />;
    const first = render(view);
    fireEvent.click(screen.getByRole('button', { name: /Ingrédients · Ajuster/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter les portions' }));
    fireEvent.click(screen.getByRole('button', { name: '350 g Farine' }));
    first.unmount();
    render(view);
    expect(screen.getByText('7 portions')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ingrédients · Ajuster/ }));
    expect(screen.getByRole('button', { name: '350 g Farine' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('reprend les portions choisies, recalcule les quantités et ouvre la liste complète', () => {
    render(<CookingMode recipe={recipe} initialServings={6} onClose={vi.fn()} />);

    expect(screen.getByText('6 portions')).toBeInTheDocument();
    expect(screen.getByText('(300 g)')).toBeInTheDocument();
    expect(screen.getByText('(180 ml)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ingrédients · Ajuster les quantités pour 6 portions' }));
    expect(screen.getByRole('dialog', { name: 'Tous les ingrédients' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Augmenter les portions' }));
    expect(screen.getAllByText('7 portions')).toHaveLength(2);
    expect(screen.getByText('(350 g)')).toBeInTheDocument();
    expect(screen.getByText('350 g')).toBeInTheDocument();
  });

  it('transmet à Chef la recette avec les quantités sélectionnées', () => {
    render(<CookingMode recipe={recipe} initialServings={6} onClose={vi.fn()} />);

    expect(mockUseRecipeChat).toHaveBeenCalledWith(expect.objectContaining({
      recipe: expect.objectContaining({
        servings: 6,
        ingredients: expect.arrayContaining([
          expect.objectContaining({ name: 'Farine', quantity: 300 }),
        ]),
      }),
    }));
  });

  it('restaure immédiatement le contexte de cuisson après un reset', () => {
    const resetChat = vi.fn();
    const syncContext = vi.fn();
    mockUseRecipeChat.mockReturnValue({
      ...mockUseRecipeChat(),
      resetChat,
      syncContext,
    });

    render(<CookingMode recipe={recipe} initialServings={6} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Réinitialiser Chef' }));

    expect(resetChat).toHaveBeenCalledTimes(1);
    expect(syncContext).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'r1', servings: 6 }),
      expect.any(Set),
    );
  });

  it('transmet le démarrage d’une autre recette au conteneur', () => {
    const onStartCooking = vi.fn();
    render(<CookingMode recipe={recipe} onClose={vi.fn()} onStartCooking={onStartCooking} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cuisiner une autre recette' }));
    expect(onStartCooking).toHaveBeenCalledWith('r2', 3);
  });

  it('préserve les recettes prévues pour plus de douze portions', () => {
    render(<CookingMode recipe={{ ...recipe, servings: 16 }} onClose={vi.fn()} />);

    expect(screen.getByText('16 portions')).toBeInTheDocument();
    expect(screen.getByText('(200 g)')).toBeInTheDocument();
  });

  it('utilise la base commune de deux portions pour une recette historique', () => {
    render(<CookingMode recipe={{ ...recipe, servings: null }} initialServings={2} onClose={vi.fn()} />);

    expect(screen.getByText('2 portions')).toBeInTheDocument();
    expect(screen.getByText('(200 g)')).toBeInTheDocument();
  });
});
