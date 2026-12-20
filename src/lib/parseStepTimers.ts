/**
 * Découpe le texte d'une étape de recette en segments en isolant les durées
 * exprimées en heures, minutes ou secondes (« 1 h 30 », « 30 minutes », « 3 mn »).
 *
 * Le découpage sert à deux usages :
 * - surligner visuellement les durées dans le texte de l'étape ;
 * - proposer des minuteurs pré-réglés correspondant à chaque durée détectée.
 */

export interface StepSegment {
  text: string;
  isDuration: boolean;
}

export interface ParsedStep {
  segments: StepSegment[];
  /** Durées détectées, en minutes, dans l'ordre d'apparition. */
  durations: number[];
}

// Ne pas absorber la quantité qui suit « 1 h, 30 g ». Sans unité de
// minutes, on reconnaît le format compact ou espacé à deux chiffres.
const DURATION_REGEX = /\b(\d+(?:[.,]\d+)?)\s*(?:(heures?|h)(?:\s*([0-5]?\d)\s*(?:min(?:ute)?s?|mn)\b|\s*([0-5]\d)\b(?!\s*(?:g|kg|ml|cl|l|°)))?\b|(min(?:ute)?s?|mn)(?:\s*([0-5]?\d)\s*s(?:ec(?:onde)?s?)?)?\b|s(?:ec(?:onde)?s?)?\b)/gi;

export function parseStepTimers(text: string): ParsedStep {
  const segments: StepSegment[] = [];
  const durations: number[] = [];

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  DURATION_REGEX.lastIndex = 0;

  while ((match = DURATION_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), isDuration: false });
    }
    segments.push({ text: match[0], isDuration: true });
    const value = Number(match[1].replace(',', '.'));
    const minutes = match[2] ? value * 60 + Number(match[3] ?? match[4] ?? 0)
      : match[5] ? value + Number(match[6] ?? 0) / 60
      : value / 60;
    if (Number.isFinite(minutes) && minutes > 0) durations.push(minutes);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), isDuration: false });
  }

  return { segments, durations };
}
