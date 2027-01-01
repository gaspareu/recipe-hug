import { ModeNavigation } from '@/components/layout/ModeNavigation';
import { useId, useMemo, useLayoutEffect, useRef } from 'react';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { Plus, BookOpen } from 'lucide-react';
import { useBookScroll } from '@/hooks/useBookScroll';
import { cravings, magazine } from '@/lib/book';
import { Cravings } from '@/components/recipes/Cravings';
import { formatDuration } from '@/lib/recipe-duration';
import { MainLayout } from '@/components/layout/MainLayout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ImageGallery, ImageGallerySkeleton } from '@/components/ui/image-gallery';
import { FilterBar } from '@/components/recipes/FilterBar';
import { FilterBadge } from '@/components/ui/filter-badge';
import { useRecipeCards } from '@/hooks/useRecipeCards';
import { QueryError } from '@/components/ui/query-error';
import { useToggleFavorite } from '@/hooks/useRecipes';
import { useCompositions } from '@/hooks/useCompositions';
import { useSwipeNavigation } from '@/hooks/useSwipeNavigation';
import type { RecipeStatus } from '@/types/recipe';

const STATUS_LABELS: Record<RecipeStatus, string> = {
  draft: 'Brouillon',
  tested: 'Testé',
  validated: 'Validé',
  archived: 'Archivé',
};

const SEASON_LABELS: Record<string, string> = {
  printemps: 'Printemps',
  été: 'Été',
  automne: 'Automne',
  hiver: 'Hiver',
};

export default function Dashboard() {
  const sortValueId = useId();
  // Swipe right to navigate back to chat
  const { handlers: swipeHandlers, style: swipeStyle } = useSwipeNavigation({
    targetRoute: '/',
    direction: 'right',
    threshold: 80,
  });
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  const restored = useRef(false);
  const scrollKey = `grimoire-livre:${location.key}`;
  const applyCriteria = (next: URLSearchParams) => {
    if (window.scrollY > 0) window.scrollTo(0, 0);
    setParams(next, { replace: true });
  };
  const setParam = (key: string, value: string, defaultValue = '') => {
    const next = new URLSearchParams(params);
    if (value === defaultValue) next.delete(key);
    else next.set(key, value);
    applyCriteria(next);
  };
  const search = params.get('q') ?? '';
  const status = params.get('status');
  const statusFilter = status && Object.hasOwn(STATUS_LABELS, status) ? status as RecipeStatus : 'all';
  const favoritesOnly = params.get('favoris') === '1';
  const season = params.get('saison');
  const seasonFilter = season && Object.hasOwn(SEASON_LABELS, season) ? season : 'all';
  const craving = cravings.find(choice => choice === params.get('envie'));
  const sort = params.get('tri');
  const sortBy = sort === 'alpha' || sort === 'favorites' ? sort : 'recent';
  const tab = params.get('section');
  // Les anciennes URL de plats et de menus restent utilisables.
  const showCompositions = tab === 'compositions' || tab === 'menus' || tab === 'dishes';
  const showRecipes = !showCompositions;
  const setSearch = (value: string) => setParam('q', value);
  const setStatusFilter = (value: string) => setParam('status', value, 'all');
  const setFavoritesOnly = (value: boolean) => setParam('favoris', value ? '1' : '');
  const setSeasonFilter = (value: string) => setParam('saison', value, 'all');

  const recipes = useRecipeCards({
    craving,
    search,
    status: statusFilter === 'all' ? undefined : statusFilter,
    season: seasonFilter === 'all' ? undefined : seasonFilter,
    favoritesOnly,
    sort: sortBy,
  }, showRecipes);
  const compositionQuery = useCompositions(showCompositions);
  const { data: compositions = [] } = compositionQuery;
  const toggleFavorite = useToggleFavorite();
  const hasActiveFilters = !!search || (showRecipes && (!!craving || statusFilter !== 'all' || favoritesOnly || seasonFilter !== 'all'));
  const discover = !hasActiveFilters && !sort;
  const filteredRecipes = useMemo(() => {
    const seen = new Set<string>();
    return recipes.data?.pages.flatMap(page => {
      const rows = page.rows.filter(row => {
        if (seen.has(row.id)) return false;
        seen.add(row.id);
        return true;
      });
      return discover ? magazine(rows) : rows.map(row => ({ row, heading: undefined }));
    }) ?? [];
  }, [recipes.data, discover]);
  const { hidden, marker } = useBookScroll(showRecipes,
    showRecipes && !!recipes.hasNextPage && !recipes.isFetching && !recipes.isError && !recipes.isSearchPending,
    recipes.fetchNextPage);

  const loading = (showRecipes && (recipes.isPending || recipes.isSearchPending)) ||
    (showCompositions && compositionQuery.isPending);
  const failed = (showRecipes && recipes.isError) || (showCompositions && compositionQuery.isError);

  useLayoutEffect(() => {
    if (loading || navigationType !== 'POP' || restored.current) return;
    const saved = sessionStorage.getItem(scrollKey);
    if (saved === null) return;
    const frame = requestAnimationFrame(() => {
      restored.current = true;
      sessionStorage.removeItem(scrollKey);
      window.scrollTo(0, Number(saved));
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, navigationType, scrollKey]);

  const rememberPosition = () => sessionStorage.setItem(scrollKey, String(window.scrollY));

  const visibleCompositions = useMemo(() => compositions.filter(composition =>
    showCompositions &&
    composition.title.toLocaleLowerCase('fr').includes(search.trim().toLocaleLowerCase('fr')),
  ), [compositions, showCompositions, search]);

  const handleToggleFavorite = (id: string, isFavorite: boolean) => {
    toggleFavorite.mutate({ id, is_favorite: isFavorite });
  };

  return (
    <MainLayout hideHeader={hidden}>
      <div
        className="space-y-3"
        {...swipeHandlers}
        style={swipeStyle}
      >
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-4xl font-bold text-primary">Le Livre</h1>
          {showRecipes && <Button asChild className="size-11 rounded-full">
            <Link to="/recipes/new" aria-label="Nouvelle recette"><Plus /></Link>
          </Button>}
        </div>
        <nav className="flex gap-5" aria-label="Sections du Livre">
          {(['Recettes', 'Compositions'] as const).map(label => {
            const active = label === 'Recettes' ? showRecipes : showCompositions;
            return <Button key={label} type="button" variant="ghost" aria-current={active ? 'page' : undefined}
              onClick={() => setParam('section', label === 'Recettes' ? '' : 'compositions')}
              className={`min-w-0 rounded-none border-b-2 px-0 text-base ${active ? 'border-primary font-bold text-primary' : 'border-transparent text-muted-foreground'}`}>
              {label}
            </Button>;
          })}
        </nav>
        {showCompositions && <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button asChild className="h-auto min-h-11 whitespace-normal px-2"><Link to="/compositions/new?kind=dish"><Plus aria-hidden="true" />Composer un plat</Link></Button>
          <Button asChild variant="outline" className="h-auto min-h-11 whitespace-normal px-2"><Link to="/compositions/new?kind=menu"><Plus aria-hidden="true" />Créer un menu</Link></Button>
        </div>}
        {showRecipes ? <>
          <div className={`sticky top-[calc(4rem+env(safe-area-inset-top))] z-30 bg-background py-1 motion-safe:transition-transform ${hidden ? '-translate-y-[calc(100%+4rem+env(safe-area-inset-top))] focus-within:translate-y-0' : ''}`}>
            <FilterBar
              activeCraving={!!craving}
              onClear={() => {
                const next = new URLSearchParams(params);
                for (const key of ['q', 'envie', 'status', 'favoris', 'saison']) next.delete(key);
                applyCriteria(next);
              }}
              search={search}
              onSearchChange={setSearch}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              favoritesOnly={favoritesOnly}
              onFavoritesOnlyChange={setFavoritesOnly}
              seasonFilter={seasonFilter}
              onSeasonFilterChange={setSeasonFilter}
            >
              <Select value={discover ? 'discover' : sortBy} onValueChange={v => setParam('tri', v, 'discover')}>
                <SelectTrigger aria-label="Trier les recettes" aria-describedby={sortValueId} className="h-auto min-h-11 min-w-28 flex-1 text-sm sm:flex-none sm:w-auto">
                  <SelectValue id={sortValueId} />
                </SelectTrigger>
                <SelectContent>
                  {!hasActiveFilters && <SelectItem value="discover">Découverte</SelectItem>}
                  <SelectItem value="recent">Plus récentes</SelectItem>
                  <SelectItem value="alpha">A-Z</SelectItem>
                  <SelectItem value="favorites">Favoris en tête</SelectItem>
                </SelectContent>
              </Select>
            </FilterBar>
          </div>
          <Cravings value={craving} onChange={choice => setParam('envie', choice)} />
        </> : <Input type="search" aria-label="Rechercher un plat ou un menu" placeholder="Rechercher un plat ou un menu…" value={search} onChange={event => setSearch(event.target.value)} />}

        {/* Active Filters Display */}
        {hasActiveFilters && (
          <div className="flex flex-wrap gap-2">
            {showRecipes && craving && <FilterBadge variant="pill" label="Envie" value={craving === 'Express' ? '30 min max' : craving} onRemove={() => setParam('envie', '')} />}
            {search && (
              <FilterBadge
                variant="pill"
                label="Recherche"
                value={search}
                onRemove={() => setSearch('')}
              />
            )}
            {showRecipes && statusFilter !== 'all' && (
              <FilterBadge
                variant="pill"
                label="Statut"
                value={STATUS_LABELS[statusFilter]}
                onRemove={() => setStatusFilter('all')}
              />
            )}
            {showRecipes && seasonFilter !== 'all' && (
              <FilterBadge
                variant="pill"
                label="Saison"
                value={SEASON_LABELS[seasonFilter]}
                onRemove={() => setSeasonFilter('all')}
              />
            )}
            {showRecipes && favoritesOnly && (
              <FilterBadge
                variant="pill"
                label="Favoris"
                value="Oui"
                onRemove={() => setFavoritesOnly(false)}
              />
            )}
          </div>
        )}

        {visibleCompositions.length > 0 && <section className="space-y-2" aria-label="Compositions enregistrées">
          <div className="grid gap-2 sm:grid-cols-2">{visibleCompositions.map(composition => <Link key={composition.id} to={`/compositions/${composition.id}`} state={{ fromBook: true }} onClick={rememberPosition} className="block min-w-0 [overflow-wrap:anywhere] rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-elevated)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
            <span className="text-xs font-semibold uppercase tracking-widest text-primary">{composition.kind === 'menu' ? 'Menu' : 'Plat composé'}</span>
            <h2 className="font-solitreo text-xl">{composition.title}</h2>
            <p className="text-sm text-muted-foreground">{composition.items.length} élément{composition.items.length > 1 ? 's' : ''}</p>
          </Link>)}</div>
        </section>}

        {showCompositions && compositionQuery.isError && (
          <QueryError message="Impossible de charger les compositions." onRetry={() => void compositionQuery.refetch()} retrying={compositionQuery.isFetching} />
        )}
        {showRecipes && recipes.isError && !recipes.isFetchNextPageError && (
          <QueryError message="Impossible de charger les recettes." onRetry={() => void recipes.refetch()} retrying={recipes.isFetching} />
        )}
        {loading && <ImageGallerySkeleton />}
        {!loading && !failed && !(showRecipes && recipes.hasNextPage) && (!showRecipes || filteredRecipes.length === 0) && visibleCompositions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <BookOpen aria-hidden="true" className="h-7 w-7 text-muted-foreground" />
            </div>
            <h2 className="font-solitreo text-lg font-semibold text-foreground">
              {hasActiveFilters ? 'Aucun résultat' : showRecipes ? 'Aucune recette pour le moment' : 'Aucune composition pour le moment'}
            </h2>
            {!hasActiveFilters && showCompositions && <p className="mt-1 max-w-xs text-sm text-muted-foreground">Réunissez plusieurs recettes dans un plat ou un menu.</p>}
            {hasActiveFilters && <p className="mt-1 text-sm text-muted-foreground">Modifiez la recherche ou les filtres.</p>}
          </div>
        )}
        {showRecipes && !recipes.isSearchPending && filteredRecipes.length > 0 && (
          <ImageGallery
            items={filteredRecipes.map(({ row: recipe, heading }) => ({
              heading,
              duration: formatDuration(recipe.minutes ?? undefined),
              id: recipe.id,
              title: recipe.title,
              imageUrl: recipe.source_image_url,
              isFavorite: recipe.is_favorite ?? false,
            }))}
            onOpen={rememberPosition}
            onToggleFavorite={handleToggleFavorite}
            isTogglingFavorite={toggleFavorite.isPending}
          />
        )}
        {showRecipes && !recipes.isSearchPending && recipes.hasNextPage && (
          recipes.isFetchNextPageError ? (
            <QueryError message="Impossible de charger les recettes suivantes." onRetry={() => void recipes.fetchNextPage()} retrying={recipes.isFetching} />
          ) : (
            <div ref={marker} className="flex justify-center">
              <Button type="button" variant="outline" className="min-h-11" disabled={recipes.isFetching} onClick={() => void recipes.fetchNextPage()}>
                {recipes.isFetchingNextPage ? 'Chargement…' : 'Afficher plus de recettes'}
              </Button>
            </div>
          )
        )}
      </div>
      <ModeNavigation />
    </MainLayout>
  );
}
