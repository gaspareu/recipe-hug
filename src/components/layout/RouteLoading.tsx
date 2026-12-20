import { ImageGallerySkeleton } from '@/components/ui/gallery-skeleton';
import { Skeleton } from '@/components/ui/skeleton';

type LoadingView = 'book' | 'recipe' | 'editor' | 'page';

export function LoadingPreview({ view }: { view: LoadingView }) {
  if (view === 'book') {
    return (
      <div aria-hidden="true" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-11 w-24" />
        </div>
        <Skeleton className="h-11 w-full max-w-sm rounded-2xl" />
        <Skeleton className="h-11 w-full" />
        <ImageGallerySkeleton />
      </div>
    );
  }
  if (view === 'recipe') {
    return (
      <div aria-hidden="true" className="mx-auto max-w-5xl space-y-8">
        <div className="flex items-center justify-between">
          <Skeleton className="h-11 w-28" />
          <Skeleton className="h-11 w-20" />
        </div>
        <div className="max-w-2xl space-y-3">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-9 w-4/5" />
          <Skeleton className="h-4 w-2/5" />
        </div>
        <div className="grid gap-8 lg:grid-cols-[1fr_1.7fr]">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="mx-auto max-w-2xl space-y-5">
      <Skeleton className="h-10 w-2/3" />
      {view === 'editor' ? (
        <div className="space-y-4 rounded-2xl border bg-card p-5">
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
          <div className="grid grid-cols-3 gap-3">
            <Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" />
          </div>
        </div>
      ) : <Skeleton className="h-32 rounded-2xl" />}
    </div>
  );
}

export function RecipeLoading({ editing = false, label }: { editing?: boolean; label?: string }) {
  return (
    <div role="status" className="grimoire-loading">
      <span className="sr-only">{label ?? (editing ? 'Chargement du formulaire…' : 'Chargement de la recette…')}</span>
      <LoadingPreview view={editing ? 'editor' : 'recipe'} />
    </div>
  );
}

export function RouteLoading({ label, pathname = '' }: { label: string; pathname?: string }) {
  const view = pathname === '/dashboard' ? 'book' : /^\/(?:recipes|compositions)\/(new|[^/]+\/edit)$/.test(pathname) ? 'editor'
    : /^\/(?:recipes|compositions)\/[^/]+$/.test(pathname) ? 'recipe' : 'page';
  return (
    <div role="status" className="grimoire-loading min-h-dvh bg-background pt-[env(safe-area-inset-top)]">
      <div aria-hidden="true" className="h-16 border-b" />
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        <p className={view === 'page' ? 'mx-auto mb-4 max-w-2xl text-sm text-muted-foreground' : 'sr-only'}>{label}</p>
        <LoadingPreview view={view} />
      </div>
    </div>
  );
}
