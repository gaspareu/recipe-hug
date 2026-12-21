import { useMemo } from 'react';
import { Clock } from 'lucide-react';
import { formatDuration } from '@/lib/recipe-duration';
import type { Step } from '@/types/recipe';

interface RecipeStepsListProps {
  steps: Step[];
}

/**
 * Liste d'étapes en lecture seule (fiche recette). La cuisson interactive
 * (cochage, progression) se fait désormais dans le mode cuisine.
 */
export function RecipeStepsList({ steps }: RecipeStepsListProps) {
  const sorted = useMemo(() => [...steps].sort((a, b) => a.order - b.order), [steps]);

  if (sorted.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucune étape</p>;
  }

  return (
    <ol className="divide-y divide-border">
      {sorted.map((step, index) => {
        const duration = formatDuration(step.duration_minutes);
        return (
          <li key={step.order} className="flex items-start gap-3 py-5 first:pt-1 last:pb-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-sans text-sm text-primary">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-2 [overflow-wrap:anywhere]">
              {(step.title || duration) && <div className="flex flex-wrap items-center justify-between gap-2">
                {step.title && <h3 className="text-lg font-semibold leading-snug">{step.title}</h3>}
                {duration && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-sm font-medium tabular-nums text-primary">
                  <Clock className="size-3.5" aria-hidden="true" />{duration}
                </span>}
              </div>}
              <p className="text-base leading-relaxed text-foreground">{step.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
