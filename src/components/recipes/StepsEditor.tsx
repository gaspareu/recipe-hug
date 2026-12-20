import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Step } from '@/types/recipe';

interface StepsEditorProps {
  steps: Step[];
  onChange: (steps: Step[]) => void;
}

export function StepsEditor({ steps, onChange }: StepsEditorProps) {
  // Les indices d’édition suivent l’ordre affiché, même après un import.
  const ordered = [...steps].sort((a, b) => a.order - b.order);
  const renumber = (items: Step[]) => {
    // Les liens entre étapes parallèles utilisent les numéros de la recette.
    const newOrders = new Map(items.map((item, index) => [item.order, index + 1]));
    onChange(items.map((step, index) => {
      const updated = { ...step, order: index + 1 };
      if (step.parallel_with) {
        updated.parallel_with = step.parallel_with.flatMap(order => {
          const next = newOrders.get(order);
          return next === undefined ? [] : [next];
        });
      }
      return updated;
    }));
  };

  const moveStep = (index: number, offset: number) => {
    const next = [...ordered];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    renumber(next);
  };

  return (
    <div className="space-y-3">
      {!ordered.length && <p className="text-sm text-muted-foreground">Aucune étape pour le moment.</p>}
      {ordered.map((step, index) => (
        <div key={index} role="group" aria-label={`Étape ${step.order}`}
          className="rounded-2xl border bg-muted/30 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <span className="mr-auto grid size-8 place-items-center rounded-full bg-primary font-serif font-semibold text-primary-foreground">
              {step.order}.
            </span>
            <Button type="button" variant="ghost" size="icon" aria-label="Monter l'étape"
              onClick={() => moveStep(index, -1)} disabled={index === 0}>
              <ChevronUp />
            </Button>
            <Button type="button" variant="ghost" size="icon" aria-label="Descendre l'étape"
              onClick={() => moveStep(index, 1)} disabled={index === ordered.length - 1}>
              <ChevronDown />
            </Button>
            <Button type="button" variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label={`Supprimer l'étape ${step.order}`}
              onClick={() => renumber(ordered.filter((_, i) => i !== index))}>
              <Trash2 />
            </Button>
          </div>
          <Textarea
            aria-label={`Description de l'étape ${step.order}`}
            placeholder={`Décrivez l'étape ${step.order}...`}
            value={step.text}
            onChange={event => onChange(ordered.map((item, i) =>
              i === index ? { ...item, text: event.target.value } : item))}
            className="min-h-24 resize-y"
          />
        </div>
      ))}
      <Button type="button" variant="outline" className="w-full border-dashed"
        onClick={() => onChange([...ordered, { order: (ordered.at(-1)?.order ?? 0) + 1, text: '' }])}>
        <Plus /> Ajouter une étape
      </Button>
    </div>
  );
}
