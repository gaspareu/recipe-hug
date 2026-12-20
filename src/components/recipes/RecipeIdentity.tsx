import { ListOrdered, Users } from 'lucide-react';

export function RecipeIdentity({ steps, servings }: { steps: number; servings: number }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <ListOrdered className="size-4" aria-hidden="true" />
        {steps} étape{steps === 1 ? '' : 's'}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Users className="size-4" aria-hidden="true" />
        {servings} portion{servings === 1 ? '' : 's'}
      </span>
    </p>
  );
}
