import { Plus, Trash2 } from 'lucide-react';

import { ChoiceCard } from '@/components/shared/ChoiceCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { TimeSlot } from '@/types/promotions';
import { isValidTimeSlot, TIME_SLOT_ERROR } from '@/utils/timeSlots';

interface DayTimeSlotsCardProps {
  label: string;
  /** Créneaux du jour : le jour est coché dès qu'il en a au moins un. */
  slots: TimeSlot[];
  onToggle: (checked: boolean) => void;
  onAddSlot: () => void;
  onRemoveSlot: (index: number) => void;
  onChangeSlot: (index: number, field: 'start_time' | 'end_time', value: string) => void;
  onCopyToAll: () => void;
}

/**
 * Un jour d'une promotion ou d'une disponibilité : cocher le jour ouvre ses
 * créneaux horaires, le décocher les supprime.
 */
export const DayTimeSlotsCard = ({
  label,
  slots,
  onToggle,
  onAddSlot,
  onRemoveSlot,
  onChangeSlot,
  onCopyToAll,
}: DayTimeSlotsCardProps) => {
  const enabled = slots.length > 0;

  return (
    <ChoiceCard
      checked={enabled}
      onCheckedChange={onToggle}
      title={label}
      trailing={!enabled && <span className="text-sm leading-5 text-muted-foreground">Non appliqué</span>}
      action={
        enabled && (
          <Button variant="ghost" size="sm" className="h-auto px-2 py-1 text-xs text-primary" onClick={onCopyToAll}>
            Copier à tous
          </Button>
        )
      }
    >
      <div className="space-y-2">
        {slots.map((slot, index) => (
          <div key={index} className="space-y-1">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs">Début</Label>
                <Input
                  type="time"
                  value={slot.start_time}
                  onChange={(e) => onChangeSlot(index, 'start_time', e.target.value)}
                  className="h-8 bg-card text-sm"
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Label className="text-xs">Fin</Label>
                <Input
                  type="time"
                  value={slot.end_time}
                  onChange={(e) => onChangeSlot(index, 'end_time', e.target.value)}
                  className="h-8 bg-card text-sm"
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                aria-label={`Supprimer le créneau ${index + 1} du ${label.toLowerCase()}`}
                onClick={() => onRemoveSlot(index)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {!isValidTimeSlot(slot) && <p className="text-xs text-destructive">{TIME_SLOT_ERROR}</p>}
          </div>
        ))}
        <Button variant="outline" size="sm" className="w-full bg-card" onClick={onAddSlot}>
          <Plus className="mr-2 h-4 w-4" />
          Ajouter un créneau
        </Button>
      </div>
    </ChoiceCard>
  );
};
