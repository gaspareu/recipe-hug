import { useId, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

interface IngredientRowProps {
  children: ReactNode;
  quantity?: string;
  checked: boolean;
  onToggle: () => void;
  variant?: 'recipe' | 'shopping' | 'cooking';
}

export function IngredientRow({ children, quantity, checked, onToggle, variant = 'recipe' }: IngredientRowProps) {
  const id = useId();
  const row = cn('flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left touch-manipulation transition-colors',
    checked ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-muted/60');
  const content = (
    <span className={cn('flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]',
      checked ? 'text-muted-foreground line-through' : 'text-foreground')}>
      {quantity && (
        <span className={cn('min-w-0 font-semibold tabular-nums', !checked && 'text-primary',
          variant === 'shopping' && 'order-last text-sm')}>
          {quantity}
        </span>
      )}
      {quantity && ' '}
      <span className="min-w-0 flex-auto">{children}</span>
    </span>
  );

  // Le mode cuisine expose un bouton à bascule, utilisable sur toute la ligne.
  if (variant === 'cooking') {
    return (
      <button type="button" aria-pressed={checked} onClick={onToggle}
        className={cn(row, 'focus-visible:ring-2 focus-visible:ring-ring')}>
        <span aria-hidden="true" className={cn('grid size-5 shrink-0 place-items-center rounded-md border border-primary',
          checked && 'bg-primary text-primary-foreground')}>
          {checked && <Check className="size-4 motion-safe:animate-[cook-pop_200ms_ease-out_both]" />}
        </span>
        {content}
      </button>
    );
  }
  return (
    <label htmlFor={id} className={row}>
      <Checkbox id={id} checked={checked} onCheckedChange={onToggle} className="size-5 rounded-md transition-colors motion-safe:[&_svg]:animate-[cook-pop_200ms_ease-out_both]" />
      {content}
    </label>
  );
}
