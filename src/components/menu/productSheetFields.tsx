import type { ReactNode } from 'react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { TvaRate } from '@/types/menu';

/** Message d'aide sous un champ requis resté vide. */
export const RequiredFieldHint = ({ show, children }: { show: boolean; children: ReactNode }) => {
  if (!show) return null;
  return <p className="mt-1 text-xs font-medium text-destructive">{children}</p>;
};

export const INVALID_FIELD_CLASS = 'border-destructive focus-visible:ring-destructive';

export const TvaRateSelect = ({
  rates,
  value,
  onValueChange,
  invalid = false,
}: {
  rates: TvaRate[];
  value: string;
  onValueChange: (value: string) => void;
  invalid?: boolean;
}) => (
  <Select value={value} onValueChange={onValueChange}>
    <SelectTrigger className={cn('mt-1 h-9 text-sm', invalid && INVALID_FIELD_CLASS)}>
      <SelectValue placeholder="Sélectionner">
        {rates.find((rate) => rate.id.toString() === value)?.label}
      </SelectValue>
    </SelectTrigger>
    <SelectContent>
      {rates.map((rate) => (
        <SelectItem key={rate.id} value={rate.id.toString()}>
          <div className="flex flex-col">
            <span>{rate.label}</span>
            {rate.description && (
              <span className="text-xs text-muted-foreground">{rate.description}</span>
            )}
          </div>
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
