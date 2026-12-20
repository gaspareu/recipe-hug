import { useState } from 'react';
import { Loader2, Trash2, CheckCircle2 } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCookidooConnector } from '@/hooks/useCookidooConnector';

// Pays Cookidoo supportés (mappés vers une locale côté serveur).
const COUNTRIES = [
  { value: 'fr', label: 'France' },
  { value: 'be', label: 'Belgique' },
  { value: 'ch', label: 'Suisse' },
  { value: 'de', label: 'Allemagne' },
  { value: 'it', label: 'Italie' },
  { value: 'es', label: 'Espagne' },
  { value: 'pt', label: 'Portugal' },
  { value: 'nl', label: 'Pays-Bas' },
  { value: 'gb', label: 'Royaume-Uni' },
  { value: 'at', label: 'Autriche' },
  { value: 'au', label: 'Australie' },
];

export function CookidooSettingsContent() {
  const { status, saveCredentials, deleteCredentials } = useCookidooConnector();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('fr');

  const configured = status.data?.configured;

  const handleSave = async () => {
    if (!email.trim() || !password) {
      toast.error('Email et mot de passe requis');
      return;
    }
    try {
      await saveCredentials.mutateAsync({ email: email.trim(), password, country });
      setPassword('');
      setEmail('');
      toast.success('Identifiants Cookidoo enregistrés');
    } catch (err) {
      toast.error("Échec de l'enregistrement", {
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteCredentials.mutateAsync();
      toast.success('Identifiants Cookidoo supprimés');
    } catch (err) {
      toast.error('Échec de la suppression', {
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        {configured ? 'Votre compte Cookidoo est relié au Livre.' : 'Connectez Cookidoo pour préparer une copie de vos recettes sur votre Thermomix.'}{' '}
        Le mot de passe est chiffré côté serveur et n'est jamais réaffiché.
      </p>

      {status.isLoading ? (
        <Skeleton className="h-14 rounded-2xl" />
      ) : configured ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border bg-muted/40 p-3">
          <div className="flex min-w-0 items-center gap-2 text-sm [overflow-wrap:anywhere]">
            <CheckCircle2 className="size-5 shrink-0 text-primary" />
            <span>
              Connecté&nbsp;: <span className="font-mono">{status.data?.email_masked}</span>
              {status.data?.country && (
                <span className="text-muted-foreground"> ({status.data.country.toUpperCase()})</span>
              )}
            </span>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0" loading={deleteCredentials.isPending} aria-label="Déconnecter Cookidoo">
                {!deleteCredentials.isPending && <Trash2 aria-hidden="true" />}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Déconnecter Cookidoo ?</AlertDialogTitle>
                <AlertDialogDescription>Grimoire supprimera les identifiants enregistrés. Vos recettes resteront dans le Livre et dans Cookidoo.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDelete}>Déconnecter</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}

      <div className="space-y-3">
        {configured && <h3 className="text-lg">Modifier la connexion</h3>}
        <div className="space-y-2">
          <Label htmlFor="cookidoo-email">Email Cookidoo</Label>
          <Input
            id="cookidoo-email"
            type="email"
            autoComplete="off"
            placeholder={configured ? 'Modifier l’email…' : 'vous@exemple.com'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cookidoo-password">Mot de passe Cookidoo</Label>
          <Input
            id="cookidoo-password"
            type="password"
            autoComplete="new-password"
            placeholder={configured ? 'Modifier le mot de passe…' : '••••••••'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="cookidoo-country">Pays du compte</Label>
          <select
            id="cookidoo-country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="flex h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base md:text-sm ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {COUNTRIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <Button onClick={handleSave} disabled={saveCredentials.isPending || status.isLoading || deleteCredentials.isPending} className="h-auto min-h-11 w-full whitespace-normal">
          {saveCredentials.isPending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Enregistrement…
            </>
          ) : (
            configured ? 'Mettre à jour les identifiants' : 'Connecter mon compte Cookidoo'
          )}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Vous pourrez vérifier chaque recette avant de confirmer l’envoi.
        </p>
      </div>
    </div>
  );
}
