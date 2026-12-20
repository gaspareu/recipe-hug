import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, CalendarDays, X, Utensils, Plus, Sun, MoonStar } from 'lucide-react';
import { format, startOfWeek, addDays, addWeeks, subWeeks, isSameDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import { motion, useReducedMotion } from 'framer-motion';
import { fadeInUpVariants, fadeInUpTransition } from '@/lib/motion';
import { Button } from '@/components/ui/button';
import { MealDayCard } from '@/components/meal-planning/MealDayCard';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { useRecipeCards } from '@/hooks/useRecipeCards';
import { QueryError } from '@/components/ui/query-error';
import { useCompositionRecipes } from '@/hooks/useCompositionRecipes';
import { useCompositions } from '@/hooks/useCompositions';
import { resolveCookingRun } from '@/lib/resolve-cooking-run';
import { useMealPlans, useAddMealPlan, useDeleteMealPlan, type MealPlansData } from '@/hooks/useMealPlans';
import { GroceryListSheet } from '@/components/meal-planning/GroceryListSheet';
import { toast } from '@/components/ui/sonner';

const mealOptionClass = 'min-h-11 w-full touch-manipulation rounded-lg px-3 py-2 text-left text-sm [overflow-wrap:anywhere] transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-primary/10 aria-pressed:font-semibold aria-pressed:text-primary';

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Petit-déj', icon: Sun },
  { key: 'lunch', label: 'Déjeuner', icon: Utensils },
  { key: 'dinner', label: 'Dîner', icon: MoonStar },
] as const;

const DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

interface AddingMeal {
  dayIndex: number;
  mealType: string;
}

export default function MealPlanning() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const addMealPlan = useAddMealPlan();
  const deleteMealPlan = useDeleteMealPlan();

  const [currentDate, setCurrentDate] = useState(new Date());
  const weekStart = useMemo(() => {
    const ws = startOfWeek(currentDate, { weekStartsOn: 1 });
    return format(ws, 'yyyy-MM-dd');
  }, [currentDate]);

  const weekKey = ['meal_plans', weekStart, user?.id];
  const { data, isLoading, isError, isFetching, refetch } = useMealPlans(weekStart);
  const meals = useMemo(() => data?.entries ?? [], [data]);
  const recipesMap = useMemo(() => data?.recipesMap ?? {}, [data]);

  const [addingMeal, setAddingMeal] = useState<AddingMeal | null>(null);
  const compositionIds = meals.flatMap(meal => meal.composition_id ? [meal.composition_id] : []);
  const { data: compositions = [], isLoading: compositionsLoading } = useCompositions(true, compositionIds);
  const { data: choices = [], isLoading: choicesLoading, isError: choicesError, refetch: refetchChoices } = useCompositions(!!addingMeal);
  const { data: allRecipes = [], isLoading: linkedRecipesLoading } = useCompositionRecipes(compositionIds, compositions);
  const compositionsMap = useMemo(() => new Map(compositions.map(composition => [composition.id, composition])), [compositions]);

  // Sélecteur de repas
  const [recipeSearch, setRecipeSearch] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [selectedCompositionId, setSelectedCompositionId] = useState<string | null>(null);
  const [customMealText, setCustomMealText] = useState('');
  const isAdding = addMealPlan.isPending;

  const picker = useRecipeCards({ search: recipeSearch, titleOnly: true }, !!addingMeal);
  const filteredRecipes = picker.isSearchPending ? [] : picker.data?.pages.flatMap(page => page.rows) ?? [];

  const openAddDialog = (dayIndex: number, mealType: string) => {
    setAddingMeal({ dayIndex, mealType });
    setRecipeSearch('');
    setSelectedRecipeId(null);
    setSelectedCompositionId(null);
    setCustomMealText('');
  };

  const closeAddDialog = () => {
    setAddingMeal(null);
    setRecipeSearch('');
    setSelectedRecipeId(null);
    setSelectedCompositionId(null);
    setCustomMealText('');
  };

  const addMealPlanEntry = async () => {
    if (!addingMeal || (!selectedRecipeId && !selectedCompositionId && !customMealText.trim())) return;
    try {
      await addMealPlan.mutateAsync({
        weekStart,
        dayIndex: addingMeal.dayIndex,
        mealType: addingMeal.mealType,
        recipeId: selectedRecipeId ?? null,
        compositionId: selectedCompositionId,
        customMeal: selectedRecipeId || selectedCompositionId ? null : customMealText.trim(),
      });
      closeAddDialog();
    } catch (err) {
      console.error('Erreur ajout repas:', err);
      toast('Erreur lors de l\'ajout du repas');
    }
  };

  const groceryData = useMemo(() => {
    const allIngredients: Array<{ name: string; quantity: number | string | null; unit: string | null; category: string }> = [];
    const customMeals: string[] = [];

    for (const meal of meals) {
      if (meal.recipe_id && recipesMap[meal.recipe_id]) {
        const recipe = recipesMap[meal.recipe_id];
        const ingredients = Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
        for (const ing of ingredients) {
          allIngredients.push({
            name: ing.name || '',
            quantity: ing.quantity ?? null,
            unit: ing.unit ?? null,
            category: ing.category || 'Autres',
          });
        }
      } else if (meal.recipe_id) {
        customMeals.push('Recette inaccessible (ingrédients à vérifier)');
      } else if (meal.composition_id) {
        const composition = compositionsMap.get(meal.composition_id);
        if (!composition) { customMeals.push('Composition inaccessible (ingrédients à vérifier)'); continue; }
        try {
          const run = resolveCookingRun({ type: composition.kind, id: composition.id, servings: composition.servings }, allRecipes, compositions);
          for (const ingredient of run.ingredients) allIngredients.push({
            name: ingredient.name, quantity: ingredient.quantity, unit: ingredient.unit,
            category: ingredient.category || 'Autres',
          });
        } catch { customMeals.push(`${composition.title} (ingrédients à vérifier)`); }
      } else if (meal.custom_meal) {
        if (!customMeals.includes(meal.custom_meal)) {
          customMeals.push(meal.custom_meal);
        }
      }
    }

    return { ingredients: allIngredients, customMeals };
  }, [meals, recipesMap, compositionsMap, allRecipes, compositions]);

  const weekDays = useMemo(() => {
    const ws = startOfWeek(currentDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  }, [currentDate]);

  const getMeal = (dayIndex: number, mealType: string) => {
    return meals.find(m => m.day_of_week === dayIndex && m.meal_type === mealType);
  };

  const deleteMeal = async (mealId: string) => {
    try {
      await deleteMealPlan.mutateAsync(mealId);
      queryClient.setQueryData(weekKey, (old: MealPlansData | undefined) =>
        old && { ...old, entries: old.entries.filter(entry => entry.id !== mealId) },
      );
      void queryClient.invalidateQueries({ queryKey: weekKey });
    } catch {
      toast('Impossible de retirer le repas. Réessayez.');
    }
  };

  const today = new Date();

  const matchingChoices = choices.filter(composition => composition.title.toLowerCase().includes(recipeSearch.toLowerCase()));
  const canAdd = selectedRecipeId !== null || selectedCompositionId !== null || customMealText.trim().length > 0;

  return (
    <div className="min-h-[100dvh] bg-background flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 pt-[env(safe-area-inset-top)] bg-background/80 backdrop-blur-xs border-b border-border">
        <div className="container max-w-4xl mx-auto px-4 py-3 sm:px-6 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Retour" className="h-11 w-11">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="min-w-0 text-center font-solitreo text-lg font-semibold leading-tight text-foreground sm:text-2xl">Planning repas</h1>
          <div className="flex items-center gap-1">
            <GroceryListSheet
              ingredients={groceryData.ingredients}
              customMeals={groceryData.customMeals}
              hasMeals={meals.length > 0 && !compositionsLoading && !linkedRecipesLoading}
            />
            <Button variant="ghost" size="icon" onClick={() => navigate('/home')} aria-label="Demander à Chef" className="h-11 w-11">
              <Utensils className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col pb-[env(safe-area-inset-bottom)]">
      {/* Week navigator */}
      <div className="container max-w-4xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => setCurrentDate(d => subWeeks(d, 1))} aria-label="Semaine précédente" className="h-11 w-11">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1 text-sm font-medium text-foreground">
            <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="text-center text-xs sm:text-sm">
              {format(weekDays[0], 'd MMM', { locale: fr })} — {format(weekDays[6], 'd MMM yyyy', { locale: fr })}
            </span>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setCurrentDate(d => addWeeks(d, 1))} aria-label="Semaine suivante" className="h-11 w-11">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Planning grid */}
      <div className="flex-1 container max-w-4xl mx-auto px-4 pb-6">
        {isError && (
          <QueryError message="Impossible de charger cette semaine." onRetry={() => void refetch()} retrying={isFetching} />
        )}
        {isLoading && <p role="status" className="sr-only">Chargement de la semaine…</p>}
        {(isLoading || data) && (
          <div className="space-y-3">
            {weekDays.map((day, dayIndex) => {
              const dayMeals = MEAL_TYPES.map(mt => ({ ...mt, meal: getMeal(dayIndex, mt.key) }));
              const isToday = isSameDay(day, today);

              return (
                <motion.div
                  key={dayIndex}
                  variants={fadeInUpVariants}
                  transition={fadeInUpTransition(dayIndex)}
                  initial={reduceMotion ? false : 'initial'}
                  animate="animate"
                >
                  <MealDayCard
                    day={DAY_NAMES[dayIndex]}
                    date={format(day, 'd MMM', { locale: fr })}
                    isToday={isToday}
                  >
                    <div className="space-y-1.5">
                      {dayMeals.map(({ key, label, icon, meal }) => {
                        const MealIcon = icon;
                        if (isLoading) return <Skeleton key={key} className="h-11" />;
                        if (meal) {
                          const title = meal.recipe_title || (meal.composition_id ? compositionsMap.get(meal.composition_id)?.title : null) || meal.custom_meal || 'Repas';
                          return (
                            <div key={key} className="flex min-h-11 items-center justify-between gap-2 group">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <MealIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="text-xs text-muted-foreground shrink-0 w-14">{label}</span>
                                {meal.recipe_id ? (
                                  <Link to={`/recipes/${meal.recipe_id}`} className="min-w-0 flex-1 min-h-11 flex items-center text-sm text-primary font-medium hover:underline focus-visible:underline rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                                    <span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span>
                                  </Link>
                                ) : meal.composition_id ? (
                                  <Link to={`/compositions/${meal.composition_id}`} className="min-w-0 flex-1 min-h-11 flex items-center text-sm text-primary font-medium hover:underline focus-visible:underline rounded-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"><span className="line-clamp-2 [overflow-wrap:anywhere]">{title}</span></Link>
                                ) : (
                                  <span className="min-w-0 line-clamp-2 text-sm text-foreground [overflow-wrap:anywhere]">{title}</span>
                                )}
                              </div>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button type="button" variant="ghost" size="icon"
                                    disabled={deleteMealPlan.isPending}
                                    aria-label={`Supprimer ${label} du ${DAY_NAMES[dayIndex]} ${format(day, 'd MMM', { locale: fr })} : ${title}`}
                                    className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                  >
                                    <X className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Retirer ce repas du planning ?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      {label} du {format(day, 'd MMMM', { locale: fr })} · {title}
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => void deleteMeal(meal.id)}>Retirer</AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          );
                        }

                        return (
                          <Button type="button" variant="ghost"
                            key={key}
                            onClick={() => openAddDialog(dayIndex, key)}
                            aria-label={`Ajouter ${label} le ${DAY_NAMES[dayIndex]} ${format(day, 'd MMM', { locale: fr })}`}
                            className="group/add w-full justify-start px-0 hover:bg-muted/60"
                          >
                            <MealIcon className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                            <span className="text-xs text-muted-foreground shrink-0 w-14">{label}</span>
                            <span className="flex items-center gap-1 text-xs text-primary group-hover/add:underline transition-colors">
                              <Plus className="h-3 w-3" />
                              Ajouter
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  </MealDayCard>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
      </main>

      {/* Add meal dialog */}
      <Dialog open={addingMeal !== null} onOpenChange={open => { if (!open) closeAddDialog(); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {addingMeal && (() => {
                const mt = MEAL_TYPES.find(m => m.key === addingMeal.mealType);
                const day = weekDays[addingMeal.dayIndex];
                return `${mt?.label} — ${DAY_NAMES[addingMeal.dayIndex]} ${format(day, 'd MMM', { locale: fr })}`;
              })()}
            </DialogTitle>
            <DialogDescription className="sr-only">Choisissez une recette ou une composition du Livre, ou saisissez un repas libre.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {/* Recipe search */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Choisir une recette</p>
              <Input
                className="bg-background"
                aria-label="Rechercher une recette"
                placeholder="Rechercher…"
                value={recipeSearch}
                onChange={e => {
                  setRecipeSearch(e.target.value);
                  setSelectedRecipeId(null);
                  setSelectedCompositionId(null);
                }}
              />
              {(picker.isPending || picker.isSearchPending) && <p role="status" className="text-sm text-muted-foreground">Recherche de recettes…</p>}
              {picker.isError && <QueryError message="Impossible de charger les recettes." retrying={picker.isFetching}
                onRetry={() => void (picker.isFetchNextPageError ? picker.fetchNextPage() : picker.refetch())} />}
              {!picker.isPending && !picker.isSearchPending && !picker.isError && filteredRecipes.length === 0 && (
                <p className="text-sm text-muted-foreground">Aucune recette trouvée.</p>
              )}
              {filteredRecipes.length > 0 && (
                <div className="border rounded-md divide-y max-h-44 overflow-y-auto">
                  {filteredRecipes.map(recipe => (
                    <button
                      key={recipe.id}
                      type="button"
                      aria-pressed={selectedRecipeId === recipe.id}
                      onClick={() => {
                        setSelectedRecipeId(recipe.id);
                        setSelectedCompositionId(null);
                        setRecipeSearch(recipe.title);
                        setCustomMealText('');
                      }}
                      className={mealOptionClass}
                    >
                      {recipe.title}
                    </button>
                  ))}
                  {picker.hasNextPage && !picker.isFetchNextPageError && <Button type="button" variant="ghost" className="min-h-11 w-full"
                    loading={picker.isFetchingNextPage} disabled={picker.isFetching} onClick={() => void picker.fetchNextPage()}>
                    {picker.isFetchingNextPage ? 'Chargement…' : 'Afficher plus de recettes'}
                  </Button>}
                </div>
              )}
            </div>

            {(choicesLoading || choicesError || matchingChoices.length > 0) && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Choisir une composition</p>
                {choicesLoading && <p role="status" className="text-sm text-muted-foreground">Chargement des compositions…</p>}
                {choicesError && <QueryError message="Impossible de charger les compositions." onRetry={() => void refetchChoices()} />}
                {matchingChoices.length > 0 && <div className="max-h-36 divide-y overflow-y-auto rounded-md border">
                  {matchingChoices.map(composition => <button key={composition.id} type="button" aria-pressed={selectedCompositionId === composition.id}
                    className={mealOptionClass}
                    onClick={() => { setSelectedCompositionId(composition.id); setSelectedRecipeId(null); setRecipeSearch(composition.title); setCustomMealText(''); }}>
                    {composition.title} · {composition.kind === 'menu' ? 'menu' : 'plat composé'}
                  </button>)}
                </div>}
              </div>
            )}

            {/* Divider */}
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-border" />
              <span className="text-xs text-muted-foreground">ou</span>
              <div className="flex-1 h-px bg-border" />
            </div>

            {/* Free text */}
            <div className="space-y-2">
              <label htmlFor="custom-meal" className="text-sm font-medium text-foreground">Repas libre</label>
              <Input
                className="bg-background"
                id="custom-meal"
                placeholder="Ex : Pâtes à la bolognaise"
                value={customMealText}
                onChange={e => {
                  setCustomMealText(e.target.value);
                  if (e.target.value.trim()) {
                    setSelectedRecipeId(null);
                    setSelectedCompositionId(null);
                    setRecipeSearch('');
                  }
                }}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeAddDialog}>Annuler</Button>
            <Button onClick={addMealPlanEntry} loading={isAdding} disabled={!canAdd}>
              {isAdding ? 'Ajout…' : 'Ajouter'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
