import { Skeleton } from './skeleton';


export const galleryGrid = 'grid grid-cols-2 gap-x-3 gap-y-6 md:grid-cols-4 md:gap-6';

export function ImageGallerySkeleton() {
  return (
    <div role="status" className={galleryGrid}>
      <span className="sr-only">Chargement du Livre…</span>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className={index % 3 === 0 ? 'col-span-2' : undefined}>
          <Skeleton className={index % 3 === 0 ? 'aspect-[1.65] rounded-2xl' : 'aspect-[1.1] rounded-2xl'} />
          <div className="space-y-2 p-3"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
        </div>
      ))}
    </div>
  );
}
