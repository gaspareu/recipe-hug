import { useViewportHeight } from "@/hooks/useViewportHeight";

// Dans le portail uniquement, pour libérer les écouteurs à la fermeture.
export function OverlayViewport() {
  useViewportHeight();
  return null;
}
