import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface MealDayCardProps {
  day: string;
  date: string;
  isToday: boolean;
  children: ReactNode;
}

export function MealDayCard({ day, date, isToday, children }: MealDayCardProps) {
  return (
    <Card className={cn('p-3', isToday && 'border-accent bg-primary/5')}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className={cn('text-sm font-semibold', isToday && 'text-primary')}>{day}</span>
        <span className="text-xs text-muted-foreground">{date}</span>
        {isToday && <Badge variant="honey">Aujourd'hui</Badge>}
      </div>
      {children}
    </Card>
  );
}
