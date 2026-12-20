import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CookingTimerBar, CookingTools } from './CookingTimerBar';
import type { CookingTimer } from '@/hooks/useCookingTimers';

const running: CookingTimer = { id: '1', label: 'Œufs', total: 360, remaining: 357, running: true, done: false, stepIndex: 0 };
const finished: CookingTimer = { id: '2', label: 'Champignons', total: 300, remaining: 0, running: false, done: true, stepIndex: 1 };

describe('CookingTimerBar', () => {
  const renderBar = (timers: CookingTimer[]) => render(
    <CookingTimerBar
      timers={timers}
      onToggle={vi.fn()}
      onDismiss={vi.fn()}
    />,
  );

  it('ne réserve aucun espace sans minuteur', () => {
    expect(renderBar([]).container).toBeEmptyDOMElement();
  });

  it('donne accès aux ingrédients et à Chef même sans minuteur', () => {
    const ingredients = vi.fn(), chat = vi.fn();
    render(<CookingTools servings={3} onOpenIngredients={ingredients} onOpenChat={chat} />);
    fireEvent.click(screen.getByRole('button', { name: /Ingrédients · Ajuster les quantités pour 3 portions/ }));
    fireEvent.click(screen.getByRole('button', { name: /Chef/ }));
    expect(ingredients).toHaveBeenCalledTimes(1);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('affiche le label et le temps restant formaté', () => {
    renderBar([running]);
    expect(screen.getByText('Œufs')).toBeInTheDocument();
    expect(screen.getByText('5:57')).toBeInTheDocument();
  });

  it('affiche deux minuteurs simultanément dans la même bande', () => {
    renderBar([running, { ...running, id: '3', label: 'Étape 2', remaining: 268, stepIndex: 1 }]);
    expect(screen.getByText('5:57')).toBeInTheDocument();
    expect(screen.getByText('4:28')).toBeInTheDocument();
  });

  it('annule seulement le minuteur choisi, même en pause', () => {
    const dismiss = vi.fn();
    render(<CookingTimerBar timers={[running, { ...running, id: '3', running: false, total: 60 }]}
      onToggle={vi.fn()} onDismiss={dismiss} />);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler le minuteur Œufs · 1:00' }));
    expect(dismiss).toHaveBeenCalledWith('3');
  });

  it('met en pause un minuteur en marche', () => {
    const onToggle = vi.fn();
    render(<CookingTimerBar timers={[running]} onToggle={onToggle} onDismiss={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Mettre en pause Œufs/ }));
    expect(onToggle).toHaveBeenCalledWith('1');
  });

  it('affiche « Terminé ! » et permet d’arrêter un minuteur fini', () => {
    const onDismiss = vi.fn();
    render(<CookingTimerBar timers={[finished]} onToggle={vi.fn()} onDismiss={onDismiss} />);
    expect(screen.getByText('Terminé')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Arrêter le minuteur Champignons/ }));
    expect(onDismiss).toHaveBeenCalledWith('2');
  });
});
