import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ImageGallery } from './image-gallery';

it('sépare le favori du lien vers la recette et préserve le titre accessible', async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const onToggleFavorite = vi.fn();
  const gallery = (imageUrl: string | null) => (
    <MemoryRouter>
      <TooltipProvider>
        <ImageGallery items={[{ id: '42', title: 'Tarte aux pommes', imageUrl }]}
          onOpen={onOpen} onToggleFavorite={onToggleFavorite} />
      </TooltipProvider>
    </MemoryRouter>
  );
  const { rerender } = render(gallery(null));
  const link = screen.getByRole('link', { name: 'Tarte aux pommes' });
  const button = screen.getByRole('button', { name: /Ajouter aux favoris.*Tarte aux pommes/ });
  rerender(gallery('/tarte.jpg'));
  expect(screen.getByRole('link', { name: 'Tarte aux pommes' })).toBe(link);
  expect(link.querySelector('img')).toHaveAttribute('src', '/tarte.jpg');
  expect(link).toHaveAttribute('href', '/recipes/42');
  expect(link).not.toContainElement(button);
  await user.click(button);
  expect(onToggleFavorite).toHaveBeenCalledWith('42', true);
  expect(onOpen).not.toHaveBeenCalled();
});
