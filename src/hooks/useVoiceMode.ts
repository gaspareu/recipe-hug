import { streamMp3 } from './streamMp3';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useScribe, CommitStrategy } from '@elevenlabs/react';

import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/components/ui/sonner';
import { splitTextForSpeech } from '@/lib/assistant-content';

const TTS_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-tts`;
const SCRIBE_TOKEN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-scribe-token`;

const SCRIBE_TOKEN_TIMEOUT_MS = 10_000;
const SCRIBE_CONNECTION_TIMEOUT_MS = 12_000;
const SCRIBE_INACTIVITY_TIMEOUT_MS = 30_000;
const TTS_TIMEOUT_MS = 20_000;
const SCRIBE_KEYTERMS = ['recette', 'ingrédients', 'cuisson', 'pétrir', 'mijoter', 'enfourner'];

export function useVoiceMode(onTranscript?: (text: string) => void, onDictation?: (text: string) => void) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const mountedRef = useRef(true);
  const onTranscriptRef = useRef(onTranscript);
  const dictationRef = useRef(onDictation);
  const attemptId = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);
  const playbackGenerationRef = useRef(0);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const scribeRef = useRef<ReturnType<typeof useScribe> | null>(null);
  const scribeTokenAbortRef = useRef<AbortController | null>(null);
  const scribeConnectionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scribeInactivityTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listeningAttemptRef = useRef(false);
  const acceptScribeEventsRef = useRef(false);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    dictationRef.current = voiceEnabled ? undefined : onDictation;
  }, [onTranscript, onDictation, voiceEnabled]);

  const clearScribeConnectionTimeout = useCallback(() => {
    if (scribeConnectionTimeoutRef.current) {
      clearTimeout(scribeConnectionTimeoutRef.current);
      scribeConnectionTimeoutRef.current = null;
    }
  }, []);

  const clearScribeInactivityTimeout = useCallback(() => {
    if (scribeInactivityTimeoutRef.current) {
      clearTimeout(scribeInactivityTimeoutRef.current);
      scribeInactivityTimeoutRef.current = null;
    }
  }, []);

  const resetListeningState = useCallback(() => {
    clearScribeConnectionTimeout();
    clearScribeInactivityTimeout();
    listeningAttemptRef.current = false;
    if (mountedRef.current) {
      setIsListening(false);
      setIsConnecting(false);
    }
  }, [clearScribeConnectionTimeout, clearScribeInactivityTimeout]);

  const stopListening = useCallback(() => {
    acceptScribeEventsRef.current = false;
    scribeTokenAbortRef.current?.abort();
    scribeTokenAbortRef.current = null;
    scribeRef.current?.disconnect();
    scribeRef.current?.clearTranscripts();
    resetListeningState();
  }, [resetListeningState]);

  useEffect(() => {
    const suspend = () => {
      if (listeningAttemptRef.current || acceptScribeEventsRef.current) stopListening();
    };
    const onVisibilityChange = () => {
      if (document.hidden) suspend();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', suspend);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', suspend);
    };
  }, [stopListening]);

  const handleScribeError = useCallback(() => {
    if (!acceptScribeEventsRef.current) return;
    console.error('Erreur de transcription vocale');
    acceptScribeEventsRef.current = false;
    scribeRef.current?.disconnect();
    resetListeningState();
    toast("La transcription vocale s'est interrompue. Réessaie dans un instant.");
  }, [resetListeningState]);

  const armScribeInactivityTimeout = useCallback(() => {
    clearScribeInactivityTimeout();
    if (isPlayingRef.current) return;
    scribeInactivityTimeoutRef.current = setTimeout(() => {
      if (!acceptScribeEventsRef.current) return;
      acceptScribeEventsRef.current = false;
      scribeRef.current?.disconnect();
      resetListeningState();
      toast("Aucun son détecté. Vérifie le micro puis réessaie.");
    }, SCRIBE_INACTIVITY_TIMEOUT_MS);
  }, [clearScribeInactivityTimeout, resetListeningState]);

  useEffect(() => {
    if (isListening) armScribeInactivityTimeout();
  }, [isListening, isSpeaking, armScribeInactivityTimeout]);

  const stopSpeaking = useCallback(() => {
    playbackGenerationRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    audioQueueRef.current = [];
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
    }
    isPlayingRef.current = false;
    if (mountedRef.current) setIsSpeaking(false);
  }, []);

  const spokenChunk = useRef('');
  // Scribe peut valider un écho après la fin du fragment qui l’a produit.
  const echoSegment = useRef('');
  const isEcho = (text: string, final = false) => {
    const normalize = (value: string) => value.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const phrase = normalize(text);
    const current = isPlayingRef.current ? normalize(spokenChunk.current) : '';
    const candidate = current.includes(phrase) ? current : echoSegment.current;
    const matches = Boolean(candidate && candidate.includes(phrase));
    echoSegment.current = matches && !final ? candidate : '';
    return matches;
  };

  const scribe = useScribe({
    modelId: 'scribe_v3_live',
    languageCode: 'fr',
    keyterms: SCRIBE_KEYTERMS,
    noVerbatim: true,
    commitStrategy: CommitStrategy.VAD,
    onSessionStarted: () => {
      if (!acceptScribeEventsRef.current) return;
      clearScribeConnectionTimeout();
      listeningAttemptRef.current = false;
      setIsConnecting(false);
      setIsListening(true);
      armScribeInactivityTimeout();
    },
    onPartialTranscript: ({ text }) => {
      if (!acceptScribeEventsRef.current) return;
      armScribeInactivityTimeout();
      if (!isEcho(text) && isPlayingRef.current && text.trim().length >= 3) stopSpeaking();
    },
    onCommittedTranscript: (data) => {
      if (!acceptScribeEventsRef.current) return;
      const text = data.text?.trim();
      if (!text || isEcho(text, true)) return;
      if (isPlayingRef.current) stopSpeaking();
      if (dictationRef.current) {
        dictationRef.current(text);
        armScribeInactivityTimeout();
        return;
      }
      onTranscriptRef.current?.(text);
      stopListening();
    },
    onError: handleScribeError,
    onAuthError: handleScribeError,
    onQuotaExceededError: handleScribeError,
    onCommitThrottledError: handleScribeError,
    onTranscriberError: handleScribeError,
    onUnacceptedTermsError: handleScribeError,
    onRateLimitedError: handleScribeError,
    onInputError: handleScribeError,
    onQueueOverflowError: handleScribeError,
    onResourceExhaustedError: handleScribeError,
    onSessionTimeLimitExceededError: handleScribeError,
    onChunkSizeExceededError: handleScribeError,
    onInsufficientAudioActivityError: handleScribeError,
    onDisconnect: () => {
      acceptScribeEventsRef.current = false;
      resetListeningState();
    },
  });

  useEffect(() => {
    scribeRef.current = scribe;
  });

  const finishPlayback = useCallback((generation: number) => {
    if (!mountedRef.current || generation !== playbackGenerationRef.current) return;
    if (audioQueueRef.current.length > 0) {
      queueMicrotask(() => playNextInQueueRef.current?.());
      return;
    }
    isPlayingRef.current = false;
    setIsSpeaking(false);
  }, []);

  const playNextInQueue = useCallback(async () => {
    if (audioQueueRef.current.length === 0) {
      isPlayingRef.current = false;
      if (mountedRef.current) setIsSpeaking(false);
      return;
    }

    const generation = playbackGenerationRef.current;
    const text = audioQueueRef.current.shift()!;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
    ttsAbortRef.current = controller;
    spokenChunk.current = text;
    isPlayingRef.current = true;
    setIsSpeaking(true);
    let audioUrl: string | null = null;
    let audio: HTMLAudioElement | null = null;
    let audioSettled = false;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Authentication required');
      if (generation !== playbackGenerationRef.current || !mountedRef.current) return;
      if (controller.signal.aborted) throw new DOMException('TTS request timed out', 'AbortError');

      const response = await fetch(TTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      // Le serveur surveille ensuite l'inactivité du flux ; le navigateur ne
      // doit pas interrompre une synthèse longue qui progresse normalement.
      clearTimeout(timeoutId);

      if (!response.ok) throw new Error(`TTS failed: ${response.status}`);

      const source = response.body && typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported('audio/mpeg')
        ? new MediaSource() : null;
      const media = source ?? await response.blob();
      if (controller.signal.aborted || generation !== playbackGenerationRef.current || !mountedRef.current) return;

      audioUrl = URL.createObjectURL(media);
      audio = new Audio(audioUrl);
      audioRef.current = audio;

      const finishAudio = () => {
        if (audioSettled) return;
        audioSettled = true;
        URL.revokeObjectURL(audioUrl);
        if (audioRef.current === audio) audioRef.current = null;
        finishPlayback(generation);
      };
      audio.onended = finishAudio;
      audio.onerror = () => {
        controller.abort();
        finishAudio();
      };

      if (source && response.body) {
        await Promise.all([streamMp3(source, response.body, controller.signal), audio.play()]);
      } else {
        await audio.play();
      }
    } catch {
      controller.abort();
      if (!audioSettled && generation === playbackGenerationRef.current && mountedRef.current) {
        console.error('Erreur de synthèse vocale');
        audio?.pause();
        if (audioRef.current === audio) audioRef.current = null;
        if (audioUrl && !audioSettled) URL.revokeObjectURL(audioUrl);
        toast("La lecture vocale est momentanément indisponible.");
        finishPlayback(generation);
      }
    } finally {
      clearTimeout(timeoutId);
      if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
    }
  }, [finishPlayback]);

  const playNextInQueueRef = useRef(playNextInQueue);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- référence du callback récursif de la file audio.
    playNextInQueueRef.current = playNextInQueue;
  });

  const speak = useCallback(async (text: string) => {
    if (!voiceEnabled || !text.trim()) return;
    const chunks = splitTextForSpeech(text);
    if (chunks.length === 0) return;

    audioQueueRef.current.push(...chunks);
    if (!isPlayingRef.current) void playNextInQueue();
  }, [voiceEnabled, playNextInQueue]);

  // getUserMedia reste le premier appel asynchrone pour préserver le geste utilisateur.
  const doStartListening = useCallback(async () => {
    if (document.hidden || listeningAttemptRef.current || acceptScribeEventsRef.current) return;
    echoSegment.current = '';
    const id = ++attemptId.current;
    listeningAttemptRef.current = true;
    scribeRef.current?.clearTranscripts();
    setIsConnecting(true);

    try {
      const permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      permissionStream.getTracks().forEach((track) => track.stop());
      if (id !== attemptId.current || !listeningAttemptRef.current) return;

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Authentication required');
      if (id !== attemptId.current || !listeningAttemptRef.current) return;

      const controller = new AbortController();
      scribeTokenAbortRef.current = controller;
      const tokenTimeoutId = setTimeout(() => controller.abort(), SCRIBE_TOKEN_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch(SCRIBE_TOKEN_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(tokenTimeoutId);
        if (scribeTokenAbortRef.current === controller) scribeTokenAbortRef.current = null;
      }

      if (!response.ok) throw new Error('Failed to get scribe token');
      const data: unknown = await response.json();
      const tokenData = data && typeof data === 'object'
        ? data as Record<string, unknown>
        : null;
      if (typeof tokenData?.token !== 'string' || !tokenData.token) throw new Error('No token received');
      if (id !== attemptId.current || !listeningAttemptRef.current) return;

      acceptScribeEventsRef.current = true;
      scribeConnectionTimeoutRef.current = setTimeout(() => {
        if (!acceptScribeEventsRef.current) return;
        acceptScribeEventsRef.current = false;
        scribeRef.current?.disconnect();
        resetListeningState();
        toast("La connexion au micro a expiré. Vérifie l'autorisation puis réessaie.");
      }, SCRIBE_CONNECTION_TIMEOUT_MS);

      await scribe.connect({
        token: tokenData.token,
        enableLogging: tokenData.enableLogging !== false,
        microphone: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (error) {
      if (id !== attemptId.current) return;
      const wasCancelled = !listeningAttemptRef.current;
      acceptScribeEventsRef.current = false;
      resetListeningState();
      if (wasCancelled) return;

      console.error('Échec du démarrage du micro');
      if (error instanceof Error && error.name === 'NotAllowedError') {
        toast("Accès au micro refusé. Autorise le micro dans les réglages de ton navigateur pour utiliser le mode vocal.");
      } else {
        toast("Impossible de démarrer le mode vocal. Vérifie ta connexion et réessaie.");
      }
    }
  }, [resetListeningState, scribe]);

  const toggleVoice = useCallback(() => {
    const newState = !voiceEnabled;
    setVoiceEnabled(newState);
    if (!newState) {
      stopSpeaking();
      stopListening();
    }
  }, [voiceEnabled, stopSpeaking, stopListening]);

  const enableAndListen = useCallback(() => {
    setVoiceEnabled(true);
    void doStartListening();
  }, [doStartListening]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listeningAttemptRef.current = false;
      playbackGenerationRef.current += 1;
      ttsAbortRef.current?.abort();
      scribeTokenAbortRef.current?.abort();
      clearScribeConnectionTimeout();
      clearScribeInactivityTimeout();
      audioQueueRef.current = [];
      audioRef.current?.pause();
      if (audioRef.current) URL.revokeObjectURL(audioRef.current.src);
      audioRef.current = null;
      isPlayingRef.current = false;
      acceptScribeEventsRef.current = false;
      scribeRef.current?.disconnect();
    };
  }, [clearScribeConnectionTimeout, clearScribeInactivityTimeout]);

  return {
    voiceEnabled,
    isSpeaking,
    isListening,
    isConnecting,
    toggleVoice,
    speak,
    stopSpeaking,
    startListening: doStartListening,
    stopListening,
    enableAndListen,
    partialTranscript: scribe.partialTranscript,
  };
}
