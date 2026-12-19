'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { FavoriteToggle } from '@/components/recipes/FavoriteToggle';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { useLocation, useNavigate } from 'react-router-dom';
import { Heart, Loader2 } from 'lucide-react';
import { getPlaceholderForRecipe } from '@/lib/recipePlaceholder';
import { useIsGeneratingImage } from '@/lib/imageGenerationStore';

const galleryGrid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

export function ImageGallerySkeleton() {
  return (
    <div role="status" className={galleryGrid}>
      <span className="sr-only">Chargement du Livre…</span>
      {Array.from({ length: 8 }, (_, index) => (
        <Card key={index} className="overflow-hidden">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-2 p-3"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
        </Card>
      ))}
    </div>
  );
}

export interface GalleryItem {
  id: string;
  title: string;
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
      {items.map((item) => (
        <AnimatedImage
          key={item.id}
          id={item.id}
          src={item.imageUrl || getPlaceholderForRecipe(item.id)}
          fallback={getPlaceholderForRecipe(item.id)}
          title={item.title}
          isFavorite={item.isFavorite}
          onOpen={onOpen}
          onToggleFavorite={onToggleFavorite}
          isTogglingFavorite={isTogglingFavorite}
        />
      ))}
    </div>
  );
}

interface AnimatedImageProps {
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
    <Card className="relative min-w-0 transition-[transform,box-shadow] duration-200 motion-safe:sm:hover:-translate-y-1 hover:shadow-[var(--shadow-elevated)]">
      <a
        href={`/recipes/${id}`}
        onClick={handleClick}
        onMouseEnter={prefetch}
        onTouchStart={prefetch}
        className="group block touch-manipulation overflow-hidden rounded-2xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <AspectRatio ratio={4 / 3} className="overflow-hidden bg-muted">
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
        <div className="p-3">
          <p className="line-clamp-2 min-h-10 font-serif text-base font-semibold leading-5 [overflow-wrap:anywhere]" title={title}>
            {title}
          </p>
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
    </Card>
  );
}
