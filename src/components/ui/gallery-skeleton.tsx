import { Skeleton } from './skeleton';
import { Card } from './card';

export const galleryGrid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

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
