import { afterEach, describe, expect, it, vi } from 'vitest';
import { isChunkLoadError, loadPage } from './chunk-error';
import { recoverPage } from './route-recovery';

const index = (id: string) => new Response(`<script type="module" crossorigin src="/assets/index-${id}.js"></script>`);
const reload = vi.fn();

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  document.head.querySelector('script[data-test-entry]')?.remove();
  reload.mockClear();
});

function setup() {
  const script = document.createElement('script');
  script.dataset.testEntry = '1';
  script.type = 'module';
  script.src = '/assets/index-previous.js';
  document.head.appendChild(script);
  const fetchIndex = vi.fn(async () => index('current'));
  vi.stubGlobal('fetch', fetchIndex);
  return fetchIndex;
}

describe('changement de version entre deux pages', () => {
  it('ne traite Load failed que pendant un import de page', async () => {
    const error = new TypeError('Load failed');
    expect(isChunkLoadError(error)).toBe(false);
    await expect(loadPage(() => Promise.reject(error))).rejects.toBe(error);
    expect(isChunkLoadError(error)).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/Home.css'))).toBe(true);
    expect(isChunkLoadError(new TypeError('Cannot read properties of undefined'))).toBe(false);
  });

  it('ne lance pas de vérification réseau hors ligne', async () => {
    const request = setup();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await recoverPage(reload);
    expect(request).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('ne recharge qu’une fois même si la version change à nouveau', async () => {
    const fetchIndex = setup();
    await recoverPage(reload);
    fetchIndex.mockResolvedValue(index('other'));
    await recoverPage(reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('ignore le même document, une erreur HTTP et un portail captif', async () => {
    const request = setup();
    request.mockResolvedValueOnce(index('previous')).mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('<p>Login</p>'));
    for (let i = 0; i < 3; i++) await recoverPage(reload);
    expect(reload).not.toHaveBeenCalled();
  });

  it('reste manuel sans réseau ou si la protection contre les boucles est indisponible', async () => {
    setup().mockRejectedValueOnce(new TypeError('offline'));
    await recoverPage(reload);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Bloqué'); });
    await recoverPage(reload);
    expect(reload).not.toHaveBeenCalled();
  });

  it('ne recharge pas après avoir quitté la page en erreur', async () => {
    setup();
    const controller = new AbortController();
    const pending = recoverPage(reload, controller.signal);
    controller.abort();
    await pending;
    expect(reload).not.toHaveBeenCalled();
  });
});
