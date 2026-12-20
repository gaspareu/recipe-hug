import { Button } from '@/components/ui/button';

export function QueryError({ message, onRetry, retrying }: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <p role="alert" className="text-sm text-foreground">{message}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onRetry} loading={retrying}>
        {retrying ? 'Nouvelle tentative…' : 'Réessayer'}
      </Button>
    </div>
  );
}
