import { MissingPage } from '@/components/layout/MissingPage';
import { recipeMetadataPatch } from '@/lib/recipe-metadata';
import { useCallback, useState, useMemo } from 'react';
import { toast } from '@/components/ui/sonner';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ListOrdered, ListChecks, ChefHat, History, MessageCircle } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { RecipeImageDisplay } from '@/components/recipes/RecipeImageDisplay';
import { ServingsControl } from '@/components/recipes/ServingsControl';
import { RecipeIdentity } from '@/components/recipes/RecipeIdentity';
import { useDetailServings } from '@/hooks/useDetailServings';
import { scaleIngredients } from '@/lib/recipe-scaling';
import { RecipeDetailHeader } from '@/components/recipes/RecipeDetailHeader';
import { RecipeActionsMenu } from '@/components/recipes/RecipeActionsMenu';
import { ExportToCookidooButton } from '@/components/recipes/ExportToCookidooButton';
import { RecipeStepsList } from '@/components/recipes/RecipeStepsList';
import { RecipeVersionHistory } from '@/components/recipes/RecipeVersionHistory';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { QueryError } from '@/components/ui/query-error';
import { RecipeLoading } from '@/components/layout/RouteLoading';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { FavoriteToggle } from '@/components/recipes/FavoriteToggle';
import { IngredientChecklistWithHeader } from '@/components/recipes/IngredientChecklist';
import { CookingModeContainer } from '@/components/cooking/CookingModeContainer';
import { RecipePairings } from '@/components/recipes/RecipePairings';
import { PairingProfileEditor } from '@/components/recipes/PairingProfileEditor';
import { CookingChatSheet } from '@/components/cooking/CookingChatSheet';
import { useRecipe, useToggleFavorite, useUpdateRecipe, useCreateRecipe, useAnalyzeRecipe } from '@/hooks/useRecipes';
import { useRecipeChat } from '@/hooks/useRecipeChat';
import { useGenerateRecipeImage } from '@/hooks/useGenerateRecipeImage';
import { useAsyncAction } from '@/hooks/useAsyncAction';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { buildRecipeImageObjectPath } from '@/lib/storage-paths';
import type { PendingRecipe } from '@/hooks/useChatEngine';
import type { Recipe, Step } from '@/types/recipe';

const NO_COMPLETED_STEPS = new Set<number>();

interface RecipeDetailAssistantProps {
  recipe: Recipe;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cookingRecipeId: string | null;
  cookingServings?: number;
  onCookingOpen: (recipeId: string, servings?: number) => void;
  onCookingClose: () => void;
}

/** Session de chat conservée tant que la fiche recette reste montée. */
function RecipeDetailAssistant({
  recipe,
  open,
  onOpenChange,
  cookingRecipeId,
  cookingServings,
  onCookingOpen,
  onCookingClose,
}: RecipeDetailAssistantProps) {
  const updateRecipe = useUpdateRecipe();
  const createRecipe = useCreateRecipe();

  const handleRecipeUpdate = useCallback(async (data: PendingRecipe) => {
    await updateRecipe.mutateAsync({
      ...recipeMetadataPatch(data),
      pairing_profile: data.pairing_profile,
      id: data.originalRecipeId ?? recipe.id,
      title: data.title,
      servings: data.servings,
      ingredients: data.ingredients,
      steps: data.steps,
    });
  }, [recipe.id, updateRecipe]);

  const handleRecipeCreate = useCallback(async (data: PendingRecipe) => {
    const created = await createRecipe.mutateAsync({
      title: data.title,
      servings: data.servings,
      ingredients: data.ingredients,
      steps: data.steps,
      status: 'draft',
      is_favorite: false,
      source_type: 'ai',
      ai_summary: data.relationToOriginal
        ? `Inspiré de "${recipe.title}". ${data.relationToOriginal}`
        : null,
      season: null,
      nutrition_tags: null,
      calorie_score: null,
      source_image_url: null,
      ...recipeMetadataPatch(data),
      pairing_profile: data.pairing_profile,
    });
    return created.id;
  }, [createRecipe, recipe.title]);

  const chat = useRecipeChat({
    recipe,
    completedSteps: NO_COMPLETED_STEPS,
    onRecipeUpdate: handleRecipeUpdate,
    onRecipeCreate: handleRecipeCreate,
    onStartCooking: onCookingOpen,
  });

  return (
    <>
      <CookingChatSheet
        open={open}
        onOpenChange={onOpenChange}
        autoListen={false}
        recipeTitle={recipe.title}
        recipeServings={recipe.servings}
        context="recipe"
        messages={chat.messages}
        isStreaming={chat.isStreaming}
        toolActivity={chat.toolActivity}
        isSavingRecipe={chat.isSavingRecipe}
        sendMessage={chat.sendMessage}
        onCreateRecipe={chat.createProposedRecipe}
        onStartCooking={(recipeId, servings) => {
          onOpenChange(false);
          onCookingOpen(recipeId, servings);
        }}
        resetChat={chat.resetChat}
        regenerateResponse={chat.regenerateResponse}
        stopGeneration={chat.stopGeneration}
      />
      {cookingRecipeId && (
        <CookingModeContainer
          recipeId={cookingRecipeId}
          initialServings={cookingServings}
          chatSession={cookingRecipeId === recipe.id ? chat : undefined}
          onStartCooking={onCookingOpen}
          onClose={onCookingClose}
        />
      )}
    </>
  );
}

export default function RecipeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { state } = useLocation();
  const returnToBook = () => state?.fromBook === true ? navigate(-1) : navigate('/dashboard');
  const { user } = useAuth();
  const { data: recipe, isLoading, isError, refetch, isFetching } = useRecipe(id || '');
  const toggleFavorite = useToggleFavorite();
  const updateRecipe = useUpdateRecipe();
  const generateImage = useGenerateRecipeImage();
  const analyzeRecipe = useAnalyzeRecipe();
  const [cookingTarget, setCookingTarget] = useState<{
    sourceRecipeId: string;
    recipeId: string;
    servings?: number;
  } | null>(null);
  const [assistantState, setAssistantState] = useState({ recipeId: id ?? '', open: false });
  const [exportOpen, setExportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Valeurs dérivées calculées AVANT tout early return : les Hooks doivent être
  // appelés dans le même ordre à chaque rendu (sinon React #310 → page blanche).
  const steps = useMemo(() => (recipe?.steps || []) as Step[], [recipe?.steps]);
  const totalSteps = steps.length;
  const { servings, baseServings, setServings } = useDetailServings(id ?? '', recipe?.servings);
  const ingredients = useMemo(() => scaleIngredients(recipe?.ingredients ?? [], baseServings, servings), [recipe?.ingredients, baseServings, servings]);
  const assistantOpen = assistantState.recipeId === id && assistantState.open;
  const activeCookingTarget = cookingTarget?.sourceRecipeId === id ? cookingTarget : null;

  const handleToggleFavorite = () => {
    if (!recipe) return;
    toggleFavorite.mutate({ id: recipe.id, is_favorite: !recipe.is_favorite });
  };

  const imageChange = useAsyncAction(
    async (file: File) => {
      if (!recipe || !user) return;
      const fileExt = file.name.split('.').pop();
      const fileName = `${recipe.id}-${Date.now()}.${fileExt}`;
      // Chemin scopé par uid : la policy storage du bucket `recipes` exige que
      // le 1er segment soit l'uid (INSERT/UPDATE/DELETE cohérents).
      const filePath = buildRecipeImageObjectPath(user.id, fileName);
      const { error: uploadError } = await supabase.storage.from('recipes').upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;
      const { data: { publicUrl } } = supabase.storage.from('recipes').getPublicUrl(filePath);
      await updateRecipe.mutateAsync({ id: recipe.id, source_image_url: publicUrl });
    },
    { successMessage: 'Image mise à jour', errorMessage: "L'envoi de l'image a échoué" },
  );

  const imageRemove = useAsyncAction(
    async () => {
      if (!recipe) return;
      await updateRecipe.mutateAsync({ id: recipe.id, source_image_url: null });
    },
    { errorMessage: "Impossible de retirer l'image" },
  );

  const analyze = useAsyncAction(
    async () => {
      if (!recipe) return;
      await analyzeRecipe.mutateAsync(recipe);
    },
    { errorMessage: "L'analyse a échoué" },
  );

  if (isLoading) {
    return <MainLayout><RecipeLoading /></MainLayout>;
  }
  if (isError && !recipe) {
    return <MainLayout><QueryError message="Impossible de charger cette recette." onRetry={() => void refetch()} retrying={isFetching} /></MainLayout>;
  }

  if (!recipe) {
    return <MainLayout><MissingPage kind="recipe" /></MainLayout>;
  }

  const handleAnalyzeAndGenerate = () => {
    const ingredients = recipe.ingredients as Array<{ name: string }>;
    analyze.run();
    generateImage.mutate({ recipeId: recipe.id, title: recipe.title, ingredients }, {
      onSuccess: () => toast('Image générée avec succès'),
      onError: (error) => toast(`Erreur : ${error.message}`, { description: "La génération d'image a échoué" }),
    });
  };
  // Déplacement local sans ajouter une entrée à l’historique du Livre.
  const jumpTo = (id: 'ingredients' | 'preparation') => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  };
  const isAnalyzing = generateImage.isPending || analyze.showLoader;

  return (
    <MainLayout>
      <div className="mx-auto max-w-5xl space-y-5 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:space-y-7">
        <nav className="flex items-center justify-between gap-2" aria-label="Actions de la fiche">
          <Button variant="ghost" onClick={returnToBook} className="min-h-11 px-0"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> Retour au livre</Button>
          <div className="flex items-center gap-1" data-testid="action-buttons">
            <TooltipProvider>
              <FavoriteToggle isFavorite={recipe.is_favorite} onToggle={handleToggleFavorite} disabled={toggleFavorite.isPending} tooltipText={recipe.is_favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} />
              <RecipeActionsMenu recipeId={recipe.id} onAnalyzeAndGenerate={handleAnalyzeAndGenerate} isAnalyzing={isAnalyzing} onOpenHistory={() => setHistoryOpen(true)} onExportCookidoo={() => setExportOpen(true)} />
            </TooltipProvider>
          </div>
        </nav>
        <header className="max-w-2xl space-y-3">
          <RecipeDetailHeader title={recipe.title} description={recipe.ai_summary} />
          <RecipeIdentity steps={steps} servings={servings} />
          <nav aria-label="Dans cette recette" className="grid grid-cols-2 gap-2 lg:hidden">
            <Button type="button" variant="outline" className="min-w-0 px-1" onClick={() => jumpTo('ingredients')}>
              <ListChecks aria-hidden="true" />Ingrédients
            </Button>
            <Button type="button" variant="outline" className="min-w-0 px-1" onClick={() => jumpTo('preparation')}>
              <ListOrdered aria-hidden="true" />Préparation
            </Button>
          </nav>
        </header>
        <ExportToCookidooButton key={recipe.id} recipeId={recipe.id} open={exportOpen} onOpenChange={setExportOpen} showTrigger={false} />
        <div className="max-w-xl">
          <RecipeImageDisplay recipeId={recipe.id} imageUrl={recipe.source_image_url} title={recipe.title} onImageChange={imageChange.run} onImageRemove={imageRemove.run} showTitleOverlay={false} showPlaceholder={false} />
        </div>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <section id="ingredients" tabIndex={-1} className="min-w-0 scroll-mt-24 space-y-3" aria-label="Ingrédients et portions">
          <ServingsControl value={servings} onChange={setServings} />
          {(!recipe.servings || recipe.servings <= 0) && <p className="text-sm text-muted-foreground">Quantités supposées pour 2 portions. <Link className="underline" to={`/recipes/${recipe.id}/edit`}>Préciser le rendement</Link></p>}
        {recipe.ingredients.length === 0 ? (
          <Card className="rounded-none border-0 border-t border-border bg-transparent shadow-none">
            <CardHeader>
              <CardTitle role="heading" aria-level={2} className="flex items-center gap-2 font-solitreo text-2xl font-normal tracking-normal">
                <ListChecks className="h-5 w-5" />
                Ingrédients
              </CardTitle>
            </CardHeader>
            <CardContent><p className="text-muted-foreground text-sm">Aucun ingrédient</p></CardContent>
          </Card>
        ) : (
          <Card className="rounded-none border-0 border-t border-border bg-transparent shadow-none">
            <IngredientChecklistWithHeader key={recipe.id} ingredients={ingredients} recipeId={id} renderHeader={toggleButton => (
              <CardHeader className="px-0 pb-2 pt-4">
                <CardTitle role="heading" aria-level={2} className="flex items-center justify-between font-solitreo text-2xl font-normal tracking-normal">
                  <span className="flex items-center gap-2">
                    <ListChecks className="h-5 w-5" />
                    Ingrédients
                  </span>
                  {toggleButton}
                </CardTitle>
              </CardHeader>
            )} />
          </Card>
        )}

        </section>
        <Card id="preparation" tabIndex={-1} className="min-w-0 scroll-mt-24 rounded-none border-0 border-t border-border bg-transparent shadow-none">
          <CardHeader className="px-0 pb-2 pt-4">
            <CardTitle role="heading" aria-level={2} className="flex items-center justify-between font-solitreo text-2xl font-normal tracking-normal">
              <span>Préparation</span>
              {totalSteps > 0 && <span className="text-sm font-normal text-muted-foreground">{totalSteps} étape{totalSteps > 1 ? 's' : ''}</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <RecipeStepsList steps={steps} />
          </CardContent>
        </Card>

        </div>
        {recipe.entry_kind && <div className="space-y-6 border-t border-border pt-6">
          {recipe.status !== 'archived' && <RecipePairings recipe={recipe} servings={servings} />}
          <PairingProfileEditor recipeId={recipe.id} />
        </div>}

        {/* Historique des versions (ouvert depuis le menu d'actions) */}
        <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
          <SheetContent className="w-full sm:w-[400px] md:w-[540px] max-w-full flex flex-col p-0">
            <SheetHeader className="border-b p-4 pb-3 pr-14 pt-[calc(1rem+env(safe-area-inset-top))] text-left">
              <SheetTitle className="flex items-center gap-2"><History className="h-4 w-4" />Historique des versions</SheetTitle>
            </SheetHeader>
            <RecipeVersionHistory recipeId={recipe.id} onRestore={() => setHistoryOpen(false)} />
          </SheetContent>
        </Sheet>

        {/* Accès persistants à Chef et au mode cuisine. */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/95 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur-md">
          <div className="mx-auto flex max-w-2xl gap-2">
            <Button
              onClick={() => setAssistantState({ recipeId: recipe.id, open: true })}
              variant="outline"
              size="lg"
              className="h-12 min-w-0 flex-1 gap-1.5 overflow-hidden px-2 text-sm font-semibold sm:gap-2 sm:px-8 sm:text-base"
              aria-label="Demander à Chef"
            >
              <MessageCircle className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
              <span className="truncate"><span className="hidden min-[360px]:inline">Demander à </span>Chef</span>
            </Button>
            {totalSteps > 0 && (
              <Button
                onClick={() => setCookingTarget({
                  sourceRecipeId: recipe.id,
                  recipeId: recipe.id,
                  servings,
                })}
                size="lg"
                className="h-12 min-w-0 flex-1 gap-1.5 px-2 text-sm font-semibold sm:gap-2 sm:px-8 sm:text-base"
              >
                <ChefHat className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true" />
                Cuisiner
              </Button>
            )}
          </div>
        </div>
      </div>

      <RecipeDetailAssistant
        recipe={recipe}
        open={assistantOpen}
        onOpenChange={(open) => setAssistantState({ recipeId: recipe.id, open })}
        cookingRecipeId={activeCookingTarget?.recipeId ?? null}
        cookingServings={activeCookingTarget?.servings}
        onCookingOpen={(recipeId, servings) => setCookingTarget({
          sourceRecipeId: recipe.id,
          recipeId,
          servings,
        })}
        onCookingClose={() => setCookingTarget(null)}
      />
    </MainLayout>
  );
}
