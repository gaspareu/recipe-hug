import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import DesignSystem from './DesignSystem';

describe('Catalogue Grimoire', () => {
  it('adapte les quantités et le planning de démonstration', () => {
    render(<TooltipProvider><DesignSystem /></TooltipProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une portion' }));
    expect(screen.getByText('120 g de ricotta')).toBeInTheDocument();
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
});
