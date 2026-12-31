import { useState, useEffect, useRef } from 'react';
import { CookidooSettingsContent } from '@/components/profile/CookidooSettingsContent';
import { UtensilsCrossed, Loader2, ExternalLink, Check, ChevronRight } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCookidooConnector } from '@/hooks/useCookidooConnector';
import { useCookidooExport, CookidooError } from '@/hooks/useCookidooExport';
import { CookidooActivity } from './CookidooActivity';
import { useCookidooClock } from '@/hooks/useCookidooClock';
import { cookidooPhase, cookidooErrorMessage, COOKIDOO_WARNINGS } from '@/lib/cookidoo-messages';

interface Props { recipeId: string; open?: boolean; onOpenChange?: (open: boolean) => void; showTrigger?: boolean | 'external'; returnFocus?: { current: HTMLButtonElement | null } }
export function ExportToCookidooButton({ recipeId, open: controlledOpen, onOpenChange, showTrigger = true, returnFocus }: Props) {
  const { status } = useCookidooConnector();
  const flow = useCookidooExport(recipeId, status.data?.configured === true);
  const { adaptation, job, refresh } = flow;
  const [internalOpen, setInternalOpen] = useState(false);
  const [water, setWater] = useState('');
  const [clarifications, setClarifications] = useState('');
  const [replaceJob, setReplaceJob] = useState<string | null>(null);
  const [recreateJob, setRecreateJob] = useState<string | null>(null);
  const [absentJob, setAbsentJob] = useState<string | null>(null);
  const replaceRemote = job?.status === 'failed' && job.error_code === 'remote_changed' && replaceJob === job.id;
  const recreateRemote = job?.status === 'failed' && ['destination_missing', 'partial_created'].includes(job.error_code ?? '') && recreateJob === job.id;
  const confirmedAbsent = job?.status === 'unknown' && absentJob === job.id;
  const [lastError, setLastError] = useState<string | null>(null);
  const notified = useRef(new Set<string>());
  const open = controlledOpen ?? internalOpen;
  const setOpen = (value: boolean) => { if (controlledOpen === undefined) setInternalOpen(value); onOpenChange?.(value); };
  const checking = !!flow.recovering || !!flow.check.isPending;
  const busy = checking || flow.prepare.isPending || flow.send.isPending || adaptation?.status === 'preparing' || job?.status === 'pending';

  const adapting = flow.prepare.isPending || adaptation?.status === 'preparing';
  const sending = checking || flow.send.isPending || job?.status === 'pending';
  const now = useCookidooClock(!!adaptation?.retry_at);
  const cooldown = adaptation?.error_code === 'preparation_rate_limited' && !!adaptation.retry_at && Date.parse(adaptation.retry_at) > now;

  useEffect(() => { if (open && status.data?.configured && !flow.unavailable) void refresh(); }, [open, refresh, status.data?.configured, flow.unavailable]);

  // Un ancien succès reste consultable sur la fiche sans masquer la recette.
  const pendingJob = useRef<string | null>(null);
  useEffect(() => {
    if (!job) return;
    if (job.status === 'pending' || (job.status === 'unknown' && checking)) { pendingJob.current = job.id; return; }
    if (notified.current.has(job.id + job.status)) return;
    if (!open && job.status === 'success' && pendingJob.current !== job.id && !job.warnings?.some(w => !['no_image', 'image_not_transferred'].includes(w))) {
      notified.current.add(job.id + job.status);
      return;
    }
    notified.current.add(job.id + job.status);
    const seenKey = `cookidoo-notified:${job.id}:${job.status}`;
    try {
      if (sessionStorage.getItem(seenKey)) return;
      sessionStorage.setItem(seenKey, '1');
    } catch { /* La déduplication locale reste disponible en navigation privée. */ }
    if (job.status === 'success') {
      const important = (job.warnings ?? []).filter(w => !['no_image', 'image_not_transferred'].includes(w));
      const notify = important.length ? toast.warning : toast.success;
      notify(important.length ? 'Recette envoyée, des points sont à vérifier' : job.updated ? 'Recette mise à jour sur Cookidoo' : 'Recette disponible sur Cookidoo', {
        description: important.length ? 'Vérifiez les détails de l’envoi avant de cuisiner.' : 'Retrouvez-la dans « Mes recettes créées » pour la cuisiner.',
        action: job.cookidoo_url ? { label: 'Ouvrir Cookidoo', onClick: () => window.open(job.cookidoo_url!, '_blank', 'noopener,noreferrer') } : undefined,
      });
    } else if (job.status === 'unknown') {
      toast.warning('Le résultat de l’envoi n’est pas encore confirmé', { description: 'Consultez Cookidoo avant de relancer.' });
    } else {
      toast.error('La recette n’a pas pu être envoyée', { description: cookidooErrorMessage(job.error_code) });
    }
  }, [checking, job, open]);

  async function perform(action: () => Promise<unknown>, title: string) {
    setLastError(null);
    try { await action(); }
    catch (error) {
      const message = cookidooErrorMessage(error instanceof CookidooError ? error.code : null);
      setLastError(message);
      toast.error(title, { description: message });
    }
  }
  const summary = job?.status === 'pending' ? cookidooPhase(job.phase)[1] + '…'
    : adaptation?.status === 'preparing' ? 'Adaptation pour votre TM7…'
    : job?.status === 'unknown' ? 'Résultat de l’envoi à vérifier'
    : job?.status === 'success' ? (job.adaptation_id && job.adaptation_id !== adaptation?.id ? 'Version précédente disponible sur Cookidoo' : 'Disponible sur Cookidoo')
    : job?.status === 'failed' ? 'Envoi à reprendre'
    : adaptation?.status === 'needs_input' ? 'Précisions nécessaires'
    : adaptation?.status === 'failed' ? 'Adaptation à reprendre'
    : adaptation?.status === 'ready' ? 'Version Cookidoo prête' : null;
  const sent = job?.status === 'success' && !!adaptation && job.adaptation_id === adaptation.id;
  const connecting = !status.isLoading && !status.isError && !status.data?.configured;
  const current = sending || sent || job?.status === 'unknown' ? 2 : adaptation?.status === 'ready' ? 1 : 0;

  const loading = status.isLoading || flow.isLoading;
  const unavailable = status.isError || flow.error || flow.unavailable || lastError;
  const times = adaptation?.attempt_times ?? [];
  const correction = times.length > 1 ? `Correction ${times.length - 1} sur ${adaptation?.max_corrections}` : null;
  const canStart = !loading && !unavailable && !busy && !cooldown && status.data?.configured &&
    ((!adaptation && (!job || flow.hasDestination)) || adaptation?.status === 'failed') && job?.status !== 'unknown' && job?.status !== 'failed';
  const review = adaptation?.status === 'ready' && !sent;
  const label = loading ? 'Chargement de Cookidoo…'
    : status.isError ? 'Vérifier la connexion Cookidoo'
    : connecting ? 'Connecter Cookidoo'
    : sending ? checking ? 'Vérification de l’envoi…' : 'Envoi vers Cookidoo…'
    : adapting ? 'Adaptation en cours…'
    : unavailable ? 'Vérifier l’état de Cookidoo'
    : job?.status === 'unknown' || job?.status === 'failed' ? summary
    : cooldown ? 'Adaptation en pause'
    : adaptation?.status === 'needs_input' ? 'Une précision nécessaire'
    : adaptation?.status === 'failed' ? 'Réessayer l’adaptation'
    : review ? 'Version Cookidoo prête'
    : sent ? 'Disponible sur Cookidoo'
    : flow.hasDestination ? 'Mettre à jour Cookidoo'
    : summary ?? 'Adapter pour Cookidoo';
  const hint = adapting ? correction ?? 'Vous pouvez quitter cette page'
    : sending ? 'Voir la progression'
    : cooldown ? 'Réessayez le ' + new Date(adaptation.retry_at!).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
    : canStart ? 'Copie TM7 · Aucun envoi sans votre accord'
    : review && !unavailable ? 'Vérifier et envoyer'
    : sent ? 'Consulter la version envoyée' : 'Thermomix TM7';
  const Icon = busy || loading ? Loader2 : sent || review ? Check : UtensilsCrossed;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!showTrigger && <DialogTrigger asChild>
        <button type="button" disabled={loading} onClick={event => {
          if (!canStart) return;
          event.preventDefault();
          void perform(() => flow.prepare.mutateAsync({}), 'Adaptation impossible pour le moment');
        }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-[var(--shadow-card)] transition-colors hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Icon className={busy || loading ? 'size-5 motion-safe:animate-spin' : 'size-5'} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1" aria-live="polite">
            <span className="block text-sm font-semibold">{open ? 'Cookidoo' : label}</span>
            <span className="block text-sm text-muted-foreground">{open ? 'Version Thermomix' : hint}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </DialogTrigger>}
      {showTrigger === true && <Tooltip><TooltipTrigger asChild><DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-11 w-11 bg-background/60 backdrop-blur-xs hover:bg-background/80" aria-label={summary ? `Cookidoo : ${summary}` : 'Envoyer vers Cookidoo'}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <UtensilsCrossed className="h-4 w-4" />}
        </Button>
      </DialogTrigger></TooltipTrigger><TooltipContent><p>{summary ?? 'Envoyer vers Cookidoo'}</p></TooltipContent></Tooltip>}
      <DialogContent onCloseAutoFocus={event => {
        if (returnFocus?.current) {
          event.preventDefault();
          returnFocus.current.focus({ preventScroll: true });
        }
      }} className="max-w-xl gap-0 p-0 [&_button]:whitespace-normal [&_button]:min-h-11 [&_button]:h-auto">
        <DialogHeader className="border-b bg-muted/40 p-4 text-left sm:p-6">
          <p className="mb-2 flex min-h-7 items-center gap-2 pr-10 text-xs font-medium text-primary"><UtensilsCrossed className="size-4" aria-hidden="true" /> Thermomix TM7</p>
          <DialogTitle className="text-balance font-serif text-2xl leading-tight">
            {connecting ? 'Connecter Cookidoo' : sent ? 'Version envoyée' : 'Envoyer vers Cookidoo'}
          </DialogTitle>
          <DialogDescription className={connecting ? 'sr-only' : 'pt-1 leading-relaxed'}>
            {connecting ? 'Renseignez les identifiants de votre compte Cookidoo.' : 'Votre recette dans le Livre reste inchangée.'}
          </DialogDescription>
          {status.data?.configured && <ol aria-label="Étapes de l’envoi" className="grid grid-cols-3 gap-1 pt-3 text-xs sm:text-sm">
            {['Adapter', 'Vérifier', 'Envoyer'].map((label, index) => {
              return <li key={label} aria-current={index === current ? 'step' : undefined} className={`flex flex-col items-center gap-1 rounded-xl py-1 font-medium sm:flex-row sm:justify-center sm:gap-2 ${index <= current ? 'text-primary' : 'text-muted-foreground'}`}>
                <span className={`flex size-6 items-center justify-center rounded-full border ${index <= current ? 'border-primary/30 bg-primary/10' : 'border-border'}`}>
                  {index < current || sent ? <Check className="size-3" aria-hidden="true" /> : index + 1}
                </span>{label}
              </li>;
            })}
          </ol>}
        </DialogHeader>
        {status.isLoading || flow.isLoading ? <p role="status" className="grimoire-loading flex items-center gap-3 p-6 text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" /> Chargement de Cookidoo…
        </p> : status.isError ? <div role="alert" className="space-y-3 p-4">
          <p>Impossible de vérifier votre compte Cookidoo.</p>
          <Button variant="outline" onClick={() => void status.refetch()}>Réessayer</Button>
        </div> : !status.data?.configured ? <div className="p-4 sm:p-6">
          <CookidooSettingsContent />
        </div> : <div className="space-y-4 p-4 text-sm leading-relaxed sm:p-6">
          {(adapting || sending) && <CookidooActivity key={sending ? `send-${job?.id ?? "starting"}` : `prepare-${adaptation?.id ?? "starting"}`} sending={sending} phase={flow.send.isPending ? 'sending' : job?.phase} recovering={checking || !!job?.recovered_at} startedAt={adapting ? adaptation?.started_at : flow.send.isPending ? undefined : job?.created_at} />}
          {times.length > 0 && <details>
            <summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">Historique des tentatives{adapting && correction ? ' · ' + correction : ''}</summary>
            <ol className="space-y-2">{times.map((time, index) => <li className="flex justify-between gap-2" key={index}>
              <span>{index ? 'Correction automatique ' + index : 'Première adaptation'}</span>
              <time dateTime={time}>{new Date(time).toLocaleTimeString('fr-FR')}</time>
            </li>)}</ol>
            <p className="mt-2 text-muted-foreground">Seule une adaptation réussie compte dans votre limite quotidienne. Les corrections sont incluses.</p>
          </details>}
          {summary && !adapting && !sending && <p role="status" aria-live="polite" className="font-medium text-primary">{summary}</p>}
          {!sending && !adapting && job && ['unknown', 'failed'].includes(job.status) && job.phase && <p className="text-muted-foreground">Dernière étape · {cookidooPhase(job.phase)[1]}</p>}
          {job?.status === 'success' && job.recovered_at && <p className="text-muted-foreground">Envoi confirmé après une interruption. La même recette a été conservée.</p>}
          {flow.unavailable && <p role="alert">{cookidooErrorMessage('backend_updating')}</p>}
          {(lastError || flow.error) && <div role="alert" className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3"><p>{lastError ?? cookidooErrorMessage('connection_unknown')}</p><Button variant="outline" onClick={() => void flow.refresh()}>Actualiser l’état</Button></div>}
          {adaptation?.status === 'ready' && adaptation.reused && <p className="text-muted-foreground">Aucune nouvelle adaptation n’est nécessaire.</p>}
          {adaptation?.recipe && <div className="space-y-2 rounded-2xl border bg-muted/25 p-3 sm:p-4">
            <p className="font-serif text-xl leading-tight">{adaptation.recipe.title}</p>
            <p className="text-sm text-muted-foreground">
              {adaptation.recipe.servings ? `${adaptation.recipe.servings} portion${adaptation.recipe.servings > 1 ? 's' : ''} · ` : ''}
              {adaptation.guided_steps} étape{adaptation.guided_steps === 1 ? '' : 's'} avec commandes TM7 sur {adaptation.recipe.steps.length}
            </p>
            {adaptation.changes.length > 0 && <details><summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">Ce qui a été adapté</summary><ul className="list-disc space-y-1 pl-5">{adaptation.changes.map((s, i) => <li key={i}>{s}</li>)}</ul></details>}
            <details><summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">Ingrédients et mesures</summary><ul className="list-disc space-y-1 pl-5">{adaptation.ingredients.map((s, i) => <li key={i}>{s}</li>)}</ul></details>
            <details><summary className="min-h-11 cursor-pointer py-3 font-medium text-primary">Étapes à envoyer</summary><ol className="list-decimal space-y-3 pl-5">{adaptation.recipe.steps.map(s => <li key={s.order} className="whitespace-pre-line">{s.text}</li>)}</ol></details>
            {adaptation.notes.length > 0 && <ul className="list-disc space-y-1 pl-5">{adaptation.notes.map((s, i) => <li key={i}>{s}</li>)}</ul>}
            <p className="text-muted-foreground">Vérifiez les réglages du TM7 avant de confirmer l’envoi.</p>
          </div>}
          {adaptation?.status === 'needs_input' && <div className="space-y-3 rounded-2xl border bg-muted/30 p-4">
            <p className="font-medium">Une précision manque</p><ul className="list-disc pl-5">{adaptation.blockers.map((s, i) => <li key={i}>{s}</li>)}</ul>
            <Label htmlFor={`water-${recipeId}`}>Eau dans le bol pour produire la vapeur, si nécessaire (ml)</Label><Input id={`water-${recipeId}`} type="number" min="100" max="2000" inputMode="numeric" placeholder={adaptation.request_context?.technical_water_ml ? String(adaptation.request_context.technical_water_ml) : undefined} value={water} onChange={e => setWater(e.target.value)} />
            <Label htmlFor={`clarification-${recipeId}`}>Précisions pour cette version Cookidoo</Label><Textarea id={`clarification-${recipeId}`} maxLength={2000} value={clarifications} onChange={e => setClarifications(e.target.value)} />
            <p>Ces précisions concernent uniquement la copie Cookidoo.</p>
            {adaptation.request_context?.technical_water_ml && <p>Eau déjà précisée : {adaptation.request_context.technical_water_ml} ml.</p>}
            {adaptation.request_context?.clarifications?.map((text, i) => <p key={i}>Précision conservée : {text}</p>)}
            <Button className="w-full" loading={flow.prepare.isPending} disabled={busy || cooldown || (!water && !clarifications.trim())} onClick={() => void perform(() => flow.prepare.mutateAsync({ ...(water ? { technical_water_ml: Number(water) } : {}), clarifications: clarifications.trim() }), 'Adaptation impossible pour le moment')}>Compléter la version</Button>
          </div>}
          {adaptation?.status === 'failed' && (adaptation.error_code === 'preparation_rate_limited' ? <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-4">
            <p role="alert" className="font-medium">Le quota d’adaptation a été atteint.</p>
            <p aria-live="off">{cookidooErrorMessage(adaptation.error_code, adaptation.retry_at, now)}</p>
            {adaptation.retry_at && !cooldown && <p role="status" className="sr-only">Le délai est écoulé. Vous pouvez relancer l’adaptation.</p>}
          </div> : <div role="alert" className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3"><p className="font-medium">L’adaptation n’a pas abouti</p>{adaptation.blockers.length ? <ul className="list-disc pl-5">{adaptation.blockers.map((text, i) => <li key={i}>{text}</li>)}</ul> : <p>{cookidooErrorMessage(adaptation.error_code)}</p>}</div>)}
          {job?.status === 'failed' && <div role="alert" className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3"><p>{cookidooErrorMessage(job.error_code)}</p>
            {job.error_code === 'remote_changed' && <Label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 leading-relaxed"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={replaceRemote} onChange={e => setReplaceJob(e.target.checked ? job.id : null)} />Remplacer les modifications faites dans Cookidoo par cette version.</Label>}
            {['destination_missing', 'partial_created'].includes(job.error_code ?? '') && <Label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 leading-relaxed"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={recreateRemote} onChange={e => setRecreateJob(e.target.checked ? job.id : null)} />J’ai vérifié que la recette précédente est supprimée. Créer une nouvelle recette dans Cookidoo.</Label>}
          </div>}
          {job?.status === 'success' && (job.warnings ?? []).filter(w => w !== 'no_image').length > 0 && <div className="space-y-2"><p className="font-medium">Détails de l’envoi</p><ul className="list-disc pl-5">{job.warnings.filter(w => w !== 'no_image').map(w => <li key={w}>{COOKIDOO_WARNINGS[w] ?? 'Un point de cet envoi reste à vérifier dans Cookidoo.'}</li>)}</ul></div>}
          {!sending && job?.cookidoo_url && <Button asChild variant="outline" className="w-full"><a href={job.cookidoo_url} target="_blank" rel="noopener noreferrer">Ouvrir dans Cookidoo <ExternalLink className="ml-2 h-4 w-4" /></a></Button>}
          {job?.status === 'unknown' ? checking ? null : <div className="space-y-3">
            <p>{cookidooErrorMessage('result_unknown')}</p><Button variant="outline" disabled={flow.check.isPending} onClick={() => void perform(() => flow.check.mutateAsync(), 'Envoi encore à vérifier')}>{job.cookidoo_recipe_id && job.can_recover ? 'Vérifier et reprendre' : 'Vérifier l’envoi'}</Button>
            <Label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 leading-relaxed"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={confirmedAbsent} onChange={e => setAbsentJob(e.target.checked ? job.id : null)} />J’ai vérifié dans Cookidoo : cette tentative n’a créé ni modifié de recette.</Label>
            <Button variant="outline" disabled={!confirmedAbsent || flow.acknowledgeAbsent.isPending} onClick={() => void perform(() => flow.acknowledgeAbsent.mutateAsync(), 'Vérification impossible')}>Confirmer l’absence d’envoi</Button>
          </div> : adaptation?.status === 'ready' ? <Button className="h-auto min-h-11 w-full whitespace-normal" disabled={busy || flow.isRefreshing || flow.unavailable || (job?.error_code === 'remote_changed' && !replaceRemote) || (['destination_missing', 'partial_created'].includes(job?.error_code ?? '') && !recreateRemote)} onClick={() => void perform(() => flow.send.mutateAsync({ replace_remote: replaceRemote, recreate_remote: recreateRemote }), 'L’envoi n’a pas pu être confirmé')}>
            {busy ? 'Envoi en cours…' : flow.hasDestination && !recreateRemote ? 'Mettre à jour sur Cookidoo' : 'Envoyer cette version'}
          </Button> : adaptation?.status !== 'needs_input' && <Button className="h-auto min-h-11 w-full whitespace-normal" disabled={busy || cooldown || flow.unavailable} onClick={() => void perform(() => flow.prepare.mutateAsync({}), 'Adaptation impossible pour le moment')}>
            {cooldown ? 'Adaptation bientôt disponible' : busy ? 'Adaptation pour votre TM7…' : adaptation?.status === 'failed' ? 'Réessayer l’adaptation' : 'Préparer la version Cookidoo'}
          </Button>}
          {adaptation?.status === 'ready' && <Button className="w-full" variant="ghost" loading={flow.isRefreshing} disabled={busy} onClick={() => void flow.refresh()}>Actualiser l’aperçu</Button>}
        </div>}
      </DialogContent>
    </Dialog>
  );
}
