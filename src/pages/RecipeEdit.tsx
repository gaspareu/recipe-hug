import { useState, useEffect } from 'react';
import { useParams, useNavigate, useBlocker } from 'react-router-dom';
import { Save, Trash2 } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { RecipeFields } from '@/components/recipes/RecipeFields';
import { RecipeEditorHeader } from '@/components/recipes/RecipeEditorHeader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { IngredientEditor } from '@/components/recipes/IngredientEditor';
import { StepsEditor } from '@/components/recipes/StepsEditor';
import { useRecipe, useUpdateRecipe, useDeleteRecipe } from '@/hooks/useRecipes';
import { motion, useReducedMotion } from 'framer-motion';
import { CollapsibleSection } from '@/components/profile/CollapsibleSection';
import { fadeInUpVariants, fadeInUpTransition } from '@/lib/motion';

import type { Ingredient, Step, RecipeStatus, RecipeEntryKind } from '@/types/recipe';

export default function RecipeEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: recipe, isLoading, isError, refetch, isFetching } = useRecipe(id || '');
  const updateRecipe = useUpdateRecipe();
  const deleteRecipe = useDeleteRecipe();
  const reduceMotion = useReducedMotion();

  const [title, setTitle] = useState('');
  const [servings, setServings] = useState<number | ''>('');
  const [status, setStatus] = useState<RecipeStatus>('draft');
  const [entryKind, setEntryKind] = useState<RecipeEntryKind | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [nutritionTags, setNutritionTags] = useState<string[]>([]);
  const [season, setSeason] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);

  // Seed du formulaire d'édition depuis la recette chargée (async) : sync ponctuelle
  // données serveur → état éditable, pas un état dérivé calculable au rendu.
  useEffect(() => {
    if (recipe) {
      /* eslint-disable react-hooks/set-state-in-effect -- initialisation des champs éditables depuis une donnée async. */
      setTitle(recipe.title);
      setServings(recipe.servings || '');
      setStatus(recipe.status);
      setEntryKind(recipe.entry_kind);
      setIngredients(recipe.ingredients);
      setSteps(recipe.steps);
      setNutritionTags(recipe.nutrition_tags || []);
      setSeason(recipe.season || '');
      setIsDirty(false);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [recipe]);

  const blocker = useBlocker(isDirty);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!id || !title.trim()) {
      return;
    }

    try {
      await updateRecipe.mutateAsync({
        id,
        title: title.trim(),
        status,
        entry_kind: entryKind,
        servings: servings || null,
        ingredients,
        steps,
        nutrition_tags: nutritionTags.length > 0 ? nutritionTags : null,
        season: season || null,
      });

      setIsDirty(false);
      navigate(`/recipes/${id}`);
    } catch (error) {
      console.error('Error updating recipe:', error);
      toast("Impossible d'enregistrer les modifications");
    }
  };

  const handleDelete = async () => {
    if (!id) return;

    try {
      await deleteRecipe.mutateAsync(id);
      setIsDirty(false);
      navigate('/dashboard');
    } catch (error) {
      console.error('Error deleting recipe:', error);
    }
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="max-w-2xl mx-auto space-y-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-[400px]" />
        </div>
      </MainLayout>
    );
  }

  if (isError && !recipe) {
    return <MainLayout><QueryError message="Impossible de charger cette recette." onRetry={() => void refetch()} retrying={isFetching} /></MainLayout>;
  }

  if (!recipe) {
    return (
      <MainLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Recette introuvable</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-2xl mx-auto space-y-6">
        <RecipeEditorHeader title="Modifier la recette" form="recipe-edit-form" saving={updateRecipe.isPending} />

        <form
          id="recipe-edit-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(0)} initial={reduceMotion ? false : 'initial'} animate="animate">
            <CollapsibleSection title="Informations générales" defaultOpen>
              <RecipeFields editing
                title={title} entryKind={entryKind} servings={servings}
                status={status} season={season} tags={nutritionTags}
                onTitle={value => { setTitle(value); setIsDirty(true); }}
                onKind={value => { setEntryKind(value); setIsDirty(true); }}
                onServings={value => { setServings(value); setIsDirty(true); }}
                onStatus={value => { setStatus(value); setIsDirty(true); }}
                onSeason={value => { setSeason(value); setIsDirty(true); }}
                onTags={value => { setNutritionTags(value); setIsDirty(true); }}
              />
            </CollapsibleSection>
          </motion.div>

          <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(1)} initial={reduceMotion ? false : 'initial'} animate="animate">
            <CollapsibleSection title="Ingrédients" defaultOpen>
              <IngredientEditor ingredients={ingredients} onChange={(v) => { setIngredients(v); setIsDirty(true); }} />
            </CollapsibleSection>
          </motion.div>

          <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(2)} initial={reduceMotion ? false : 'initial'} animate="animate">
            <CollapsibleSection title="Étapes" defaultOpen>
              <StepsEditor steps={steps} onChange={(v) => { setSteps(v); setIsDirty(true); }} />
            </CollapsibleSection>
          </motion.div>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button type="submit" className="flex-1 min-w-0" loading={updateRecipe.isPending}>
              {!updateRecipe.isPending && <Save className="mr-2 h-4 w-4 shrink-0" />}
              <span className="truncate">{updateRecipe.isPending ? 'Enregistrement...' : 'Enregistrer'}</span>
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="outline" className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-4 w-4 sm:mr-2" />
                  Supprimer la recette
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer cette recette ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Cette action est irréversible. La recette "{recipe.title}" sera définitivement supprimée.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
                    Supprimer
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </form>
      </div>

      {/* Dialog de confirmation d'abandon */}
      <AlertDialog open={blocker.state === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quitter sans enregistrer ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vos modifications seront perdues.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>
              Rester
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => blocker.proceed?.()}>
              Quitter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
