import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import Home from './Home';

const chat = vi.hoisted(() => ({ messages: [{ timestamp: new Date() }], cookingRecipeId: null as string | null }));
vi.mock('@/hooks/useHomeChat', () => ({ useHomeChat: () => chat }));
vi.mock('@/components/chat/RecipeReview', () => ({ RecipeReview: () => null }));
vi.mock('@/components/chat/ChatInterface', () => ({ ChatInterface: () => null }));
vi.mock('@/components/cooking/CookingModeContainer', () => ({ CookingModeContainer: () => null }));
vi.mock('@/components/InstallBanner', () => ({ InstallBanner: () => null }));

it('réserve la navigation aux moments hors conversation et hors cuisine', async () => {
  const home = () => <MemoryRouter initialEntries={['/home']}><Home /></MemoryRouter>;
  const { rerender } = render(home());
  const modes = () => screen.queryByRole('navigation', { name: 'Modes' });

  expect(screen.getByRole('link', { name: 'Assistant' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Livre' })).toHaveAttribute('href', '/dashboard');
  expect(screen.getByRole('link', { name: 'Planning' })).toHaveAttribute('href', '/meal-planning');

  chat.cookingRecipeId = 'soupe';
  rerender(home());
  await waitFor(() => expect(modes()).toBeNull());
  chat.cookingRecipeId = null;
  rerender(home());
  expect(modes()).toBeInTheDocument();

  chat.messages.push({ timestamp: new Date() });
  rerender(home());
  await waitFor(() => expect(modes()).toBeNull());
  chat.messages.pop();
  rerender(home());
  expect(modes()).toBeInTheDocument();
});
