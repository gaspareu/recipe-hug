import { memo, useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, useId } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Plus, Mic, AudioLines, PhoneOff, ArrowUp, ArrowDown, X, Camera, Image, Copy, RotateCw, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { TextShimmer } from '@/components/ui/text-shimmer';
import { toast } from '@/components/ui/sonner';
import { SoundWaveIndicator } from '@/components/voice/SoundWaveIndicator';
import { RecipeChatCard } from './RecipeChatCard';
import { useIsMobileInput } from '@/hooks/use-mobile';
import { useVoiceMode } from '@/hooks/useVoiceMode';
import { shouldSpeakMessage } from './shouldSpeakMessage';
import { stripAssistantMetadata } from '@/lib/assistant-content';
import { messageVariants, messageTransition } from '@/lib/motion';
import { useNavigate } from 'react-router-dom';

import type { ChatMessage } from '@/hooks/useChatEngine';
import type { Ingredient } from '@/types/recipe';

/** RegExp extraite au niveau module pour éviter une recréation à chaque rendu */
const SUGGESTIONS_REGEX = /\[suggestions\]\s*(\[.*?\])\s*\[\/suggestions\]/s;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const TOOL_ACTIVITY_LABELS: Record<string, string> = {
  create_new_recipe: 'Préparation de votre recette...',
  extract_modified_recipe: 'Préparation de votre recette...',
  propose_recipe: 'Préparation de votre recette...',
  save_recipe: 'Préparation de votre recette...',
  search_recipes: 'Recherche dans vos recettes...',
  get_recipe_details: 'Lecture de la recette...',
  save_meal_plan: 'Organisation de votre planning...',
  update_preferences: 'Mise à jour de vos préférences...',
  get_preferences: 'Lecture de vos préférences...',
  navigate: 'Ouverture de la page...',
  open_recipe: 'Ouverture de la recette...',
  start_cooking: 'Préparation du mode cuisine...',
};

// Only the streaming message changes on each token. Memoizing Markdown prevents
// the full history from being parsed again while a response is arriving.
const AssistantMarkdown = memo(function AssistantMarkdown({ content, showCaret }: { content: string; showCaret: boolean }) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <div className="prose prose-base max-w-none wrap-break-word text-foreground prose-headings:text-foreground prose-strong:text-foreground prose-p:text-foreground prose-li:text-foreground first:prose-p:mt-0 last:prose-p:mb-0">
      <ReactMarkdown>{content}</ReactMarkdown>
      {showCaret && (
        <motion.span
          className="ml-0.5 inline-block h-[1.05em] w-[2px] mb-[-0.15em] rounded-full bg-foreground/70 align-middle"
          animate={{ opacity: prefersReducedMotion ? 1 : [1, 0, 1] }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.9, repeat: prefersReducedMotion ? 0 : Infinity, ease: 'easeInOut' }}
        />
      )}
    </div>
  );
});

interface ChatInterfaceProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  /** Action locale actuellement exécutée à la demande de l'assistant. */
  toolActivity?: string | null;
  isSavingRecipe?: boolean;
  sendMessage: (content: string, imageDataUrl?: string) => void;
  /** Appelé quand l'utilisateur clique « Créer / Mettre à jour » sur une carte proposed. */
  onCreateRecipe?: (messageId: string, data: { servings: number; ingredients: Ingredient[] }) => void;
  /** Appelé quand l'utilisateur clique « Commencer à cuisiner » sur une carte saved. */
  onStartCooking?: (recipeId: string, servings: number) => void;
  regenerateResponse?: () => void;
  stopGeneration?: () => void;
  suggestions: string[];
  placeholder?: string;
  showWelcomeScreen?: boolean;
  welcomeContent?: React.ReactNode;
  headerContent?: React.ReactNode;
  className?: string;
  /** If true, skip the first (welcome) message in display */
  skipFirstMessage?: boolean;
  /** Si vrai, active et démarre l'écoute vocale dès le montage (mode cuisine). */
  autoListenOnMount?: boolean;
}

export function ChatInterface({
  messages,
  isStreaming,
  toolActivity = null,
  isSavingRecipe = false,
  sendMessage,
  onCreateRecipe,
  onStartCooking,
  regenerateResponse,
  stopGeneration,
  suggestions,
  placeholder = 'Poser une question',
  showWelcomeScreen = false,
  welcomeContent,
  headerContent,
  className = '',
  skipFirstMessage = false,
  autoListenOnMount = false,
}: ChatInterfaceProps) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [welcomeSuggestionsDismissed, setWelcomeSuggestionsDismissed] = useState(false);
  const isMobileInput = useIsMobileInput();
  const keyboardHelpId = useId();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const imageReadRef = useRef<FileReader | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingVoiceTurn = useRef(false);
  const shouldAutoScrollRef = useRef(true);
  const [following, setFollowing] = useState(true);
  const hasConversation = messages.length > 1;
  const [previousHasConversation, setPreviousHasConversation] = useState(hasConversation);
  const prefersReducedMotion = useReducedMotion();

  // Réinitialiser pendant le rendu évite de peindre l'ancien brouillon au retour à l'accueil.
  if (previousHasConversation !== hasConversation) {
    setPreviousHasConversation(hasConversation);
    if (!hasConversation) {
      setWelcomeSuggestionsDismissed(false);
      setInput('');
      setSelectedImage(null);
    }
  }
  useEffect(() => {
    if (!hasConversation && inputRef.current) inputRef.current.style.height = 'auto';
    if (imageReadRef.current?.readyState === FileReader.LOADING && !hasConversation) imageReadRef.current.abort();
  }, [hasConversation]);

  useEffect(() => () => {
    if (imageReadRef.current?.readyState === FileReader.LOADING) imageReadRef.current.abort();
  }, []);

  // Mode vocal
  const handleVoiceTranscript = useCallback((text: string) => {
    if (text.trim()) {
      shouldAutoScrollRef.current = true;
      setFollowing(true);
      pendingVoiceTurn.current = true;
      sendMessage(text);
    }
  }, [sendMessage]);

  const {
    voiceEnabled, isSpeaking, isListening, isConnecting,
    toggleVoice, speak, stopSpeaking, startListening, stopListening,
    enableAndListen, partialTranscript,
  } = useVoiceMode(handleVoiceTranscript, appendDictation);

  function appendDictation(text: string) {
    setInput(previous => [previous.trimEnd(), text.trim()].filter(Boolean).join(' '));
  }

  const recording = isListening || isConnecting;
  const finishDictation = () => {
    if (partialTranscript) appendDictation(partialTranscript);
    stopListening();
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const wasSpeaking = useRef(false);
  useEffect(() => {
    const started = !wasSpeaking.current && isSpeaking;
    wasSpeaking.current = isSpeaking;
    if (started && voiceEnabled && !recording && !isStreaming && !document.hidden) void startListening();
  }, [isSpeaking, voiceEnabled, recording, isStreaming, startListening]);

  // Démarrage automatique de l'écoute (mode cuisine : le micro ouvre le chat
  // déjà à l'écoute). Déclenché une seule fois au montage.
  const autoListenTriggered = useRef(false);
  useEffect(() => {
    if (autoListenOnMount && !autoListenTriggered.current) {
      autoListenTriggered.current = true;
      enableAndListen();
    }
  }, [autoListenOnMount, enableAndListen]);

  const scrollToBottom = useCallback(() => {
    if (!shouldAutoScrollRef.current) return;
    const viewport = scrollRef.current?.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]');
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, []);

  const resumeFollowing = () => {
    shouldAutoScrollRef.current = true;
    setFollowing(true);
    scrollToBottom();
  };

  useLayoutEffect(() => {
    const viewport = scrollRef.current?.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]');
    if (!viewport) return;
    const handleScroll = () => {
      const nearEnd = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 80;
      shouldAutoScrollRef.current = nearEnd;
      setFollowing(nearEnd);
    };
    viewport.addEventListener('scroll', handleScroll, { passive: true });
    // Réagit au clavier, au composeur, aux images et aux cartes qui changent de taille.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scrollToBottom);
    observer?.observe(viewport);
    if (viewport.firstElementChild) observer?.observe(viewport.firstElementChild);
    return () => {
      observer?.disconnect();
      viewport.removeEventListener('scroll', handleScroll);
    };
  }, [hasConversation, showWelcomeScreen, scrollToBottom]);

  // Auto-speak new assistant messages
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!voiceEnabled) pendingVoiceTurn.current = false;
    if (pendingVoiceTurn.current && !last?.delivery && shouldSpeakMessage(last, { voiceEnabled, isStreaming, lastSpokenContent: '' })) {
      pendingVoiceTurn.current = false;
      speak(last.content);
    }
  }, [messages, isStreaming, voiceEnabled, speak]);

  const sendAndFollow = (text: string, image?: string) => {
    if (recording) stopListening();
    if (isSpeaking) stopSpeaking();
    pendingVoiceTurn.current = voiceEnabled;
    resumeFollowing();
    sendMessage(text, image);
  };

  const handleSubmit = () => {
    if ((!input.trim() && !selectedImage) || isStreaming) return;
    sendAndFollow(input, selectedImage || undefined);
    setInput('');
    setSelectedImage(null);
    if (inputRef.current) inputRef.current.style.height = 'auto';
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      toast('Choisis une image JPEG, PNG ou WebP');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("L'image ne peut pas dépasser 5 Mo");
      return;
    }
    if (imageReadRef.current?.readyState === FileReader.LOADING) imageReadRef.current.abort();
    const reader = new FileReader();
    imageReadRef.current = reader;
    reader.onerror = () => toast("Impossible de lire cette image");
    reader.onload = event => setSelectedImage(event.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleCopy = useCallback(async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast('Message copié');
    } catch {
      toast('Impossible de copier le message');
    }
  }, []);

  const handleOpenRecipe = useCallback((recipeId: string) => navigate(`/recipes/${recipeId}`), [navigate]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Entrée reste une nouvelle ligne sur mobile et pendant une composition IME.
    if (e.key !== 'Enter' || e.shiftKey || isMobileInput || e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    handleSubmit();
  };

  // Suggestions dynamiques extraites du dernier message assistant (SUGGESTIONS_REGEX = constante module-level)
  const activeSuggestions = useMemo(() => {
    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.role === 'assistant' && !lastMessage.delivery && lastMessage.content) {
      const match = lastMessage.content.match(SUGGESTIONS_REGEX);
      if (match) {
        try {
          const parsed: unknown = JSON.parse(match[1]);
          if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) {
            return parsed.slice(0, 3) as string[];
          }
        } catch { /* Le contenu invalide ne doit pas casser la conversation. */ }
      }
    }
    return hasConversation ? [] : suggestions;
  }, [messages, suggestions, hasConversation]);

  const displayMessages = useMemo(
    () => skipFirstMessage ? messages.slice(1) : messages,
    [messages, skipFirstMessage]
  );

  const getDisplayContent = useCallback((message: ChatMessage): string => {
    return message.role === 'assistant' && message.content
      ? stripAssistantMetadata(message.content)
      : message.content;
  }, []);

  // Feedback "Réflexion en cours..." affiché tant que l'assistant n'a rien de
  // visible à montrer. Deux cas :
  //  - dernier message = utilisateur : la requête est partie mais la réponse
  //    (headers SSE de l'edge function) n'est pas encore arrivée — c'est la
  //    fenêtre où l'utilisateur doit savoir que sa demande est prise en compte.
  //  - dernier message = assistant au contenu affichable vide : appel d'outil
  //    en cours (ex: enregistrement de recette) ou aucun token encore reçu.
  const showThinkingIndicator = useMemo(() => {
    if (!isStreaming) return false;
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) return false;
    if (lastMessage.role === 'user') return true;
    return lastMessage.role === 'assistant' && getDisplayContent(lastMessage) === '';
  }, [messages, isStreaming, getDisplayContent]);

  const processingLabel = isSavingRecipe
    ? 'Enregistrement de la recette...'
    : toolActivity
      ? (TOOL_ACTIVITY_LABELS[toolActivity] ?? 'Traitement en cours...')
      : 'Réflexion en cours...';
  const processingAriaLabel = processingLabel.replace(/\.\.\.$/, '');
  const showProcessingIndicator = isSavingRecipe || Boolean(toolActivity) || showThinkingIndicator;
  const hasDraft = Boolean(input.trim() || selectedImage);
  const actionLabel = isStreaming ? 'Arrêter la génération'
    : isConnecting ? 'Annuler la connexion'
    : isListening ? voiceEnabled ? "Suspendre l’écoute" : 'Terminer la dictée'
    : hasDraft ? 'Envoyer le message'
    : isSpeaking ? 'Interrompre et parler'
    : voiceEnabled ? 'Reprendre l’écoute' : 'Dicter un message';
  const showSuggestions = activeSuggestions.length > 0 && !isStreaming;
  const suggestionButtons = showSuggestions && (hasConversation || !welcomeSuggestionsDismissed) ? (
    <div className="flex flex-wrap gap-2" data-no-swipe-nav data-testid="chat-suggestions" role="group" aria-label="Suggestions">
      {activeSuggestions.map((suggestion, index) => (
        <Button
          key={`${suggestion}-${index}`}
          variant="outline"
          onClick={() => sendAndFollow(suggestion)}
          className="min-h-11 h-auto max-w-full rounded-2xl px-4 py-2 text-left text-sm whitespace-normal"
        >
          {suggestion}
        </Button>
      ))}
    </div>
  ) : null;

  useLayoutEffect(scrollToBottom, [messages, showProcessingIndicator, showSuggestions, partialTranscript, scrollToBottom]);

  const retry = () => {
    resumeFollowing();
    regenerateResponse?.();
  };

  return (
    <div className={`flex flex-col flex-1 min-h-0 ${className}`}>
      {headerContent}

      {/* Main content */}
      {showWelcomeScreen && !hasConversation ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {welcomeContent}
          {!welcomeSuggestionsDismissed && (
            <div className="shrink-0 px-4 pb-4">{suggestionButtons}</div>
          )}
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <ScrollArea className="flex-1" ref={scrollRef}>
            {/* px-4 porté par le contenu, pas par la racine : une marge négative
                (rangée d'actions) sortirait à gauche de l'origine du scroller et
                serait clippée sans possibilité de défiler jusqu'à elle. */}
            <div role="log" aria-label="Conversation" aria-live={isStreaming ? 'off' : 'polite'} aria-busy={isStreaming} className="flex flex-col justify-end min-h-full px-4 py-4 space-y-6">
              {displayMessages.map(message => {
                const displayContent = getDisplayContent(message);
                const isLast = message.id === messages[messages.length - 1]?.id;
                const showCaret = isStreaming && isLast && message.role === 'assistant' && displayContent !== '';
                const showActions = message.role === 'assistant' && !message.delivery && displayContent !== '' && !(isStreaming && isLast);
                return (
                  <motion.div
                    key={message.id}
                    variants={messageVariants}
                    initial={prefersReducedMotion ? false : 'initial'}
                    animate="animate"
                    transition={messageTransition}
                    className={`flex flex-col ${message.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className={`min-w-0 wrap-break-word ${message.role === 'user' ? 'max-w-[80%] bg-muted rounded-3xl px-4 py-3' : 'max-w-full sm:max-w-[85%]'}`}>
                      {message.imageUrl && <img src={message.imageUrl} alt="Image envoyée" className="max-w-full max-h-64 rounded-2xl mb-2 object-cover" />}
                      {message.role === 'assistant' ? (
                        message.delivery === 'failed' ? <p role="alert" className="text-sm text-destructive">{displayContent}</p>
                          : <AssistantMarkdown content={displayContent} showCaret={showCaret} />
                      ) : message.content && message.content !== '📷 Image envoyée' && (
                        <p className="text-base whitespace-pre-wrap text-foreground">{message.content}</p>
                      )}
                      {showActions && (
                        <div className="flex items-center gap-1 mt-1 -ml-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleCopy(displayContent)}
                            title="Copier le message" aria-label="Copier le message"
                            className="h-11 w-11 text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          {isLast && regenerateResponse && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={retry}
                              disabled={isStreaming}
                              title="Relancer la réponse" aria-label="Relancer la réponse"
                              className="h-11 w-11 text-muted-foreground hover:text-foreground"
                            >
                              <RotateCw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                      {message.delivery === 'interrupted' && <p role="status" className="text-sm text-muted-foreground">Réponse interrompue.</p>}
                      {message.delivery && message.retryBlocked && (
                        <p className="text-sm text-muted-foreground">Une action a pu être appliquée. Vérifie les changements avant de refaire ta demande.</p>
                      )}
                      {message.delivery && !message.retryBlocked && isLast && regenerateResponse && !isStreaming && (
                        <Button type="button" variant="outline" onClick={retry} className="mt-2 min-h-11">
                          Réessayer
                        </Button>
                      )}
                      {message.recipeCard && (
                        <RecipeChatCard
                          card={message.recipeCard}
                          isSaving={isSavingRecipe}
                          onCreate={(data) => onCreateRecipe?.(message.id, { servings: data.servings, ingredients: data.ingredients })}
                          onStartCooking={(recipeId, servings) => {
                            // servings est transmis par la carte ; consommé par l'écran mode cuisine (plan séparé)
                            onStartCooking?.(recipeId, servings);
                          }}
                          onOpenDetail={handleOpenRecipe}
                          className="mt-2"
                        />
                      )}
                      {message.recipeCards && message.recipeCards.length > 0 && (
                        <div className="mt-2 flex flex-col gap-3">
                          {message.recipeCards.map((card) => (
                            <RecipeChatCard
                              key={card.id}
                              card={card}
                              onCreate={() => { /* cartes saved : pas de création */ }}
                              onStartCooking={(recipeId, servings) => {
                                // servings transmis par la carte ; consommé par l'écran mode cuisine (plan séparé)
                                onStartCooking?.(recipeId, servings);
                              }}
                              onOpenDetail={handleOpenRecipe}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    {message.role === 'user' && message.content && message.content !== '📷 Image envoyée' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleCopy(message.content)}
                        title="Copier le message" aria-label="Copier le message"
                        className="h-11 w-11 mt-1 text-muted-foreground hover:text-foreground"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </motion.div>
                );
              })}

              {showProcessingIndicator && (
                <div className="flex justify-start" role="status" aria-live="polite" aria-label={processingAriaLabel}>
                  {prefersReducedMotion ? <p className="text-sm text-muted-foreground">{processingLabel}</p> : (
                    <TextShimmer className="font-mono text-sm" duration={1}>
                      {processingLabel}
                    </TextShimmer>
                  )}
                </div>
              )}

              {suggestionButtons}

              {voiceEnabled && isListening && partialTranscript && (
                <div className="flex justify-end">
                  <div className="bg-muted/50 rounded-3xl px-4 py-3 max-w-[85%]">
                    <p className="text-sm italic text-muted-foreground">{partialTranscript}...</p>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
          {!following && (
            <Button type="button" variant="outline" size="icon" aria-label="Revenir au dernier message"
              onClick={resumeFollowing} className="absolute bottom-3 left-1/2 z-10 h-11 w-11 -translate-x-1/2 rounded-full bg-background shadow-sm">
              <ArrowDown aria-hidden="true" className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}

      {/* Bottom area */}
      <div className="grimoire-composer relative z-10 shrink-0 border-t border-border bg-background/80 p-4 backdrop-blur-xs" data-no-swipe-nav>
        {/* Input container */}
        <div
          className="relative z-10 mx-auto w-full max-w-[800px] rounded-3xl border border-border bg-card px-3 pb-2 pt-1 shadow-[var(--shadow-card)] transition-shadow motion-reduce:transition-none focus-within:ring-2 focus-within:ring-ring"
          data-testid="chat-composer"
        >
          {selectedImage && (
            <div className="pb-2">
              <div className="relative inline-block">
                <img src={selectedImage} alt="Aperçu" className="h-20 w-20 object-cover rounded-xl" />
                <button onClick={() => {
                  if (imageReadRef.current?.readyState === FileReader.LOADING) imageReadRef.current.abort();
                  setSelectedImage(null);
                }} aria-label="Supprimer l'image" className="absolute -top-2 -right-2 h-11 w-11 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center shadow-md hover:bg-destructive/90 touch-manipulation">
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Le texte utilise toute la largeur ; les actions restent accessibles
              sur une rangée dédiée, comme dans les composeurs mobiles natifs. */}
          <textarea
            ref={inputRef}
            value={!voiceEnabled && isListening && partialTranscript ? [input, partialTranscript].filter(Boolean).join(' ') : input}
            onFocus={() => setWelcomeSuggestionsDismissed(true)}
            onChange={e => {
              setWelcomeSuggestionsDismissed(true);
              setInput(e.target.value);
              const target = e.target;
              target.style.height = 'auto';
              target.style.height = Math.min(target.scrollHeight, 120) + 'px';
            }}
            onKeyDown={handleKeyDown}
            placeholder={isListening ? 'Parlez...' : placeholder}
            aria-label={isListening ? 'Parlez...' : placeholder}
            aria-describedby={keyboardHelpId}
            enterKeyHint={isMobileInput ? 'enter' : 'send'}
            className="block max-h-[120px] min-h-11 w-full resize-none overflow-y-auto border-0 bg-transparent px-1 py-2.5 text-base leading-6 text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            rows={1}
            disabled={recording}
          />
          <p id={keyboardHelpId} className="sr-only">
            {isMobileInput ? 'Retour pour une nouvelle ligne. Utilisez le bouton Envoyer pour envoyer le message.' : 'Entrée pour envoyer. Majuscule et Entrée pour une nouvelle ligne.'}
          </p>

          <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageSelect} className="hidden" aria-hidden="true" tabIndex={-1} />

          <div className="flex min-h-11 items-center justify-between gap-2" data-testid="composer-actions">
            <TooltipProvider>
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button type="button" size="icon" variant="outline" aria-label="Ajouter une pièce jointe" aria-haspopup="true" className="shrink-0 rounded-full" disabled={recording}>
                        <Plus className="h-5 w-5 text-foreground" aria-hidden="true" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top"><p>Ajouter</p></TooltipContent>
                </Tooltip>
                <PopoverContent className="w-56 p-1" align="start" side="top">
                  <div className="flex flex-col">
                    <button onClick={() => {
                      if (fileInputRef.current) {
                        fileInputRef.current.setAttribute('capture', 'environment');
                        fileInputRef.current.click();
                        fileInputRef.current.removeAttribute('capture');
                      }
                    }} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors text-foreground">
                      <Camera className="h-4 w-4" /><span>Prendre une photo</span>
                    </button>
                    <button onClick={() => fileInputRef.current?.click()} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors text-foreground">
                      <Image className="h-4 w-4" /><span>Ajouter une image</span>
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            </TooltipProvider>

            {voiceEnabled ? (
              <Button type="button" size="icon" variant="destructive" className="shrink-0 rounded-full"
                aria-label="Quitter le mode vocal" title="Quitter le mode vocal" onClick={toggleVoice}>
                <PhoneOff aria-hidden="true" />
              </Button>
            ) : !isStreaming && hasDraft && !recording ? (
              <Button type="button" size="icon" variant="ghost" className="shrink-0 rounded-full"
                aria-label="Continuer la dictée" onClick={() => void startListening()}>
                <Mic aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              size="icon" type="button" className="shrink-0 rounded-full"
              variant={isStreaming || hasDraft || recording ? 'default' : 'ghost'}
              onPointerDown={event => {
                if (isStreaming || hasDraft) event.preventDefault();
              }}
              onClick={() => {
                if (isStreaming) { stopGeneration?.(); return; }
                if (recording) { if (voiceEnabled) stopListening(); else finishDictation(); return; }
                if (hasDraft) { handleSubmit(); return; }
                if (isSpeaking) { stopSpeaking(); return; }
                void startListening();
              }}
              disabled={isStreaming && !stopGeneration}
              title={actionLabel === 'Dicter un message' ? 'Dicter' : actionLabel === 'Envoyer le message' ? 'Envoyer' : actionLabel}
              aria-label={actionLabel}
              aria-pressed={!isStreaming && (!hasDraft || recording) ? recording : undefined}
            >
              {isStreaming || isSpeaking && !hasDraft ? <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                : recording ? <SoundWaveIndicator />
                : hasDraft ? <ArrowUp aria-hidden="true" />
                : <Mic aria-hidden="true" />}
            </Button>
            {!voiceEnabled && !isStreaming && !recording && !hasDraft && (
              <Button type="button" size="icon" className="shrink-0 rounded-full"
                title="Mode vocal" aria-label="Démarrer le mode vocal" onClick={enableAndListen}>
                <AudioLines aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        {/* Speaking indicator */}
        <AnimatePresence>
          {isSpeaking && (
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: 'easeInOut' }}
              className="mt-3 flex items-center justify-center gap-2"
            >
              <button onClick={stopSpeaking} className="min-h-11 text-xs text-muted-foreground hover:text-foreground flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10">
                <SoundWaveIndicator className="h-4" barCount={5} />
                <span>{isListening ? 'Chef parle · Parlez ou touchez pour interrompre' : 'Chef parle · Touchez pour interrompre'}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {(recording || voiceEnabled) && !isSpeaking && (
          <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
            {isConnecting ? 'Connexion au micro…' : isListening
              ? voiceEnabled ? 'Je vous écoute…' : 'Dictée en cours · Touchez les ondes pour terminer'
              : isStreaming ? 'Préparation de la réponse…' : 'Mode vocal en pause · Touchez le micro pour reprendre'}
          </p>
        )}
      </div>
    </div>
  );
}
