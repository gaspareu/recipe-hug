import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, Camera, PenLine } from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { RecipeFields } from '@/components/recipes/RecipeFields';
import { RecipeEditorHeader } from '@/components/recipes/RecipeEditorHeader';
import { IngredientEditor } from '@/components/recipes/IngredientEditor';
import { StepsEditor } from '@/components/recipes/StepsEditor';
import { ImageUploader } from '@/components/recipes/ImageUploader';
import { motion, useReducedMotion } from 'framer-motion';
import { CollapsibleSection } from '@/components/profile/CollapsibleSection';
import { fadeInUpVariants, fadeInUpTransition } from '@/lib/motion';
import { useCreateRecipe } from '@/hooks/useRecipes';
import { toast } from '@/components/ui/sonner';
import { supabase } from '@/integrations/supabase/client';

import type { Ingredient, Step, RecipeStatus, RecipeEntryKind } from '@/types/recipe';

type CreationMode = 'choose' | 'manual' | 'photo';

async function uploadImageToStorage(file: File, userId: string): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg';
  const path = `${userId}/recipe-sources/${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from('recipe-images')
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) throw new Error(`Upload échoué : ${error.message}`);

  const { data } = supabase.storage.from('recipe-images').getPublicUrl(path);
  return data.publicUrl;
}

async function parseImageWithAI(
  imageUrl: string,
  accessToken: string,
): Promise<{ title: string; servings: number | null; ingredients: Ingredient[]; steps: Step[] }> {
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/parse-recipe-image`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ image_url: imageUrl }),
    },
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error ?? `Erreur IA : ${response.status}`);
  }

  const result = await response.json();
  if (!result.success) throw new Error(result.error ?? 'Analyse échouée');
  return result.recipe;
}

export default function RecipeNew() {
  const navigate = useNavigate();
  const createRecipe = useCreateRecipe();
  const reduceMotion = useReducedMotion();

  const [mode, setMode] = useState<CreationMode>('choose');

  // Photo mode state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState('');
  const [servings, setServings] = useState<number | ''>('');
  const [status, setStatus] = useState<RecipeStatus>('draft');
  const [entryKind, setEntryKind] = useState<RecipeEntryKind | ''>('');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [nutritionTags, setNutritionTags] = useState<string[]>([]);
  const [season, setSeason] = useState<string>('');

  const handleImageSelected = useCallback(async (file: File) => {
    setAnalyzeError(null);
    // Show local preview immediately
    const localUrl = URL.createObjectURL(file);
    setPreviewUrl(localUrl);

    setIsAnalyzing(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user || !session.access_token) throw new Error('Non authentifié');

      const publicUrl = await uploadImageToStorage(file, session.user.id);
      setUploadedImageUrl(publicUrl);

      const parsed = await parseImageWithAI(publicUrl, session.access_token);

      setTitle(parsed.title ?? '');
      setServings(parsed.servings ?? '');
      setIngredients(parsed.ingredients ?? []);
      setSteps(parsed.steps ?? []);
      setMode('photo');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      setAnalyzeError(message);
      toast.error("Échec de l'analyse de la photo", { description: message });
      console.error('Image parsing error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const handleImageRemoved = useCallback(() => {
    setPreviewUrl(null);
    setUploadedImageUrl(null);
    setAnalyzeError(null);
    setTitle('');
    setServings('');
    setIngredients([]);
    setSteps([]);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!entryKind) { toast('Choisissez « Préparation » ou « Plat complet »'); return; }

    try {
      const newRecipe = await createRecipe.mutateAsync({
        title: title.trim(),
        status,
        entry_kind: entryKind,
        servings: servings || null,
        ingredients,
        steps,
        nutrition_tags: nutritionTags.length > 0 ? nutritionTags : null,
        season: season || null,
        calorie_score: null,
        ai_summary: null,
        source_type: uploadedImageUrl ? 'image' : 'manual',
        source_image_url: uploadedImageUrl ?? null,
        skipImageGeneration: !!uploadedImageUrl,
        is_favorite: false,
      });
      navigate(`/recipes/${newRecipe.id}`);
    } catch (error) {
      console.error('Error creating recipe:', error);
    }
  };

  // ── Mode selector ──────────────────────────────────────────────
  if (mode === 'choose') {
    return (
      <MainLayout>
        <div className="max-w-2xl mx-auto space-y-6">
          <RecipeEditorHeader title="Nouvelle recette" />

          <p className="text-muted-foreground">Comment veux-tu créer ta recette ?</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {([
              { mode: 'manual', icon: PenLine, title: 'Saisir manuellement', detail: 'Ajoute les ingrédients et les étapes à ton rythme.' },
              { mode: 'photo', icon: Camera, title: 'Créer depuis une photo', detail: 'Photographie la recette puis vérifie les champs remplis par Chef.' },
            ] as const).map(({ mode, icon: Icon, title, detail }) => (
              <button key={mode} type="button" onClick={() => setMode(mode)}
                className="flex min-w-0 touch-manipulation items-center gap-4 rounded-2xl border bg-card p-4 text-left shadow-[var(--shadow-card)] transition-shadow hover:border-primary/50 hover:shadow-[var(--shadow-elevated)] focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:items-start sm:p-6">
                <span className="shrink-0 rounded-full bg-muted p-3">
                  <Icon className="size-6 text-primary" aria-hidden="true" />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-serif text-lg font-semibold">{title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{detail}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  // ── Photo mode : show uploader if no image yet, then form ──────
  const showUploader = mode === 'photo' && !previewUrl && !isAnalyzing;
  const showForm = mode === 'manual' || (mode === 'photo' && (previewUrl || isAnalyzing));

  return (
    <MainLayout>
      <div className="max-w-2xl mx-auto space-y-6">
        <RecipeEditorHeader
          title={mode === 'photo' ? 'Recette depuis photo' : 'Nouvelle recette'}
          form={showForm ? 'recipe-new-form' : undefined}
          saving={createRecipe.isPending}
          disabled={isAnalyzing || !title.trim()}
        />

        {/* Photo uploader */}
        {showUploader && (
          <div className="space-y-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMode('choose')}
              className="text-muted-foreground"
            >
              ← Changer de mode
            </Button>
            <ImageUploader
              onImageSelected={handleImageSelected}
              onImageRemoved={handleImageRemoved}
              previewUrl={previewUrl}
              isLoading={isAnalyzing}
              disabled={isAnalyzing}
            />
          </div>
        )}

        {/* Image preview + analysis state */}
        {mode === 'photo' && (previewUrl || isAnalyzing) && (
          <div className="space-y-3">
            <ImageUploader
              onImageSelected={handleImageSelected}
              onImageRemoved={handleImageRemoved}
              previewUrl={previewUrl}
              isLoading={isAnalyzing}
              disabled={isAnalyzing}
            />
            {analyzeError && (
              <p className="text-sm text-destructive">{analyzeError}</p>
            )}
          </div>
        )}

        {/* Form */}
        {showForm && (
          <form
            id="recipe-new-form"
            onSubmit={handleSubmit}
            className="space-y-4"
          >
            <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(0)} initial={reduceMotion ? false : 'initial'} animate="animate">
              <CollapsibleSection title="Informations générales" defaultOpen>
                <RecipeFields disabled={isAnalyzing}
                  title={title} entryKind={entryKind} servings={servings}
                  status={status} season={season} tags={nutritionTags}
                  onTitle={setTitle}
                  onKind={setEntryKind}
                  onServings={setServings}
                  onStatus={setStatus}
                  onSeason={setSeason}
                  onTags={setNutritionTags}
                />
              </CollapsibleSection>
            </motion.div>

            <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(1)} initial={reduceMotion ? false : 'initial'} animate="animate">
              <CollapsibleSection title="Ingrédients" defaultOpen>
                <IngredientEditor ingredients={ingredients} onChange={setIngredients} />
              </CollapsibleSection>
            </motion.div>

            <motion.div variants={fadeInUpVariants} transition={fadeInUpTransition(2)} initial={reduceMotion ? false : 'initial'} animate="animate">
              <CollapsibleSection title="Étapes" defaultOpen>
                <StepsEditor steps={steps} onChange={setSteps} />
              </CollapsibleSection>
            </motion.div>

            <Button
              type="submit"
              className="w-full"
              loading={createRecipe.isPending}
              disabled={isAnalyzing || !title.trim()}
            >
              {!createRecipe.isPending && <Save />}
              {createRecipe.isPending ? 'Enregistrement...' : 'Enregistrer la recette'}
            </Button>
          </form>
        )}
      </div>
    </MainLayout>
  );
}
