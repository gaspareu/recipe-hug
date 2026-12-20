import { useState, useMemo, useEffect } from 'react';
import { ProgressTrack } from '@/components/ui/progress-track';
import { CheckCheck, ChevronDown, RotateCcw } from 'lucide-react';
import { Ingredient } from '@/types/recipe';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { IngredientRow } from './IngredientRow';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface CheckedState {
  [key: string]: boolean;
}

// Hook for managing checklist state
// eslint-disable-next-line react-refresh/only-export-components -- hook compagnon des composants du fichier, co-localisation volontaire
export function useIngredientChecklist(ingredients: Ingredient[], recipeId?: string) {
  const storageKey = recipeId ? `recipe-${recipeId}-checklist` : null;

  const [checked, setChecked] = useState<CheckedState>(() => {
    if (!storageKey) return {};
    try {
      return JSON.parse(sessionStorage.getItem(storageKey) || '{}');
    } catch {
      return {};
    }
  });

  const checkedCount = useMemo(() => ingredients.reduce((count, ingredient, index) =>
    count + (checked[`${index}-${ingredient.name}`] ? 1 : 0), 0), [ingredients, checked]);
  const allChecked = ingredients.length > 0 && checkedCount === ingredients.length;

  const updateChecked = (newState: CheckedState) => {
    setChecked(newState);
    if (storageKey) {
      sessionStorage.setItem(storageKey, JSON.stringify(newState));
    }
  };

  const checkAll = () => {
    const newChecked: CheckedState = {};
    ingredients.forEach((ingredient, index) => {
      const key = `${index}-${ingredient.name}`;
      newChecked[key] = true;
    });
    updateChecked(newChecked);
  };

  const uncheckAll = () => {
    updateChecked({});
  };

  const toggleChecked = (key: string) => {
    const newState = { ...checked, [key]: !checked[key] };
    updateChecked(newState);
  };

  const isChecked = (key: string) => checked[key] ?? false;

  return {
    allChecked,
    checkedCount,
    checkAll,
    uncheckAll,
    toggleChecked,
    isChecked,
  };
}

// Toggle button component
export function IngredientToggleButton({
  allChecked,
  onCheckAll,
  onUncheckAll
}: {
  allChecked: boolean;
  onCheckAll: () => void;
  onUncheckAll: () => void;
}) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={allChecked ? onUncheckAll : onCheckAll}
            aria-label={allChecked ? 'Tout décocher' : 'Tout cocher'}
            className="h-11 w-11 text-muted-foreground hover:text-foreground"
          >
            {allChecked ? (
              <RotateCcw className="h-4 w-4" />
            ) : (
              <CheckCheck className="h-4 w-4" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>{allChecked ? 'Tout décocher' : 'Tout cocher'}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Hook for managing category collapse state
function useCategoryState(categories: string[]) {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialise l'état d'ouverture des nouvelles catégories tout en préservant les bascules utilisateur existantes.
    setOpenCategories(prev => {
      const initial: Record<string, boolean> = {};
      let hasNew = false;
      categories.forEach(category => {
        if (prev[category] === undefined) {
          initial[category] = true;
          hasNew = true;
        }
      });
      return hasNew ? { ...initial, ...prev } : prev;
    });
  }, [categories]);

  const toggleCategory = (category: string) => {
    setOpenCategories(prev => ({ ...prev, [category]: !prev[category] }));
  };

  return { openCategories, toggleCategory };
}

// Group ingredients by category
function useGroupedIngredients(ingredients: Ingredient[]) {
  return useMemo(() => {
    const groups: Record<string, (Ingredient & { _index: number })[]> = {};

    ingredients.forEach((ingredient, index) => {
      const category = ingredient.category || 'Autres';
      if (!groups[category]) {
        groups[category] = [];
      }
      groups[category].push({ ...ingredient, _index: index });
    });

    const sortedCategories = Object.keys(groups).sort((a, b) => {
      if (a === 'Autres') return 1;
      if (b === 'Autres') return -1;
      return a.localeCompare(b, 'fr');
    });

    return sortedCategories.map(category => ({
      category,
      ingredients: groups[category],
    }));
  }, [ingredients]);
}

// Shared ingredient item component
function IngredientItem({
  ingredient,
  checked,
  onToggle
}: {
  ingredient: Ingredient & { _index: number };
  checked: boolean;
  onToggle: () => void;
}) {
  const quantity = [ingredient.quantity || null, ingredient.unit || null].filter(Boolean).join(' ');
  return (
    <li>
      <IngredientRow checked={checked} onToggle={onToggle} quantity={quantity}>
        {ingredient.name}
      </IngredientRow>
    </li>
  );
}

// Category group component
function CategoryGroup({
  category,
  ingredients,
  isOpen,
  onToggle,
  isChecked,
  onToggleItem
}: {
  category: string;
  ingredients: (Ingredient & { _index: number })[];
  isOpen: boolean;
  onToggle: () => void;
  isChecked: (key: string) => boolean;
  onToggleItem: (key: string) => void;
}) {
  return (
    <Collapsible open={isOpen} onOpenChange={onToggle}>
      <CollapsibleTrigger className="flex min-h-11 items-center gap-1.5 w-full text-left group">
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-primary motion-safe:transition-transform", !isOpen && "-rotate-90")} />
        <span className="min-w-0 flex-1 text-sm font-semibold text-primary [overflow-wrap:anywhere]">
          {category}
        </span>
        <span className="text-xs text-muted-foreground">
          ({ingredients.length})
        </span>
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-0">
        <ul className="divide-y divide-border/60">
          {ingredients.map((ingredient) => {
            const key = `${ingredient._index}-${ingredient.name}`;
            return (
              <IngredientItem
                key={key}
                ingredient={ingredient}
                checked={isChecked(key)}
                onToggle={() => onToggleItem(key)}
              />
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

// Main checklist component
export function IngredientChecklist({ ingredients, recipeId }: { ingredients: Ingredient[]; recipeId?: string }) {
  const { toggleChecked, isChecked } = useIngredientChecklist(ingredients, recipeId);
  const groupedIngredients = useGroupedIngredients(ingredients);
  const { openCategories, toggleCategory } = useCategoryState(
    groupedIngredients.map(g => g.category)
  );

  return (
    <div className="space-y-4">
      {groupedIngredients.map(({ category, ingredients: categoryIngredients }) => (
        <CategoryGroup
          key={category}
          category={category}
          ingredients={categoryIngredients}
          isOpen={openCategories[category] ?? true}
          onToggle={() => toggleCategory(category)}
          isChecked={isChecked}
          onToggleItem={toggleChecked}
        />
      ))}
    </div>
  );
}

// Wrapper component that includes the toggle button inline
export function IngredientChecklistWithHeader({
  ingredients,
  recipeId,
  renderHeader
}: {
  ingredients: Ingredient[];
  recipeId?: string;
  renderHeader?: (toggleButton: React.ReactNode) => React.ReactNode;
}) {
  const { allChecked, checkedCount, checkAll, uncheckAll, toggleChecked, isChecked } = useIngredientChecklist(ingredients, recipeId);
  const groupedIngredients = useGroupedIngredients(ingredients);
  const { openCategories, toggleCategory } = useCategoryState(
    groupedIngredients.map(g => g.category)
  );

  const toggleButton = (
    <IngredientToggleButton
      allChecked={allChecked}
      onCheckAll={checkAll}
      onUncheckAll={uncheckAll}
    />
  );

  return (
    <>
      {renderHeader?.(toggleButton)}
      {ingredients.length > 0 && <div className="flex items-center gap-3 pb-2">
        <ProgressTrack count={checkedCount} total={ingredients.length} className="flex-1" />
        <span role="status" className="text-sm tabular-nums text-muted-foreground">
          {checkedCount} / {ingredients.length} <span className="sr-only">ingrédients cochés</span>
        </span>
      </div>}
      <div className="space-y-2 pb-4">
        {groupedIngredients.map(({ category, ingredients: categoryIngredients }) => (
          <CategoryGroup
            key={category}
            category={category}
            ingredients={categoryIngredients}
            isOpen={openCategories[category] ?? true}
            onToggle={() => toggleCategory(category)}
            isChecked={isChecked}
            onToggleItem={toggleChecked}
          />
        ))}
      </div>
    </>
  );
}
