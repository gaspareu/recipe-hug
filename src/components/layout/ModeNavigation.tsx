import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, CalendarDays, MessageCircle } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';

const modes = [
  { to: '/home', label: 'Assistant', icon: MessageCircle },
  { to: '/dashboard', label: 'Livre', icon: BookOpen },
  { to: '/meal-planning', label: 'Planning', icon: CalendarDays },
];

export function ModeNavigation({ inline = false }: { inline?: boolean }) {
  const reduceMotion = useReducedMotion();
  const { pathname, search } = useLocation();

  return (
    <div className={inline ? 'pb-3 [[data-grimoire-keyboard]_&]:hidden' : 'h-20'}>
      <nav
        aria-label="Modes"
        data-no-swipe-nav
        className={`mode-navigation mx-auto grid w-[calc(100%-2rem)] max-w-sm grid-cols-3 rounded-full p-1.5 ${inline ? '' : 'fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30'}`}
      >
        {modes.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={pathname === to ? to + search : to}
            end
            className="relative isolate flex min-h-13 flex-col items-center justify-center gap-1 rounded-full text-xs font-medium text-foreground hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground"
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId={reduceMotion ? undefined : 'active-mode'}
                    transition={{ type: 'spring', stiffness: 430, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-full bg-primary shadow-sm"
                  />
                )}
                <Icon className="size-5" aria-hidden="true" />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
