import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  CookidooHttpError,
  createRecipe,
  isAllowedImageUrl,
  deleteRecipe,
  fillRecipe,
  findUnguidedSteps,
  getRecipe,
  type ClientCtx,
  type RetryPolicy,
} from "./client.ts";
import type { CookidooRecipePayload } from "./types.ts";

// Backoff quasi nul : les délais réels sont neutralisés par sleepImpl.
const FAST_RETRY: RetryPolicy = { maxAttempts: 3, base429Ms: 1, base5xxMs: 1, maxDelayMs: 5 };

/** Contexte de test : fetch scripté, sleep no-op, compteur d'appels. */
function testCtx(respond: (call: number) => Response): ClientCtx & { calls: () => number } {
  let calls = 0;
  const ctx: ClientCtx = {
    cookieHeader: "c",
    lang: "fr-FR",
    sleepImpl: () => Promise.resolve(),
    retry: FAST_RETRY,
    fetchImpl: ((() => {
      calls++;
      return Promise.resolve(respond(calls));
    }) as unknown) as typeof fetch,
  };
  return Object.assign(ctx, { calls: () => calls });
}

const okJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

Deno.test("createRecipe: 429 puis succès → rejoué", async () => {
  const ctx = testCtx((call) =>
    call === 1 ? new Response("rate", { status: 429 }) : okJson({ id: "r1" })
  );
  assertEquals(await createRecipe(ctx, "Test"), "r1");
  assertEquals(ctx.calls(), 2);
});

Deno.test("createRecipe: 429 avec Retry-After → rejoué", async () => {
  const ctx = testCtx((call) =>
    call === 1
      ? new Response("rate", { status: 429, headers: { "retry-after": "1" } })
      : okJson({ id: "r2" })
  );
  assertEquals(await createRecipe(ctx, "Test"), "r2");
  assertEquals(ctx.calls(), 2);
});

Deno.test("createRecipe: 5xx NON rejoué (réponse ambiguë → risque de doublon)", async () => {
  const ctx = testCtx(() => new Response("boom", { status: 500 }));
  await assertRejects(() => createRecipe(ctx, "Test"));
  assertEquals(ctx.calls(), 1);
});

Deno.test("createRecipe: 4xx non rejoué (auth/permission)", async () => {
  const ctx = testCtx(() => new Response("forbidden", { status: 403 }));
  await assertRejects(() => createRecipe(ctx, "Test"));
  assertEquals(ctx.calls(), 1);
});

Deno.test("CookidooHttpError expose le statut (404 distinguable d'un échec transitoire)", async () => {
  const ctx = testCtx(() => new Response("not found", { status: 404 }));
  const err = await assertRejects(() => getRecipe(ctx, "r1"));
  assertEquals(err instanceof CookidooHttpError, true);
  assertEquals((err as CookidooHttpError).status, 404);
  assertEquals(ctx.calls(), 1); // 404 non rejoué
});

Deno.test("deleteRecipe: 5xx rejoué (idempotent) puis succès", async () => {
  const ctx = testCtx((call) =>
    call === 1 ? new Response("err", { status: 503 }) : okJson({})
  );
  await deleteRecipe(ctx, "r1");
  assertEquals(ctx.calls(), 2);
});

Deno.test("deleteRecipe: abandon après maxAttempts", async () => {
  const ctx = testCtx(() => new Response("err", { status: 503 }));
  await assertRejects(() => deleteRecipe(ctx, "r1"));
  assertEquals(ctx.calls(), FAST_RETRY.maxAttempts);
});

const metadataPayload = {
  name: "T",
  image: null,
  isImageOwnedByUser: false,
  tools: ["TM7"],
  yield: { value: 4, unitText: "portion" },
  prepTime: 0,
  cookTime: 0,
  totalTime: 0,
  ingredients: [{ type: "INGREDIENT", text: "200 g de farine" }],
  instructions: [{ type: "STEP", text: "Mélanger.", annotations: [] }],
  hints: "",
  workStatus: "PRIVATE",
  recipeMetadata: { requiresAnnotationsCheck: false },
} as CookidooRecipePayload;

Deno.test("fillRecipe: 3 PATCH, le 1er rejoué sur 5xx", async () => {
  const ctx = testCtx((call) => (call === 1 ? new Response("err", { status: 502 }) : okJson({})));
  await fillRecipe(ctx, "r1", metadataPayload);
  // 1 échec + 1 rejeu réussi, puis 2 PATCH restants = 4 appels
  assertEquals(ctx.calls(), 4);
});

// ── Garde-fou anti-SSRF de l'upload d'image ─────────────────────────────────

Deno.test("isAllowedImageUrl: n'accepte que le stockage Supabase en https", () => {
  const host = "abc.supabase.co";
  assertEquals(isAllowedImageUrl("https://abc.supabase.co/storage/v1/img.png", host), true);
  // Origines interdites : autre hôte, http, réseau interne, métadonnées cloud
  assertEquals(isAllowedImageUrl("https://evil.example/img.png", host), false);
  assertEquals(isAllowedImageUrl("http://abc.supabase.co/img.png", host), false);
  assertEquals(isAllowedImageUrl("http://169.254.169.254/latest/meta-data/", host), false);
  assertEquals(isAllowedImageUrl("http://localhost:8000/x", host), false);
  assertEquals(isAllowedImageUrl("pas-une-url", host), false);
});

// ── Vue « appareil » : oracle de validation du guided cooking ────────────────
// Cf. docs/COOKIDOO-CONTRAT.md §8. L'API accepte des annotations qu'elle
// dégrade ensuite silencieusement : une étape non guidée ressort en
// `CustomerText` au lieu de `CustomerAnnotations`. Seule cette vue le révèle.

const deviceView = (types: string[]) =>
  okJson({
    Id: "r1",
    PromptDetails: {
      Prompts: types.map((Type, i) => ({
        Type,
        PreparationStepIndex: i,
        ActionText: `étape ${i}`,
        Annotations: [{ IntentId: "cooking-mode/manual" }],
      })),
    },
  });

Deno.test("getRecipe: demande la vue complète (annotations visibles)", async () => {
  let accept = "";
  const ctx: ClientCtx = {
    cookieHeader: "c",
    lang: "fr-FR",
    sleepImpl: () => Promise.resolve(),
    fetchImpl: ((_url: string, init: RequestInit) => {
      accept = (init.headers as Record<string, string>).Accept;
      return Promise.resolve(okJson({}));
    }) as unknown as typeof fetch,
  };
  await getRecipe(ctx, "r1");
  assertEquals(accept, "application/vnd.vorwerk.customer-recipe.full+json");
});

Deno.test("findUnguidedSteps: toutes les étapes guidées → aucune alerte", async () => {
  const ctx = testCtx(() => deviceView(["CustomerAnnotations", "CustomerAnnotations", "FinishingStep"]));
  assertEquals(await findUnguidedSteps(ctx, "r1", [0, 1]), []);
});

Deno.test("findUnguidedSteps: étape dégradée en texte → signalée", async () => {
  const ctx = testCtx(() => deviceView(["CustomerAnnotations", "CustomerText"]));
  assertEquals(await findUnguidedSteps(ctx, "r1", [0, 1]), [1]);
});

Deno.test("findUnguidedSteps: étape absente de la vue appareil → signalée", async () => {
  const ctx = testCtx(() => deviceView(["CustomerAnnotations"]));
  assertEquals(await findUnguidedSteps(ctx, "r1", [0, 1]), [1]);
});

Deno.test("findUnguidedSteps: seules les étapes attendues sont contrôlées", async () => {
  const ctx = testCtx(() => deviceView(["CustomerText", "CustomerAnnotations"]));
  assertEquals(await findUnguidedSteps(ctx, "r1", [1]), []);
});

Deno.test("findUnguidedSteps : liens ingrédients seuls ne prouvent pas une commande machine", async () => {
  const ctx = testCtx(() => okJson({ PromptDetails: { Prompts: [{ Type: "CustomerAnnotations", PreparationStepIndex: 0, Annotations: [{ IntentId: "weighing" }] }] } }));
  assertEquals(await findUnguidedSteps(ctx, "r1", [0]), [0]);
});

Deno.test("échec de remplissage : diagnostic HTTP limité à la phase et au statut", async () => {
  for (const [index, stage] of ["ingredients", "instructions", "metadata"].entries()) {
    const ctx = testCtx(call => call === index + 1
      ? new Response("contenu privé", { status: 422 })
      : okJson({}));
    const error = await assertRejects(
      () => fillRecipe(ctx, "secret", {} as CookidooRecipePayload),
      CookidooHttpError,
    );
    assertEquals(error.diagnostic, stage + ":422");
    assertEquals(ctx.calls(), index + 1);
  }
});

Deno.test("métadonnées 400 : isole le champ refusé sur la même recette", async () => {
  const keys: string[] = [];
  const ctx = testCtx(() => okJson({}));
  ctx.fetchImpl = async (url, init) => {
    assertEquals(init?.method, "PATCH");
    assertEquals(String(url).endsWith("/r1"), true);
    const fields = JSON.parse(String(init?.body));
    keys.push(Object.keys(fields).join(","));
    return "recipeMetadata" in fields ? new Response("", { status: 400 }) : okJson({});
  };
  const warnings = await fillRecipe(ctx, "r1", metadataPayload);
  assertEquals(warnings, ["review_not_updated"]);
  assertEquals(keys.slice(0, 2), ["ingredients", "instructions"]);
  assertEquals(keys.slice(3), ["workStatus", "tools", "yield", "prepTime,cookTime,totalTime", "hints", "recipeMetadata"]);
});

Deno.test("métadonnées : aucune reprise sur les ingrédients ou un refus de confidentialité", async () => {
  for (const failedCall of [1, 2, 4]) {
    const ctx = testCtx(call => call === 3 || call === failedCall
      ? new Response("", { status: 400 }) : okJson({}));
    await assertRejects(() => fillRecipe(ctx, "r1", metadataPayload), CookidooHttpError);
    assertEquals(ctx.calls(), failedCall);
  }
});
