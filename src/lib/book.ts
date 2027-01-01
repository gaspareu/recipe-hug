export const cravings = ['Express', 'Végétal', 'Mijoté', 'Sucré'] as const;

interface BookEntry {
  is_favorite: boolean | null;
  season?: string | null;
  status?: string;
  last_cooked_at?: string | null;
}

// Réserver la première ouverture aux nouveautés. Composer les suivantes
// par page pour que le chargement suivant ne déplace aucune recette.
export function magazine<T extends BookEntry>(rows: T[], now = new Date()) {
  const season = ['hiver', 'printemps', 'été', 'automne'][Math.floor(((now.getMonth() + 1) % 12) / 3)];
  const cutoff = now.getTime() - 90 * 86400000;
  const selections: [string, (row: T) => boolean][] = [
    ['En ce moment', row => row.season === season],
    ['Tes incontournables', row => !!row.is_favorite],
    ['À redécouvrir', row => !!row.last_cooked_at && Date.parse(row.last_cooked_at) < cutoff],
    ['À essayer', row => row.status === 'draft' && !row.last_cooked_at],
  ];
  const remaining = new Set(rows);
  const items: { row: T; heading?: string }[] = [];
  function take(group: T[], heading?: string) {
    group.forEach((row, index) => {
      remaining.delete(row);
      items.push({ row, heading: index === 0 ? heading : undefined });
    });
  }
  take(rows.slice(0, 3));
  for (const [heading, matches] of selections) {
    const group = [...remaining].filter(row => row.status !== 'archived' && matches(row)).slice(0, 3);
    if (group.length === 3) take(group, heading);
  }
  take([...remaining], items.length > 3 ? 'La suite du Livre' : undefined);
  return items;
}
