import { useCallback, useEffect, useRef, useState } from 'react';

/** Le compte à rebours passe en h:mm:ss à partir d'une heure. */
export function formatTimer(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor(safe / 60) % 60;
  const suffix = String(safe % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${suffix}` : `${minutes}:${suffix}`;
}

export interface CookingTimer {
  id: string;
  label: string;
  /** Durée totale, en secondes. */
  total: number;
  /** Temps restant, en secondes. */
  remaining: number;
  running: boolean;
  done: boolean;
  /** Index de l'étape à laquelle ce minuteur est rattaché. */
  stepIndex: number;
}

type TimerSnapshot = Pick<CookingTimer, 'total' | 'stepIndex' | 'running'> & { deadline: number; leftMs: number };

interface UseCookingTimersOptions {
  initial?: TimerSnapshot[];
  /** Appelé une fois lorsqu'un minuteur atteint zéro (ex : déclencher une sonnerie). */
  onTimerDone?: (timer: CookingTimer) => void;
}

/**
 * Gère un ensemble de minuteurs de cuisson (plusieurs en parallèle), avec un
 * tick d'une seconde. À zéro, un minuteur passe à `done` et `onTimerDone` est
 * appelé exactement une fois.
 */
export function useCookingTimers({ onTimerDone, initial = [] }: UseCookingTimersOptions = {}) {
  const [timers, setTimers] = useState<(CookingTimer & TimerSnapshot)[]>(() =>
    initial.map((timer, i) => {
      const ms = timer.running ? timer.deadline - Date.now() : timer.leftMs;
      return {
        ...timer, id: 'restored-' + i, label: 'Étape ' + (timer.stepIndex + 1),
        remaining: Math.max(0, Math.ceil(ms / 1000)), running: timer.running && ms > 0, done: ms <= 0,
      };
    }),
  );
  const announced = useRef(new Set<string>());
  const running = timers.some(timer => timer.running);

  useEffect(() => {
    for (const timer of timers) {
      if (!timer.done || announced.current.has(timer.id)) continue;
      announced.current.add(timer.id);
      onTimerDone?.(timer);
    }
  }, [timers, onTimerDone]);

  useEffect(() => {
    if (!running) return;
    // Safari peut suspendre les intervalles en arrière-plan. Repartir de
    // l’échéance réelle, sans rejouer les secondes manquées au retour.
    const sync = () => {
      const now = Date.now();
      setTimers(previous => {
        let changed = false;
        const next = previous.map(timer => {
          if (!timer.running) return timer;
          const remaining = Math.max(0, Math.ceil((timer.deadline - now) / 1000));
          if (remaining === timer.remaining) return timer;
          changed = true;
          return { ...timer, remaining, running: remaining > 0, done: remaining === 0 };
        });
        return changed ? next : previous;
      });
    };
    const interval = setInterval(sync, 1000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
    };
  }, [running]);

  const addTimer = useCallback((label: string, seconds: number, stepIndex: number) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const now = Date.now();
    const id = `${now}-${Math.random().toString(36).slice(2)}`;
    setTimers(prev => [...prev, {
      id, label, stepIndex, total: seconds, remaining: Math.ceil(seconds),
      deadline: now + seconds * 1000, leftMs: seconds * 1000, running: true, done: false,
    }]);
  }, []);

  const toggleTimer = useCallback((id: string) => {
    const now = Date.now();
    setTimers(prev => prev.map(timer => {
      if (timer.id !== id || timer.done) return timer;
      if (!timer.running) return { ...timer, deadline: now + timer.leftMs, running: true };
      const leftMs = Math.max(0, timer.deadline - now);
      return { ...timer, running: false, leftMs, remaining: Math.ceil(leftMs / 1000), done: leftMs === 0 };
    }));
  }, []);

  const dismissTimer = useCallback((id: string) => {
    setTimers(prev => prev.filter(t => t.id !== id));
  }, []);

  return { timers, addTimer, toggleTimer, dismissTimer };
}

/**
 * Minuteur en cours lié à l'étape affichée : premier minuteur non terminé dont
 * le stepIndex correspond. `null` si la session est terminée ou aucun ne correspond.
 */
export function findActiveStepTimer(
  timers: readonly CookingTimer[],
  stepIndex: number,
  sessionDone: boolean,
): CookingTimer | null {
  if (sessionDone) return null;
  return timers.find(t => t.stepIndex === stepIndex && !t.done) ?? null;
}
