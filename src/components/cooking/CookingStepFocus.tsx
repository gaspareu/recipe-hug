import { ProgressTrack } from '@/components/ui/progress-track';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Check, Timer } from 'lucide-react';
import type { Ingredient, Step } from '@/types/recipe';
import { cn } from '@/lib/utils';
import { parseStepTimers } from '@/lib/parseStepTimers';
import { formatTimer, type CookingTimer } from '@/hooks/useCookingTimers';
import { deriveStepTitle } from '@/lib/step-title';
import { annotateCookingText, formatCookingQuantity } from '@/lib/cooking-ingredients';

function Progress({ idx, total, completedIndexes }: { idx: number; total: number; completedIndexes?: ReadonlySet<number> }) {
  const completed = completedIndexes?.size ?? idx;
  return (
    <div role="status" aria-atomic="true" className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
      <span className="text-[13px] font-bold uppercase tracking-wide text-muted-foreground">
        Étape {idx + 1} sur {total}
      </span>
      <span className="sr-only">{completed} {completed === 1 ? 'étape validée' : 'étapes validées'}</span>
      {total <= 6 ? (
        <div className="flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => {
            const checked = completedIndexes ? completedIndexes.has(i) : i < idx;
            return (
              <span key={i} className={cn(
                'grid size-4 place-items-center rounded-full transition-colors',
                i === idx ? 'border-2 border-primary' : checked ? 'bg-primary text-primary-foreground' : 'bg-muted',
              )}>
                {i === idx ? <span className="size-1.5 rounded-full bg-primary" />
                  : checked && <Check className="size-3 motion-safe:animate-[cook-pop_200ms_ease-out_both]" />}
              </span>
            );
          })}
        </div>
      ) : (
        <ProgressTrack count={completed} total={total} className="w-28 max-w-full" />
      )}
    </div>
  );
}

interface TimerChipProps {
  minutes: number;
  label: string;
  stepIndex: number;
  onStart: (label: string, seconds: number, stepIndex: number) => void;
}

function TimerChip({ minutes, label, stepIndex, onStart }: TimerChipProps) {
  return (
    <button
      onClick={() => onStart(label, Math.round(minutes * 60), stepIndex)}
      className="inline-flex min-h-11 touch-manipulation cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-accent bg-accent/15 px-3 py-1.5 font-crimson text-sm font-bold text-secondary transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Timer className="h-4 w-4" aria-hidden="true" />
      <span>Minuteur {formatTimer(Math.round(minutes * 60))}</span>
    </button>
  );
}

interface CookingStepFocusProps {
  step: Step;
  idx: number;
  total: number;
  ingredients: Ingredient[];
  onStartTimer: (label: string, seconds: number, stepIndex: number) => void;
  timers?: ReadonlyArray<Pick<CookingTimer, 'stepIndex' | 'done' | 'total'>>;
  completedIndexes?: ReadonlySet<number>;
}

function formatAnnotatedQuantity(
  ingredient: Ingredient,
  withoutUnit = false,
  replacementUnit?: string,
): string {
  const unit = withoutUnit ? '' : replacementUnit ?? ingredient.unit;
  return formatCookingQuantity({ ...ingredient, unit });
}

export function CookingStepFocus({
  step,
  idx,
  total,
  ingredients,
  onStartTimer,
  timers = [],
  completedIndexes,
}: CookingStepFocusProps) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [idx]);

  const { segments, offeredMinutes } = useMemo(() => {
    const parsed = parseStepTimers(step.text);
    // Durées proposées : celles repérées dans le texte, complétées par la durée
    // structurée de l'étape si elle n'est pas déjà détectée.
    const minutes = [...new Set(parsed.durations)];
    if (step.duration_minutes && step.duration_minutes > 0 && Number.isFinite(step.duration_minutes) && !minutes.includes(step.duration_minutes)) {
      minutes.push(step.duration_minutes);
    }
    return { segments: parsed.segments, offeredMinutes: minutes };
  }, [step.text, step.duration_minutes]);

  const availableMinutes = offeredMinutes.filter(min => !timers.some(timer =>
    !timer.done && timer.stepIndex === idx && timer.total === Math.round(min * 60)));
  const stepLabel = `Étape ${idx + 1}`;
  // Pour une consigne courte sans titre, les quantités et durées restent dans le texte unique.
  const singleInstruction = !step.title?.trim() && !!step.text?.trim() && step.text.trim().length <= 100;
  const Instruction = singleInstruction ? 'h2' : 'p';
  const titleSegments = useMemo(
    () => singleInstruction ? [] : annotateCookingText(deriveStepTitle(step, idx), ingredients),
    [singleInstruction, step, idx, ingredients],
  );
  const title = useMemo(
    () => titleSegments
      .map(part => {
        if (!part.ingredient || part.replacementSuffix === undefined) return part.text;
        return `${formatAnnotatedQuantity(part.ingredient, part.quantityWithoutUnit, part.replacementUnit)}${part.replacementSuffix}`;
      })
      .join(''),
    [titleSegments],
  );
  const annotatedSegments = useMemo(
    () => segments.map(segment => segment.isDuration ? [] : annotateCookingText(segment.text, ingredients)),
    [segments, ingredients],
  );
  const annotatedIngredients = useMemo(
    () => new Set([
      ...titleSegments.flatMap(part => part.ingredient && part.replacementSuffix !== undefined ? [part.ingredient] : []),
      ...annotatedSegments.flatMap(parts => parts.flatMap(part => part.ingredient ? [part.ingredient] : [])),
    ]),
    [titleSegments, annotatedSegments],
  );
  const missingIngredients = ingredients.filter(ingredient => !annotatedIngredients.has(ingredient));

  return (
    <div ref={panel} className="grimoire-step flex h-full flex-col overflow-y-auto overscroll-contain px-4 py-4 min-[390px]:px-6">
      <Progress idx={idx} total={total} completedIndexes={completedIndexes} />
      <div key={idx} className="flex-1 animate-cook-fade-up [overflow-wrap:anywhere]">
        {title && <h2 className="mb-3 text-center font-solitreo text-2xl min-[390px]:text-3xl sm:text-4xl leading-tight text-primary text-pretty">
          {title}
        </h2>}
        <Instruction className={cn('mt-1 text-pretty',
          singleInstruction ? 'font-solitreo text-2xl min-[390px]:text-3xl font-medium leading-snug text-primary' : 'font-crimson text-[21px] leading-relaxed min-[390px]:text-[23px] sm:text-[25px] text-foreground')}>
          {segments.map((seg, i) =>
            seg.isDuration ? (
              <strong
                key={i}
                className="font-bold text-secondary underline decoration-accent/70 underline-offset-[3px]"
              >
                {seg.text}
              </strong>
            ) : (
              annotatedSegments[i].map((part, partIndex) => {
                const quantity = part.ingredient
                  ? formatAnnotatedQuantity(part.ingredient, part.quantityWithoutUnit, part.replacementUnit)
                  : '';
                if (!part.ingredient || !quantity) return <span key={`${i}-${partIndex}`}>{part.text}</span>;
                return part.replacementSuffix !== undefined ? (
                  <span key={`${i}-${partIndex}`}>
                    <strong className="whitespace-nowrap font-bold text-secondary underline decoration-accent/70 underline-offset-[3px]">
                      {quantity}
                    </strong>
                    {part.replacementSuffix}
                  </span>
                ) : (
                  <span key={`${i}-${partIndex}`}>
                    {part.text}{' '}
                    <strong className="whitespace-nowrap font-bold text-secondary underline decoration-accent/70 underline-offset-[3px]">
                      ({quantity})
                    </strong>
                  </span>
                );
              })
            ),
          )}
        </Instruction>

        {missingIngredients.length > 0 && (
          <p className="mt-4 font-crimson text-base leading-snug text-muted-foreground">
            <strong className="font-bold text-foreground">À prévoir : </strong>
            {missingIngredients.map((ingredient, ingredientIndex) => {
              const quantity = formatCookingQuantity(ingredient);
              return (
                <span key={`${ingredient.name}-${ingredientIndex}`}>
                  {ingredientIndex > 0 && ' · '}
                  {quantity && <strong className="font-bold text-secondary">{quantity} </strong>}
                  {ingredient.name}
                </span>
              );
            })}
          </p>
        )}

        {availableMinutes.length > 0 && (
          <div className="grimoire-durations mt-[18px] flex flex-wrap gap-2">
            {availableMinutes.map((min, i) => (
              <TimerChip key={i} minutes={min} label={stepLabel} stepIndex={idx} onStart={onStartTimer} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
