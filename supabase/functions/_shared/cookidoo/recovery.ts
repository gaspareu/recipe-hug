import { metadataGroups, metadataKeys, type MetadataKey } from "./metadata.ts";
import { fingerprint } from "./adaptation.ts";
import { verifyReadback } from "./readback.ts";
import type { CookidooRecipePayload } from "./types.ts";

export type FillStage = "ingredients" | "instructions" | "metadata";
export interface Checkpoint {
  stage: FillStage;
  before: string;
  otherFields: string;
  groups?: string[];
}

function fields(remote: unknown) {
  const root = remote as Record<string, unknown>;
  const data = (root?.recipeContent ?? root) as Record<string, unknown>;
  if (!data || !Array.isArray(data.ingredients) || !Array.isArray(data.instructions)) {
    throw new Error("result_unknown");
  }
  return {
    name: root.name ?? root.recipeName ?? data.name,
    ingredients: data.ingredients, instructions: data.instructions,
    recipeMetadata: data.recipeMetadata, yield: data.yield, tools: data.tools, hints: data.hints, prepTime: data.prepTime,
    totalTime: data.totalTime, cookTime: data.cookTime, workStatus: root.workStatus ?? data.workStatus,
  };
}

// Aucune copie supplémentaire de la recette distante dans le journal.
export async function checkpoint(stage: FillStage, remote: unknown): Promise<Checkpoint> {
  const data = fields(remote);
  return {
    groups: stage === "metadata"
      ? await Promise.all(metadataKeys.map(key => fingerprint(metadataGroups(data)[key])))
      : undefined,
    stage, before: await fingerprint(data),
    otherFields: await fingerprint({ ...data, [stage]: undefined }),
  };
}

/** Ne reprendre que sur la destination intacte ou si le PATCH sans réponse est déjà visible. */
export async function resumeStage(
  saved: Checkpoint, remote: unknown, payload: CookidooRecipePayload,
): Promise<FillStage | "verified"> {
  const now = await checkpoint(saved.stage, remote);
  if (now.before === saved.before) return saved.stage;
  if (saved.stage === "metadata") {
    const data = fields(remote);
    if (!verifyReadback(payload, remote).length &&
      data.workStatus === "PRIVATE" && data.prepTime === payload.prepTime &&
      data.totalTime === payload.totalTime && data.cookTime === payload.cookTime &&
      data.hints === payload.hints && await fingerprint(data.tools) === await fingerprint(payload.tools) &&
      await fingerprint(data.yield) === await fingerprint(payload.yield)) return "verified";
  } else if (now.otherFields === saved.otherFields) {
    if (saved.stage === "ingredients" &&
      await fingerprint(fields(remote).ingredients) === await fingerprint(payload.ingredients)) return "instructions";
    if (saved.stage === "instructions" && !verifyReadback(payload, remote).length) return "metadata";
  }
  throw new Error("remote_changed");
}

/** Les groupes déjà traités restent intacts, y compris les refus facultatifs. */
export async function resumeMetadata(saved: Checkpoint, phase: string, remote: unknown,
  payload: CookidooRecipePayload): Promise<MetadataKey | "verified"> {
  const start = metadataKeys.findIndex(key => phase === "metadata_" + key);
  if (!saved.groups || start < 0 || verifyReadback(payload, remote).length) throw new Error("result_unknown");
  const actual = metadataGroups(fields(remote));
  const wanted = metadataGroups(payload);
  if (start > 0 && actual.privacy.workStatus !== "PRIVATE") throw new Error("result_unknown");
  let next: MetadataKey | "verified" = "verified";
  for (const [index, key] of metadataKeys.entries()) {
    if (index < start) continue;
    const value = await fingerprint(actual[key]);
    if (value === await fingerprint(wanted[key])) continue;
    if (value !== saved.groups[index]) throw new Error("remote_changed");
    if (next === "verified") next = key;
  }
  return next;
}

/** Ne jamais adopter silencieusement une modification entre la relecture et la reprise. */
export async function assertUnchanged(phase: string, validated: unknown, current: unknown) {
  function target(value: unknown) {
    const data = fields(value);
    const groups = metadataGroups(data);
    const key = metadataKeys.find(k => phase === "metadata_" + k);
    if (key) return groups[key];
    if (phase === "metadata") return groups;
    return phase === "instructions" ? data.instructions : data.ingredients;
  }
  if (await fingerprint(target(validated)) !== await fingerprint(target(current))) {
    throw new Error("remote_changed");
  }
}

export function isNewEmptyDestination(remote: unknown, title: string) {
  const data = fields(remote);
  return data.name === title && data.ingredients.length === 0 && data.instructions.length === 0;
}

/** Ne jamais appliquer une demande ancienne ou incomplète au dernier envoi par défaut. */
export function matchesInterruptedJob<T extends { id: string; status: string }>(
  job: T | null, requestedId: unknown,
): job is T & { status: "unknown" } {
  return job?.status === "unknown" && requestedId === job.id;
}
