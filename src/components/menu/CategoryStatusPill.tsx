import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PRODUCT_STATUS_HINTS, ProductStatus } from '@/types/menu';
import { Check, Loader2 } from 'lucide-react';
import { PRODUCT_STATUS_LABELS } from './productFilters';

// Une catégorie est au menu ou retirée (booléen côté API) : seuls ces deux
// statuts produits ont un sens ici. Mêmes couleurs que dans ProductsTable.
type CategoryStatus = Extract<ProductStatus, 'available' | 'removed_from_menu'>;

const STATUS_ORDER: CategoryStatus[] = ['available', 'removed_from_menu'];

const STATUS_COLORS: Record<CategoryStatus, { color: string; dot: string }> = {
  available: { color: 'bg-green-100 text-green-800', dot: 'bg-green-500' },
  removed_from_menu: { color: 'bg-gray-100 text-gray-800', dot: 'bg-gray-500' },
};

interface CategoryStatusPillProps {
  categoryName: string;
  available: boolean;
  isUpdating: boolean;
  onChange: (available: boolean) => void;
}

/** Pastille de statut cliquable, comme celle du tableau des produits. */
export const CategoryStatusPill = ({ categoryName, available, isUpdating, onChange }: CategoryStatusPillProps) => {
  const current: CategoryStatus = available ? 'available' : 'removed_from_menu';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={isUpdating}>
        <button
          type="button"
          disabled={isUpdating}
          className="inline-flex disabled:cursor-default"
          aria-label={`Statut de la catégorie ${categoryName} : ${PRODUCT_STATUS_LABELS[current]}`}
        >
          <Badge
            className={`text-xs gap-1.5 whitespace-nowrap cursor-pointer hover:opacity-80 transition-opacity ${STATUS_COLORS[current].color}`}
            variant="outline"
          >
            {isUpdating && <Loader2 className="w-3 h-3 animate-spin" />}
            {PRODUCT_STATUS_LABELS[current]}
          </Badge>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {STATUS_ORDER.map((option) => (
          <DropdownMenuItem
            key={option}
            onClick={() => {
              if (option !== current) onChange(option === 'available');
            }}
            className="flex-col items-stretch gap-0.5 py-2"
          >
            <span className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_COLORS[option].dot}`} />
              <span className="flex-1">{PRODUCT_STATUS_LABELS[option]}</span>
              {option === current && <Check className="w-3.5 h-3.5 shrink-0" />}
            </span>
            <span className="pl-4 text-xs text-muted-foreground">{PRODUCT_STATUS_HINTS[option]}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
