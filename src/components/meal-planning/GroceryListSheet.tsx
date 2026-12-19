import { useState, useMemo } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { IngredientRow } from '@/components/recipes/IngredientRow';
import { ShoppingCart, Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { aggregateIngredients, groupByCategory, type GroceryIngredient } from '@/lib/grocery-list';

interface GroceryListSheetProps {
  ingredients: GroceryIngredient[];
  customMeals: string[];
  hasMeals: boolean;
}

export function GroceryListSheet({ ingredients, customMeals, hasMeals }: GroceryListSheetProps) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const aggregated = useMemo(() => aggregateIngredients(ingredients), [ingredients]);
  const grouped = useMemo(() => groupByCategory(aggregated), [aggregated]);

  const toggle = (name: string) => {
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const copyToClipboard = () => {
    const lines: string[] = [];
    for (const [category, items] of grouped) {
      lines.push(`— ${category} —`);
      for (const item of items) {
        const qty = item.quantities.length > 0 ? ` (${item.quantities.join(' + ')})` : '';
        lines.push(`• ${item.name}${qty}`);
      }
      lines.push('');
    }
    if (customMeals.length > 0) {
      lines.push('— Repas à compléter (prévoir les ingrédients) —');
      customMeals.forEach(m => lines.push(`• ${m}`));
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    toast.success('Liste copiée !');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Sheet onOpenChange={() => setChecked(new Set())}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-2 h-11 min-w-11"
          aria-label="Ouvrir la liste de courses"
          disabled={!hasMeals}
        >
          <ShoppingCart className="h-4 w-4" />
          <span className="hidden sm:inline">Courses</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="h-[85dvh] flex flex-col px-4 pt-3 sm:px-6">
        <SheetHeader className="flex-row flex-wrap items-center justify-between gap-1 space-y-0 pr-10 text-left">
          <SheetTitle className="text-base">Liste de courses</SheetTitle>
          <Button variant="ghost" size="sm" onClick={copyToClipboard} className="gap-1.5 h-11">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="text-xs">{copied ? 'Copié' : 'Copier'}</span>
          </Button>
        </SheetHeader>

        {aggregated.length > 0 && (
          <p role="status" className="rounded-lg bg-muted px-3 py-2 text-sm font-medium">
            {aggregated.filter(item => checked.has(item.name.toLowerCase())).length} / {aggregated.length} dans le panier
          </p>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain -mx-4 px-4 pb-[env(safe-area-inset-bottom)]">
          {aggregated.length === 0 && customMeals.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Aucun ingrédient à afficher pour cette semaine.
            </p>
          ) : (
            <div className="space-y-5 pb-6">
              {grouped.map(([category, items]) => (
                <div key={category}>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    {category}
                  </h3>
                  <div className="space-y-1">
                    {items.map(item => {
                      const key = item.name.toLowerCase();
                      const isChecked = checked.has(key);
                      return (
                        <IngredientRow key={key} variant="shopping" checked={isChecked}
                          onToggle={() => toggle(key)} quantity={item.quantities.join(' + ')}>
                          {item.name}
                        </IngredientRow>
                      );
                    })}
                  </div>
                </div>
              ))}

              {customMeals.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Repas à compléter
                  </h3>
                  <p className="text-xs text-muted-foreground/70 mb-2 italic">
                    Prévoir les ingrédients pour ces plats
                  </p>
                  <div className="space-y-1">
                    {customMeals.map((meal, i) => (
                      <div key={i} className="flex items-center gap-3 py-1.5 px-2">
                        <span className="text-sm text-foreground">• {meal}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
