import { useMemo, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { LoyaltySelectionProduct } from '@/services/customersService';

interface ProductChecklistProps {
  products: LoyaltySelectionProduct[];
  selected: string[];
  onChange: (selected: string[]) => void;
  loading?: boolean;
  placeholder?: string;
}

/** Liste de produits à cocher, avec recherche (produits offerts d'une récompense). */
export function ProductChecklist({ products, selected, onChange, loading, placeholder }: ProductChecklistProps) {
  const [search, setSearch] = useState('');
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? products.filter((p) => p.name.toLowerCase().includes(term)) : products;
  }, [products, search]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]);

  return (
    <div className="space-y-2">
      <Input
        placeholder={placeholder ?? 'Rechercher un produit...'}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border p-2">
        {loading && <p className="text-sm text-muted-foreground">Chargement des produits...</p>}
        {!loading && visible.length === 0 && <p className="text-sm text-muted-foreground">Aucun produit.</p>}
        {!loading &&
          visible.map((product) => (
            <label key={product.id} className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox checked={selected.includes(product.id)} onCheckedChange={() => toggle(product.id)} />
              <span>{product.name}</span>
            </label>
          ))}
      </div>
      {selected.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {selected.length} produit{selected.length > 1 ? 's' : ''} sélectionné{selected.length > 1 ? 's' : ''}
        </p>
      )}
    </div>
  );
}
