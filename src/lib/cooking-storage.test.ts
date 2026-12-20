import { afterEach, expect, it, vi } from 'vitest';
import { clearCookingSessions, COOKING_PREFIX, COOKING_MAX_AGE } from './cooking-storage';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

it('purge les données périmées, puis toutes les cuissons à la déconnexion', () => {
  sessionStorage.setItem('autre', 'ok');
  sessionStorage.setItem(COOKING_PREFIX + 'a', JSON.stringify({ savedAt: Date.now() }));
  sessionStorage.setItem(COOKING_PREFIX + 'b', JSON.stringify({ savedAt: Date.now() - COOKING_MAX_AGE - 1 }));
  sessionStorage.setItem(COOKING_PREFIX + 'c', '{');
  clearCookingSessions();
  expect(sessionStorage.getItem(COOKING_PREFIX + 'a')).toBeTruthy();
  expect(sessionStorage.length).toBe(2);
  clearCookingSessions(true);
  expect(sessionStorage.length).toBe(1);
  expect(sessionStorage.getItem('autre')).toBe('ok');
});

it('accepte le stockage indisponible', () => {
  vi.spyOn(Storage.prototype, 'key').mockImplementation(() => { throw new Error('Bloqué'); });
  sessionStorage.setItem('autre', 'ok');
  expect(() => clearCookingSessions(true)).not.toThrow();
});
