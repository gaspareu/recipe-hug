import { RouteLoading } from './layout/RouteLoading';
import { useEffect, useState } from 'react';
import { useRouteError, useNavigate, useLocation } from 'react-router-dom';
import { AppErrorFallback } from './AppErrorFallback';
import { recoverPage } from '@/lib/route-recovery';
import { isChunkLoadError, isPageImportError } from '@/lib/chunk-error';
import { reportRouteError } from '@/lib/error-monitoring';

/**
 * Écran de récupération affiché par le data router (errorElement) lorsqu'une route
 * crashe. Évite l'écran blanc sans recours : propose Actualiser et Retour à l'accueil.
 */
export function RouteError() {
  const error = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();
  const [manual, setManual] = useState(false);
  const isChunk = isChunkLoadError(error);

  useEffect(() => {
    if (!isPageImportError(error)) {
      reportRouteError(error, location.pathname, isChunk);
      return;
    }
    const controller = new AbortController();
    void recoverPage(() => {
      reportRouteError(error, location.pathname, true, 'reload');
      window.location.reload();
    }, controller.signal).then(reloaded => {
      if (!reloaded && !controller.signal.aborted) {
        setManual(true);
        reportRouteError(error, location.pathname, true, 'manual');
      }
    });
    return () => controller.abort();
  }, [error, isChunk, location.pathname]);

  if (isPageImportError(error) && !manual) {
    return <RouteLoading label="Vérification de la version…" pathname={location.pathname} />;
  }
  return <AppErrorFallback updateAvailable={isChunk} onHome={() => navigate('/home')} />;
}
