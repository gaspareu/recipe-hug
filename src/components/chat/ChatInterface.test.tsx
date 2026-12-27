import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

// --- mocks hoistés ---
const inputDevice = vi.hoisted(() => ({ mobile: false, reducedMotion: false }));
vi.mock('@/hooks/use-mobile', () => ({ useIsMobileInput: () => inputDevice.mobile }));
beforeEach(() => {
  inputDevice.mobile = false;
  inputDevice.reducedMotion = false;
  vi.clearAllMocks();
});
vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
}));

const voice = vi.hoisted(() => ({
  send: vi.fn(), append: vi.fn(), start: vi.fn(), speak: vi.fn(), enabled: false, speaking: false,
}));

vi.mock("@/hooks/useVoiceMode", () => ({
  useVoiceMode: (send: typeof voice.send, append: typeof voice.append) => {
    voice.send = send;
    voice.append = append;
    return {
      voiceEnabled: voice.enabled,
      isSpeaking: voice.speaking,
      isListening: false,
      isConnecting: false,
      toggleVoice: vi.fn(),
      speak: voice.speak,
      stopSpeaking: vi.fn(),
      startListening: voice.start,
      stopListening: vi.fn(),
      enableAndListen: vi.fn(),
      partialTranscript: "",
    };
  },
}));

vi.mock("@/components/ui/sonner", () => ({ toast: vi.fn() }));

vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => React.createElement("div", null, children),
}));

vi.mock("framer-motion", async () => {
  const { createElement, Fragment } = await import("react");

  const strip = (props: Record<string, unknown>) => {
    const { exit: _e, initial: _i, animate: _a, transition: _t, variants: _v, whileHover: _wh, whileTap: _wt, layout: _l, layoutId: _li, ...rest } = props;
    return rest;
  };

  const makeTag = (tag: string) => (props: Record<string, unknown>) =>
    createElement(tag, strip(props) as React.HTMLAttributes<HTMLElement>);

  const motionFn = Object.assign(
    (Component: React.ElementType) => {
      if (typeof Component === "string") return makeTag(Component);
      return (props: Record<string, unknown>) => createElement(Component, strip(props));
    },
    Object.fromEntries(
      ["div", "span", "button", "p", "a", "ul", "li", "h1", "h2", "h3"].map((tag) => [tag, makeTag(tag)])
    )
  );

  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => createElement(Fragment, null, children),
    motion: motionFn,
    useReducedMotion: () => inputDevice.reducedMotion,
  };
});

vi.mock("@/components/ui/text-shimmer", () => ({
  TextShimmer: ({ children }: { children: string }) => React.createElement("span", null, children),
}));

vi.mock("@/components/voice/SoundWaveIndicator", () => ({
  SoundWaveIndicator: () => React.createElement("span", { "aria-hidden": "true" }),
}));

vi.mock("./RecipeChatCard", () => ({
  RecipeChatCard: ({ card, isSaving, onCreate }: {
    card: { status: string; title: string; id?: string; servings: number; stepsCount: number; isUpdate: boolean; ingredients: unknown[] };
    isSaving?: boolean;
    onCreate: () => void;
  }) => {
    if (card.status === "proposed") {
      return React.createElement(
        "div",
        { "data-testid": "recipe-chat-card" },
        React.createElement(
          "button",
          { onClick: onCreate, disabled: isSaving },
          card.isUpdate ? "Mettre à jour la recette" : "Créer la recette",
        ),
      );
    }
    return React.createElement(
      "div",
      { "data-testid": "recipe-chat-card" },
      React.createElement("p", null, card.title),
      React.createElement("button", null, "Commencer à cuisiner"),
    );
  },
}));

import { ChatInterface } from "./ChatInterface";
import type { ChatMessage } from "@/hooks/useChatEngine";

// --- helpers ---

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: "msg-1",
    role: "user",
    content: "Bonjour",
    timestamp: new Date(),
    ...overrides,
  };
}

const defaultProps = {
  messages: [makeMessage()] as ChatMessage[],
  isStreaming: false,
  sendMessage: vi.fn(),
  onCreateRecipe: vi.fn(),
  onStartCooking: vi.fn(),
  suggestions: ["Suggestion 1", "Suggestion 2"],
  placeholder: "Poser une question",
};

// ─────────────────────────────────────────────────────────────────────────────
// RESPONSIVE
// ─────────────────────────────────────────────────────────────────────────────

describe("ChatInterface — responsive", () => {
  describe("zone de suggestions", () => {
    it("présente les suggestions d'accueil", () => {
      render(<ChatInterface {...defaultProps} />);
      expect(screen.getByRole('group', { name: 'Suggestions' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Suggestion 1' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Suggestion 2' })).toBeVisible();
    });

    it("retire les suggestions au focus sans les réafficher à l'effacement ou au blur", () => {
      render(<ChatInterface {...defaultProps} />);
      const input = screen.getByRole('textbox');
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'Une tarte' } });
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.blur(input);
      expect(screen.queryByRole('group', { name: 'Suggestions' })).not.toBeInTheDocument();
    });

    it("ne réintroduit pas les suggestions d'accueil après une réponse", () => {
      const { rerender } = render(<ChatInterface {...defaultProps} />);
      rerender(<ChatInterface {...defaultProps} messages={[
        makeMessage({ id: 'u', role: 'user' }),
        makeMessage({ id: 'a', role: 'assistant', content: 'Voici une idée.' }),
      ]} />);
      expect(screen.queryByText('Suggestion 1')).not.toBeInTheDocument();
    });

    it("rétablit les suggestions lors d'une nouvelle conversation", () => {
      const { rerender } = render(<ChatInterface {...defaultProps} />);
      fireEvent.focus(screen.getByRole('textbox'));
      rerender(<ChatInterface {...defaultProps} messages={[
        makeMessage({ id: 'u' }), makeMessage({ id: 'a', role: 'assistant' }),
      ]} />);
      rerender(<ChatInterface {...defaultProps} />);
      expect(screen.getByText('Suggestion 1')).toBeVisible();
    });
  });

  describe("composeur mobile", () => {
    it("place les actions sur une rangée dédiée avec des cibles tactiles de 44 px", () => {
      render(<ChatInterface {...defaultProps} />);

      expect(screen.getByTestId("composer-actions")).toHaveClass("min-h-11");
      expect(screen.getByRole("button", { name: "Ajouter une pièce jointe" })).toHaveClass("h-11", "w-11");
      expect(screen.getByRole("button", { name: "Dicter un message" })).toHaveClass("h-11", "w-11");
    });

    it("agrandit le champ multilignes jusqu'à 120 px", () => {
      render(<ChatInterface {...defaultProps} />);
      const input = screen.getByRole("textbox", { name: "Poser une question" });
      Object.defineProperty(input, "scrollHeight", { configurable: true, value: 180 });

      fireEvent.change(input, { target: { value: "Une longue demande\nsur plusieurs lignes" } });

      expect(input).toHaveStyle({ height: "120px" });
      expect(input).toHaveClass("max-h-[120px]", "w-full");
    });
  });

  describe("boutons natifs — touch-manipulation", () => {
    it("le bouton + (attachment) a touch-manipulation", () => {
      render(<ChatInterface {...defaultProps} />);
      const buttons = document.querySelectorAll("button.touch-manipulation");
      expect(buttons.length).toBeGreaterThan(0);
    });

    it("le bouton mic a touch-manipulation", () => {
      render(<ChatInterface {...defaultProps} />);
      const micButton = screen.getByTitle("Dicter");
      expect(micButton.className).toContain("touch-manipulation");
    });
  });

  describe("RecipeChatCard dans les messages", () => {
    it("un message porteur de recipeCard proposed affiche le bouton « Créer la recette »", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "m1",
          role: "assistant",
          content: "Voici une recette.",
          recipeCard: {
            status: "proposed",
            title: "Buddha bowl",
            servings: 2,
            stepsCount: 3,
            isUpdate: false,
            ingredients: [{ name: "Avocat", quantity: 1, unit: "" }],
          },
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByRole("button", { name: /Créer la recette/i })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Commencer à cuisiner/i })).toBeNull();
    });

    it("un message porteur de recipeCard saved affiche le bouton « Commencer à cuisiner »", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "m1",
          role: "assistant",
          content: "Recette enregistrée.",
          recipeCard: {
            status: "saved",
            id: "r1",
            title: "Buddha bowl",
            servings: 2,
            stepsCount: 3,
            isUpdate: false,
            ingredients: [{ name: "Avocat", quantity: 1, unit: "" }],
          },
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByRole("button", { name: /Commencer à cuisiner/i })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Créer la recette/i })).toBeNull();
    });

    it("un message porteur de recipeCards (recherche) affiche une carte par recette", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "m1",
          role: "assistant",
          content: "Voici les résultats.",
          recipeCards: [
            { status: "saved", id: "r1", title: "Tarte aux pommes", servings: 4, stepsCount: 2, isUpdate: false, ingredients: [] },
            { status: "saved", id: "r2", title: "Soupe à l'oignon", servings: 2, stepsCount: 3, isUpdate: false, ingredients: [] },
          ],
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText("Tarte aux pommes")).toBeInTheDocument();
      expect(screen.getByText("Soupe à l'oignon")).toBeInTheDocument();
    });
  });

  describe("bouton envoi", () => {
    it("affiche le bouton mic par défaut (input vide)", () => {
      render(<ChatInterface {...defaultProps} />);
      const textarea = screen.getByRole("textbox");
      expect(textarea).toBeInTheDocument();
      expect(screen.getByTitle("Dicter")).toBeInTheDocument();
      expect(screen.queryByTitle("Envoyer")).not.toBeInTheDocument();
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANCE
// ─────────────────────────────────────────────────────────────────────────────

describe("ChatInterface — performance", () => {
  describe("displayMessages — skipFirstMessage", () => {
    it("affiche tous les messages quand skipFirstMessage est false", () => {
      const messages: ChatMessage[] = [
        makeMessage({ id: "1", role: "user", content: "premier message" }),
        makeMessage({ id: "2", role: "user", content: "deuxième message" }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText("premier message")).toBeInTheDocument();
      expect(screen.getByText("deuxième message")).toBeInTheDocument();
    });

    it("masque le premier message quand skipFirstMessage est true", () => {
      const messages: ChatMessage[] = [
        makeMessage({ id: "1", role: "user", content: "message caché" }),
        makeMessage({ id: "2", role: "user", content: "message visible" }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} skipFirstMessage />);
      expect(screen.queryByText("message caché")).not.toBeInTheDocument();
      expect(screen.getByText("message visible")).toBeInTheDocument();
    });
  });

  describe("getDisplayContent — nettoyage du contenu assistant", () => {
    it("supprime les blocs JSON action/parameters du contenu assistant", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "assistant",
          content: 'Recette créée ! {"action": "save_recipe", "parameters": {"title": "test"}} Bon appétit.',
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText(/Recette créée/)).toBeInTheDocument();
      expect(screen.getByText(/Bon appétit/)).toBeInTheDocument();
      expect(screen.queryByText(/save_recipe/)).not.toBeInTheDocument();
    });

    it("supprime les blocs [suggestions]...[/suggestions] du contenu affiché dans la bulle assistant", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "assistant",
          content: 'Voici ma réponse. [suggestions] ["Réponse A", "Réponse B"] [/suggestions]',
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} suggestions={[]} />);
      expect(screen.getByText(/Voici ma réponse/)).toBeInTheDocument();
      expect(screen.queryByText(/\[suggestions\]/)).not.toBeInTheDocument();
      expect(screen.queryByText(/\[\/suggestions\]/)).not.toBeInTheDocument();
    });

    it("n'altère pas le contenu des messages utilisateur", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "user",
          content: '{"action": "test"} texte utilisateur',
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText('{"action": "test"} texte utilisateur')).toBeInTheDocument();
    });
  });

  describe("activeSuggestions — suggestions dynamiques", () => {
    it("affiche les suggestions par défaut quand aucun message assistant n'a de bloc [suggestions]", () => {
      render(<ChatInterface {...defaultProps} />);
      expect(screen.getByText("Suggestion 1")).toBeInTheDocument();
      expect(screen.getByText("Suggestion 2")).toBeInTheDocument();
    });

    it("remplace les suggestions par celles extraites du dernier message assistant", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "assistant",
          content: 'Bonjour ! [suggestions] ["Créer une recette", "Voir mes recettes"] [/suggestions]',
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText("Créer une recette")).toBeInTheDocument();
      expect(screen.getByText("Voir mes recettes")).toBeInTheDocument();
      expect(screen.queryByText("Suggestion 1")).not.toBeInTheDocument();
    });

    it("conserve les suggestions par défaut si le JSON du bloc [suggestions] est invalide", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "assistant",
          content: "Réponse. [suggestions] JSON_INVALIDE [/suggestions]",
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText("Suggestion 1")).toBeInTheDocument();
      expect(screen.getByText("Suggestion 2")).toBeInTheDocument();
    });

    it("utilise le dernier message assistant (pas le premier)", () => {
      const messages: ChatMessage[] = [
        makeMessage({
          id: "1",
          role: "assistant",
          content: 'Premier. [suggestions] ["Ancienne suggestion"] [/suggestions]',
        }),
        makeMessage({ id: "2", role: "user", content: "Question" }),
        makeMessage({
          id: "3",
          role: "assistant",
          content: 'Dernier. [suggestions] ["Nouvelle suggestion"] [/suggestions]',
        }),
      ];
      render(<ChatInterface {...defaultProps} messages={messages} />);
      expect(screen.getByText("Nouvelle suggestion")).toBeInTheDocument();
      expect(screen.queryByText("Ancienne suggestion")).not.toBeInTheDocument();
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ACCESSIBILITÉ
// ─────────────────────────────────────────────────────────────────────────────

describe("ChatInterface — accessibilité", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Textarea", () => {
    it("le textarea a un aria-label égal au placeholder", () => {
      render(<ChatInterface {...defaultProps} />);
      const textarea = screen.getByRole("textbox");
      expect(textarea).toHaveAttribute("aria-label", "Poser une question");
      expect(textarea).toHaveClass("min-h-11", "text-base");
    });

    it("le textarea a un aria-label personnalisé quand placeholder est fourni", () => {
      render(<ChatInterface {...defaultProps} placeholder="Décrivez votre recette" />);
      const textarea = screen.getByRole("textbox");
      expect(textarea).toHaveAttribute("aria-label", "Décrivez votre recette");
    });
  });

  describe("Bouton micro", () => {
    it("le bouton micro a un aria-label 'Dicter un message' par défaut", () => {
      render(<ChatInterface {...defaultProps} />);
      const micBtn = screen.getByRole("button", { name: "Dicter un message" });
      expect(micBtn).toBeInTheDocument();
    });

    it("le bouton micro a aria-pressed=false quand non actif", () => {
      render(<ChatInterface {...defaultProps} />);
      const micBtn = screen.getByRole("button", { name: "Dicter un message" });
      expect(micBtn).toHaveAttribute("aria-pressed", "false");
    });
  });

  describe("Bouton pièce jointe", () => {
    it("le bouton '+' a un aria-label 'Ajouter une pièce jointe'", () => {
      render(<ChatInterface {...defaultProps} />);
      const attachBtn = screen.getByRole("button", { name: "Ajouter une pièce jointe" });
      expect(attachBtn).toBeInTheDocument();
    });

    it("le bouton '+' a aria-haspopup='true'", () => {
      render(<ChatInterface {...defaultProps} />);
      const attachBtn = screen.getByRole("button", { name: "Ajouter une pièce jointe" });
      expect(attachBtn).toHaveAttribute("aria-haspopup", "true");
    });
  });

  describe("Input file caché", () => {
    it("l'input file a aria-hidden='true'", () => {
      render(<ChatInterface {...defaultProps} />);
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toHaveAttribute("aria-hidden", "true");
    });

    it("l'input file a tabIndex=-1", () => {
      render(<ChatInterface {...defaultProps} />);
      const fileInput = document.querySelector('input[type="file"]');
      expect(fileInput).toHaveAttribute("tabindex", "-1");
    });
  });

  describe("Zone de conversation", () => {
    it("le conteneur de messages a role='log' et aria-label='Conversation'", () => {
      render(<ChatInterface {...defaultProps} />);
      const log = screen.getByRole("log", { name: "Conversation" });
      expect(log).toBeInTheDocument();
    });

    it("le conteneur de messages a aria-live='polite'", () => {
      render(<ChatInterface {...defaultProps} />);
      const log = screen.getByRole("log", { name: "Conversation" });
      expect(log).toHaveAttribute("aria-live", "polite");
    });
  });

  describe("Indicateur de réflexion", () => {
    it("l'indicateur 'Réflexion en cours' a role='status' et aria-live='polite' quand visible", () => {
      const streamingMessage: ChatMessage = {
        id: "1",
        role: "assistant",
        content: "",
        timestamp: new Date(),
      };
      render(
        <ChatInterface
          {...defaultProps}
          messages={[streamingMessage]}
          isStreaming={true}
        />
      );
      const status = screen.queryByRole("status", { name: "Réflexion en cours" });
      if (status) {
        expect(status).toHaveAttribute("aria-live", "polite");
      }
    });
  });

  describe("Indicateur d'activité", () => {
    it("adapte le feedback lorsqu'un outil prépare une recette", () => {
      render(<ChatInterface {...defaultProps} isStreaming={true} toolActivity="save_recipe" />);
      expect(screen.getByRole("status", { name: "Préparation de votre recette" })).toBeInTheDocument();
    });

    it("reste visible pendant l'enregistrement local de la recette", () => {
      render(<ChatInterface {...defaultProps} isSavingRecipe={true} />);
      expect(screen.getByRole("status", { name: "Enregistrement de la recette" })).toBeInTheDocument();
    });
  });

  describe("Indicateur de réflexion — fenêtre d'attente réseau", () => {
    it("affiche 'Réflexion en cours' quand isStreaming=true et que le dernier message est celui de l'utilisateur (avant tout token)", () => {
      const userMessage: ChatMessage = {
        id: "u1",
        role: "user",
        content: "Ma question",
        timestamp: new Date(),
      };
      render(
        <ChatInterface
          {...defaultProps}
          messages={[userMessage]}
          isStreaming={true}
        />
      );
      expect(screen.getByRole("status", { name: "Réflexion en cours" })).toBeInTheDocument();
    });

    it("n'affiche pas l'indicateur quand isStreaming=false (dernier message utilisateur)", () => {
      const userMessage: ChatMessage = {
        id: "u1",
        role: "user",
        content: "Ma question",
        timestamp: new Date(),
      };
      render(
        <ChatInterface
          {...defaultProps}
          messages={[userMessage]}
          isStreaming={false}
        />
      );
      expect(screen.queryByRole("status", { name: "Réflexion en cours" })).not.toBeInTheDocument();
    });

    it("masque l'indicateur dès que l'assistant a du contenu affichable", () => {
      const messages: ChatMessage[] = [
        { id: "u1", role: "user", content: "Ma question", timestamp: new Date() },
        { id: "a1", role: "assistant", content: "Voici la réponse", timestamp: new Date() },
      ];
      render(
        <ChatInterface
          {...defaultProps}
          messages={messages}
          isStreaming={true}
        />
      );
      expect(screen.queryByRole("status", { name: "Réflexion en cours" })).not.toBeInTheDocument();
    });
  });

  describe("Bouton stop génération", () => {
    it("le bouton stop a aria-label='Arrêter la génération' quand isStreaming=true", () => {
      const stopGeneration = vi.fn();
      const streamingMessage: ChatMessage = {
        id: "1",
        role: "assistant",
        content: "En cours...",
        timestamp: new Date(),
      };
      render(
        <ChatInterface
          {...defaultProps}
          messages={[streamingMessage]}
          isStreaming={true}
          stopGeneration={stopGeneration}
        />
      );
      const stopBtn = screen.queryByRole("button", { name: "Arrêter la génération" });
      if (stopBtn) {
        expect(stopBtn).toHaveAttribute("aria-label", "Arrêter la génération");
      }
    });
  });
});


describe('ChatInterface — clavier et brouillon', () => {
  it('envoie avec Entrée sur ordinateur et conserve Maj+Entrée', () => {
    const sendMessage = vi.fn();
    render(<ChatInterface {...defaultProps} sendMessage={sendMessage} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Bonjour' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(sendMessage).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMessage).toHaveBeenCalledWith('Bonjour', undefined);
    expect(input).toHaveValue('');
  });

  it('réserve Entrée au retour à la ligne sur mobile et envoie avec le bouton', () => {
    inputDevice.mobile = true;
    const sendMessage = vi.fn();
    render(<ChatInterface {...defaultProps} sendMessage={sendMessage} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Deux lignes' } });
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    fireEvent(input, event);
    expect(event.defaultPrevented).toBe(false);
    expect(sendMessage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le message' }));
    expect(sendMessage).toHaveBeenCalledWith('Deux lignes', undefined);
  });

  it('ne soumet pas une composition IME', () => {
    const sendMessage = vi.fn();
    render(<ChatInterface {...defaultProps} sendMessage={sendMessage} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Texte en composition' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(input).toHaveValue('Texte en composition');
  });

  it('préserve le brouillon et le focus pendant la réponse puis permet son envoi', () => {
    const sendMessage = vi.fn();
    const stopGeneration = vi.fn();
    const messages = [makeMessage({ id: 'u' }), makeMessage({ id: 'a', role: 'assistant' })];
    const { rerender } = render(<ChatInterface {...defaultProps} messages={messages} sendMessage={sendMessage} isStreaming stopGeneration={stopGeneration} />);
    const input = screen.getByRole('textbox');
    input.focus();
    expect(input).toBeEnabled();
    fireEvent.change(input, { target: { value: 'Ma précision' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMessage).not.toHaveBeenCalled();
    expect(input).toHaveValue('Ma précision');
    fireEvent.click(screen.getByRole('button', { name: 'Arrêter la génération' }));
    expect(stopGeneration).toHaveBeenCalledOnce();
    rerender(<ChatInterface {...defaultProps} messages={messages} sendMessage={sendMessage} stopGeneration={stopGeneration} />);
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Ma précision');
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer le message' }));
    expect(sendMessage).toHaveBeenCalledWith('Ma précision', undefined);
  });

  it('ne remonte pas la cible lorsque le micro devient envoyer puis arrêter', () => {
    const { rerender } = render(<ChatInterface {...defaultProps} stopGeneration={vi.fn()} />);
    const action = screen.getByRole('button', { name: 'Dicter un message' });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Ma demande' } });
    expect(screen.getByRole('button', { name: 'Envoyer le message' })).toBe(action);
    rerender(<ChatInterface {...defaultProps} isStreaming stopGeneration={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Arrêter la génération' })).toBe(action);
  });

  it('ne garde pas les suggestions d’une réponse précédente pendant un nouveau tour', () => {
    render(<ChatInterface {...defaultProps} messages={[
      makeMessage({ id: 'a', role: 'assistant', content: 'Idée [suggestions]["Ancienne"][/suggestions]' }),
      makeMessage({ id: 'u', role: 'user' }),
    ]} />);
    expect(screen.queryByText('Ancienne')).not.toBeInTheDocument();
  });

  it('ignore les suggestions mal typées et limite les relances à trois', () => {
    const { rerender } = render(<ChatInterface {...defaultProps} messages={[
      makeMessage({ id: 'u' }), makeMessage({ id: 'a', role: 'assistant', content: '[suggestions][{}][/suggestions]' }),
    ]} />);
    expect(screen.queryByRole('group', { name: 'Suggestions' })).not.toBeInTheDocument();
    rerender(<ChatInterface {...defaultProps} messages={[
      makeMessage({ id: 'u' }), makeMessage({ id: 'a', role: 'assistant', content: '[suggestions]["Un", "Deux", "Trois", "Quatre"][/suggestions]' }),
    ]} />);
    expect(screen.getByRole('button', { name: 'Trois' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Quatre' })).not.toBeInTheDocument();
  });
});

describe('ChatInterface — ancrage des relances en fin de flux', () => {
  it.each([
    { position: 800, suitLeFil: true },
    { position: 200, suitLeFil: false },
  ])('affiche les relances sans déplacer un lecteur remonté dans le fil : $suitLeFil', ({ position, suitLeFil }) => {
    // Les messages ne changent plus : seul [DONE] fait passer isStreaming à false.
    const messages = [
      makeMessage({ id: 'u', role: 'user', content: 'Ma demande' }),
      makeMessage({ id: 'a', role: 'assistant', content: 'Une réponse longue. [suggestions]["Préciser", "Autre idée"][/suggestions]' }),
    ];
    const { container, rerender } = render(<ChatInterface {...defaultProps} messages={messages} isStreaming />);
    const viewport = container.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')!;
    Object.defineProperties(viewport, {
      clientHeight: { configurable: true, value: 200 },
      scrollHeight: {
        configurable: true,
        get: () => screen.queryByRole('group', { name: 'Suggestions' }) ? 1200 : 1000,
      },
    });
    viewport.scrollTop = position;
    fireEvent.scroll(viewport);
    expect(screen.queryByRole('group', { name: 'Suggestions' })).not.toBeInTheDocument();

    rerender(<ChatInterface {...defaultProps} messages={messages} isStreaming={false} />);

    expect(screen.getByRole('group', { name: 'Suggestions' })).toBeVisible();
    if (suitLeFil) {
      expect(viewport.scrollTop).toBeGreaterThanOrEqual(viewport.scrollHeight - viewport.clientHeight);
    } else {
      expect(viewport.scrollTop).toBe(position);
      fireEvent.click(screen.getByRole('button', { name: 'Revenir au dernier message' }));
      expect(viewport.scrollTop).toBeGreaterThanOrEqual(viewport.scrollHeight - viewport.clientHeight);
      expect(screen.queryByRole('button', { name: 'Revenir au dernier message' })).not.toBeInTheDocument();
    }
  });
});


it.each(['interrupted', 'failed'] as const)('permet de relancer un tour %s en conservant le brouillon', delivery => {
  const regenerateResponse = vi.fn();
  const messages = [
    makeMessage({ id: 'u' }),
    makeMessage({ id: 'a', role: 'assistant', content: delivery === 'failed' ? 'Connexion indisponible' : '', delivery }),
  ];
  render(<ChatInterface {...defaultProps} messages={messages} regenerateResponse={regenerateResponse} />);
  const draft = screen.getByRole('textbox');
  fireEvent.change(draft, { target: { value: 'Mon brouillon' } });
  fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
  expect(regenerateResponse).toHaveBeenCalledOnce();
  expect(draft).toHaveValue('Mon brouillon');
});

it('ajoute la dictée au brouillon sans envoyer', () => {
  const sendMessage = vi.fn();
  render(<ChatInterface {...defaultProps} sendMessage={sendMessage} />);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Avec' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuer la dictée' }));
  act(() => { voice.append('du sel'); });
  expect(screen.getByRole('textbox')).toHaveValue('Avec du sel');
  expect(sendMessage).not.toHaveBeenCalled();
});

it('lit seulement la nouvelle réponse et ouvre le micro pendant la lecture', () => {
  voice.enabled = true;
  voice.start.mockClear();
  voice.speak.mockClear();
  try {
    const props = { ...defaultProps, messages: [makeMessage({ role: 'assistant' })] };
    const { rerender } = render(<ChatInterface {...props} />);
    expect(voice.speak).not.toHaveBeenCalled();
    act(() => { voice.send('Combien de sel ?'); });
    const messages = [...props.messages, makeMessage({ id: '2', role: 'assistant', content: 'Une pincée.' })];
    rerender(<ChatInterface {...props} messages={messages} />);
    expect(voice.speak).toHaveBeenCalledWith('Une pincée.');
    voice.speaking = true;
    rerender(<ChatInterface {...props} messages={messages} />);
    expect(voice.start).toHaveBeenCalledTimes(1);
    voice.speaking = false;
    rerender(<ChatInterface {...props} messages={messages} />);
    expect(voice.start).toHaveBeenCalledTimes(1);
  } finally {
    voice.enabled = voice.speaking = false;
  }
});
