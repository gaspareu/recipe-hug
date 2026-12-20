import { Sun, Moon, Monitor } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useTheme } from '@/hooks/useTheme';
import { Skeleton } from '@/components/ui/skeleton';

export function ThemeSelectorContent() {
  const { theme, setTheme, isLoading } = useTheme();

  if (isLoading) {
    return <Skeleton className="h-11 w-full" />;
  }

  return (
    <ToggleGroup
      type="single"
      value={theme}
      onValueChange={(value) => {
        if (value) setTheme(value as 'light' | 'dark' | 'system');
      }}
      className="grid w-full grid-cols-3 gap-1"
    >
      <ToggleGroupItem value="light" aria-label="Mode clair" className="h-auto min-h-11 min-w-0 flex-col gap-1 px-1 py-2 sm:flex-row">
        <Sun className="h-4 w-4" />
        <span>Clair</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="dark" aria-label="Mode sombre" className="h-auto min-h-11 min-w-0 flex-col gap-1 px-1 py-2 sm:flex-row">
        <Moon className="h-4 w-4" />
        <span>Sombre</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="system" aria-label="Système" className="h-auto min-h-11 min-w-0 flex-col gap-1 px-1 py-2 sm:flex-row">
        <Monitor className="h-4 w-4" />
        <span>Système</span>
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
