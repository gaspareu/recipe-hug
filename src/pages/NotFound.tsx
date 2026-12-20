import { MissingPage } from '@/components/layout/MissingPage';
import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-[max(1rem,env(safe-area-inset-top))]">
      <MissingPage kind="page" />
    </main>
  );
};

export default NotFound;
