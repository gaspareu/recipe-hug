export const metadataKeys = ["privacy", "tools", "yield", "times", "hints", "review"] as const;
export type MetadataKey = typeof metadataKeys[number];

export function metadataGroups(data: {
  workStatus?: unknown; tools?: unknown; yield?: unknown; prepTime?: unknown;
  cookTime?: unknown; totalTime?: unknown; hints?: unknown; recipeMetadata?: unknown;
}) {
  return {
    privacy: { workStatus: data.workStatus },
    tools: { tools: data.tools },
    yield: { yield: data.yield },
    times: { prepTime: data.prepTime, cookTime: data.cookTime, totalTime: data.totalTime },
    hints: { hints: data.hints },
    review: { recipeMetadata: data.recipeMetadata },
  };
}
