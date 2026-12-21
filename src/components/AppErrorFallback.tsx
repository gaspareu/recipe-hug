import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Écran de secours commun, utilisable même en dehors du routeur. */
export function AppErrorFallback({ updateAvailable = false, onHome = () => window.location.assign('/home') }: {
  updateAvailable?: boolean;
  onHome?: () => void;
} = {}) {
  const Icon = updateAvailable ? RefreshCw : AlertTriangle;
  return (
    <div
      role="alert"
      className="min-h-dvh flex items-center justify-center px-4 py-[max(1.5rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] text-center bg-background"
    >
      <div className="w-full max-w-sm rounded-3xl border bg-card p-5 text-card-foreground shadow-[var(--shadow-card)] sm:p-7">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
        </div>
        <h1 className="text-balance text-3xl leading-tight">{updateAvailable ? 'Impossible de charger la page' : 'Une erreur est survenue'}</h1>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
          {updateAvailable
            ? 'Vérifiez votre connexion, puis actualisez la page. Si le problème persiste, enregistrez votre travail, fermez toutes les fenêtres de Grimoire et rouvrez l’application.'
            : 'Actualisez la page pour réessayer ou revenez à l’accueil.'}
        </p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Button onClick={() => window.location.reload()}>
            <RefreshCw aria-hidden="true" /> Actualiser
          </Button>
          <Button variant="outline" onClick={onHome}>
            <Home aria-hidden="true" /> Accueil
          </Button>
        </div>
      </div>
    </div>
  );
}
