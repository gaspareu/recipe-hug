import { assertEquals, assertRejects } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { mapRecipeToCookidoo } from "./mapper.ts";
import { matchesInterruptedJob, assertUnchanged, isNewEmptyDestination, checkpoint, resumeMetadata, resumeStage } from "./recovery.ts";
import { fillRecipe } from "./client.ts";

const payload = mapRecipeToCookidoo({
  title: "Sauce", ingredients: [{ name: "tomate", quantity: 120, unit: "g" }],
  steps: [{ order: 1, text: "Mixer 30 s/vitesse 2.", tm7: { mode: "mix", seconds: 30, speed: "2" } }],
});
const empty = { ...payload, ingredients: [], instructions: [] };

Deno.test("reprise : une réponse perdue ne rejoue pas le bloc déjà présent", async () => {
  const saved = await checkpoint("ingredients", empty);
  assertEquals(await resumeStage(saved, empty, payload), "ingredients");
  const partial = { ...empty, ingredients: payload.ingredients };
  assertEquals(await resumeStage(saved, partial, payload), "instructions");
  const second = await checkpoint("instructions", partial);
  assertEquals(await resumeStage(second, payload, payload), "metadata");
  await assertRejects(() => resumeStage(second, { ...partial, name: "Modifiée" }, payload), Error, "remote_changed");
  await assertRejects(() => resumeStage(second, {}, payload), Error, "result_unknown");
});

Deno.test("reprise : ne crée rien et ne renvoie pas les ingrédients validés", async () => {
  const calls: string[] = [];
  const warnings = await fillRecipe({
    cookieHeader: "", lang: "fr", sleepImpl: async () => {},
    fetchImpl: async (url, init) => {
      assertEquals(String(url).endsWith("/same-id"), true);
      assertEquals(init?.method, "PATCH");
      calls.push(Object.keys(JSON.parse(String(init?.body)))[0]);
      return new Response("{}");
    },
  }, "same-id", payload, "instructions");
  assertEquals(calls, ["instructions", "tools"]);
  assertEquals(warnings, []);
});

Deno.test("métadonnées séparées : reprend les durées, sans réécrire les portions", async () => {
  const before = { ...payload, totalTime: 0, yield: { value: 1, unitText: "portion" } };
  const saved = await checkpoint("metadata", before);
  const remote = { ...before, yield: payload.yield };
  assertEquals(await resumeMetadata(saved, "metadata_yield", remote, payload), "times");
  assertEquals(await resumeMetadata(saved, "metadata_times", payload, payload), "verified");
  await assertRejects(() => resumeMetadata(saved, "metadata_times", { ...remote, totalTime: 1234 }, payload), Error, "remote_changed");
});

Deno.test("reprise : une modification entre le contrôle et le PATCH bloque l’écriture", async () => {
  await assertUnchanged("instructions", empty, { ...empty, ingredients: payload.ingredients });
  await assertRejects(() => assertUnchanged("instructions", empty, payload), Error, "remote_changed");
  await assertRejects(() => assertUnchanged("metadata_times", payload, { ...payload, totalTime: 50 }), Error, "remote_changed");
  assertEquals(isNewEmptyDestination(empty, payload.name), true);
  assertEquals(isNewEmptyDestination(payload, payload.name), false);
});

Deno.test("reprise et confirmation d’absence exigent l’envoi interrompu désigné", () => {
  const job = { id: "courant", status: "unknown" };
  for (const id of [undefined, null, "", false, 0, "ancien"]) {
    assertEquals(matchesInterruptedJob(job, id), false);
  }
  assertEquals(matchesInterruptedJob(null, "courant"), false);
  assertEquals(matchesInterruptedJob({ ...job, status: "pending" }, "courant"), false);
  assertEquals(matchesInterruptedJob(job, "courant"), true);
});
