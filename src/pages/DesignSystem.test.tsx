import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import DesignSystem from './DesignSystem';

describe('Catalogue Grimoire', () => {
  it('permet d’ajouter et retirer un favori', () => {
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    const heart = screen.getByRole('button', { name: 'Ajouter aux favoris' });
    fireEvent.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'false');
  });

  it('valide les étapes et permet de revenir en arrière ou de recommencer', () => {
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Étape suivante' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 étape validée');
    fireEvent.click(screen.getByRole('button', { name: 'Étape précédente' }));
    expect(screen.getByRole('status')).toHaveTextContent('0 étapes validées');
    fireEvent.click(screen.getByRole('button', { name: 'Étape suivante' }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recommencer' }));
    expect(screen.getByText('Étape 1 sur 2')).toBeInTheDocument();
  });

  it('adapte les quantités et le planning de démonstration', () => {
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter les portions' }));
    const ricotta = screen.getByRole('checkbox', { name: '120 g de ricotta' });
    fireEvent.click(ricotta);
    fireEvent.click(screen.getByRole('button', { name: 'Réduire les portions' }));
    expect(screen.getByRole('checkbox', { name: '80 g de ricotta' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter au planning' }));
    expect(screen.getByText('Tartines poire, ricotta et miel', { selector: 'p' })).toBeInTheDocument();
  });

  it('laisse le thème du document intact', () => {
    const initial = document.documentElement.className;
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Mode sombre' }));
    expect(screen.getByRole('main')).toHaveClass('dark');
    expect(document.documentElement.className).toBe(initial);
  });
  it('ferme le dialogue au clavier, rend le focus et abandonne la saisie', async () => {
    const user = userEvent.setup();
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    await user.click(screen.getByRole('tab', { name: 'Interactions' }));
    const trigger = screen.getByRole('button', { name: 'Renommer' });
    await user.click(trigger);
    await user.clear(screen.getByLabelText('Nom de la recette'));
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Velouté de courge');
  });

  it('permet de fermer le panneau et d’annuler le retrait', async () => {
    const user = userEvent.setup();
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    await user.click(screen.getByRole('tab', { name: 'Interactions' }));
    await user.click(screen.getByRole('button', { name: 'Voir les ingrédients' }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Ingrédients du velouté');
    await user.click(screen.getByRole('button', { name: 'Fermer' }));
    await user.click(screen.getByRole('button', { name: 'Retirer' }));
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Retirer cette recette ?');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('status')).toHaveTextContent('Velouté de courge');
  });
});
