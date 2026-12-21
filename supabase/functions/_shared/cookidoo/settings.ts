import type { Tm7StepParams } from "../thermomix/reference.ts";

/** Même intention vapeur pour le validateur, le rendu et le mapping. */
export function isSteamAction(tm7: Tm7StepParams | null | undefined): boolean {
  return !!tm7 && (tm7.mode === "steam" || tm7.temperature === "Varoma" || tm7.accessory === "varoma");
}

/** Durée lisible, sans modifier les secondes de la commande. */
function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && `${minutes} min`, rest && `${rest} s`].filter(Boolean).join(" ");
}

/** Texte explicite : les accessoires restent visibles même sans commande Cookidoo dédiée. */
export function formatExportSettings(tm7: Tm7StepParams): string {
  const accessories: Record<string, string> = { butterfly: "fouet", basket: "panier cuisson", varoma: "Varoma", spatula: "spatule", measuring_cup: "gobelet doseur", blade: "couteaux" };
  return [
    tm7.mode === "knead" ? "Pétrin" : tm7.mode === "high_temp" ? "Rissoler" : null,
    tm7.seconds ? duration(tm7.seconds) : null,
    tm7.temperature !== undefined ? `${tm7.temperature}${typeof tm7.temperature === "number" ? "°C" : ""}` : null,
    tm7.speed ? `vitesse ${tm7.speed}` : null, tm7.reverse ? "sens inverse" : null,
    tm7.accessory ? accessories[tm7.accessory] : null, tm7.power ? `puissance ${tm7.power}` : null,
  ].filter(Boolean).join(" / ");
}
