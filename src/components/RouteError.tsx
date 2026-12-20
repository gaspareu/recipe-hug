import { useEffect } from 'react';
import { useRouteError, useNavigate, useLocation } from 'react-router-dom';
import { AppErrorFallback } from './AppErrorFallback';
import { isChunkLoadError } from '@/lib/chunk-error';
import { reportRouteError } from '@/lib/error-monitoring';

/**
 * Écran de récupération affiché par le data router (errorElement) lorsqu'une route
 * crashe. Évite l'écran blanc sans recours : propose Actualiser et Retour à l'accueil.
 */
export function RouteError() {
  const error = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();
  const isChunk = isChunkLoadError(error);

  useEffect(() => {
    reportRouteError(error, location.pathname, isChunk);
  }, [error, isChunk, location.pathname]);

  return <AppErrorFallback updateAvailable={isChunk} onHome={() => navigate('/home')} />;
}
