interface RecipeDetailHeaderProps {
  title: string;
  description?: string | null;
}

/** Bloc éditorial de la fiche recette : titre serif + courte description. */
export function RecipeDetailHeader({ title, description }: RecipeDetailHeaderProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 [overflow-wrap:anywhere]">
      <h1 className="font-solitreo text-3xl sm:text-4xl leading-tight text-foreground text-balance">
        {title}
      </h1>
      {description && (
        <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
