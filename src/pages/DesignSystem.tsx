import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Minus, Moon, Plus, Sun } from 'lucide-react';
import { MealDayCard } from '@/components/meal-planning/MealDayCard';
import { CookingStepFocus } from '@/components/cooking/CookingStepFocus';
import { FavoriteToggle } from '@/components/recipes/FavoriteToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const palette = [
  ['Crème', 'bg-background', 'Fond'], ['Papier', 'bg-card', 'Carte'],
  ['Forêt', 'bg-primary', 'Action'], ['Olive', 'bg-secondary', 'Alternative'],
  ['Sauge', 'bg-muted', 'Support'], ['Miel', 'bg-accent', 'Repère'],
  ['Encre', 'bg-foreground', 'Texte'], ['Tomate', 'bg-destructive', 'Erreur'],
];

const steps = [
  { order: 1, title: 'Préparer les poires', text: 'Couper les poires en fines lamelles.' },
  { order: 2, title: 'Dresser les tartines', text: 'Étaler la ricotta sur le pain grillé. Ajouter les poires et un filet de miel.' },
];

function Kitchen() {
  const [favorite, setFavorite] = useState(false);
  const [servings, setServings] = useState(2);
  const [planned, setPlanned] = useState(false);
  const [index, setIndex] = useState(0);
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <Badge variant="soft">Goûter · 10 min</Badge>
          <FavoriteToggle isFavorite={favorite} onToggle={() => setFavorite(!favorite)} />
        </div>
        <h2 className="my-3 text-3xl font-semibold">Tartines poire, ricotta et miel</h2>
        <div className="flex items-center justify-between border-y py-2">
          <span>Portions</span>
          <div className="flex items-center gap-3">
            <Button size="icon" variant="outline" aria-label="Retirer une portion" disabled={servings === 1} onClick={() => setServings(servings - 1)}><Minus /></Button>
            <output className="w-6 text-center tabular-nums">{servings}</output>
            <Button size="icon" variant="outline" aria-label="Ajouter une portion" disabled={servings === 12} onClick={() => setServings(servings + 1)}><Plus /></Button>
          </div>
        </div>
        <h3 className="mt-5 text-xl font-semibold">Ingrédients</h3>
        <ul className="my-3">
          {[
            ['pain', servings === 1 ? '1 tranche de pain' : servings + ' tranches de pain'],
            ['poire', servings === 1 ? '1 poire' : servings + ' poires'],
            ['ricotta', servings * 40 + ' g de ricotta'],
            ['miel', servings * 5 + ' g de miel'],
          ].map(([name, label]) => (
            <li key={name}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <Checkbox />
                <span className="peer-data-[state=checked]:text-muted-foreground peer-data-[state=checked]:line-through">
                  {label}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <Button className="w-full" variant={planned ? 'outline' : 'default'} onClick={() => setPlanned(!planned)}>
          {planned ? <><Check /> Retirer du planning</> : <><Plus /> Ajouter au planning</>}
        </Button>
      </Card>
      <div className="space-y-5">
        <MealDayCard day="Samedi" date="19 déc." isToday>
          <p aria-live="polite" className="text-sm">{planned ? 'Tartines poire, ricotta et miel' : 'Aucun goûter prévu'}</p>
        </MealDayCard>
        <Card className="p-5">
          <CookingStepFocus step={steps[index]} idx={index} total={steps.length} ingredients={[]} onStartTimer={() => undefined} hasActiveTimer={false} />
          <div className="mt-6 flex justify-between gap-2">
            <Button variant="outline" size="icon" aria-label="Étape précédente" disabled={!index} onClick={() => setIndex(index - 1)}><ArrowLeft /></Button>
            <Button onClick={() => setIndex((index + 1) % steps.length)}>
              {index === steps.length - 1 ? 'Recommencer' : 'Étape suivante'} <ArrowRight />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Controls() {
  const [message, setMessage] = useState('Choisissez une action');
  const [title, setTitle] = useState('Tartines');
  const [error, setError] = useState(true);
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Card className="space-y-4 p-5">
        <h2 className="text-2xl">Actions</h2>
        <div className="flex flex-wrap gap-2">
          {(['default', 'secondary', 'outline', 'ghost', 'link', 'destructive'] as const).map((variant, i) => (
            <Button key={variant} variant={variant} onClick={() => setMessage('Variante active · ' + variant)}>
              {['Enregistrer', 'Planifier', 'Modifier', 'Annuler', 'Voir la fiche', 'Supprimer'][i]}
            </Button>
          ))}
          <Button loading>Envoi</Button><Button disabled>Indisponible</Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
        <h2 className="text-2xl">Étiquettes</h2>
        <div className="flex flex-wrap gap-2">
          <Badge>Recette</Badge><Badge variant="secondary">Maison</Badge><Badge variant="soft">Facile</Badge>
          <Badge variant="honey">Aujourd’hui</Badge><Badge variant="outline">Brouillon</Badge><Badge variant="destructive">Échec</Badge>
        </div>
        <label className="block text-sm">Titre de la recette
          <Input className="mt-2" value={title} aria-invalid={!title.trim()} aria-describedby="hint" onChange={event => setTitle(event.target.value)} />
        </label>
        <p id="hint" className={title.trim() ? 'text-sm text-muted-foreground' : 'text-sm text-destructive'}>
          {title.trim() ? 'Effacez le titre pour tester la validation.' : 'Le titre est obligatoire.'}
        </p>
        <label className="block text-sm">Notes<Textarea className="mt-2" placeholder="Une pincée de cannelle…" /></label>
      </Card>
      <Card className="space-y-5 p-5">
        <h2 className="text-2xl">Chargement</h2>
        <Skeleton className="h-20 w-full" /><Skeleton className="h-4 w-2/3" />
        <h2 className="text-2xl">Livre vide</h2>
        <div className="rounded-xl bg-muted p-6 text-center"><BookOpen className="mx-auto mb-2" />Votre première recette sera ici.</div>
        <h2 className="text-2xl">Erreur et reprise</h2>
        {error ? <QueryError message="Impossible de charger le livre." onRetry={() => setError(false)} />
          : <Button variant="outline" onClick={() => setError(true)}>Simuler une erreur</Button>}
      </Card>
    </div>
  );
}

export default function DesignSystem() {
  const [dark, setDark] = useState(false);
  return (
    <main className={dark ? 'dark' : 'grimoire-light'}>
      <div className="min-h-dvh bg-background text-foreground">
        <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8">
          <header className="mb-8 flex items-center justify-between border-b pb-4">
            <div className="flex items-center gap-2 font-serif text-xl font-semibold text-primary">
              <img src="/brand/recipe-book-logo.png" alt="" className="size-10" /> Grimoire
            </div>
            <Button variant="outline" aria-pressed={dark} onClick={() => setDark(!dark)}>
              {dark ? <Moon /> : <Sun />} Mode sombre
            </Button>
          </header>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Maison de campagne</h1>
          <p className="my-4 text-muted-foreground">Catalogue interactif · Les essais restent sur cette page.</p>
          <Tabs defaultValue="cuisine">
            <TabsList aria-label="Catalogue" className="mb-4 flex h-auto w-fit flex-wrap">
              <TabsTrigger value="cuisine">Cuisine</TabsTrigger>
              <TabsTrigger value="ui">Interface</TabsTrigger>
              <TabsTrigger value="base">Styles</TabsTrigger>
            </TabsList>
            <TabsContent value="cuisine"><Kitchen /></TabsContent>
            <TabsContent value="ui"><Controls /></TabsContent>
            <TabsContent value="base" className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {palette.map(([name, color, role]) => (
                  <div key={name}>
                    <div className={'mb-2 h-16 rounded-xl border ' + color} />
                    <strong>{name}</strong> · <span className="text-sm text-muted-foreground">{role}</span>
                  </div>
                ))}
              </div>
              <Card className="space-y-3 p-5">
                <h2 className="text-3xl font-semibold">Lora pour les titres</h2>
                <p>Police système pour les instructions et les commandes.</p>
                <p className="text-sm text-muted-foreground">Métadonnées · 14 px</p>
                <p className="text-xs font-semibold">Étiquettes · 12 px</p>
                <div className="flex flex-wrap items-end gap-4 border-t pt-4">
                  {[4, 8, 12, 16, 24, 32, 48].map(size => (
                    <div key={size} className="text-xs"><div className="mb-2 h-3 bg-primary" style={{ width: size }} />{size} px</div>
                  ))}
                </div>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </main>
  );
}
