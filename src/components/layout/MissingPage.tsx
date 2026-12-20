import { Link } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function MissingPage({ kind }: { kind: 'page' | 'recipe' | 'composition' }) {
  const page = kind === 'page';
  const title = page ? 'Page introuvable' : kind === 'recipe' ? 'Recette introuvable' : 'Composition introuvable';
  return (
    <Card className="mx-auto my-8 w-full max-w-md space-y-4 p-6 text-center sm:p-8">
      <BookOpen aria-hidden="true" className="mx-auto size-8 text-primary" />
      {page && <p className="text-sm font-semibold text-muted-foreground">404</p>}
      <h1 className="font-solitreo text-3xl leading-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">
        {page ? 'Vérifiez l’adresse ou revenez à l’accueil.' : 'Cette fiche a été supprimée ou vous n’y avez pas accès.'}
      </p>
      <Button asChild>
        <Link to={page ? '/home' : '/dashboard'}>{page ? 'Retour à l’accueil' : 'Retour au Livre'}</Link>
      </Button>
    </Card>
  );
}
