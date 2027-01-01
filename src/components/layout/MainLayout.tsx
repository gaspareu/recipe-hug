import { ReactNode } from 'react';
import { Header } from './Header';

interface MainLayoutProps {
  children: ReactNode;
  hideHeader?: boolean;
}

export function MainLayout({ children, hideHeader }: MainLayoutProps) {
  return (
    <div className="min-h-[100dvh] bg-background">
      {/* Le safe-area-inset-top est porté par le <header> sticky lui-même
          (cf. Header.tsx) pour qu'il reste sous la barre de statut iOS une fois
          collé en haut. Ici on ne gère que le bas. */}
      <div className="pb-[env(safe-area-inset-bottom)]">
        <Header collapsed={hideHeader} />
        <main className="container mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
