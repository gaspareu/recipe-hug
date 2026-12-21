// Les erreurs réseau de Supabase portent aussi le message « Load failed ».
// Seul le rejet d'un import de page peut autoriser une actualisation.
const pageFailures = new WeakSet<Error>();

export function isPageImportError(error: unknown): boolean {
  return error instanceof Error && pageFailures.has(error);
}

export async function loadPage<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof Error && (isChunkLoadError(error) ||
      /^(load failed|failed to fetch|networkerror when attempting to fetch resource\.?|unexpected token ['"]?<['"]?)/i.test(error.message))) {
      pageFailures.add(error);
    }
    throw error;
  }
}

export function isChunkLoadError(error: unknown): boolean {
  if (isPageImportError(error)) return true;
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror|unable to preload css for|expected a javascript.*module script|is not a valid javascript mime type/i.test(message);
}
