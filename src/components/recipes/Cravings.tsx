import { cravings } from '@/lib/book';
import { cn } from '@/lib/utils';
import artwork from '@/assets/envies.webp';

const colors = ['bg-[#ffecad]', 'bg-[#dce7b9]', 'bg-[#ffd9bf]', 'bg-[#ffd6d6]'];
const descriptions = ['30 min maximum', 'Recettes végétariennes ou véganes', 'Plats mijotés', 'Desserts et douceurs'];

export function Cravings({ value, onChange }: { value?: string; onChange: (choice: string) => void }) {
  return (
    <div data-no-swipe-nav="" className="flex gap-2 overflow-x-auto py-1" role="group" aria-label="Par envie">
      {cravings.map((choice, index) => (
        <button key={choice} type="button" aria-pressed={value === choice} title={descriptions[index]}
          onClick={() => onChange(value === choice ? '' : choice)}
          className={cn('flex min-w-19 flex-1 flex-col items-center justify-center rounded-2xl py-1.5 font-serif text-sm font-bold text-[#233623] hover:brightness-95 focus-visible:outline-offset-[-4px] sm:flex-row sm:gap-2 sm:text-lg', colors[index],
            value === choice && 'ring-2 ring-inset ring-[#264b30]')}>
          <span aria-hidden="true" className="h-12 w-16 bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${artwork})`, backgroundSize: '400% auto', backgroundPosition: `${index * 100 / 3}% center` }} />
          {choice}
        </button>
      ))}
    </div>
  );
}
