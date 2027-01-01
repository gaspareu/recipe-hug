'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { FavoriteToggle } from '@/components/recipes/FavoriteToggle';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { galleryGrid } from './gallery-skeleton';
import { useLocation, useNavigate } from 'react-router-dom';
import { Clock3, Heart, Loader2 } from 'lucide-react';
import { getPlaceholderForRecipe } from '@/lib/recipePlaceholder';
import { useIsGeneratingImage } from '@/lib/imageGenerationStore';

export { ImageGallerySkeleton } from './gallery-skeleton';

export interface GalleryItem {
  id: string;
  title: string;
  heading?: string;
  duration?: string | null;
  imageUrl: string | null;
  isFavorite?: boolean;
}
interface ImageGalleryProps {
  items: GalleryItem[];
  onOpen?: () => void;
  onToggleFavorite?: (id: string, isFavorite: boolean) => void;
  isTogglingFavorite?: boolean;
}

export function ImageGallery({ items, onOpen, onToggleFavorite, isTogglingFavorite }: ImageGalleryProps) {
  return (
    <div className={galleryGrid}>
      {items.map((item, index) => (
        <React.Fragment key={item.id}>
          {item.heading && <h2 className="col-span-full border-t pt-5 font-serif text-2xl font-bold text-primary">{item.heading}</h2>}
          <AnimatedImage
            featured={index % 3 === 0}
            duration={item.duration}
            id={item.id}
            src={item.imageUrl || getPlaceholderForRecipe(item.id)}
            fallback={getPlaceholderForRecipe(item.id)}
            title={item.title}
            isFavorite={item.isFavorite}
            onOpen={onOpen}
            onToggleFavorite={onToggleFavorite}
            isTogglingFavorite={isTogglingFavorite}
          />
        </React.Fragment>
      ))}
    </div>
  );
}

interface AnimatedImageProps {
  featured: boolean;
  duration?: string | null;
  id: string;
  src: string;
  fallback: string;
  title: string;
  isFavorite?: boolean;
  onOpen?: () => void;
  onToggleFavorite?: (id: string, isFavorite: boolean) => void;
  isTogglingFavorite?: boolean;
}

// Une nouvelle photo ne doit pas annuler une navigation déjà engagée.
function RecipePhoto({ src, fallback }: { src: string; fallback: string }) {
  const [isLoading, setIsLoading] = React.useState(true);
  const [imgSrc, setImgSrc] = React.useState(src);
  return (
    <img
      src={imgSrc}
      alt=""
      loading="lazy"
      onLoad={() => setIsLoading(false)}
      onError={() => setImgSrc(fallback)}
      className={cn(
        'h-full w-full object-cover transition-[opacity,transform] duration-300 motion-safe:group-hover:scale-[1.04]',
        isLoading && 'opacity-0',
      )}
    />
  );
}

const DOUBLE_TAP_MS = 250;

function AnimatedImage({
  featured,
  duration,
  id,
  src,
  fallback,
  title,
  isFavorite,
  onOpen,
  onToggleFavorite,
  isTogglingFavorite,
}: AnimatedImageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  // Génération d'image IA en cours : seulement pertinent tant qu'aucune image
  // custom n'existe (src retombe alors sur le placeholder = fallback).
  const isGenerating = useIsGeneratingImage(id) && src === fallback;
  const [showBurst, setShowBurst] = React.useState(false);
  const lastTapRef = React.useRef(0);
  const tapTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefetchedRef = React.useRef(false);

  React.useEffect(() => () => {
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
  }, []);

  // Réchauffe le chunk lazy de la page détail : évite le flash du fallback
  // Suspense et garantit une transition d'ouverture fluide dès le premier tap.
  const prefetch = () => {
    if (prefetchedRef.current) return;
    prefetchedRef.current = true;
    import('@/pages/RecipeDetail');
  };

  const goToDetail = () => {
    onOpen?.();
    navigate(`/recipes/${id}`, { state: { fromBook: location.pathname === '/dashboard' } });
  };

  const triggerLike = () => {
    if (onToggleFavorite && !isTogglingFavorite && !isFavorite) {
      onToggleFavorite(id, true);
    }
    setShowBurst(true);
    window.setTimeout(() => setShowBurst(false), 800);
  };

  const handleClick = (e: React.MouseEvent) => {
    // Préserve l'ouverture dans un nouvel onglet / clic modifié.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();

    if (e.detail === 0) {
      goToDetail();
      return;
    }

    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      // Double tap → like, on annule la navigation différée.
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      lastTapRef.current = 0;
      triggerLike();
      return;
    }
    lastTapRef.current = now;
    tapTimerRef.current = setTimeout(() => {
      lastTapRef.current = 0;
      goToDetail();
    }, DOUBLE_TAP_MS);
  };

  return (
    <article className={cn('relative min-w-0', featured && 'col-span-2')}>
      <a
        href={`/recipes/${id}`}
        onClick={handleClick}
        onMouseEnter={prefetch}
        onTouchStart={prefetch}
        className="group block touch-manipulation overflow-hidden rounded-2xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <AspectRatio ratio={featured ? 1.65 : 1.1} className="overflow-hidden rounded-2xl bg-muted">
          <RecipePhoto key={src} src={src} fallback={fallback} />
          {isGenerating && (
            <div className="absolute inset-0 flex items-end justify-center bg-background/70 p-2" role="status">
              <span className="flex items-center gap-1 text-xs font-medium">
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" /> Image en cours…
              </span>
            </div>
          )}
          {showBurst && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
              <Heart className="size-1/3 animate-like-burst fill-white text-white drop-shadow-lg" />
            </div>
          )}
        </AspectRatio>
        <div className="pt-2">
          <p className={cn('line-clamp-2 font-serif font-bold leading-tight text-primary [overflow-wrap:anywhere]',
            featured ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl')} title={title}>
            {title}
          </p>
          {duration && <span className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock3 aria-hidden="true" className="size-4" />{duration}
          </span>}
        </div>
      </a>
      {onToggleFavorite && (
        <div className="absolute right-1.5 top-1.5">
          <FavoriteToggle
            variant="overlay"
            isFavorite={!!isFavorite}
            disabled={isTogglingFavorite}
            tooltipText={(isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris') + ' · ' + title}
            onToggle={() => onToggleFavorite(id, !isFavorite)}
          />
        </div>
      )}
    </article>
  );
}
