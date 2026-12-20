import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Ingredient } from '@/types/recipe';

interface IngredientEditorProps {
  ingredients: Ingredient[];
  onChange: (ingredients: Ingredient[]) => void;
}

const categories = [
  'Légume',
  'Fruit',
  'Viande',
  'Poisson',
  'Produit laitier',
  'Céréale',
  'Épice',
  'Autre',
];

const units = ['g', 'kg', 'ml', 'L', 'pièce', 'c. à soupe', 'c. à café', 'pincée'];

export function IngredientEditor({ ingredients, onChange }: IngredientEditorProps) {
  const addIngredient = () => {
    onChange([...ingredients, { name: '', category: 'Autre', quantity: 1, unit: 'pièce' }]);
  };

  const updateIngredient = (index: number, field: keyof Ingredient, value: string | number) => {
    const updated = [...ingredients];
    updated[index] = { ...updated[index], [field]: value };
    onChange(updated);
  };

  const removeIngredient = (index: number) => {
    onChange(ingredients.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      {!ingredients.length && <p className="text-sm text-muted-foreground">Aucun ingrédient pour le moment.</p>}
      {ingredients.map((ingredient, index) => (
        <div key={index} role="group" aria-label={`Ingrédient ${index + 1}`}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2 rounded-2xl border bg-muted/30 p-3 sm:grid-cols-[1fr_1.2fr_1.6fr]">
          <div className="col-span-full flex min-w-0 items-center gap-2">
            <Input placeholder="Nom" aria-label={`Nom de l'ingrédient ${index + 1}`}
              value={ingredient.name} className="min-w-0 flex-1 font-medium"
              onChange={event => updateIngredient(index, 'name', event.target.value)} />
            <Button type="button" variant="ghost" size="icon"
              aria-label={`Supprimer l'ingrédient ${index + 1}`}
              className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => removeIngredient(index)}>
              <Trash2 />
            </Button>
          </div>
          <Input type="number" step="any" inputMode="decimal" placeholder="Qté"
            aria-label={`Quantité de l'ingrédient ${index + 1}`}
            value={ingredient.quantity} className="min-w-0 tabular-nums"
            onChange={event => updateIngredient(index, 'quantity', parseFloat(event.target.value) || 0)} />
          <Select value={ingredient.unit} onValueChange={value => updateIngredient(index, 'unit', value)}>
            <SelectTrigger aria-label={`Unité de l'ingrédient ${index + 1}`}>
              <SelectValue placeholder="Unité" />
            </SelectTrigger>
            <SelectContent>
              {ingredient.unit && !units.includes(ingredient.unit) && (
                <SelectItem value={ingredient.unit}>{ingredient.unit}</SelectItem>
              )}
              {units.map(unit => <SelectItem key={unit} value={unit}>{unit}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={ingredient.category || 'Autre'} onValueChange={value => updateIngredient(index, 'category', value)}>
            <SelectTrigger className="col-span-2 sm:col-span-1" aria-label={`Catégorie de l'ingrédient ${index + 1}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ingredient.category && !categories.includes(ingredient.category) && (
                <SelectItem value={ingredient.category}>{ingredient.category}</SelectItem>
              )}
              {categories.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      ))}
      <Button type="button" variant="outline" className="w-full border-dashed" onClick={addIngredient}>
        <Plus /> Ajouter un ingrédient
      </Button>
    </div>
  );
}
