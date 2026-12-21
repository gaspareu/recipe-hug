const lastReload = 'grimoire:last-page-reload';
const cooldown = 60_000;

// Vérifier le document que servirait une actualisation, y compris si un
// service worker conserve encore la même version. Ne jamais exécuter ce HTML.
export async function recoverPage(reload: () => void, signal?: AbortSignal): Promise<boolean> {
  const current = document.querySelector<HTMLScriptElement>('script[type="module"][src^="/assets/index-"]')
    ?.getAttribute('src');
  if (!current || !navigator.onLine || document.hidden || signal?.aborted) return false;

  const originalUrl = window.location.href;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel);
  try {
    const response = await fetch('/index.html', {
      cache: 'no-store', redirect: 'error', signal: controller.signal,
    });
    if (!response.ok) return false;
    const html = await response.text();
    const next = html.match(/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["'](\/assets\/index-[\w-]+\.js)["']/i)?.[1];
    if (!next || next === current || controller.signal.aborted || document.hidden || !navigator.onLine) return false;
    if (window.location.href !== originalUrl) return false;

    // Un seul essai par onglet, même si deux déploiements se succèdent.
    const now = Date.now();
    const previous = sessionStorage.getItem(lastReload);
    if (previous !== null && now - Number(previous) < cooldown) return false;
    sessionStorage.setItem(lastReload, String(now));
    reload();
    return true;
  } catch {
    // Réseau, stockage ou navigation indisponible : conserver les actions manuelles.
    return false;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
