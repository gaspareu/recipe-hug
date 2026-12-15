import { renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import { createQueryWrapper } from "@/test/query-client";
import { createSupabaseMock, type SupabaseMockOptions } from "@/test/supabase-mock";

const { mockSupabase } = vi.hoisted(() => ({
  mockSupabase: { from: vi.fn(), rpc: vi.fn(), functions: { invoke: vi.fn() }, auth: {} },
}));
const { mockAuth } = vi.hoisted(() => ({ mockAuth: { user: null as { id: string } | null } }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: mockSupabase }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mockAuth }));

import { getCompatibleModels, PROVIDER_MODELS, useAISettings } from "./useAISettings";

function installSupabase(options: SupabaseMockOptions = {}) {
  Object.assign(mockSupabase, createSupabaseMock(options));
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.user = null;
});

// ---------------------------------------------------------------------------
// getCompatibleModels (fonction pure)
// ---------------------------------------------------------------------------
describe("getCompatibleModels", () => {
  it("ne retourne que des modèles vision pour parse_image", () => {
    const models = getCompatibleModels("parse_image");
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.capabilities.includes("vision"))).toBe(true);
  });

  it("ne retourne que des modèles de génération d'image pour generate_image", () => {
    const models = getCompatibleModels("generate_image");
    expect(models.length).toBeGreaterThan(0);
    expect(models.every((m) => m.capabilities.includes("image_generation"))).toBe(true);
    expect(models.some((m) => m.value === "gpt-image-2.5-flare" && m.provider === "openai")).toBe(true);
    expect(models.some((m) => m.value === "dall-e-3")).toBe(false);
  });

  it("ne propose plus les identifiants retirés ou en fin de vie", () => {
    const allModels = Object.values(PROVIDER_MODELS).flat().map((model) => model.value);
    for (const id of ["gpt-4o", "gpt-4o-mini", "o3-mini", "dall-e-3", "gemini-2.0-flash"]) {
      expect(allModels).not.toContain(id);
    }
    expect(getCompatibleModels("chat").map((m) => m.value)).toContain("gpt-6-luna");
  });

  it("exige text+streaming+tools pour le chat et inclut le provider", () => {
    const models = getCompatibleModels("chat");
    expect(models.length).toBeGreaterThan(0);
    expect(
      models.every(
        (m) =>
          m.capabilities.includes("text") &&
          m.capabilities.includes("streaming") &&
          m.capabilities.includes("tools"),
      ),
    ).toBe(true);
    expect(models[0]).toHaveProperty("provider");
    expect(PROVIDER_MODELS.anthropic[0].value).toBe("claude-sonnet-5-5");
    expect(PROVIDER_MODELS.anthropic.some((model) => model.value === "claude-sonnet-5")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// useAISettings (hook) — comportements par défaut sans config
// ---------------------------------------------------------------------------
describe("useAISettings", () => {
  it("utilise anthropic comme provider effectif par défaut", async () => {
    mockAuth.user = { id: "u1" };
    installSupabase({
      resultsByTable: { user_ai_settings_safe: { data: null, error: null } },
    });
    const { result } = renderHook(() => useAISettings(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.effectiveProvider).toBe("anthropic");
    expect(result.current.effectiveModel).toBe("claude-sonnet-5-5");
  });

  it("présente les remplaçants des choix globaux et par fonction sans écrire en base", async () => {
    mockAuth.user = { id: "u1" };
    const saved = {
      provider: "openai",
      preferred_model: "gpt-4o-mini",
      agent_configs: {
        generate_image: { provider: "openai", model: "dall-e-3" },
        chat: { provider: "gemini", model: "gemini-2.0-flash" },
        analyze: { provider: "anthropic", model: "claude-sonnet-5" },
      },
    };
    installSupabase({ resultsByTable: { user_ai_settings_safe: { data: saved, error: null } } });
    const { result } = renderHook(() => useAISettings(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.hasUpdatedModels).toBe(true));
    expect(result.current.effectiveModel).toBe("gpt-6-luna");
    expect(result.current.settings?.agent_configs).toEqual({
      generate_image: { provider: "openai", model: "gpt-image-2.5-flare" },
      chat: { provider: "gemini", model: "gemini-3.5-flash-lite" },
      analyze: { provider: "anthropic", model: "claude-sonnet-5" },
    });
    expect(saved.agent_configs.generate_image.model).toBe("dall-e-3");
    expect(mockSupabase.functions.invoke).not.toHaveBeenCalledWith(
      "manage-ai-keys", expect.objectContaining({ body: expect.anything() }),
    );
  });

  it("considère toujours qu'anthropic a une clé (gérée côté serveur)", async () => {
    mockAuth.user = { id: "u1" };
    installSupabase({
      resultsByTable: { user_ai_settings_safe: { data: null, error: null } },
    });
    const { result } = renderHook(() => useAISettings(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasApiKeyForProvider("anthropic")).toBe(true);
    expect(result.current.hasApiKeyForProvider("openai")).toBe(false);
  });
});
