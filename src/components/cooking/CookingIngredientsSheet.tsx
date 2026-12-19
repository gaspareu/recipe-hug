import { ListChecks } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ServingStepper } from '@/components/recipes/ServingsControl';
import { IngredientRow } from '@/components/recipes/IngredientRow';
import { formatCookingQuantity } from '@/lib/cooking-ingredients';
import type { Ingredient } from '@/types/recipe';

interface CookingIngredientsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ingredients: Ingredient[];
  servings: number;
  canDecreaseServings: boolean;
  onDecreaseServings: () => void;
  onIncreaseServings: () => void;
  checkedIndexes: ReadonlySet<number>;
  onToggleIngredient: (index: number) => void;
  sections?: Array<{ key: string; title: string; ingredients: Ingredient[] }>;
}

export function CookingIngredientsSheet({
  open,
  onOpenChange,
  ingredients,
  servings,
  canDecreaseServings,
  onDecreaseServings,
  onIncreaseServings,
  checkedIndexes,
  onToggleIngredient,
  sections,
}: CookingIngredientsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex max-h-[82dvh] flex-col gap-0 rounded-t-3xl p-0 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center">
        <SheetHeader className="border-b border-border px-5 pb-3 pt-5 text-left">
          <SheetTitle className="flex items-center gap-2 font-solitreo text-2xl font-normal">
            <ListChecks className="h-5 w-5 text-primary" aria-hidden="true" />
            Tous les ingrédients
          </SheetTitle>
          <SheetDescription className="font-crimson text-sm">
            Ajustez les portions ou cochez les ingrédients déjà préparés.
          </SheetDescription>
          <ServingStepper label="Quantités pour" canDecrease={canDecreaseServings}
            onDecrease={onDecreaseServings} onIncrease={onIncreaseServings}>
            <span className="px-1 text-center font-semibold tabular-nums" aria-live="polite">
              {servings} portion{servings > 1 ? 's' : ''}
            </span>
          </ServingStepper>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2">
        <ul className="divide-y">
          {ingredients.map((ingredient, index) => {
            const checked = checkedIndexes.has(index);
            const quantity = formatCookingQuantity(ingredient);
            return (
              <li key={`${ingredient.name}-${index}`}>
                <IngredientRow variant="cooking" checked={checked} quantity={quantity}
                  onToggle={() => onToggleIngredient(index)}>
                  {ingredient.name}
                  {ingredient.preparation && <span className="text-muted-foreground"> · {ingredient.preparation}</span>}
                </IngredientRow>
              </li>
            );
          })}
        </ul>
        {sections && sections.length > 0 && <section className="mt-5 space-y-4" aria-label="Ingrédients par fiche">
          <h3 className="font-solitreo text-xl">Par préparation</h3>
          {sections.map(section => <div key={section.key} className="rounded-xl bg-muted/50 p-3">
            <h4 className="font-semibold">{section.title}</h4>
            <ul className="mt-1 space-y-1 font-crimson text-sm">{section.ingredients.map((ingredient, index) => <li key={`${ingredient.name}-${index}`}>{formatCookingQuantity(ingredient)} {ingredient.name}</li>)}</ul>
          </div>)}
        </section>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
