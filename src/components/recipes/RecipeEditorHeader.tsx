import { ArrowLeft, Save } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';

interface RecipeEditorHeaderProps {
  title: string;
  form?: string;
  saving?: boolean;
  disabled?: boolean;
}

export function RecipeEditorHeader({ title, form, saving, disabled }: RecipeEditorHeaderProps) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="ghost" size="icon" className="shrink-0"
        aria-label="Retour" onClick={() => navigate(-1)}>
        <ArrowLeft />
      </Button>
      <h1 className="min-w-0 flex-1 text-xl font-bold leading-tight sm:text-2xl">{title}</h1>
      {form && (
        <Button type="submit" form={form} loading={saving} disabled={disabled}
          aria-label={saving ? 'Enregistrement en cours' : 'Enregistrer'}
          className="w-11 shrink-0 px-0 sm:w-auto sm:px-4">
          {!saving && <Save />}
          <span className="hidden sm:inline">{saving ? 'Enregistrement…' : 'Enregistrer'}</span>
        </Button>
      )}
    </div>
  );
}
