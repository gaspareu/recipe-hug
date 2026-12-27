import { beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({
  captureException: vi.fn(),
  init: vi.fn(),
}));

vi.mock('@sentry/react', () => sentry);

describe('error-monitoring', () => {
  beforeEach(() => {
    vi.resetModules();
    sentry.captureException.mockReset();
    sentry.init.mockReset();
  });

  it('reste inactif sans DSN', async () => {
    const { reportRouteError } = await import('./error-monitoring');

    reportRouteError(new Error('erreur locale'), '/home', false);
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('retire les données sensibles avant l’envoi', async () => {
    const { redactSentryEvent } = await import('./error-monitoring');
    const event = redactSentryEvent({
      type: 'error',
      message: 'secret',
      user: { id: 'user-id' },
      request: { data: 'message privé' },
      breadcrumbs: [{ message: 'recette privée' }],
      extra: { token: 'secret' },
      contexts: { device: { name: 'iPhone' } },
      transaction: '/recipes/secret-id',
      exception: {
        values: [{ type: 'TypeError', value: 'email@example.test', stacktrace: { frames: [
          { filename: '/recipes/secret', abs_path: '/auth#secret', vars: { password: 'secret' } },
          { filename: window.location.origin + '/assets/index-abc.js?secret', lineno: 5 },
        ] } }],
      },
    } as unknown as Parameters<typeof redactSentryEvent>[0]);

    expect(event).toMatchObject({
      exception: { values: [{ type: 'TypeError', value: 'Message d’erreur masqué par recipe-hug', stacktrace: { frames: [{}, { filename: window.location.origin + '/assets/index-abc.js', lineno: 5 }] } }] },
    });
    expect(JSON.stringify(event)).not.toContain('secret');
    expect(event.user).toBeUndefined();
    expect(event.request).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.contexts).toBeUndefined();
    expect(event.transaction).toBeUndefined();
  });

  it('identifie le module de la page sans envoyer son URL ni les données privées', async () => {
    const { reportRouteError, setErrorMonitoringInitialized } = await import('./error-monitoring');
    setErrorMonitoringInitialized(true);
    const error = new Error('données privées');
    error.stack = [
      'Error: /assets/private.js:1:2',
      'at render (https://example.test/assets/private.js:1:2)',
      `render@${window.location.origin}/assets/Dashboard-abc.js:3:42`,
    ].join('\n');
    reportRouteError(error, '/compositions/privé', true, 'manual');
    const capture = sentry.captureException.mock.calls[0];
    expect(capture[1].tags).toMatchObject({ app_frame: 'Dashboard-abc.js:3:42', route: '/compositions/:id', recovery: 'manual' });
    expect(JSON.stringify(capture)).not.toMatch(/privé|example.test/);
  });

  it('supporte un navigateur qui refuse l’accès au service worker', async () => {
    const { reportRouteError, setErrorMonitoringInitialized } = await import('./error-monitoring');
    setErrorMonitoringInitialized(true);
    try {
      vi.stubGlobal('navigator', { onLine: true, get serviceWorker() { throw new Error('Bloqué'); } });
      reportRouteError(new Error('Load failed'), '/dashboard', true, 'reload');
      expect(sentry.captureException.mock.calls[0][1].tags.controlled).toBe('unknown');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('normalise la route et le message avant de capturer une erreur de route', async () => {
    const { reportRouteError, setErrorMonitoringInitialized } = await import('./error-monitoring');
    setErrorMonitoringInitialized(true);
    reportRouteError(new TypeError('email@example.test'), '/recipes/secret-id', false);

    expect(sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'TypeError', message: 'Rendu de route échoué' }),
      { tags: { source: 'route-error', route: '/recipes/:id', chunk_load: 'false', online: 'true', controlled: 'false' } },
    );
  });
});
