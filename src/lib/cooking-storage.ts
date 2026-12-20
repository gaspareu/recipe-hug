export const COOKING_PREFIX = 'grimoire:cooking:';
export const COOKING_MAX_AGE = 48 * 60 * 60 * 1000;

export function clearCookingSessions(all = false) {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (!key?.startsWith(COOKING_PREFIX)) continue;
      if (!all) {
        try {
          const savedAt = JSON.parse(sessionStorage.getItem(key) ?? 'null')?.savedAt;
          const age = Date.now() - savedAt;
          if (Number.isFinite(savedAt) && age >= 0 && age <= COOKING_MAX_AGE) continue;
        } catch { /* Entrée invalide à retirer. */ }
      }
      sessionStorage.removeItem(key);
    }
  } catch { /* Le stockage peut être bloqué par le navigateur. */ }
}
