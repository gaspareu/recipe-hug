import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { useLatestTestedRecipe, useRecipeWorkflow } from '@/hooks/useRecipeWorkflow';

export function RecipeReview() {
  const recipe = useLatestTestedRecipe();
  const navigate = useNavigate();
  const review = useRecipeWorkflow();
  if (!recipe || review.isSuccess || (review.isPending && review.variables.id !== recipe.id)) return null;

  const answer = (status: 'draft' | 'validated') => {
    review.mutate({ id: recipe.id, cookedAt: recipe.last_cooked_at, status }, {
      onSuccess: () => {
        if (status === 'draft') navigate(`/recipes/${recipe.id}/edit`);
        else toast('Recette validée');
      },
    });
  };

  return (
    <section aria-label="Retour de cuisine" className="mx-4 mb-2 shrink-0 rounded-2xl bg-muted p-4 text-sm">
      <p className="break-words">Vous avez cuisiné <strong>{recipe.title}</strong>. Souhaitez-vous valider la recette ou l’ajuster ?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={review.isPending} onClick={() => answer('validated')}>Valider</Button>
        <Button className="min-h-11" variant="outline" disabled={review.isPending} onClick={() => answer('draft')}>Ajuster</Button>
      </div>
    </section>
  );
}
