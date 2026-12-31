import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
const connection = { configured: true };
vi.mock('@/hooks/useCookidooConnector', () => ({ useCookidooConnector: () => ({
  status: { data: connection, isLoading: false }, saveCredentials: { isPending: false }, deleteCredentials: { isPending: false },
}) }));
const prepare = vi.fn(), send = vi.fn(), check = vi.fn(), refresh = vi.fn();
const state = { adaptation: null, job: null, hasDestination: false, unavailable: false, isLoading: false, error: null, prepare: { mutateAsync: prepare }, send: { mutateAsync: send }, check: { mutateAsync: check }, acknowledgeAbsent: { mutateAsync: vi.fn() }, refresh } as Record<string, unknown>;
vi.mock('@/hooks/useCookidooExport', () => ({ useCookidooExport: () => state, CookidooError: class extends Error {} }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
import { toast } from 'sonner';
import { ExportToCookidooButton } from './ExportToCookidooButton';
const ready = { id: 'a1', status: 'ready', recipe: { title: 'Pain', steps: [{ order: 1, text: 'Pétrir 2 minutes.' }] }, ingredients: ['300 g de farine'], changes: ['Pétrissage dans le bol.'], notes: [], blockers: [], guided_steps: 1, reused: true };
const renderButton = () => render(<MemoryRouter><ExportToCookidooButton recipeId="r1" open showTrigger={false} /></MemoryRouter>);
describe('parcours Cookidoo', () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => { connection.configured = true; vi.clearAllMocks(); sessionStorage.clear(); Object.assign(state, { adaptation: null, job: null, hasDestination: false }); });
  it('lance en un clic et ouvre le suivi au clic suivant sans relancer', async () => {
    const card = () => <MemoryRouter><ExportToCookidooButton recipeId="r1" showTrigger={false} /></MemoryRouter>;
    const view = render(card());
    fireEvent.click(screen.getByRole('button', { name: /Adapter pour Cookidoo/ }));
    await waitFor(() => expect(prepare).toHaveBeenCalledExactlyOnceWith({}));
    expect(screen.queryByRole('dialog')).toBeNull();
    state.adaptation = { id: 'a1', status: 'preparing', attempt_times: ['2026-10-25T10:01:00Z', '2026-10-25T10:01:10Z'], max_corrections: 3 };
    view.rerender(card());
    fireEvent.click(screen.getByRole('button', { name: /Correction 1 sur 3/ }));
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByText('Correction automatique 1')).toBeInTheDocument();
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });
  it('demande de vérifier la version prête avant tout envoi', () => {
    state.adaptation = ready;
    render(<MemoryRouter><ExportToCookidooButton recipeId="r1" showTrigger={false} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Vérifier et envoyer/ }));
    expect(screen.getByRole('button', { name: 'Envoyer cette version' })).toBeEnabled();
    expect(send).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
  });
  it('permet de connecter Cookidoo sans quitter la recette', () => {
    connection.configured = false;
    renderButton();
    expect(screen.getByLabelText('Email Cookidoo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connecter mon compte Cookidoo' })).toBeEnabled();
    expect(refresh).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
  it('affiche un ancien succès sur la fiche sans notification à l’ouverture', () => {
    Object.assign(state, { job: { id: 'old', status: 'success', warnings: [] } });
    render(<MemoryRouter><ExportToCookidooButton recipeId="r1" showTrigger={false} /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /Disponible sur Cookidoo/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Disponible sur Cookidoo/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
  it('rouvre la copie envoyée depuis la carte sans nouvelle adaptation ni envoi automatique', async () => {
    Object.assign(state, {
      adaptation: ready, hasDestination: true,
      job: { id: 'existing', adaptation_id: ready.id, status: 'success', warnings: [] },
    });
    render(<MemoryRouter><ExportToCookidooButton recipeId="r1" showTrigger={false} /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Disponible sur Cookidoo/ }));
    expect(screen.getByRole('dialog', { name: 'Version envoyée' })).toBeVisible();
    expect(screen.getByText(/Aucune nouvelle adaptation/)).toBeVisible();
    expect(prepare).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour sur Cookidoo' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(prepare).not.toHaveBeenCalled();
  });
  it('signale la fin d’un envoi suivi depuis la fiche', () => {
    Object.assign(state, { job: { id: 'ongoing', status: 'pending' } });
    const page = () => <MemoryRouter><ExportToCookidooButton recipeId="r1" showTrigger={false} /></MemoryRouter>;
    const view = render(page());
    Object.assign(state, { job: { id: 'ongoing', status: 'success', warnings: [] } });
    view.rerender(page());
    expect(toast.success).toHaveBeenCalledTimes(1);
  });
  it('prépare une copie sans envoyer la recette ni annoncer un succès', async () => {
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Préparer la version Cookidoo' }));
    await waitFor(() => expect(prepare).toHaveBeenCalledWith({}));
    expect(send).not.toHaveBeenCalled(); expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByText(/Votre recette dans le Livre reste inchangée/)).toBeInTheDocument();
  });
  it('réutilise une version prête et présente les changements avant confirmation', async () => {
    Object.assign(state, { adaptation: ready, hasDestination: true });
    renderButton();
    expect(screen.getByText(/Aucune nouvelle adaptation/)).toBeInTheDocument();
    expect(screen.getByText('Pétrissage dans le bol.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour sur Cookidoo' }));
    await waitFor(() => expect(send).toHaveBeenCalled()); expect(prepare).not.toHaveBeenCalled();
  });
  it('bloque l’envoi lorsque des précisions manquent et les applique uniquement à la copie', async () => {
    Object.assign(state, { adaptation: { ...ready, status: 'needs_input', blockers: ['Préciser l’eau pour la vapeur.'] } });
    renderButton();
    expect(screen.queryByRole('button', { name: 'Envoyer cette version' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Eau dans le bol/), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compléter la version' }));
    await waitFor(() => expect(prepare).toHaveBeenCalledWith({ technical_water_ml: 500, clarifications: '' }));
  });
  it('un résultat inconnu ne propose pas de renvoi aveugle', () => {
    Object.assign(state, { adaptation: ready, job: { id: 'j1', status: 'unknown' } });
    renderButton();
    expect(screen.getByRole('button', { name: 'Vérifier l’envoi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer cette version' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmer l’absence d’envoi' })).toBeDisabled();
    expect(toast.warning).toHaveBeenCalledTimes(1); expect(toast.success).not.toHaveBeenCalled();
  });
  it('ne notifie qu’une fois un succès déjà retrouvé après navigation', () => {
    Object.assign(state, { job: { id: 'j1', status: 'success', warnings: [], updated: false } });
    const view = renderButton();view.unmount();renderButton();
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Recette disponible sur Cookidoo', expect.any(Object));
  });
});


it('un accord de remplacement ne s’applique pas à une tentative ultérieure', async () => {
  vi.clearAllMocks();sessionStorage.clear();
  Object.assign(state, { adaptation: ready, job: { id: 'conflict-1', status: 'failed', error_code: 'remote_changed' }, hasDestination: true });
  const view = renderButton();
  fireEvent.click(screen.getByLabelText(/Remplacer les modifications/));
  fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour sur Cookidoo' }));
  await waitFor(() => expect(send).toHaveBeenCalledWith({ replace_remote: true, recreate_remote: false }));
  Object.assign(state, { job: { id: 'conflict-2', status: 'failed', error_code: 'remote_changed' } });
  view.rerender(<MemoryRouter><ExportToCookidooButton recipeId="r1" open showTrigger={false} /></MemoryRouter>);
  expect(screen.getByLabelText(/Remplacer les modifications/)).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Mettre à jour sur Cookidoo' })).toBeDisabled();
});

it('un échec technique explique le blocage et permet de relancer sans eau ni commentaire', async () => {
  vi.clearAllMocks(); sessionStorage.clear();
  Object.assign(state, { adaptation: { ...ready, recipe: null, status: 'failed', error_code: 'adaptation_failed', blockers: ['Un ingrédient partagé n’a pas de répartition complète. Ingrédient : sel.'] }, job: null, hasDestination: false });
  renderButton();
  expect(screen.getByRole('alert')).toHaveTextContent('Ingrédient : sel');
  expect(screen.queryByLabelText(/Eau dans le bol/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Précisions pour/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Envoyer cette version' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer l’adaptation' }));
  await waitFor(() => expect(prepare).toHaveBeenCalledWith({}));
  expect(send).not.toHaveBeenCalled();
});

it('affiche une attente active sans pourcentage inventé et conserve le bouton désactivé', () => {
  Object.assign(state, { adaptation: { status: 'preparing', started_at: new Date().toISOString() }, job: null });
  renderButton();
  expect(screen.getByText(/Temps écoulé/)).toBeInTheDocument();
  expect(screen.getByText(/Vous pouvez fermer cette fenêtre/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Adaptation pour votre TM7…' })).toBeDisabled();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
});

it('compte le délai réel puis permet une nouvelle adaptation sans la lancer automatiquement', async () => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-25T10:00:00Z'));
  Object.assign(state, { adaptation: { status: 'failed', error_code: 'preparation_rate_limited', retry_at: '2026-10-25T10:00:02Z' }, job: null });
  renderButton();
  expect(screen.getByText(/Nouvelle tentative dans 2 s/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Adaptation bientôt disponible' })).toBeDisabled();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(screen.getByText(/Vous pouvez réessayer l’adaptation maintenant/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Réessayer l’adaptation' })).toBeEnabled();
  expect(prepare).not.toHaveBeenCalled();
  vi.useRealTimers();
});

it('un ancien envoi réussi ne valide pas la nouvelle adaptation', () => {
  Object.assign(state, { adaptation: { id: 'new', status: 'preparing' }, job: { id: 'old-job', status: 'success', adaptation_id: 'old', warnings: [] } });
  renderButton();
  expect(screen.getByText('Adapter').closest('li')).toHaveAttribute('aria-current', 'step');
  expect(screen.getByText('Envoyer').closest('li')).not.toHaveAttribute('aria-current');
});

it('retrouve l’étape en cours sans présenter une recette partielle comme disponible', () => {
  Object.assign(state, { adaptation: ready, job: {
    id: 'resume', status: 'pending', phase: 'instructions', recovered_at: new Date().toISOString(),
    cookidoo_url: 'https://cookidoo.fr/recipe',
  } });
  renderButton();
  expect(screen.getByRole('progressbar')).toHaveAttribute('value', '3');
  expect(screen.getByText(/Reprise en cours sur la même recette/)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Ouvrir dans Cookidoo/ })).not.toBeInTheDocument();
});
