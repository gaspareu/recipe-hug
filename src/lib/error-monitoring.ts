import * as Sentry from '@sentry/react';

let initialized = false;

/** Indique à la remontée manuelle des erreurs que le SDK a été initialisé. */
export function setErrorMonitoringInitialized(value: boolean): void {
  initialized = value;
}

/**
 * Normalise les routes contenant un identifiant avant de les associer à une
 * erreur : l'observabilité ne doit pas devenir une source de données métier.
 */
export function safeRouteName(pathname: string): string {
  if (/^\/compositions\/[^/]+\/edit$/.test(pathname)) return '/compositions/:id/edit';
  if (/^\/compositions\/[^/]+$/.test(pathname)) return '/compositions/:id';
  if (/^\/recipes\/[^/]+\/edit$/.test(pathname)) return '/recipes/:id/edit';
  if (/^\/recipes\/[^/]+$/.test(pathname)) return '/recipes/:id';

  const knownRoutes = new Set([
    '/', '/auth', '/home', '/dashboard', '/recipes/new', '/profile', '/meal-planning',
  ]);
  return knownRoutes.has(pathname) ? pathname : 'unknown';
}

// Les URL de page peuvent contenir un identifiant ou un fragment OAuth.
function assetUrl(filename?: string): string | undefined {
  if (!filename) return;
  try {
    const url = new URL(filename, window.location.origin);
    if (url.origin === window.location.origin && /^\/assets\/[\w-]+\.js$/.test(url.pathname)) {
      return url.origin + url.pathname;
    }
  } catch {
    // Ignorer les emplacements non reconnus.
  }
}

/** Retire tout contexte susceptible de contenir une conversation ou une donnée utilisateur. */
export function redactSentryEvent(event: Parameters<NonNullable<Parameters<typeof Sentry.init>[0]['beforeSend']>>[0]) {
  event.message = undefined;
  event.user = undefined;
  event.request = undefined;
  event.breadcrumbs = undefined;
  event.extra = undefined;
  event.contexts = undefined;
  event.transaction = undefined;

  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((exception) => ({
      type: exception.type ?? 'Error',
      // Le message original peut contenir un texte de chat ou une réponse amont.
      value: 'Message d’erreur masqué par recipe-hug',
      mechanism: exception.mechanism,
      stacktrace: exception.stacktrace
        ? {
            frames: exception.stacktrace.frames?.map(({ filename, lineno, colno, in_app }) => ({
              filename: assetUrl(filename), lineno, colno, in_app,
            })),
          }
        : undefined,
    }));
  }

  return event;
}

function controllerStatus(): string {
  try {
    return String(!!navigator.serviceWorker?.controller);
  } catch {
    return 'unknown';
  }
}

// L’en-tête de la pile Chromium peut contenir le message d’erreur.
// Sous Safari, la première ligne peut déjà être une fonction suivie de @.
function appFrame(error: unknown): string | undefined {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return;
  for (const line of error.stack.split('\n')) {
    const source = line.match(/^(?:\s*at (?:[^()]*\()?|[\w$.]*@)(https?:\/\/[^/\s]+)\/assets\/([\w-]+\.js:\d+:\d+)\)?$/);
    if (source && source[1] === window.location.origin) return source[2];
  }
}

/** Envoie uniquement une erreur normalisée de route, jamais l'erreur brute. */
export function reportRouteError(error: unknown, pathname: string, isChunkLoadError: boolean, recovery?: 'reload' | 'manual'): void {
  if (!initialized) return;

  const errorType = error instanceof Error && /^[A-Za-z][A-Za-z0-9_]*Error$/.test(error.name)
    ? error.name
    : 'Error';
  const safeError = new Error(isChunkLoadError ? 'Chargement de module échoué' : 'Rendu de route échoué');
  safeError.name = errorType;

  // Conserver uniquement l’emplacement compilé, sans URL, paramètres ni message.
  const frame = appFrame(error);
  Sentry.captureException(safeError, {
    tags: {
      source: 'route-error',
      route: safeRouteName(pathname),
      chunk_load: String(isChunkLoadError),
      ...(recovery && { recovery }),
      ...(frame && { app_frame: frame }),
      online: String(navigator.onLine),
      controlled: controllerStatus(),
    },
  });
}
