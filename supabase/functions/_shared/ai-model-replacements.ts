// Contrat partagé entre les réglages React et les Edge Functions. Aucun accès réseau.
export const OPENAI_TEXT_MODEL = "gpt-6-luna";
export const OPENAI_IMAGE_MODEL = "gpt-image-2.5-flare";
export const GEMINI_TEXT_REPLACEMENT = "gemini-3.5-flash-lite";

const replacements = new Map([
  ["gpt-4o", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["gpt-4o-2024-08-06", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["gpt-4o-2024-11-20", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["gpt-4o-mini", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["gpt-4o-mini-2024-07-18", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["o3-mini", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["o3-mini-2025-01-31", { provider: "openai", model: OPENAI_TEXT_MODEL }],
  ["dall-e-3", { provider: "openai", model: OPENAI_IMAGE_MODEL }],
  ["gemini-2.0-flash", { provider: "gemini", model: GEMINI_TEXT_REPLACEMENT }],
  ["gemini-2.0-flash-001", { provider: "gemini", model: GEMINI_TEXT_REPLACEMENT }],
]);

/** Ne redirige jamais un ancien identifiant vers un autre fournisseur. */
export function resolveSavedModel(provider: string, model: string | null): string | null {
  if (model === null) return null;
  const replacement = replacements.get(model);
  if (!replacement) return model;
  return replacement.provider === provider ? replacement.model : null;
}
