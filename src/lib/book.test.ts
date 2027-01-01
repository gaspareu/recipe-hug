import { expect, it } from 'vitest';
import { magazine } from './book';
import { recipeMinutes } from './recipe-duration';

it('conserve les trois nouveautés et ne duplique pas les favoris de saison', () => {
  const rows = Array.from({ length: 10 }, (_, id) => ({
    id, is_favorite: true, season: id < 6 ? 'été' : 'hiver', status: 'draft',
  }));
  const items = magazine(rows, new Date(2026, 6, 1));
  expect(items.map(item => item.row)).toEqual(rows);
  expect(items.map(item => item.heading).filter(Boolean)).toEqual(['En ce moment', 'Tes incontournables', 'La suite du Livre']);
});

it('évite de présenter une durée incertaine dans le Livre', () => {
  const step = { order: 1, text: 'Cuire', duration_minutes: 15 };
  expect(recipeMinutes([step, step])).toBe(30);
  expect(recipeMinutes([step, { ...step, duration_minutes: undefined }])).toBeNull();
  expect(recipeMinutes([step, { ...step, parallel_with: [1] }])).toBeNull();
  expect(recipeMinutes([])).toBeNull();
});

it('distingue les recettes à redécouvrir des brouillons sans cuisson enregistrée', () => {
  const rows = Array.from({ length: 10 }, (_, id) => ({
    id, is_favorite: false, status: 'draft',
    last_cooked_at: id < 4 ? '2026-06-29' : id < 7 ? null : '2026-01-01',
  }));
  const items = magazine(rows, new Date(2026, 6, 1));
  expect(items[3]).toEqual({ row: rows[7], heading: 'À redécouvrir' });
  expect(items[6]).toEqual({ row: rows[4], heading: 'À essayer' });
  expect(items[9].row).toBe(rows[3]);
});
