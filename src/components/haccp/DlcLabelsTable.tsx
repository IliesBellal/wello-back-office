import { KeyboardEvent, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  HaccpComponent,
  HaccpConservation,
  getHaccpComponents,
  updateHaccpComponentConservation,
} from '@/services/haccpService';
import {
  CONSERVATION_TYPE_OPTIONS,
  ConservationDraft,
  filterHaccpComponents,
  isConservationIncomplete,
  parseConservationDraft,
  sameConservation,
  toConservationDraft,
} from '@/utils/conservation';
import { sanitizeTemperatureInput } from '@/utils/temperatureInputUtils';

const SELECT_CLASS =
  'h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type SaveState = 'idle' | 'saving' | 'saved';

interface DlcLabelRowProps {
  component: HaccpComponent;
  onSave: (componentId: string, value: HaccpConservation) => Promise<void>;
}

/**
 * Une ligne s'enregistre quand on quitte un champ (ou Entrée) ; Échap annule.
 * Une saisie incohérente reste affichée sans partir au serveur : on peut ainsi
 * changer le minimum puis le maximum.
 */
export const DlcLabelRow = memo(({ component, onSave }: DlcLabelRowProps) => {
  const [draft, setDraft] = useState<ConservationDraft>(() => toConservationDraft(component));
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const confirmed = useRef<HaccpConservation>(component);
  const requested = useRef<HaccpConservation>(component);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const skipBlur = useRef(false);

  const commit = (next: ConservationDraft) => {
    const parsed = parseConservationDraft(next);
    if (parsed.error !== undefined) {
      setError(parsed.error);
      return;
    }
    setError(null);
    // « 3, » ou « 007 » redeviennent « 3 » et « 7 ».
    setDraft(toConservationDraft(parsed.value));
    const value = parsed.value;
    if (sameConservation(value, requested.current)) return;

    requested.current = value;
    setSaveState('saving');
    // Enregistrements de la ligne l'un après l'autre : le dernier saisi gagne.
    queue.current = queue.current.then(async () => {
      try {
        await onSave(component.component_id, value);
        confirmed.current = value;
        if (requested.current === value) setSaveState('saved');
      } catch {
        if (requested.current !== value) return;
        requested.current = confirmed.current;
        setDraft(toConservationDraft(confirmed.current));
        setSaveState('idle');
      }
    });
  };

  const handleBlur = () => {
    if (skipBlur.current) {
      skipBlur.current = false;
      return;
    }
    commit(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
    if (event.key === 'Escape') {
      skipBlur.current = true;
      setDraft(toConservationDraft(requested.current));
      setError(null);
      event.currentTarget.blur();
    }
  };

  const inputProps = { onBlur: handleBlur, onKeyDown: handleKeyDown, autoComplete: 'off' };
  const incomplete = draft.days === '';

  return (
    <TableRow>
      <TableCell className="min-w-44 py-2 font-medium">
        {component.name}
        {error && (
          <p role="alert" className="text-xs font-normal text-destructive">
            {error} : non enregistré
          </p>
        )}
      </TableCell>
      <TableCell className="py-2 text-muted-foreground">{component.category}</TableCell>
      <TableCell className="py-2">
        <div className="flex items-center gap-2">
          <Input
            {...inputProps}
            aria-label={`Durée de conservation de ${component.name}, en jours`}
            className={cn('h-9 w-20', incomplete && 'border-amber-500')}
            inputMode="numeric"
            maxLength={4}
            placeholder="—"
            value={draft.days}
            onChange={(e) => setDraft({ ...draft, days: e.target.value.replace(/\D/g, '') })}
          />
          <span className="text-sm text-muted-foreground">jours</span>
        </div>
      </TableCell>
      <TableCell className="py-2">
        <select
          aria-label={`Type de conservation de ${component.name}`}
          className={SELECT_CLASS}
          value={draft.type}
          onChange={(e) => {
            const next = { ...draft, type: e.target.value };
            setDraft(next);
            commit(next);
          }}
        >
          {CONSERVATION_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </TableCell>
      {(['tempMin', 'tempMax'] as const).map((key) => (
        <TableCell key={key} className="py-2">
          <div className="flex items-center gap-2">
            <Input
              {...inputProps}
              aria-label={`Température ${key === 'tempMin' ? 'minimum' : 'maximum'} de ${component.name}`}
              className={cn('h-9 w-20', error && 'border-destructive')}
              maxLength={6}
              placeholder="—"
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: sanitizeTemperatureInput(e.target.value) })}
            />
            <span className="text-sm text-muted-foreground">°C</span>
          </div>
        </TableCell>
      ))}
      <TableCell className="w-10 py-2">
        {saveState === 'saving' && (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Enregistrement" />
        )}
        {saveState === 'saved' && <Check className="h-4 w-4 text-green-600" aria-label="Enregistré" />}
      </TableCell>
    </TableRow>
  );
});

DlcLabelRow.displayName = 'DlcLabelRow';

export const DlcLabelsTable = () => {
  const { toast } = useToast();
  const [components, setComponents] = useState<HaccpComponent[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  // Liste figée à l'activation du filtre : une ligne ne disparaît pas pendant
  // qu'on la complète.
  const [incompleteIds, setIncompleteIds] = useState<Set<string> | null>(null);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      setComponents(await getHaccpComponents());
    } catch {
      setLoadFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = useCallback(
    async (componentId: string, value: HaccpConservation) => {
      try {
        await updateHaccpComponentConservation(componentId, value);
      } catch (error) {
        toast({
          title: 'Erreur',
          description: "La modification n'a pas été enregistrée.",
          variant: 'destructive',
        });
        throw error;
      }
      setComponents(
        (current) =>
          current?.map((item) => (item.component_id === componentId ? { ...item, ...value } : item)) ?? null
      );
    },
    [toast]
  );

  const categories = useMemo(
    () => [...new Set((components ?? []).map((component) => component.category))],
    [components]
  );
  const incomplete = useMemo(() => (components ?? []).filter(isConservationIncomplete), [components]);
  const visible = useMemo(
    () => filterHaccpComponents(components ?? [], { search, category, ids: incompleteIds }),
    [components, search, category, incompleteIds]
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Étiquettes DLC</CardTitle>
        <CardDescription>
          Ces informations servent à imprimer les étiquettes : la durée donne la DLC après ouverture. Chaque
          modification s’enregistre dès que vous quittez le champ.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadFailed ? (
          <div className="flex items-center gap-3">
            <p className="text-sm text-muted-foreground">Impossible de charger les ingrédients.</p>
            <Button variant="outline" size="sm" onClick={load}>
              Réessayer
            </Button>
          </div>
        ) : components === null ? (
          [1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-9 pl-9"
                  placeholder="Rechercher un ingrédient"
                  aria-label="Rechercher un ingrédient"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                aria-label="Filtrer par catégorie"
                className={SELECT_CLASS}
                value={category ?? ''}
                onChange={(e) => setCategory(e.target.value || null)}
              >
                <option value="">Toutes les catégories</option>
                {categories.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                className="h-9"
                variant={incompleteIds ? 'default' : 'outline'}
                aria-pressed={incompleteIds !== null}
                onClick={() =>
                  setIncompleteIds(
                    incompleteIds ? null : new Set(incomplete.map((component) => component.component_id))
                  )
                }
              >
                À compléter ({incomplete.length})
              </Button>
            </div>

            {visible.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun ingrédient à afficher.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ingrédient</TableHead>
                    <TableHead>Catégorie</TableHead>
                    <TableHead>Durée après ouverture</TableHead>
                    <TableHead>Conservation</TableHead>
                    <TableHead>Temp. min</TableHead>
                    <TableHead>Temp. max</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((component) => (
                    <DlcLabelRow key={component.component_id} component={component} onSave={handleSave} />
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};
