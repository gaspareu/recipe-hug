import { Check, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface CookingDoneProps {
  recipeTitle: string;
  onRestart: () => void;
}

export function CookingDone({ recipeTitle, onRestart }: CookingDoneProps) {
  return (
    <div className="flex h-full flex-col items-center overflow-y-auto gap-1.5 px-5 py-4 [overflow-wrap:anywhere] text-center">
      <div className="mt-auto flex shrink-0 h-[84px] w-[84px] animate-cook-pop items-center justify-center rounded-full bg-primary/10">
        <Check className="h-10 w-10 text-primary" aria-hidden="true" />
      </div>
      <h2 className="mt-2.5 font-solitreo text-[34px] text-foreground">Bon appétit ! 🌿</h2>
      <p className="m-0 max-w-[260px] font-crimson text-[17px] text-muted-foreground">
        {recipeTitle} · Régalez-vous !
      </p>
      <Button variant="outline" onClick={onRestart} className="mb-auto mt-4 shrink-0 gap-2 font-crimson font-bold">
        <RotateCcw className="h-[17px] w-[17px]" aria-hidden="true" />
        Recommencer
      </Button>
    </div>
  );
}
