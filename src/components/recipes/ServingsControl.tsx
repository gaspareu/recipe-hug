import { useId, type ReactNode } from 'react';
import { Minus, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ServingStepperProps {
  children: ReactNode;
  label: ReactNode;
  canDecrease: boolean;
  canIncrease?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseLabel?: string;
}

/** Même commande en cuisine et sur les fiches, avec ou sans clavier. */
export function ServingStepper({
  children, label, canDecrease, canIncrease = true, onDecrease, onIncrease, decreaseLabel = 'Diminuer les portions',
}: ServingStepperProps) {
  return (
    <div role="group" aria-label="Nombre de portions"
      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 p-2">
      <div className="flex items-center gap-2 pl-1 text-sm font-semibold">
        <Users className="size-4 text-primary" aria-hidden="true" />
        {label}
      </div>
      <div className="ml-auto flex items-center gap-1">
        <Button type="button" variant="outline" size="icon" aria-label={decreaseLabel}
          disabled={!canDecrease} onClick={onDecrease}><Minus aria-hidden="true" /></Button>
        {children}
        <Button type="button" variant="outline" size="icon" aria-label="Augmenter les portions"
          disabled={!canIncrease} onClick={onIncrease}><Plus aria-hidden="true" /></Button>
      </div>
    </div>
  );
}

export function ServingsControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <ServingStepper label={<Label htmlFor={id}>Portions</Label>}
      canDecrease={value > 1} decreaseLabel="Réduire les portions"
      onDecrease={() => onChange(value - 1)} onIncrease={() => onChange(value + 1)}>
      <Input id={id} type="number" min={1} step={1} value={value}
        className="w-16 px-1 text-center font-semibold tabular-nums"
        onChange={event => {
          const next = Number(event.target.value);
          if (Number.isSafeInteger(next) && next > 0) onChange(next);
        }} />
    </ServingStepper>
  );
}
