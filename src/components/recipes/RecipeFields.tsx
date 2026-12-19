import { useId } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { RecipeEntryKind, RecipeStatus } from '@/types/recipe';

const AVAILABLE_TAGS = [
  'protéines', 'fibres', 'léger', 'végétarien', 'végan',
  'sans gluten', 'sans lactose', 'vitamines', 'fer',
  'oméga-3', 'énergétique', 'réconfortant'
];

const SEASONS = ['printemps', 'été', 'automne', 'hiver', 'toutes saisons'];

interface RecipeFieldsProps {
  title: string;
  servings: number | '';
  status: RecipeStatus;
  season: string;
  tags: string[];
  disabled?: boolean;
  onTitle: (value: string) => void;
  onServings: (value: number | '') => void;
  onStatus: (value: RecipeStatus) => void;
  onSeason: (value: string) => void;
  onTags: (tags: string[]) => void;
}

type Classification =
  | { editing: true; entryKind: RecipeEntryKind | null; onKind: (value: RecipeEntryKind | null) => void }
  | { editing?: false; entryKind: RecipeEntryKind | ''; onKind: (value: RecipeEntryKind) => void };

export function RecipeFields(props: RecipeFieldsProps & Classification) {
  const { title, servings, status, season, tags, disabled, onTitle, onServings, onSeason, onStatus, onTags } = props;
  const id = useId();
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor={id + '-title'}>Titre *</Label>
        <Input id={id + '-title'} placeholder="Ex: Tarte aux pommes de mamie" value={title}
          disabled={disabled} aria-required onChange={event => onTitle(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + '-kind'}>Type de fiche{!props.editing && ' *'}</Label>
        <Select disabled={disabled} value={props.entryKind ?? 'unclassified'} onValueChange={value => {
          if (value === 'preparation' || value === 'complete_dish') props.onKind(value);
          else if (props.editing && value === 'unclassified') props.onKind(null);
        }}>
          <SelectTrigger id={id + '-kind'} aria-required={!props.editing}>
            <SelectValue placeholder="Choisir un type" />
          </SelectTrigger>
          <SelectContent>
            {props.editing && <SelectItem value="unclassified">À classer</SelectItem>}
            <SelectItem value="preparation">Préparation ou accompagnement</SelectItem>
            <SelectItem value="complete_dish">Plat complet</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">Une préparation peut être associée à d’autres fiches pour former un plat.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor={id + '-servings'}>Portions</Label>
          <Input id={id + '-servings'} type="number" min={1} step={1} inputMode="numeric"
            placeholder="4" value={servings} disabled={disabled}
            onChange={event => {
              const value = event.target.valueAsNumber;
              if (!event.target.value) onServings('');
              else if (Number.isSafeInteger(value) && value > 0) onServings(value);
            }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor={id + '-status'}>Statut</Label>
          <Select disabled={disabled} value={status} onValueChange={value => onStatus(value as RecipeStatus)}>
            <SelectTrigger id={id + '-status'}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Brouillon</SelectItem>
              <SelectItem value="tested">Testé</SelectItem>
              <SelectItem value="validated">Validé</SelectItem>
              <SelectItem value="archived">Archivé</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={id + '-season'}>Saison</Label>
          <Select disabled={disabled} value={season || 'none'} onValueChange={value => onSeason(value === 'none' ? '' : value)}>
            <SelectTrigger id={id + '-season'} className="capitalize"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Aucune</SelectItem>
              {SEASONS.map(item => <SelectItem key={item} value={item} className="capitalize">{item}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium">Tags nutritionnels · {tags.length} / 3</legend>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tags.map(tag => (
              <Button key={tag} type="button" disabled={disabled} variant="ghost"
                aria-label={'Retirer le tag ' + tag} onClick={() => onTags(tags.filter(t => t !== tag))}
                className="h-auto min-h-11 max-w-full whitespace-normal rounded-full bg-muted px-3 text-primary hover:bg-primary/10">
                <span className="[overflow-wrap:anywhere]">{tag}</span><X aria-hidden="true" />
              </Button>
            ))}
          </div>
        )}
        {tags.length < 3 && (
          <Select disabled={disabled} value="" onValueChange={tag => {
            if (tag && !tags.includes(tag)) onTags([...tags, tag]);
          }}>
            <SelectTrigger aria-label="Ajouter un tag nutritionnel"><SelectValue placeholder="Ajouter un tag…" /></SelectTrigger>
            <SelectContent>
              {AVAILABLE_TAGS.filter(tag => !tags.includes(tag)).map(tag => (
                <SelectItem key={tag} value={tag}>{tag}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </fieldset>
    </div>
  );
}
