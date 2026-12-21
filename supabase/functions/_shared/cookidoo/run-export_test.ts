import {
  assertEquals,
  assertRejects,
} from "https://deno.land/std@0.168.0/testing/asserts.ts";
import {
  type CookidooOps,
  PartialCreateError,
  runExport,
} from "./run-export.ts";
import { type ClientCtx, CookidooHttpError } from "./client.ts";
import type { CookidooRecipePayload } from "./types.ts";

const ctx: ClientCtx = { cookieHeader: "cookie", lang: "fr" };

function payload(guided = true): CookidooRecipePayload {
  return {
    name: "Tarte",
    image: null,
    isImageOwnedByUser: false,
    tools: ["TM7"],
    yield: { value: 4, unitText: "portions" },
    prepTime: 0,
    cookTime: 0,
    totalTime: 0,
    ingredients: [],
    instructions: [
      {
        type: "STEP",
        text: "Mixer",
        annotations: guided
          ? [{ type: "TTS", data: {}, position: { offset: 0, length: 5 } }]
          : [],
      },
    ],
    hints: "",
    workStatus: "PRIVATE",
    recipeMetadata: { requiresAnnotationsCheck: false },
  };
}

/** Doublure : chaque opération réussit, et enregistre son appel. */
function fakeOps(
  overrides: Partial<CookidooOps> = {},
): CookidooOps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    getRecipe: (_c, id) => {
      calls.push(`get:${id}`);
      return Promise.resolve(payload());
    },
    createRecipe: (_c, name) => {
      calls.push(`create:${name}`);
      return Promise.resolve("new-id");
    },
    fillRecipe: (_c, id) => {
      calls.push(`fill:${id}`);
      return Promise.resolve();
    },
    renameRecipe: (_c, id) => {
      calls.push(`rename:${id}`);
      return Promise.resolve();
    },
    deleteRecipe: (_c, id) => {
      calls.push(`delete:${id}`);
      return Promise.resolve();
    },
    uploadRecipeImage: (_c, id) => {
      calls.push(`image:${id}`);
      return Promise.resolve();
    },
    findUnguidedSteps: () => {
      calls.push("check");
      return Promise.resolve([]);
    },
    recipeWebUrl: (_c, id) => `https://cookidoo.fr/created-recipes/fr/r/${id}`,
    ...overrides,
  };
}

const noSleep = () => Promise.resolve();

Deno.test("création : crée puis remplit, et renvoie l'URL", async () => {
  const ops = fakeOps();

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.cookidoo_recipe_id, "new-id");
  assertEquals(out.updated, false);
  assertEquals(out.url, "https://cookidoo.fr/created-recipes/fr/r/new-id");
  assertEquals(ops.calls.includes("create:Tarte"), true);
  assertEquals(ops.calls.includes("fill:new-id"), true);
});

Deno.test("ré-export : réutilise l'identifiant existant sans créer de doublon", async () => {
  const ops = fakeOps();

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: "old-id",
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.cookidoo_recipe_id, "old-id");
  assertEquals(out.updated, true);
  assertEquals(ops.calls.includes("get:old-id"), true);
  assertEquals(ops.calls.some((c) => c.startsWith("create:")), false);
});

Deno.test("ré-export d'une recette supprimée côté Cookidoo (404) : recrée", async () => {
  // La recette mémorisée n'existe plus : la recréer est le bon comportement.
  const ops = fakeOps({
    getRecipe: () => Promise.reject(new CookidooHttpError(404, "Not Found")),
  });

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: "ghost-id",
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.cookidoo_recipe_id, "new-id");
  assertEquals(out.updated, false);
  assertEquals(ops.calls.includes("create:Tarte"), true);
});

Deno.test("ré-export : une erreur non-404 remonte, sans recréer de doublon", async () => {
  // Sur un doute (429, 5xx, réseau), recréer fabriquerait le doublon que
  // l'anti-doublon sert justement à éviter.
  const ops = fakeOps({
    getRecipe: () =>
      Promise.reject(new CookidooHttpError(429, "Too Many Requests")),
  });

  await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: "old-id",
          supabaseHost: "db.example.com",
        },
        ops,
        noSleep,
      ),
    CookidooHttpError,
  );

  assertEquals(ops.calls.some((c) => c.startsWith("create:")), false);
});

Deno.test("échec du remplissage après création : supprime la recette et relaie l'erreur", async () => {
  const ops = fakeOps({
    fillRecipe: () => Promise.reject(new Error("HTTP 500")),
  });

  await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: null,
          onRollback: async (id) => { ops.calls.push("unlink:" + id); },
          supabaseHost: "db.example.com",
        },
        ops,
        noSleep,
      ),
    Error,
    "HTTP 500",
  );

  assertEquals(ops.calls.slice(-2), ["delete:new-id", "unlink:new-id"]);
});

Deno.test("remplissage ET suppression en échec : PartialCreateError portant l'identifiant", async () => {
  // Cas à ne surtout pas confondre avec un échec ordinaire : une recette vide
  // subsiste sur le compte Cookidoo et exige un nettoyage manuel.
  const ops = fakeOps({
    fillRecipe: () => Promise.reject(new Error("HTTP 500")),
    deleteRecipe: () => Promise.reject(new Error("HTTP 403")),
  });

  const err = await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: null,
          onRollback: async (id) => { ops.calls.push("unlink:" + id); },
          supabaseHost: "db.example.com",
        },
        ops,
        noSleep,
      ),
    PartialCreateError,
  );

  assertEquals(ops.calls.includes("unlink:new-id"), false);
  assertEquals(err.cookidooRecipeId, "new-id");
});

Deno.test("image absente : avertissement no_image, export réussi", async () => {
  const ops = fakeOps();

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.warnings, ["no_image"]);
});

Deno.test("échec de l'upload d'image : avertissement, export réussi quand même", async () => {
  const ops = fakeOps({
    uploadRecipeImage: () => Promise.reject(new Error("cloudinary down")),
  });

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      imageUrl: "https://x/image.jpg",
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.warnings, ["image_not_transferred"]);
  assertEquals(out.cookidoo_recipe_id, "new-id");
});

Deno.test("étapes dégradées par Cookidoo : avertissement et index conservés", async () => {
  const ops = fakeOps({ findUnguidedSteps: () => Promise.resolve([0]) });

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.unguided_steps, [0]);
  assertEquals(out.warnings.includes("steps_not_guided"), true);
});

Deno.test("échec du contrôle guided cooking : n'invalide pas l'export", async () => {
  const ops = fakeOps({
    findUnguidedSteps: () => Promise.reject(new Error("HTTP 429")),
  });

  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(out.cookidoo_recipe_id, "new-id");
  assertEquals(out.unguided_steps, []);
});

Deno.test("aucune étape guidée attendue : pas de contrôle appareil", async () => {
  const ops = fakeOps();

  await runExport(
    {
      ctx,
      payload: payload(false),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );

  assertEquals(ops.calls.includes("check"), false);
});

Deno.test("relecture impossible : avertissement explicite, sans recréer de recette", async () => {
  const ops = fakeOps({
    getRecipe: () => Promise.reject(new Error("HTTP 429")),
  });
  const out = await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
    },
    ops,
    noSleep,
  );
  assertEquals(out.warnings.includes("content_not_verified"), true);
  assertEquals(ops.calls.filter((c) => c.startsWith("create:")).length, 1);
});

Deno.test("destination sauvegardée avant le premier remplissage", async () => {
  const ops = fakeOps();
  await runExport(
    {
      ctx,
      payload: payload(),
      existingId: null,
      supabaseHost: "db.example.com",
      onDestination: (id) => {
        ops.calls.push(`saved:${id}`);
        return Promise.resolve();
      },
    },
    ops,
    ms => { ops.calls.push(`sleep:${ms}`); return Promise.resolve(); },
  );
  assertEquals(ops.calls.indexOf("saved:new-id") < ops.calls.indexOf("sleep:5000"), true);
  assertEquals(
    ops.calls.indexOf("saved:new-id") < ops.calls.indexOf("fill:new-id"),
    true,
  );
});
Deno.test("modification distante détectée : aucune écriture avant confirmation", async () => {
  const ops = fakeOps();
  await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: "old-id",
          supabaseHost: "db.example.com",
          beforeUpdate: () => Promise.reject(new Error("remote_changed")),
        },
        ops,
        noSleep,
      ),
    Error,
    "remote_changed",
  );
  assertEquals(ops.calls, ["get:old-id"]);
  assertEquals(
    ops.calls.some((c) =>
      c.startsWith("fill:") || c.startsWith("rename:") ||
      c.startsWith("create:")
    ),
    false,
  );
});
Deno.test("suppression distante : création interdite sans confirmation explicite", async () => {
  const ops = fakeOps({
    getRecipe: () => Promise.reject(new CookidooHttpError(404, "gone")),
  });
  await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: "old-id",
          supabaseHost: "db.example.com",
          allowRecreate: false,
        },
        ops,
        noSleep,
      ),
    Error,
    "destination_missing",
  );
  assertEquals(ops.calls.some((c) => c.startsWith("create:")), false);
});
Deno.test("création avec réponse incertaine : jamais annoncée comme absence d'envoi", async () => {
  const ops = fakeOps({
    createRecipe: () => Promise.reject(new CookidooHttpError(500, "ambiguous")),
  });
  await assertRejects(
    () =>
      runExport(
        {
          ctx,
          payload: payload(),
          existingId: null,
          supabaseHost: "db.example.com",
        },
        ops,
        noSleep,
      ),
    Error,
    "creation_unknown",
  );
  assertEquals(ops.calls.some((c) => c.startsWith("fill:")), false);
});

Deno.test("410 après suppression : une seule recréation après confirmation", async () => {
  const ops = fakeOps({
    getRecipe: (_ctx, id) => id === "old-id"
      ? Promise.reject(new CookidooHttpError(410, "Gone"))
      : Promise.resolve(payload()),
  });
  const input = {
    ctx, payload: payload(), existingId: "old-id", supabaseHost: "db.example.com",
  };
  await assertRejects(
    () => runExport({ ...input, allowRecreate: false }, ops, noSleep),
    Error, "destination_missing",
  );
  assertEquals(ops.calls, []);
  const out = await runExport({ ...input, allowRecreate: true }, ops, noSleep);
  assertEquals(out.cookidoo_recipe_id, "new-id");
  assertEquals(ops.calls.filter((call) => call.startsWith("create:")), ["create:Tarte"]);
});
