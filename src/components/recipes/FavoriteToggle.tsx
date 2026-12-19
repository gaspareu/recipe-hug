import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface FavoriteToggleProps {
  isFavorite: boolean;
  onToggle: () => void;
  disabled?: boolean;
  variant?: 'default' | 'overlay';
  tooltipText?: string;
}

export function FavoriteToggle({ isFavorite, onToggle, disabled, variant = 'default', tooltipText }: FavoriteToggleProps) {
  const button = (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
      }}
      disabled={disabled}
      aria-label={tooltipText || (isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris')}
      aria-pressed={isFavorite}
      className={cn(
        'group h-11 w-11 touch-manipulation transition-colors',
        variant === 'overlay' && 'bg-background/80 backdrop-blur-xs hover:bg-background/90 rounded-full shadow-xs'
      )}
    >
      <Heart
        aria-hidden="true"
        className={cn(
          'h-4 w-4 transition-[transform,scale,fill,color] duration-200 motion-reduce:transition-none',
          isFavorite
            ? 'scale-110 fill-primary text-primary ease-[cubic-bezier(.2,1.8,.4,1)]'
            : 'fill-transparent text-muted-foreground group-hover:text-primary',
        )}
      />
    </Button>
  );

  if (tooltipText) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {button}
        </TooltipTrigger>
        <TooltipContent>
          <p>{tooltipText}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return button;
}
