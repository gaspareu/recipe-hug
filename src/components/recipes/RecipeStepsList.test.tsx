import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { RecipeStepsList } from './RecipeStepsList';
import { recipeDuration } from '@/lib/recipe-duration';
import type { Step } from '@/types/recipe';

describe('RecipeStepsList', () => {
  it('affiche les étapes triées par ordre, numérotées', () => {
    const steps: Step[] = [
      { order: 2, text: 'Mélanger' },
      { order: 1, text: 'Préchauffer' },
    ];
    render(<RecipeStepsList steps={steps} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    // Premier élément = ordre 1 (« Préchauffer »), numéroté 1
    expect(items[0]).toHaveTextContent('1');
    expect(items[0]).toHaveTextContent('Préchauffer');
    expect(items[1]).toHaveTextContent('2');
    expect(items[1]).toHaveTextContent('Mélanger');
  });

  it('affiche un message quand il n’y a aucune étape', () => {
    render(<RecipeStepsList steps={[]} />);
    expect(screen.getByText(/aucune étape/i)).toBeInTheDocument();
  });
});

it('affiche les durées longues en heures et les durées brèves en secondes', () => {
  render(<RecipeStepsList steps={[
    { order: 1, duration_minutes: 1440, text: 'Repos' },
    { order: 2, duration_minutes: 75, text: 'Cuisson' },
    { order: 3, duration_minutes: 0.5, text: 'Mixer' },
  ]} />);
  for (const label of ['24 h', '1 h 15 min', '30 s']) expect(screen.getByText(label)).toBeInTheDocument();
});

it('ne cumule que des étapes successives dont les durées sont connues', () => {
  const first = { order: 1, text: 'Repos', duration_minutes: 60 };
  const last = { order: 2, text: 'Cuire', duration_minutes: 15 };
  expect(recipeDuration([first, last])).toBe('1 h 15 min');
  expect(recipeDuration([first, { ...last, parallel_with: [1] }])).toBeNull();
  expect(recipeDuration([first, { ...last, duration_minutes: undefined }])).toBeNull();
  expect(recipeDuration([])).toBeNull();
});
