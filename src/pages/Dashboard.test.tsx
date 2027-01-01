import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useRecipeCards } from '@/hooks/useRecipeCards';
import Dashboard from './Dashboard';

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock('@/hooks/useSwipeNavigation', () => ({ useSwipeNavigation: () => ({}) }));
vi.mock('@/hooks/useRecipes', () => ({ useToggleFavorite: () => ({}) }));
vi.mock('@/hooks/useRecipeCards', () => ({ useRecipeCards: vi.fn(() => ({
  data: { pages: [{ rows: [{ id: 'r1', title: 'Ratatouille' }] }] },
})) }));
vi.mock('@/hooks/useCompositions', () => ({ useCompositions: () => ({ data: [
  { id: 'c1', kind: 'dish', title: 'Poulet et légumes', items: [] },
  { id: 'c2', kind: 'menu', title: 'Dîner du dimanche', items: [] },
] }) }));
vi.mock('@/components/ui/image-gallery', () => ({
  ImageGallery: ({ items }: { items: { title: string }[] }) => <p>{items[0].title}</p>,
  ImageGallerySkeleton: () => null,
}));

describe('Livre', () => {
  it('ne filtre plus les recettes par type, même depuis un ancien lien', () => {
    render(<MemoryRouter initialEntries={['/dashboard?section=unclassified&favoris=1']}><Dashboard /></MemoryRouter>);
    expect(screen.getByText('Ratatouille')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Livre' })).toHaveAttribute('href', '/dashboard?section=unclassified&favoris=1');
    const [filters, enabled] = vi.mocked(useRecipeCards).mock.calls.at(-1)!;
    expect(enabled).toBe(true);
    expect(filters.favoritesOnly).toBe(true);
    expect(filters).not.toHaveProperty('entryKind');
    expect(screen.queryByText('À classer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Compositions' }));
    expect(screen.queryByText('Ratatouille')).not.toBeInTheDocument();
    expect(screen.getByText('Poulet et légumes')).toBeInTheDocument();
    expect(screen.getByText('Dîner du dimanche')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recettes' }));
    expect(screen.getByText('Ratatouille')).toBeInTheDocument();
    expect(screen.queryByText('Dîner du dimanche')).not.toBeInTheDocument();
  });
  it('combine les envies avec la recherche et revient au début des résultats', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.stubGlobal('scrollY', 800);
    try {
      render(<MemoryRouter initialEntries={['/dashboard?q=riz&favoris=1']}><Dashboard /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: 'Express' }));
      expect(scroll).toHaveBeenCalledWith(0, 0);
      expect(vi.mocked(useRecipeCards).mock.calls.at(-1)?.[0]).toMatchObject({
        craving: 'Express', search: 'riz', favoritesOnly: true,
      });
      fireEvent.click(screen.getByRole('button', { name: 'Filtres et tri' }));
      fireEvent.click(screen.getByRole('button', { name: 'Effacer tous les filtres' }));
      expect(vi.mocked(useRecipeCards).mock.calls.at(-1)?.[0]).toMatchObject({
        craving: undefined, search: '', favoritesOnly: false,
      });
    } finally {
      vi.unstubAllGlobals();
      scroll.mockRestore();
    }
  });

  it.each(['dishes', 'menus'])('conserve les accès de la section %s', section => {
    render(<MemoryRouter initialEntries={['/dashboard?section=' + section]}><Dashboard /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Créer un menu' })).toHaveAttribute('href', '/compositions/new?kind=menu');
    expect(screen.getByRole('link', { name: 'Composer un plat' })).toHaveAttribute('href', '/compositions/new?kind=dish');
  });
});
