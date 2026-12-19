import { isSteamAction } from "./settings.ts";
/**
 * Transformation recette recipe-hug → payload Cookidoo (/created-recipes).
 *
 * Annotations « guided cooking » d'une étape, par ordre de priorité :
 *  1. Champs structurés `step.tm7` (générés par l'IA experte TM7) — source
 *     fiable : temps, vitesse, température, Varoma, sens inverse, accessoire.
 *  2. Fallback « best-effort » : parsing regex du texte français, pour les
 *     recettes existantes sans `tm7` (compatibilité ascendante).
 * S'ajoutent les annotations INGREDIENT (liaison texte ↔ liste d'ingrédients),
 * ce qui rend une étape réellement « guidée » sur l'écran du TM7.
 *
 * Pur (sans réseau) → testable en isolation.
 */
import type {
  Annotation,
  CookidooIngredient,
  CookidooRecipePayload,
  CookidooStep,
  Ingredient,
  Recipe,
  Step,
  ThermomixTool,
} from "./types.ts";
import {
  clampTemperature,
  normalizeSpeed,
  TM7_MAX_SECONDS,
  TM7_STEAM_SPEED_MAX,
  VAROMA,
} from "../thermomix/reference.ts";
import type { Tm7StepParams } from "../thermomix/reference.ts";
import { formatExportSettings } from "./settings.ts";
import { normalizeCookidooUnit } from "./units.ts";

export interface MapOptions {
  tools?: ThermomixTool[]; // défaut ["TM7"]
  defaultServings?: number; // défaut 4
  hints?: string;
}

// ── Formatage des ingrédients ────────────────────────────────────────────────

// Unités de mesure introduisant « de » (« 200 g de farine »). « pièce » ou unité
// absente donnent une forme sans « de » (« 2 œufs »).
const MEASURE_UNITS = new Set([
  "g", "kg", "mg", "ml", "cl", "dl", "l",
  "c. à soupe", "c. à café", "cuillère à soupe", "cuillère à café", "càs", "càc",
  "pincée", "pincées", "goutte", "gouttes", "verre", "verres", "sachet", "sachets",
]);

function isMeasureUnit(unit: string): boolean {
  return MEASURE_UNITS.has(unit.trim().toLowerCase());
}

function startsWithVowelOrMuteH(word: string): boolean {
  return /^[aeiouyàâäéèêëïîôöûüh]/i.test(word.trim());
}

/** « 200 g de farine », « 1 L d'eau », « 2 œufs », « sel, à volonté ». */
export function formatIngredient(ing: Ingredient): string {
  const qty =
    ing.quantity === null || ing.quantity === undefined || Number.isNaN(ing.quantity)
      ? ""
      : String(ing.quantity);
  const unit = normalizeCookidooUnit(ing.unit ?? "");
  const name = ing.name.trim().replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase());
  const prep = ing.preparation?.trim();

  let core: string;
  if (unit && isMeasureUnit(unit)) {
    const liaison = startsWithVowelOrMuteH(name) ? "d'" : "de ";
    core = `${qty} ${unit} ${liaison}${name}`.trim();
  } else {
    // « pièce » ou sans unité : quantité + nom (ex. « 2 œufs »)
    core = [qty, /^pièces?$/.test(unit) ? "" : unit, name].filter((p) => p.length > 0).join(" ");
  }
  return prep ? `${core}, ${prep}` : core;
}

// ── Extracteurs regex (fallback texte libre) ─────────────────────────────────
interface Found {
  start: number;
  end: number;
}

function num(raw: string): number {
  return parseFloat(raw.replace(",", "."));
}

/** Renvoie {seconds, span} pour la 1re durée trouvée (« 30 sec », « 8 min », « 30 s »). */
function extractTime(text: string): { seconds: number; span: Found } | null {
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(min(?:ute)?s?|sec(?:onde)?s?|s)\b/i);
  if (!m || m.index === undefined) return null;
  const value = num(m[1]);
  const unit = m[2].toLowerCase();
  const seconds = unit.startsWith("min") ? Math.round(value * 60) : Math.round(value);
  return { seconds, span: { start: m.index, end: m.index + m[0].length } };
}

/** « vitesse 5 », « vit. 2 », « vitesse mijotage » → "5" / "2" / "mijotage". */
function extractSpeed(text: string): { speed: string; span: Found } | null {
  const m = text.match(/(?:vitesse|vit\.?)\s*([\wéè.,/-]+)/i);
  if (!m || m.index === undefined) return null;
  const raw = m[1];
  const speed = raw.replace(/[.,;]+$/, "").trim();
  // La classe de caractères capture la ponctuation finale (« vitesse 1. ») : on
  // la retire aussi de l'empan, pour que l'annotation couvre le seul réglage.
  const trailing = raw.length - speed.length;
  return { speed, span: { start: m.index, end: m.index + m[0].length - trailing } };
}

/** « 100°C », « 37° », « 90 °C » → "100" / "37" / "90". */
function extractTemperature(text: string): { value: string; span: Found } | null {
  const m = text.match(/(\d{2,3})\s*°\s*c?/i);
  if (!m || m.index === undefined) return null;
  return { value: m[1], span: { start: m.index, end: m.index + m[0].length } };
}

function extractVaroma(text: string): Found | null {
  const m = text.match(/varoma/i);
  if (!m || m.index === undefined) return null;
  return { start: m.index, end: m.index + m[0].length };
}

type Span = { offset: number; length: number };

interface TextParams {
  reverse: boolean;
  time: { seconds: number; span: Found } | null;
  speed: { speed: string; span: Found } | null;
  temp: { value: string; span: Found } | null;
  varoma: Found | null;
  /** Empan couvrant tous les réglages trouvés, ou `null` si le texte n'en a aucun. */
  position: Span | null;
}

function spanOf(spans: Found[]): Span | null {
  if (spans.length === 0) return null;
  const start = Math.min(...spans.map((s) => s.start));
  const end = Math.max(...spans.map((s) => s.end));
  return { offset: start, length: end - start };
}

function maskManualInstructions(text: string): string {
  // Le repli texte est conservateur : une consigne de four reste manuelle,
  // même à une température compatible TM7. Une durée seule (repos, pousse…)
  // ne suffit pas non plus à identifier une opération machine. Masquer les
  // phrases plutôt que les retirer conserve les offsets du texte original.
  // Le point de « vit. 2 » et les décimales ne coupent pas les réglages.
  return text.replace(/.*?(?:\.(?=\s+\p{L})|[;!?\n]|$)/gu, (phrase) => {
    const temp = extractTemperature(phrase);
    const compatibleTemp = temp && clampTemperature(Number(temp.value)) === Number(temp.value);
    const isMachine = extractSpeed(phrase) || compatibleTemp ||
      extractVaroma(phrase) || /\b(?:thermomix|tm7)\b/i.test(phrase);
    return /\bfour\b/i.test(phrase) || !isMachine ? " ".repeat(phrase.length) : phrase;
  });
}

/** Empan des réglages du texte, distinct des segments annotés INGREDIENT. */
function extractTextParams(text: string): TextParams {
  const time = extractTime(text);
  const speed = extractSpeed(text);
  const temp = extractTemperature(text);
  const varoma = extractVaroma(text);
  const inverse = /sens\s+inverse/i.exec(text);
  const reverseSpan = inverse ? { start: inverse.index, end: inverse.index + inverse[0].length } : null;
  const spans = [time?.span, speed?.span, temp?.span, varoma, reverseSpan].filter((s): s is Found => !!s);
  return { time, speed, temp, varoma, reverse: !!inverse, position: spanOf(spans) };
}

/** Annotation TTS dérivée des réglages lus dans le texte. */
function annotationsFromText(p: TextParams): Annotation[] {
  if (!p.position) return [];
  const data: Record<string, unknown> = {};
  if (p.time && p.time.seconds > 0 && p.time.seconds <= TM7_MAX_SECONDS) data.time = p.time.seconds;
  const speed = normalizeSpeed(p.speed?.speed);
  if (speed && speed !== "Turbo") data.speed = toCookidooSpeed(speed);
  if (p.varoma && speed && Number(speed) > TM7_STEAM_SPEED_MAX) data.speed = String(TM7_STEAM_SPEED_MAX);
  if (p.reverse) data.direction = "CCW";
  if (p.varoma) data.temperature = { value: "varoma" };
  // Ne jamais convertir une température hors plage en un autre réglage TM7.
  else if (p.temp && clampTemperature(Number(p.temp.value)) === Number(p.temp.value)) {
    data.temperature = { value: p.temp.value, unit: "C" };
  }
  if (Object.keys(data).length === 0) return [];
  return [{ type: "TTS", data, position: p.position }];
}

/**
 * Construit l'annotation machine d'une étape à partir de son TEXTE (fallback
 * pour les recettes sans `tm7`). Regroupe temps/vitesse/température dans un seul
 * empan (TTS). « Varoma » → `temperature: { value: "varoma" }`.
 */
export function parseStepAnnotations(text: string): Annotation[] {
  return annotationsFromText(extractTextParams(maskManualInstructions(text)));
}

// ── Vocabulaire Cookidoo (confirmé par inspection réseau) ────────────────────

/** La vitesse « mijotage » du TM7 s'écrit « soft » dans le payload Cookidoo. */
function toCookidooSpeed(speed: string): string {
  return speed === "mijotage" ? "soft" : speed;
}

/**
 * Modes TM7 portant une annotation `MODE` nommée côté Cookidoo. Les autres
 * réglages passent par une annotation `TTS` (temps/température/vitesse).
 */
const COOKIDOO_MODE_NAMES: Partial<Record<Tm7StepParams["mode"], string>> = {
  knead: "dough",
  high_temp: "browning",
};

// ── Annotation TTS depuis les paramètres structurés TM7 ──────────────────────

/**
 * Construit l'annotation TTS d'une étape à partir de ses paramètres machine.
 * Les valeurs sont normalisées via le référentiel TM7 ; un paramètre invalide
 * est simplement omis (dégradation propre) plutôt que d'émettre du bruit.
 */
function ttsFromTm7(text: string, tm7: Tm7StepParams, span: Span | null): Annotation | null {
  const data: Record<string, unknown> = {};

  // Durée bornée au maximum plausible d'une opération (garde-fou du référentiel).
  if (
    tm7.seconds !== undefined && Number.isFinite(tm7.seconds) &&
    tm7.seconds > 0 && tm7.seconds <= TM7_MAX_SECONDS
  ) {
    data.time = Math.round(tm7.seconds);
  }

  // Varoma : mode vapeur, température « Varoma » explicite, ou accessoire Varoma.
  const usesVaroma = isSteamAction(tm7);

  const speed = normalizeSpeed(tm7.speed);
  if (speed) {
    // Contrainte matérielle du TM7 : en cuisson vapeur, la vitesse est plafonnée.
    const value = parseFloat(speed);
    const capped = usesVaroma && Number.isFinite(value) && value > TM7_STEAM_SPEED_MAX
      ? String(TM7_STEAM_SPEED_MAX)
      : speed;
    data.speed = toCookidooSpeed(capped);
  }

  if (usesVaroma) {
    data.temperature = { value: "varoma" };
  } else {
    const temp = clampTemperature(tm7.temperature);
    if (typeof temp === "number") data.temperature = { value: String(temp), unit: "C" };
  }

  // Sens inverse : Cookidoo l'exprime par le sens de rotation du couteau.
  // L'accessoire n'a pas d'équivalent dans le payload — il reste lisible dans
  // le texte de l'étape.
  if (tm7.reverse) data.direction = "CCW";

  if (Object.keys(data).length === 0) return null;
  // Positionné sur le segment de réglages du texte (« 8 min/100°C/vitesse 2 »,
  // format demandé à l'IA) pour ne pas chevaucher les annotations INGREDIENT ;
  // à défaut, l'étape entière.
  return { type: "TTS", data, position: span ?? { offset: 0, length: text.length } };
}

/**
 * Annotation `MODE` pour les modes nommés du TM7 (Pétrin, Rissoler) : Cookidoo
 * les distingue des réglages manuels temps/température/vitesse (`TTS`).
 */
function modeFromTm7(text: string, tm7: Tm7StepParams, span: Span | null): Annotation | null {
  const name = COOKIDOO_MODE_NAMES[tm7.mode];
  if (!name) return null;

  const data: Record<string, unknown> = {};
  if (
    tm7.seconds !== undefined && Number.isFinite(tm7.seconds) &&
    tm7.seconds > 0 && tm7.seconds <= TM7_MAX_SECONDS
  ) {
    data.time = Math.round(tm7.seconds);
  }
  const temp = tm7.mode === "high_temp" ? clampTemperature(tm7.temperature) : undefined;
  if (typeof temp === "number") data.temperature = { value: String(temp), unit: "C" };
  // Le rissolage porte une puissance, qui détermine l'intention machine côté TM7
  // (« Intense » → FullPower, « Gentle » → MediumPower). Défaut : « Intense »,
  // le réglage courant du rissolage.
  if (tm7.mode === "high_temp") data.power = tm7.power ?? "Intense";

  if (Object.keys(data).length === 0) return null;
  // Inclure le libellé du mode : une durée seule rend le lien trompeur dans l'éditeur.
  const labels = [...text.matchAll(tm7.mode === "knead" ? /pétrin/giu : /rissoler/giu)];
  const label = labels.at(-1);
  const position = label?.index !== undefined
    ? { offset: Math.min(label.index, span?.offset ?? label.index),
      length: Math.max(label.index + label[0].length, span ? span.offset + span.length : 0) - Math.min(label.index, span?.offset ?? label.index) }
    : span ?? { offset: 0, length: text.length };
  return { type: "MODE", name, data, position };
}

// ── Annotations INGREDIENT (liaison texte ↔ ingrédient) ──────────────────────

function isLetter(ch: string | undefined): boolean {
  return ch !== undefined && /\p{L}/u.test(ch);
}

/** Occurrences sur frontières de mot (évite « ail » dans « travail »). */
function findWordIndexes(haystack: string, needle: string): number[] {
  const indexes: number[] = [];
  let from = 0;
  while (from <= haystack.length) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    if (!isLetter(haystack[idx - 1]) && !isLetter(haystack[idx + needle.length])) indexes.push(idx);
    from = idx + Math.max(1, needle.length);
  }
  return indexes;
}

/**
 * Repère les noms d'ingrédients présents dans le texte de l'étape et crée les
 * annotations INGREDIENT (ce qui « lie » l'ingrédient à l'action sur l'écran TM7).
 */
function ingredientAnnotations(text: string, ingredients: Ingredient[], steps: Step[]): Annotation[] {
  const lower = text.toLowerCase().replace(/’/g, "'");
  const annotations: Annotation[] = [];
  const usedSpans: { start: number; end: number }[] = [];

  for (const ing of ingredients) {
    const name = ing.name.trim();
    if (name.length < 3) continue; // évite les faux positifs sur des mots trop courts
    const fullName = name.toLowerCase().replace(/’/g, "'");
    const baseName = fullName.replace(/\s+(?:chaude?s?|froide?s?|fondu[e]?s?|mou|molle)\b/g, "").trim();
    const core = baseName.split(" ")[0].replace(/s$/, "");
    const uniqueCore = core.length >= 3 && ingredients.filter((other) =>
      other.name.toLowerCase().replace(/s\b/g, "").startsWith(core)
    ).length === 1;
    const variants = [...new Set([fullName, baseName, ...(uniqueCore ? [core] : [])])].sort((a, b) => b.length - a.length);
    const matches = variants.flatMap((variant) => findWordIndexes(lower, variant).map((idx) => ({ idx, variant })));
    matches.sort((a, b) => a.idx - b.idx || b.variant.length - a.variant.length);
    for (const { idx, variant } of matches) {
      if (usedSpans.some((span) => idx < span.end && idx + variant.length > span.start)) continue;
      usedSpans.push({ start: idx, end: idx + variant.length });
      const before = text.slice(0, idx);
      const quantity = before.match(/(\d+(?:[.,]\d+)?(?:\/\d+)?|un|une|deux|trois|quatre)\s*(g|kg|mg|ml|cl|dl|l|c\.\s*à\s*(?:soupe|café)|cuillères?\s+à\s+(?:soupe|café)|pincées?|sachets?|[\p{L}]+)?\s*(?:d['’]|de\s+)?$/iu);
      const isRange = quantity && /(?:entre\s+\d+\s+et|\d+\s*[-–à])\s*$/i.test(before.slice(0, quantity.index));
      // La portion écrite à cette étape prime sur le total de la liste. Sans
      // portion explicite, ne pas répéter le total à chaque ajout d'un ingrédient.
      const start = quantity && !isRange ? quantity.index! : idx;
      const fragment = text.slice(start, idx + variant.length);
      const usageCount = steps.reduce((total, step) => total + Math.max(...variants.map((v) =>
        findWordIndexes(step.text.toLowerCase().replace(/’/g, "'"), v).length
      )), 0);
      annotations.push({
        type: "INGREDIENT",
        data: { description: quantity && !isRange ? fragment : usageCount <= 1 && !isRange ? formatIngredient(ing) : name },
        position: { offset: start, length: idx + variant.length - start },
      });
    }
  }
  return annotations;
}

/**
 * Annotations complètes d'une étape : annotation machine (MODE pour un mode
 * nommé, sinon TTS — structuré si `tm7`, à défaut repli regex) + INGREDIENT.
 */
function buildStepAnnotations(step: Step, ingredients: Ingredient[], steps: Step[]): Annotation[] {
  const text = step.text.trim();
  if (step.manual_only) return ingredientAnnotations(text, ingredients, steps);
  // Les champs structurés gardent leurs empans d'origine : masquer une durée
  // de pétrissage ferait couvrir toute la phrase à MODE, y compris l'ingrédient.
  const suffix = step.tm7 ? text.lastIndexOf("\nRéglages TM7 :") : -1;
  const params = extractTextParams(step.tm7 ? text.slice(Math.max(0, suffix)) : maskManualInstructions(text));
  if (suffix >= 0 && params.position) params.position.offset += suffix;
  // Le segment final généré est exact, même si le Varoma ou une durée
  // figurent déjà dans la phrase avant les ingrédients.
  if (step.tm7) {
    const settings = formatExportSettings({ ...step.tm7, accessory: undefined });
    if (settings && text.endsWith(settings + ".")) {
      params.position = { offset: text.length - settings.length - 1, length: settings.length };
    }
  }
  const machine = step.tm7
    ? modeFromTm7(text, step.tm7, params.position) ?? ttsFromTm7(text, step.tm7, params.position)
    : null;
  const machineList = machine ? [machine] : (step.tm7 ? [] : annotationsFromText(params));
  return [...machineList, ...ingredientAnnotations(text, ingredients, steps)];
}

/** Durées explicites des gestes manuels. Les alternatives ne se cumulent pas. */
function manualTimes(step: Step) {
  let elapsed = 0;
  let passive = 0;
  const waiting = /repos|réfrigér|congél|laisser? (?:lever|pousser|tiédir|refroidir)|enfourn|cuisson|four\b|cuire/iu;
  const clauses = step.text.split(/[.!?;]\s+|\n+|,?\s+puis\s+/iu);
  for (const clause of clauses) {
    const match = clause.match(/\b(\d+(?:[.,]\d+)?)(?:\s*(?:à|[-–])\s*\d+)?\s*(heures?|h|min(?:ute)?s?|sec(?:onde)?s?|s)(?=\b|\d)(?:\s*(\d{1,2})\s*(?:min(?:utes?)?)?\b)?/iu);
    if (!match) continue;
    const value = num(match[1]);
    const unit = match[2].toLowerCase();
    const seconds = Math.round(unit.startsWith("h")
      ? value * 3600 + Number(match[3] ?? 0) * 60
      : unit.startsWith("m") ? value * 60 : value);
    if (!Number.isSafeInteger(seconds) || seconds > 1440 * 60) continue;
    elapsed += seconds;
    if (waiting.test(clause)) {
      passive += seconds;
    }
  }
  const minutes = step.duration_minutes ?? 0;
  const stated = minutes > 0 && minutes <= 1440 ? Math.round(minutes * 60) : 0;
  const alternatives = /idéalement|ou (?:toute )?une nuit/iu.test(step.text);
  const total = alternatives && elapsed ? elapsed : Math.max(stated, elapsed);
  if (waiting.test(step.text) && passive === elapsed) passive = total;
  return { total, active: total - passive };
}

// ── Mapping principal ────────────────────────────────────────────────────────
export function mapRecipeToCookidoo(
  recipe: Recipe,
  opts: MapOptions = {},
): CookidooRecipePayload {
  const tools = opts.tools && opts.tools.length > 0 ? opts.tools : (["TM7"] as ThermomixTool[]);
  const servings = recipe.servings ?? opts.defaultServings ?? 4;

  const ingredients: CookidooIngredient[] = recipe.ingredients.map((i) => ({
    type: "INGREDIENT",
    text: formatIngredient(i),
  }));

  const ordered = [...recipe.steps].sort((a, b) => a.order - b.order);
  const instructions: CookidooStep[] = ordered.map((s) => {
    let step = { ...s, text: s.text.trim() };
    let annotations = buildStepAnnotations(step, recipe.ingredients, recipe.steps);
    const machine = annotations.find((a) => a.type !== "INGREDIENT");
    if (s.tm7 && machine && (machine.position.length === step.text.length || annotations.some((a) =>
      a.type === "INGREDIENT" && a.position.offset < machine.position.offset + machine.position.length &&
      a.position.offset + a.position.length > machine.position.offset))) {
      step = { ...step, text: `${step.text}\nRéglages TM7 : ${formatExportSettings(s.tm7)}.` };
      annotations = buildStepAnnotations(step, recipe.ingredients, recipe.steps);
    }
    return { type: "STEP", text: step.text, annotations };
  });

  // Une attente manuelle allonge le total sans devenir du temps de préparation.
  let cookTime = 0;
  let prepTime = 0;
  let totalTime = 0;
  for (const s of ordered) {
    if (s.tm7?.seconds && s.tm7.seconds > 0) {
      cookTime += Math.round(s.tm7.seconds);
    } else if (s.manual_only) {
      const { total, active } = manualTimes(s);
      prepTime += active;
      totalTime += total;
    } else if (s.duration_minutes && s.duration_minutes > 0) {
      prepTime += Math.round(s.duration_minutes * 60);
      totalTime += Math.round(s.duration_minutes * 60);
    }
  }
  totalTime += cookTime;

  // Les annotations sont dérivées automatiquement → demander une revue « guided
  // cooking » côté Cookidoo (filet de sécurité tant que toutes les formes ne
  // sont pas confirmées).
  const hasAnnotations = instructions.some((i) => i.annotations.length > 0);


  return {
    name: recipe.title.trim(),
    // L'image n'est pas transmise ici : Cookidoo ré-héberge le fichier sur son
    // CDN et attend un identifiant Cloudinary, posé ensuite par uploadRecipeImage.
    image: null,
    isImageOwnedByUser: false,
    tools,
    yield: { value: servings, unitText: "portion" },
    prepTime,
    cookTime,
    totalTime,
    ingredients,
    instructions,
    hints: opts.hints ?? "",
    workStatus: "PRIVATE",
    recipeMetadata: { requiresAnnotationsCheck: hasAnnotations },
  };
}
