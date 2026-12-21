// ===== Shared AI Types & Constants =====

import { GEMINI_TEXT_REPLACEMENT, OPENAI_IMAGE_MODEL, OPENAI_TEXT_MODEL } from "./ai-model-replacements.ts";

export type AIProvider = "anthropic" | "gemini" | "openai";

export interface ProviderApiKeys {
  gemini?: string;
  openai?: string;
  anthropic?: string;
}

export interface AISettings {
  provider: AIProvider;
  api_key: string | null;
  preferred_model: string | null;
  provider_api_keys: ProviderApiKeys;
  agent_configs?: Record<string, { provider: string; model: string }>;
}

export interface AIConfig {
  provider: string;
  model: string;
  apiKey: string;
  endpoint: string;
}

export const PROVIDER_ENDPOINTS: Record<string, string> = {
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
};

export const DEFAULT_MODELS: Record<AIProvider, string> = {
  anthropic: "claude-sonnet-5-5",
  gemini: "gemini-2.5-flash",
  openai: OPENAI_TEXT_MODEL,
};

// Capability lists for model validation
export const TOOL_CAPABLE_MODELS = [
  // Direct Gemini
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  GEMINI_TEXT_REPLACEMENT,
  // Direct OpenAI
  OPENAI_TEXT_MODEL,
  // Direct Anthropic
  "claude-opus-4-8",
  "claude-sonnet-5-5",
  "claude-sonnet-5",
  "claude-sonnet-4-6",
  "claude-haiku-4-5",
];

export const VISION_MODELS = [
  GEMINI_TEXT_REPLACEMENT,
  // Direct Gemini
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  // Direct OpenAI
  OPENAI_TEXT_MODEL,
  // Direct Anthropic
  "claude-opus-4-8",
  "claude-sonnet-5-5",
  "claude-sonnet-5",
  "claude-sonnet-4-6",
];

export const IMAGE_GEN_MODELS = [
  OPENAI_IMAGE_MODEL,
  "gemini-2.5-flash-image",
  "gemini-3.1-flash-image",
];

export const TEXT_MODELS = [
  ...TOOL_CAPABLE_MODELS,
  "gemini-2.5-flash-lite-preview-06-17",
];

export type Capability = "text" | "tools" | "vision" | "image_generation";

export const CAPABILITY_MODELS: Record<Capability, string[]> = {
  text: TEXT_MODELS,
  tools: TOOL_CAPABLE_MODELS,
  vision: VISION_MODELS,
  image_generation: IMAGE_GEN_MODELS,
};
