import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useCookingTimers } from './useCookingTimers';
import { useViewportHeight } from './useViewportHeight';
import { playChime } from '@/lib/playChime';

const position = z.number().int().nonnegative();
const snapshot = z.object({
  savedAt: position,
  index: position,
  servings: position.positive(),
  checked: z.array(position),
  completed: z.array(position),
  timers: z.array(z.object({
    total: z.number().positive(),
    stepIndex: position,
    running: z.boolean(),
    deadline: z.number().positive(),
    leftMs: z.number().positive(),
  })).max(100),
});

function readSession(key: string, count: number) {
  try {
    const saved = snapshot.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null'));
    const age = Date.now() - saved.savedAt;
    if (age < 0 || age > 48 * 3600_000 || saved.index > count ||
      saved.timers.some(timer => timer.stepIndex >= count || timer.leftMs > timer.total * 1000)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function useCookingSession(id: string, count: number) {
  useViewportHeight();
  const key = 'grimoire:cooking:' + id + ':' + count;
  const [saved] = useState(() => readSession(key, count));
  const controls = useCookingTimers({ onTimerDone: playChime, initial: saved?.timers });
  return { ...controls, saved, key };
}

// Sauvegarder les échéances, jamais le contenu des recettes ni les échanges avec Chef.
export function useCookingBackup(
  session: ReturnType<typeof useCookingSession>, index: number, servings: number,
  checked: Set<number>, completed: Set<number>, done: boolean,
) {
  const { key, timers } = session;
  const active = timers.filter(t => !t.done).map(({ total, stepIndex, running, deadline, leftMs }) =>
    ({ total, stepIndex, running, deadline, leftMs }));
  const hasProgress = active.length > 0 || (!done && (index > 0 || checked.size > 0 || completed.size > 0));
  const data = hasProgress ? JSON.stringify({ index, servings, checked: [...checked], completed: [...completed], timers: active }) : null;

  // Le décompte à l’écran ne change pas les données à écrire.
  useEffect(() => {
    try {
      if (data) sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(data), savedAt: Date.now() }));
      else sessionStorage.removeItem(key);
    } catch { /* La cuisson fonctionne aussi sans stockage. */ }
  }, [key, data]);

  function discard() {
    try { sessionStorage.removeItem(key); } catch { /* Stockage indisponible. */ }
  }
  return { hasProgress, discard };
}
