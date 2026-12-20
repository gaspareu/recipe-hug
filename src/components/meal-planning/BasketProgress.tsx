import { ProgressTrack } from '@/components/ui/progress-track';
import { Check } from 'lucide-react';

export function BasketProgress({ count, total }: { count: number; total: number }) {
  if (!total) return null;
  return (
    <div role="status" aria-atomic="true" className="shrink-0 rounded-xl bg-muted px-3 py-2 text-sm font-medium">
      <div className="flex flex-wrap items-center justify-between gap-x-2 tabular-nums">
        <span>{count} / {total} dans le panier</span>
        {count === total && (
          <span className="inline-flex items-center gap-1 text-primary">
            <Check aria-hidden="true" className="size-4 motion-safe:animate-[cook-pop_200ms_ease-out_both]" />
            Liste cochée
          </span>
        )}
      </div>
      <ProgressTrack count={count} total={total} className="mt-2" />
    </div>
  );
}
