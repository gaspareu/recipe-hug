import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// --- Mocks des dépendances externes du hook ---

const scribeConnect = vi.fn().mockResolvedValue(undefined);
const scribeDisconnect = vi.fn();
const scribeClearTranscripts = vi.fn();

// Options passées à useScribe au dernier rendu : permet de déclencher
// manuellement onCommittedTranscript (Scribe est simulé, pas de vrai micro).
let capturedScribeOptions: {
  modelId?: string;
  languageCode?: string;
  keyterms?: string[];
  noVerbatim?: boolean;
  onSessionStarted?: () => void;
  onPartialTranscript?: (data: { text: string }) => void;
  onCommittedTranscript?: (data: { text?: string }) => void;
  onError?: (error: Error | Event) => void;
  onRateLimitedError?: (data: { error: string }) => void;
  onDisconnect?: () => void;
} | null = null;

vi.mock('@elevenlabs/react', () => ({
  useScribe: (options: typeof capturedScribeOptions) => {
    capturedScribeOptions = options;
    return {
      connect: scribeConnect,
      disconnect: scribeDisconnect,
      clearTranscripts: scribeClearTranscripts,
      partialTranscript: '',
    };
  },
  CommitStrategy: { VAD: 'vad' },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(() =>
        Promise.resolve({
          data: { session: { access_token: 'token-123' } },
          error: null,
        }),
      ),
    },
  },
}));

vi.mock('@/components/ui/sonner', () => ({ toast: vi.fn() }));

import { useVoiceMode } from './useVoiceMode';
import { toast } from '@/components/ui/sonner';

/** Piste micro factice exposant un espion sur `stop()`. */
function makeTrack() {
  return { stop: vi.fn() };
}

/** Installe un `navigator.mediaDevices.getUserMedia` renvoyant un flux à pistes espionnées. */
function installGetUserMedia(tracks: Array<{ stop: ReturnType<typeof vi.fn> }>) {
  const getUserMedia = vi.fn().mockResolvedValue({
    getTracks: () => tracks,
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
    writable: true,
  });
  return getUserMedia;
}

/** `Audio` factice : jsdom n'implémente ni la lecture audio ni les blob URLs. */
const audioPlay = vi.fn().mockResolvedValue(undefined);
class FakeAudio {
  src: string;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src: string) {
    this.src = src;
  }
  play() {
    return audioPlay();
  }
  pause() {}
}

/** `fetch` par défaut : blob audio pour le TTS, jeton JSON pour Scribe. */
function installFetch() {
  return vi.fn().mockImplementation((url: string) =>
    String(url).includes('elevenlabs-tts')
      ? Promise.resolve({ ok: true, blob: () => Promise.resolve(new Blob(['audio'])) })
      : Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 'scribe-token' }) }),
  );
}

/** Retrouve l'appel `fetch` dirigé vers l'edge function TTS, s'il a eu lieu. */
function findTtsCall() {
  return (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.find(
    ([u]) => String(u).includes('elevenlabs-tts'),
  );
}

describe('useVoiceMode', () => {
  beforeEach(() => {
    scribeConnect.mockClear();
    scribeDisconnect.mockClear();
    scribeClearTranscripts.mockClear();
    audioPlay.mockClear();
    (toast as unknown as ReturnType<typeof vi.fn>).mockClear();
    capturedScribeOptions = null;

    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('fetch', installFetch());
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('coupe le micro en arrière-plan et ignore les transcriptions tardives', async () => {
    installGetUserMedia([makeTrack()]);
    const send = vi.fn();
    const { result } = renderHook(() => useVoiceMode(send));
    await act(async () => { await result.current.startListening(); });
    act(() => capturedScribeOptions?.onSessionStarted?.());
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current.isListening).toBe(false);
    expect(scribeDisconnect).toHaveBeenCalled();
    act(() => capturedScribeOptions?.onCommittedTranscript?.({ text: 'privé' }));
    await act(async () => { await result.current.startListening(); });
    expect(send).not.toHaveBeenCalled();
    expect(scribeConnect).toHaveBeenCalledTimes(1);
  });

  // --- STT : permission micro et connexion Scribe ---

  it('arrête les pistes du flux micro obtenu par getUserMedia (pas de captation orpheline)', async () => {
    const track = makeTrack();
    installGetUserMedia([track]);

    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    // Le flux de pré-vol (permission) ne doit pas rester "live" : Scribe ouvre le sien.
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(scribeConnect).toHaveBeenCalledTimes(1);
    expect(scribeConnect).toHaveBeenCalledWith(expect.objectContaining({ enableLogging: true }));
    expect(capturedScribeOptions).toMatchObject({
      modelId: 'scribe_v3_live',
      languageCode: 'fr',
      noVerbatim: true,
    });
    expect(capturedScribeOptions?.keyterms).toEqual(
      expect.arrayContaining(['recette', 'ingrédients', 'cuisson']),
    );
  });

  it('passe en écoute uniquement quand ElevenLabs confirme le démarrage de la session', async () => {
    installGetUserMedia([makeTrack()]);

    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    expect(result.current.isListening).toBe(false);
    expect(result.current.isConnecting).toBe(true);

    act(() => {
      capturedScribeOptions?.onSessionStarted?.();
    });

    expect(result.current.isListening).toBe(true);
    expect(result.current.isConnecting).toBe(false);
  });

  it('réinitialise l’état vocal et prévient l’utilisateur si Scribe signale une erreur', async () => {
    installGetUserMedia([makeTrack()]);

    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });
    act(() => {
      capturedScribeOptions?.onSessionStarted?.();
      capturedScribeOptions?.onError?.(new Error('socket closed'));
    });

    expect(result.current.isListening).toBe(false);
    expect(result.current.isConnecting).toBe(false);
    expect(scribeDisconnect).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('transcription'));
  });

  it('ferme aussi la session sur une erreur Scribe spécialisée', async () => {
    installGetUserMedia([makeTrack()]);
    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });
    act(() => {
      capturedScribeOptions?.onSessionStarted?.();
      capturedScribeOptions?.onRateLimitedError?.({ error: 'rate limited' });
    });

    expect(result.current.isListening).toBe(false);
    expect(scribeDisconnect).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('transcription'));
  });

  it('propage à Scribe le mode de rétention décidé côté serveur', async () => {
    installGetUserMedia([makeTrack()]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ token: 'scribe-token', enableLogging: false }),
    }));
    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    expect(scribeConnect).toHaveBeenCalledWith(expect.objectContaining({ enableLogging: false }));
  });

  it('ferme le micro après une période sans activité audio', async () => {
    vi.useFakeTimers();
    installGetUserMedia([makeTrack()]);
    const { result, unmount } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });
    act(() => capturedScribeOptions?.onSessionStarted?.());
    expect(result.current.isListening).toBe(true);

    act(() => vi.advanceTimersByTime(30_000));

    expect(result.current.isListening).toBe(false);
    expect(scribeDisconnect).toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('Aucun son'));
    unmount();
    vi.useRealTimers();
  });

  it('déconnecte Scribe au démontage (pas de captation micro orpheline)', async () => {
    installGetUserMedia([makeTrack()]);

    const { result, unmount } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    scribeDisconnect.mockClear();
    unmount();

    // Sans cleanup, Scribe resterait connecté après le démontage du composant.
    expect(scribeDisconnect).toHaveBeenCalledTimes(1);
  });

  it('garde la dictée ouverte entre deux phrases sans envoyer de message', async () => {
    installGetUserMedia([makeTrack()]);
    const send = vi.fn();
    const append = vi.fn();
    const { result } = renderHook(() => useVoiceMode(send, append));
    await act(async () => { await result.current.startListening(); });
    scribeDisconnect.mockClear();
    act(() => {
      capturedScribeOptions?.onCommittedTranscript?.({ text: 'Du sel.' });
      capturedScribeOptions?.onCommittedTranscript?.({ text: 'Du poivre.' });
    });
    expect(append.mock.calls).toEqual([['Du sel.'], ['Du poivre.']]);
    expect(send).not.toHaveBeenCalled();
    expect(scribeDisconnect).not.toHaveBeenCalled();
  });

  it('déclenche onTranscript et arrête l\'écoute quand Scribe valide une transcription', async () => {
    installGetUserMedia([makeTrack()]);
    const onTranscript = vi.fn();

    const { result } = renderHook(() => useVoiceMode(onTranscript));

    await act(async () => {
      await result.current.startListening();
    });

    scribeDisconnect.mockClear();

    // Simule une transcription validée par la VAD de Scribe.
    act(() => {
      capturedScribeOptions?.onCommittedTranscript?.({ text: 'ajoute du sel' });
    });

    expect(onTranscript).toHaveBeenCalledWith('ajoute du sel');
    // La transcription validée doit couper l'écoute (une phrase = un tour).
    expect(scribeDisconnect).toHaveBeenCalledTimes(1);
  });

  it('affiche un toast explicite quand l\'accès micro est refusé', async () => {
    const denied = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    const getUserMedia = vi.fn().mockRejectedValue(denied);
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
      writable: true,
    });

    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    expect(toast).toHaveBeenCalledWith(expect.stringContaining('micro'));
    expect(scribeConnect).not.toHaveBeenCalled();
    expect(result.current.isConnecting).toBe(false);
  });

  it('n\'ouvre pas Scribe et prévient l\'utilisateur si le jeton STT échoue', async () => {
    installGetUserMedia([makeTrack()]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.startListening();
    });

    expect(scribeConnect).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalled();
    expect(result.current.isConnecting).toBe(false);
  });

  // --- TTS : synthèse vocale ---

  it('n\'appelle pas le TTS tant que le mode vocal est désactivé', async () => {
    const { result } = renderHook(() => useVoiceMode());

    await act(async () => {
      await result.current.speak('Bonjour');
    });

    expect(findTtsCall()).toBeUndefined();
    expect(result.current.isSpeaking).toBe(false);
  });

  it('envoie le texte nettoyé au TTS avec le jeton d\'auth, puis joue l\'audio', async () => {
    installGetUserMedia([makeTrack()]);

    const { result } = renderHook(() => useVoiceMode());

    // Active le mode vocal (voiceEnabled est nécessaire pour que speak agisse).
    act(() => {
      result.current.toggleVoice();
    });

    await act(async () => {
      await result.current.speak('Bonjour **le** monde');
    });

    // speak() n'attend pas la file audio (lecture en tâche de fond) → poll jusqu'à la lecture.
    await waitFor(() => {
      expect(audioPlay).toHaveBeenCalledTimes(1);
    });

    const ttsCall = findTtsCall();
    expect(ttsCall).toBeTruthy();

    const [, init] = ttsCall as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token-123');
    // Le markdown doit être retiré avant l'envoi à ElevenLabs.
    expect(JSON.parse(init.body as string).text).toBe('Bonjour le monde');
    expect(result.current.isSpeaking).toBe(true);
  });

  it('garde le micro pendant une longue lecture et ignore son écho validé après la fin', async () => {
    vi.useFakeTimers();
    installGetUserMedia([makeTrack()]);
    const send = vi.fn();
    const audio = new FakeAudio('blob:mock');
    vi.stubGlobal('Audio', class { constructor() { return audio; } });
    const { result } = renderHook(() => useVoiceMode(send));
    act(() => result.current.toggleVoice());
    await act(async () => { await result.current.startListening(); });
    act(() => capturedScribeOptions?.onSessionStarted?.());
    await act(async () => { await result.current.speak('Ajoutez le sel.'); });
    act(() => vi.advanceTimersByTime(35_000));
    expect(result.current.isListening).toBe(true);
    act(() => capturedScribeOptions?.onPartialTranscript?.({ text: 'Ajoutez' }));
    act(() => audio.onended?.());
    expect(result.current.isSpeaking).toBe(false);
    act(() => capturedScribeOptions?.onCommittedTranscript?.({ text: 'Ajoutez le sel.' }));
    expect(send).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(30_000));
    expect(result.current.isListening).toBe(false);
  });

  it('ignore l’écho et coupe la lecture dès les premiers mots de l’utilisateur', async () => {
    installGetUserMedia([makeTrack()]);
    const send = vi.fn();
    const { result } = renderHook(() => useVoiceMode(send));
    act(() => result.current.toggleVoice());
    await act(async () => { await result.current.startListening(); });
    act(() => capturedScribeOptions?.onSessionStarted?.());
    await act(async () => { await result.current.speak('Ajoutez le sel.'); });
    await waitFor(() => expect(audioPlay).toHaveBeenCalled());
    act(() => capturedScribeOptions?.onPartialTranscript?.({ text: 'ajoutez le sel' }));
    expect(result.current.isSpeaking).toBe(true);
    act(() => capturedScribeOptions?.onPartialTranscript?.({ text: 'Attends' }));
    expect(result.current.isSpeaking).toBe(false);
    expect(send).not.toHaveBeenCalled();
    act(() => capturedScribeOptions?.onCommittedTranscript?.({ text: 'Attends combien ?' }));
    expect(send).toHaveBeenCalledWith('Attends combien ?');
  });

  it('ne transmet pas au TTS les suggestions ni les actions internes de l’assistant', async () => {
    const { result } = renderHook(() => useVoiceMode());

    act(() => {
      result.current.toggleVoice();
    });

    await act(async () => {
      await result.current.speak([
        'La recette est prête.',
        '{"action":"save_recipe","parameters":{"recipe":{"title":"Soupe"}}}',
        '[suggestions]["La cuisiner"][/suggestions]',
      ].join('\n'));
    });

    await waitFor(() => expect(audioPlay).toHaveBeenCalledTimes(1));

    const [, init] = findTtsCall() as [string, RequestInit];
    expect(JSON.parse(init.body as string).text).toBe('La recette est prête.');
  });

  it('annule une requête TTS en vol et empêche toute lecture tardive', async () => {
    let resolveTts: ((response: { ok: boolean; blob: () => Promise<Blob> }) => void) | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (!String(url).includes('elevenlabs-tts')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 't' }) });
        }
        return new Promise((resolve) => {
          resolveTts = resolve;
        });
      }),
    );

    const { result } = renderHook(() => useVoiceMode());
    act(() => result.current.toggleVoice());

    await act(async () => {
      await result.current.speak('Une réponse en retard');
    });
    await waitFor(() => expect(findTtsCall()).toBeTruthy());

    act(() => result.current.stopSpeaking());
    await act(async () => {
      resolveTts?.({ ok: true, blob: () => Promise.resolve(new Blob(['audio'])) });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(audioPlay).not.toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
  });

  it('libère la file audio quand le timeout TTS automatique expire', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (!String(url).includes('elevenlabs-tts')) {
          return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 't' }) });
        }

        return new Promise((_resolve, reject) => {
          const signal = init?.signal;
          const rejectAbort = () => reject(new DOMException('Aborted', 'AbortError'));
          if (signal?.aborted) {
            rejectAbort();
            return;
          }
          signal?.addEventListener('abort', rejectAbort, { once: true });
        });
      }),
    );

    const { result } = renderHook(() => useVoiceMode());
    act(() => result.current.toggleVoice());

    await act(async () => {
      void result.current.speak('Une réponse trop lente');
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(findTtsCall()).toBeTruthy();
    expect(result.current.isSpeaking).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });

    expect(result.current.isSpeaking).toBe(false);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('lecture vocale'));
  });

  it('reste résilient si le TTS échoue (isSpeaking revient à false, pas de crash)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) =>
        String(url).includes('elevenlabs-tts')
          ? Promise.resolve({ ok: false, status: 500 })
          : Promise.resolve({ ok: true, json: () => Promise.resolve({ token: 't' }) }),
      ),
    );

    const { result } = renderHook(() => useVoiceMode());

    act(() => {
      result.current.toggleVoice();
    });

    await act(async () => {
      await result.current.speak('Bonjour');
    });

    // Le reset de isSpeaking passe par un setTimeout(0) dans le catch : poll
    // jusqu'à ce que la file s'auto-vide, plutôt qu'une attente fixe (flaky en CI).
    await waitFor(() => {
      expect(result.current.isSpeaking).toBe(false);
    });
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('lecture vocale'));
  });

  it('désactiver le mode vocal coupe la lecture et l\'écoute', async () => {
    installGetUserMedia([makeTrack()]);

    const { result } = renderHook(() => useVoiceMode());

    act(() => {
      result.current.toggleVoice(); // voiceEnabled = true
    });

    await act(async () => {
      await result.current.startListening();
    });

    scribeDisconnect.mockClear();

    act(() => {
      result.current.toggleVoice(); // voiceEnabled = false → stopSpeaking + stopListening
    });

    expect(scribeDisconnect).toHaveBeenCalled();
    expect(result.current.voiceEnabled).toBe(false);
  });
});
