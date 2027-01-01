import { useEffect, useRef, useState } from 'react';

export function useBookScroll(enabled: boolean, loadMore: boolean, fetchNext: () => void) {
  const [hidden, setHidden] = useState(false);
  const marker = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    let last = window.scrollY;
    const onScroll = () => {
      const current = Math.max(0, window.scrollY);
      if (current > 190 && Math.abs(current - last) < 8) return;
      setHidden(current > 190 && current > last);
      last = current;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enabled]);

  useEffect(() => {
    if (!loadMore || !marker.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) fetchNext();
    }, { rootMargin: '400px' });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [loadMore, fetchNext]);

  return { hidden: enabled && hidden, marker };
}
