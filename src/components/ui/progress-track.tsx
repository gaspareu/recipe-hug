import { cn } from '@/lib/utils';

export function ProgressTrack({ count, total, className }: { count: number; total: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('h-1.5 overflow-hidden rounded-full bg-border', className)}>
      <div className="h-full origin-left rounded-full bg-primary motion-safe:transition-transform motion-safe:duration-200"
        style={{ transform: `scaleX(${total > 0 ? count / total : 0})` }} />
    </div>
  );
}
