import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

interface CombinationsSectionProps {
  /** Combinaisons de l'étage affiché. */
  total: number;
  disabled: number;
  showLinks: boolean;
  onShowLinksChange: (show: boolean) => void;
  hasUnpublishedChanges: boolean;
  tooManyTables: boolean;
  loadFailed: boolean;
  busy: boolean;
  onRecompute: () => void;
  onReload: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Section du panneau latéral : afficher les liens des combinaisons, les recalculer. */
export function CombinationsSection({
  total,
  disabled,
  showLinks,
  onShowLinksChange,
  hasUnpublishedChanges,
  tooManyTables,
  loadFailed,
  busy,
  onRecompute,
  onReload
}: CombinationsSectionProps) {
  return (
    <section aria-label="Combinaisons de tables" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="show-combinations" className="text-sm font-semibold">
          Combinaisons de tables
        </Label>
        <Switch id="show-combinations" checked={showLinks} onCheckedChange={onShowLinksChange} aria-label="Afficher les combinaisons sur le plan" />
      </div>

      {loadFailed ? (
        <div className="flex items-center justify-between gap-2 text-xs text-destructive">
          <span>Impossible de charger les combinaisons.</span>
          <Button type="button" size="sm" variant="outline" className="h-7" onClick={onReload}>
            Réessayer
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {total === 0
            ? 'Aucune combinaison sur cet étage. Sélectionnez 2 ou 3 tables pour les combiner.'
            : `${plural(total, 'combinaison', 'combinaisons')} sur cet étage${disabled > 0 ? ` (${disabled} désactivée${disabled > 1 ? 's' : ''})` : ''}. Cliquez sur un lien pour la modifier.`}
        </p>
      )}

      {hasUnpublishedChanges && (
        <p className="text-xs text-amber-700 dark:text-amber-500">Les combinaisons seront mises à jour à la publication du plan.</p>
      )}
      {tooManyTables && (
        <p className="text-xs text-amber-700 dark:text-amber-500">
          Une salle compte trop de tables pour proposer des combinaisons d’elle-même : sélectionnez les tables à combiner.
        </p>
      )}

      <Button type="button" size="sm" variant="outline" className="gap-2" disabled={busy || hasUnpublishedChanges} onClick={onRecompute}>
        <RefreshCw className="h-4 w-4" />
        Recalculer
      </Button>
    </section>
  );
}
