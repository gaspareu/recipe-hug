import { Clock, ListOrdered, Users } from 'lucide-react';

import type { Step } from '@/types/recipe';
import { recipeDuration } from '@/lib/recipe-duration';

export function RecipeIdentity({ steps, servings }: { steps: Step[]; servings: number }) {
  const duration = recipeDuration(steps);
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <ListOrdered className="size-4" aria-hidden="true" />
        {steps.length} étape{steps.length === 1 ? '' : 's'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Users className="size-4" aria-hidden="true" />
        {servings} portion{servings === 1 ? '' : 's'}
      </span>
      {duration && <span className="inline-flex items-center gap-1.5 font-medium text-primary">
        <Clock className="size-4" aria-hidden="true" />
        <span className="sr-only">Durée des étapes </span>{duration}
      </span>}
    </p>
  );
}
