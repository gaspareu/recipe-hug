import type { Step } from '@/types/recipe';

export function formatDuration(minutes?: number): string | null {
  if (!minutes || !Number.isFinite(minutes) || minutes < 0) return null;
  const seconds = Math.round(minutes * 60);
  const hours = Math.floor(seconds / 3600);
  const mins = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  return [hours && `${hours} h`, mins && `${mins} min`, rest && `${rest} s`].filter(Boolean).join(' ') || null;
}

// Ne pas présenter une durée partielle ou des tâches en parallèle comme un total.
export function recipeMinutes(steps: Step[]): number | null {
  let total = 0;
  for (const step of steps) {
    if (!step || step.parallel_with?.length || !step.duration_minutes || !Number.isFinite(step.duration_minutes) || step.duration_minutes < 0) return null;
    total += step.duration_minutes;
  }
  return total || null;
}

export function recipeDuration(steps: Step[]): string | null {
  return formatDuration(recipeMinutes(steps) ?? undefined);
}
