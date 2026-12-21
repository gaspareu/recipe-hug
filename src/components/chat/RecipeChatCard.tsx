import { lazy, Suspense, useState, useMemo, useRef } from 'react';
import { ChefHat, BookOpen, UtensilsCrossed } from 'lucide-react';
import { ServingStepper } from '@/components/recipes/ServingsControl';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { scaleIngredients } from '@/lib/recipe-scaling';
import type { RecipeCard } from '@/hooks/useChatEngine';
import type { Ingredient } from '@/types/recipe';

// Une erreur de téléchargement du dialogue ne doit pas démonter Chef.
const CookidooDialog = lazy(async () => {
  try {
    return { default: (await import('@/components/recipes/ExportToCookidooButton')).ExportToCookidooButton };
  } catch {
    return { default: function CookidooUnavailable() {
      return (
        <p className="col-span-2 text-sm text-muted-foreground" role="alert">
          Impossible d’ouvrir Cookidoo. Gardez cette conversation ouverte et réessayez depuis la fiche après actualisation.
        </p>
      );
    } };
  }
});

const PORTIONS_MIN = 1;
const PORTIONS_MAX = 12;

interface RecipeChatCardProps {
  card: RecipeCard;
  isSaving?: boolean;
  onCreate: (data: { title: string; servings: number; ingredients: Ingredient[] }) => void;
  onStartCooking: (recipeId: string, servings: number) => void;
  onOpenDetail: (recipeId: string) => void;
  className?: string;
}

/** Formate une quantité + unité pour l'affichage dans la liste d'ingrédients.
 *  - Quantité 0 → omise (« pincée », « qs »)
 *  - Unité vide → omise
 */
function formatQuantity(quantity: number, unit: string): string {
  const parts: string[] = [];
  if (quantity > 0) parts.push(String(quantity));
  if (unit.trim()) parts.push(unit.trim());
  return parts.join(' ');
}

export function RecipeChatCard({
  card,
  isSaving = false,
  onCreate,
  onStartCooking,
  onOpenDetail,
  className,
}: RecipeChatCardProps) {
  // Initialisé au montage uniquement (piège useState volontairement assumé) :
  // lors de la transition proposed → saved, le parent patche card.servings avec
  // la valeur que l'utilisateur vient de choisir ici — état local et prop
  // coïncident donc. Si un même message devait un jour porter une AUTRE recette,
  // le parent devra keyer le composant pour forcer un remontage.
  const [exportOpen, setExportOpen] = useState<boolean | null>(null);
  const exportButton = useRef<HTMLButtonElement>(null);
  const [portions, setPortions] = useState(card.servings);

  const scaled = useMemo(
    () => scaleIngredients(card.ingredients, card.servings, portions),
    [card.ingredients, card.servings, portions],
  );

  const handleDecrement = () => setPortions(p => Math.max(PORTIONS_MIN, p - 1));
  const handleIncrement = () => setPortions(p => Math.min(PORTIONS_MAX, p + 1));

  const handleCreate = () => {
    onCreate({ title: card.title, servings: portions, ingredients: scaled });
  };

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* Carte recette */}
      <Card className="min-w-0 overflow-hidden [overflow-wrap:anywhere]">
        {/* En-tête */}
        <div className="px-4 pt-4 pb-3">
          <h3 className="font-solitreo text-xl text-foreground leading-tight">
            {card.title}
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            {card.ingredients.length} ingrédient{card.ingredients.length > 1 ? 's' : ''} · {card.stepsCount} étape{card.stepsCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="px-3">
          <ServingStepper label="Portions" canDecrease={portions > PORTIONS_MIN}
            canIncrease={portions < PORTIONS_MAX} onDecrease={handleDecrement} onIncrease={handleIncrement}>
            <span className="min-w-8 text-center font-semibold tabular-nums" aria-live="polite">{portions}</span>
          </ServingStepper>
        </div>

        {/* Ingrédients */}
        <div className="px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
            Ingrédients
          </p>
          <ul className="space-y-1">
            {scaled.map((ing, i) => {
              const qtyPart = formatQuantity(ing.quantity, ing.unit);
              const display = [qtyPart, ing.name].filter(Boolean).join(' ');
              return (
                <li key={i} className="text-sm text-foreground">
                  {display}
                  {ing.preparation && (
                    <span className="text-muted-foreground"> · {ing.preparation}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Séparateur */}
        <div className="h-px bg-border mx-4" />

        {/* Boutons d'action */}
        <div className="px-4 py-3">
          {card.status === 'proposed' && (
            <Button className="h-auto min-h-11 w-full whitespace-normal" onClick={handleCreate} loading={isSaving}>
              {card.isUpdate ? 'Mettre à jour la recette' : 'Créer la recette'}
            </Button>
          )}

          {card.status === 'saved' && (
            <div className="grid grid-cols-2 gap-2">
              <Button
                className="col-span-2 h-auto min-h-11 min-w-0 whitespace-normal"
                onClick={() => onStartCooking(card.id!, portions)}
              >
                <ChefHat className="h-4 w-4" />
                Commencer à cuisiner
              </Button>
              <Button
                variant="outline"
                className="h-auto min-h-11 min-w-0 gap-1 px-1"
                aria-label="Voir la recette"
                onClick={() => onOpenDetail(card.id!)}
              >
                <BookOpen aria-hidden="true" /> Fiche
              </Button>
              {card.id && <>
                <Button ref={exportButton} variant="outline" aria-haspopup="dialog"
                  className="h-auto min-h-11 min-w-0 gap-1 px-1"
                  onClick={() => setExportOpen(true)}>
                  <UtensilsCrossed aria-hidden="true" /> Cookidoo
                </Button>
                {exportOpen !== null && <Suspense fallback={<p role="status" className="col-span-2 text-sm text-muted-foreground">Ouverture de Cookidoo…</p>}>
                  <CookidooDialog key={card.id} recipeId={card.id} showTrigger="external" open={exportOpen}
                    onOpenChange={setExportOpen} returnFocus={exportButton} />
                </Suspense>}
              </>}
            </div>
          )}
        </div>
      </Card>

      {/* Astuce */}
      {card.tip && (
        <div className="rounded-2xl border border-accent/60 bg-accent/10 px-4 py-3 text-sm text-foreground">
          <span className="font-medium text-foreground">Astuce : </span>
          {card.tip}
        </div>
      )}
    </div>
  );
}
