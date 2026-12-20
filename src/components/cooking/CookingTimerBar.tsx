import { Timer, X, BellRing, Pause, Play, Check, ListChecks, ChefHat } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTimer, type CookingTimer } from '@/hooks/useCookingTimers';

interface TimerPillProps {
  timer: CookingTimer;
  onToggle: (id: string) => void;
  onDismiss: (id: string) => void;
}

function TimerPill({ timer, onToggle, onDismiss }: TimerPillProps) {
  const handleClick = () => {
    if (timer.done) onDismiss(timer.id);
    else onToggle(timer.id);
  };

  return (
    <div className="flex shrink-0 items-center rounded-2xl border border-border bg-card animate-cook-pop">
      <button
        type="button"
        onClick={handleClick}
        aria-label={timer.done
          ? `Arrêter le minuteur ${timer.label} · ${formatTimer(timer.total)}`
          : timer.running
            ? `Mettre en pause ${timer.label} · ${formatTimer(timer.total)}`
            : `Reprendre ${timer.label} · ${formatTimer(timer.total)}`}
        className={cn(
          'flex h-11 shrink-0 touch-manipulation cursor-pointer items-center gap-1.5 rounded-xl px-2 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
          timer.done ? 'bg-accent/20 animate-cook-pulse' : 'hover:bg-muted',
        )}
      >
        {timer.done
          ? <BellRing className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          : <Timer className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
        <span className="min-w-0">
          <span className={cn('block font-mono text-sm font-bold tabular-nums leading-none', timer.done ? 'text-primary' : 'text-foreground')}>
            {formatTimer(timer.remaining)}
          </span>
          <span className="block max-w-24 truncate text-[11px] font-bold uppercase leading-tight tracking-wide text-muted-foreground">
            {timer.done ? 'Terminé' : timer.label}
          </span>
        </span>
        {timer.done
          ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          : timer.running
            ? <Pause className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            : <Play className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </button>
      {!timer.done && (
        <button type="button" aria-label={`Annuler le minuteur ${timer.label} · ${formatTimer(timer.total)}`}
          className="grid size-11 shrink-0 touch-manipulation place-items-center rounded-xl text-muted-foreground hover:bg-muted active:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() => onDismiss(timer.id)}>
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface CookingTimerBarProps {
  timers: CookingTimer[];
  onToggle: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function CookingTimerBar({ timers, onToggle, onDismiss }: CookingTimerBarProps) {
  if (!timers.length) return null;
  return (
    <div className="shrink-0 border-b border-t border-border bg-muted/20">
      <span role="status" className="sr-only">{timers.filter(timer => timer.done).map(timer => `${timer.label} · ${formatTimer(timer.total)} terminé`).join(', ')}</span>
      <div className="flex min-h-14 items-center gap-1.5 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overscroll-x-contain px-1 py-1">
          {timers.map(timer => (
            <TimerPill key={timer.id} timer={timer} onToggle={onToggle} onDismiss={onDismiss} />
          ))}
        </div>
      </div>
    </div>
  );
}

interface CookingToolsProps {
  servings: number;
  onOpenIngredients: () => void;
  onOpenChat: () => void;
  context?: string;
}

export function CookingTools({ servings, onOpenIngredients, onOpenChat, context }: CookingToolsProps) {
  const portions = `${servings} portion${servings > 1 ? 's' : ''}`;
  return (
    <div className="grid shrink-0 grid-cols-2 divide-x divide-border border-t bg-card pb-[var(--app-safe-area-bottom,env(safe-area-inset-bottom))]">
      <button type="button" onClick={onOpenIngredients}
        className="flex min-h-14 min-w-0 touch-manipulation items-center justify-center gap-2 px-2 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        aria-label={`Ingrédients · Ajuster les quantités pour ${portions}`}>
        <ListChecks className="size-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Ingrédients</span>
          <span className="block truncate text-xs tabular-nums text-muted-foreground">{portions}</span>
        </span>
      </button>
      <button type="button" onClick={onOpenChat}
        className="flex min-h-14 min-w-0 touch-manipulation items-center justify-center gap-2 px-2 py-1 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <ChefHat className="size-5 shrink-0 text-primary" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Chef</span>
          <span className="block truncate text-xs text-muted-foreground">{context ?? 'Poser une question'}</span>
        </span>
      </button>
    </div>
  );
}
