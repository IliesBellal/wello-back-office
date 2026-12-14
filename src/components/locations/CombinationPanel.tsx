import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { combinationName } from '@/lib/floorplan/combinationLinks';
import type { TableCombination } from '@/services/tableCombinationsService';
import { PropertiesShell } from './PropertiesShell';

const MIN_SEATS = 1;
const MAX_SEATS = 999;

interface CombinationPanelProps {
  /** Combinaisons du lien cliqué (au moins une). */
  combinations: TableCombination[];
  names: ReadonlyMap<string, string>;
  busy: boolean;
  onUpdate: (id: number, patch: { enabled?: boolean; seats?: number }) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}

const placesLabel = (n: number) => `${n} place${n > 1 ? 's' : ''}`;

/** Panneau d'un lien du plan : les combinaisons qui réunissent ces tables, à activer, ajuster ou supprimer. */
export function CombinationPanel({ combinations, names, busy, onUpdate, onDelete, onClose }: CombinationPanelProps) {
  const title =
    combinations.length === 1
      ? `Combinaison ${combinationName(combinations[0], names)} — ${placesLabel(combinations[0].seats)}`
      : 'Combinaisons de ces tables';

  return (
    <PropertiesShell title={title} onClose={onClose}>
      <p className="text-xs text-muted-foreground">
        Tables qu'on rapproche pour un grand groupe. Une combinaison désactivée n'est jamais utilisée pour placer une réservation.
      </p>
      {combinations.map(combination => (
        <CombinationRow
          key={`${combination.id}-${combination.seats}`}
          combination={combination}
          name={combinationName(combination, names)}
          showName={combinations.length > 1}
          busy={busy}
          onUpdate={patch => onUpdate(combination.id, patch)}
          onDelete={() => onDelete(combination.id)}
        />
      ))}
    </PropertiesShell>
  );
}

interface CombinationRowProps {
  combination: TableCombination;
  name: string;
  showName: boolean;
  busy: boolean;
  onUpdate: (patch: { enabled?: boolean; seats?: number }) => void;
  onDelete: () => void;
}

function CombinationRow({ combination, name, showName, busy, onUpdate, onDelete }: CombinationRowProps) {
  const [seats, setSeats] = useState(String(combination.seats));
  const parsed = Number(seats);
  const validSeats = Number.isInteger(parsed) && parsed >= MIN_SEATS && parsed <= MAX_SEATS;
  const seatsChanged = validSeats && parsed !== combination.seats;
  const inputId = `combination-seats-${combination.id}`;
  const switchId = `combination-enabled-${combination.id}`;

  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        {showName && <span className="text-sm font-medium text-foreground">{name}</span>}
        <Badge variant="secondary" className="font-normal">
          {combination.source === 'manual' ? 'Ajoutée à la main' : 'Proposée d’après le plan'}
        </Badge>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={switchId} className="text-sm font-normal">
          Utilisée pour les réservations
        </Label>
        <Switch
          id={switchId}
          checked={combination.enabled}
          disabled={busy}
          onCheckedChange={checked => onUpdate({ enabled: checked })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={inputId}>Places</Label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            type="number"
            inputMode="numeric"
            min={MIN_SEATS}
            max={MAX_SEATS}
            value={seats}
            onChange={e => setSeats(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && seatsChanged && !busy) onUpdate({ seats: parsed });
            }}
            className="h-9"
          />
          <Button type="button" size="sm" variant="outline" disabled={!seatsChanged || busy} onClick={() => onUpdate({ seats: parsed })}>
            Enregistrer
          </Button>
        </div>
        {!validSeats && <p className="text-xs text-destructive">Indiquez un nombre de places entre {MIN_SEATS} et {MAX_SEATS}.</p>}
      </div>

      {combination.source === 'manual' && (
        <Button type="button" size="sm" variant="ghost" className="gap-2 text-destructive hover:text-destructive" disabled={busy} onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
          Supprimer la combinaison
        </Button>
      )}
    </div>
  );
}
