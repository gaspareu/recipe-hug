import { BasketProgress } from '@/components/meal-planning/BasketProgress';
import { CookingDone } from '@/components/cooking/CookingDone';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Moon, Plus, Sun } from 'lucide-react';
import { RecipeChatCard } from '@/components/chat/RecipeChatCard';
import { IngredientEditor } from '@/components/recipes/IngredientEditor';
import { StepsEditor } from '@/components/recipes/StepsEditor';
import { CollapsibleSection } from '@/components/profile/CollapsibleSection';
import type { Ingredient, Step } from '@/types/recipe';
import { MealDayCard } from '@/components/meal-planning/MealDayCard';
import { CookingStepFocus } from '@/components/cooking/CookingStepFocus';
import { FavoriteToggle } from '@/components/recipes/FavoriteToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IngredientRow } from '@/components/recipes/IngredientRow';
import { ServingsControl } from '@/components/recipes/ServingsControl';
import { Input } from '@/components/ui/input';
import { QueryError } from '@/components/ui/query-error';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

import { LoadingPreview } from '@/components/layout/RouteLoading';
import { PageTransition } from '@/components/layout/PageTransition';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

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
  const [checked, setChecked] = useState<Record<string, boolean>>({});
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
        <ServingsControl value={servings} onChange={setServings} />
        <h3 className="mt-5 text-xl font-semibold">Ingrédients</h3>
        <ul className="my-3">
          {[
            ['pain', servings === 1 ? 'tranche de pain' : 'tranches de pain', String(servings)],
            ['poire', servings === 1 ? 'poire' : 'poires', String(servings)],
            ['ricotta', 'de ricotta', servings * 40 + ' g'],
            ['miel', 'de miel', servings * 5 + ' g'],
          ].map(([name, label, quantity]) => (
            <li key={name}>
              <IngredientRow checked={!!checked[name]} quantity={quantity}
                onToggle={() => setChecked(current => ({ ...current, [name]: !current[name] }))}>
                {label}
              </IngredientRow>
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
          {index === steps.length ? (
            <CookingDone recipeTitle="goûter" onRestart={() => setIndex(0)} />
          ) : (
            <>
              <CookingStepFocus step={steps[index]} idx={index} total={steps.length} ingredients={[]} onStartTimer={() => undefined} hasActiveTimer={false} />
              <div className="mt-6 flex justify-between gap-2">
                <Button variant="outline" size="icon" aria-label="Étape précédente" disabled={!index} onClick={() => setIndex(index - 1)}><ArrowLeft /></Button>
                <Button onClick={() => setIndex(index + 1)}>
                  {index === steps.length - 1 ? 'Terminer' : 'Étape suivante'} <ArrowRight />
                </Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function ChefDemo() {
  const [basket, setBasket] = useState<Ingredient[]>([]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <RecipeChatCard
        card={{
          status: 'proposed', isUpdate: false, title: 'Velouté de courge au cumin',
          servings: 2, stepsCount: 3, tip: 'Faites revenir le cumin avant d’ajouter la courge.',
          ingredients: [
            { name: 'Courge', quantity: 400, unit: 'g' },
            { name: 'Bouillon', quantity: 300, unit: 'ml' },
            { name: 'Cumin', quantity: 1, unit: 'c. à café' },
          ],
        }}
        onCreate={({ ingredients }) => { setBasket(ingredients); setPicked({}); }}
        onOpenDetail={() => undefined}
        onStartCooking={() => undefined}
      />
      <Card className="space-y-3 p-5">
        <h2 className="text-2xl">Liste de courses</h2>
        {basket.length ? (
          <BasketProgress count={basket.filter(item => picked[item.name]).length} total={basket.length} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Choisissez les portions puis créez la recette pour remplir cette liste de démonstration.
          </p>
        )}
        {basket.map(item => (
          <IngredientRow key={item.name} variant="shopping" checked={!!picked[item.name]}
            quantity={item.quantity + ' ' + item.unit}
            onToggle={() => setPicked(current => ({ ...current, [item.name]: !current[item.name] }))}>
            {item.name}
          </IngredientRow>
        ))}
      </Card>
    </div>
  );
}

function EditorDemo() {
  const [ingredients, setIngredients] = useState<Ingredient[]>([
    { name: 'Ricotta', quantity: 80, unit: 'g', category: 'Produit laitier' },
  ]);
  const [instructions, setInstructions] = useState<Step[]>(steps);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <CollapsibleSection title="Ingrédients" defaultOpen>
        <IngredientEditor ingredients={ingredients} onChange={setIngredients} />
      </CollapsibleSection>
      <CollapsibleSection title="Étapes" defaultOpen>
        <StepsEditor steps={instructions} onChange={setInstructions} />
      </CollapsibleSection>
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

function InteractionDemo({ dark }: { dark: boolean }) {
  // Les portails sortent du conteneur thématisé du catalogue.
  const theme = dark ? 'dark' : 'grimoire-light';
  const [name, setName] = useState('Velouté de courge');
  const [draft, setDraft] = useState(name);
  const [view, setView] = useState<'recipe' | 'editor' | 'book'>('recipe');
  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-5">
        <h2 className="text-2xl">Fenêtres et confirmations</h2>
        <p role="status" className="break-words text-muted-foreground">{name || 'Recette retirée de la démo'}</p>
        <div className="flex flex-wrap gap-2">
          <Dialog onOpenChange={open => { if (open) setDraft(name); }}>
            <DialogTrigger asChild><Button>Renommer</Button></DialogTrigger>
            <DialogContent className={theme}>
              <DialogHeader>
                <DialogTitle>Renommer la recette</DialogTitle>
                <DialogDescription>Ce changement reste dans la démonstration.</DialogDescription>
              </DialogHeader>
              <Input aria-label="Nom de la recette" value={draft} onChange={event => setDraft(event.target.value)} />
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Annuler</Button></DialogClose>
                <DialogClose asChild><Button disabled={!draft.trim()} onClick={() => setName(draft.trim())}>Enregistrer</Button></DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Sheet>
            <SheetTrigger asChild><Button variant="outline">Voir les ingrédients</Button></SheetTrigger>
            <SheetContent side="bottom" className={theme + ' pb-[calc(1.5rem+env(safe-area-inset-bottom))]'}>
              <SheetHeader className="pr-10 text-left">
                <SheetTitle>Ingrédients du velouté</SheetTitle>
                <SheetDescription>Pour deux personnes</SheetDescription>
              </SheetHeader>
              <ul className="my-4 divide-y">
                {['400 g de courge', '300 ml de bouillon', '1 c. à café de cumin'].map(item => (
                  <li key={item} className="py-3">{item}</li>
                ))}
              </ul>
              <SheetClose asChild><Button className="w-full">Terminé</Button></SheetClose>
            </SheetContent>
          </Sheet>
          {name ? (
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="destructive">Retirer</Button></AlertDialogTrigger>
              <AlertDialogContent className={theme}>
                <AlertDialogHeader>
                  <AlertDialogTitle>Retirer cette recette ?</AlertDialogTitle>
                  <AlertDialogDescription>Vous pourrez rétablir l’exemple après confirmation.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => setName('')}>Confirmer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : <Button onClick={() => setName('Velouté de courge')}>Rétablir l’exemple</Button>}
        </div>
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="text-2xl">Chargement et transition</h2>
        <div className="flex flex-wrap gap-2">
          <Button aria-pressed={view === 'book'} variant={view === 'book' ? 'default' : 'outline'} onClick={() => setView('book')}>Livre</Button>
          <Button aria-pressed={view === 'recipe'} variant={view === 'recipe' ? 'default' : 'outline'} onClick={() => setView('recipe')}>Fiche</Button>
          <Button aria-pressed={view === 'editor'} variant={view === 'editor' ? 'default' : 'outline'} onClick={() => setView('editor')}>Formulaire</Button>
        </div>
        <PageTransition key={view} preview><LoadingPreview view={view} /></PageTransition>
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
            <TabsList aria-label="Catalogue" className="mb-4 flex h-auto w-full flex-wrap justify-start sm:w-fit">
              <TabsTrigger value="cuisine">Cuisine</TabsTrigger>
              <TabsTrigger value="chef">Chef</TabsTrigger>
              <TabsTrigger value="edit">Édition</TabsTrigger>
              <TabsTrigger value="ui">Interface</TabsTrigger>
              <TabsTrigger value="motion">Interactions</TabsTrigger>
              <TabsTrigger value="base">Styles</TabsTrigger>
            </TabsList>
            <TabsContent value="cuisine"><Kitchen /></TabsContent>
            <TabsContent value="chef"><ChefDemo /></TabsContent>
            <TabsContent value="edit"><EditorDemo /></TabsContent>
            <TabsContent value="ui"><Controls /></TabsContent>
            <TabsContent value="motion"><InteractionDemo dark={dark} /></TabsContent>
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
