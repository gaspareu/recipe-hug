import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { toast } from '@/components/ui/sonner';
import { CookidooNotifications } from './CookidooNotifications';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
vi.mock('@/components/ui/sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

it('suit la recette après navigation puis arrête les requêtes à la première confirmation', async () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  try {
    const key = ['cookidoo-recipe', 'me', 'r'];
    const queryFn = vi.fn().mockResolvedValueOnce({ adaptation: { id: 'a', status: 'preparing' } })
      .mockResolvedValue({ adaptation: { id: 'a', status: 'ready', recipe: { title: 'Pain' } } });
    render(<QueryClientProvider client={client}><MemoryRouter><CookidooNotifications /></MemoryRouter></QueryClientProvider>);
    await client.fetchQuery({ queryKey: key, queryFn });
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(12000); });
    expect(queryFn).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Version Cookidoo prête', expect.objectContaining({ description: 'Pain' }));
  } finally {
    client.clear();
    vi.useRealTimers();
  }
});
