import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { CategorizedProductPicker } from '@/components/shared/CategorizedProductPicker';
import { menuService } from '@/services/menuService';
import type { Category } from '@/types/menu';

interface ProductChecklistProps {
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder?: string;
}

// La carte est la même pour tous les sélecteurs ouverts pendant la session de
// la page : une seule lecture.
let categoriesRequest: Promise<Category[]> | null = null;
const loadCategories = (): Promise<Category[]> => {
  if (!categoriesRequest) {
    categoriesRequest = menuService.getMenuData().catch((error) => {
      categoriesRequest = null;
      throw error;
    });
  }
  return categoriesRequest;
};

/**
 * Produits d'une récompense, rangés par catégorie de la caisse avec leur image :
 * une catégorie se coche d'un coup (CategorizedProductPicker), avec recherche.
 */
export function ProductChecklist({ selected, onChange, placeholder }: ProductChecklistProps) {
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadCategories()
      .then((data) => !cancelled && setCategories(data))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-2">
      <Input
        placeholder={placeholder ?? 'Rechercher un produit...'}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="max-h-72 overflow-y-auto pr-1">
        {failed ? (
          <p className="text-sm text-destructive py-4 text-center">Impossible de charger les produits.</p>
        ) : categories === null ? (
          <p className="text-sm text-muted-foreground py-4 text-center">Chargement des produits...</p>
        ) : (
          <CategorizedProductPicker categories={categories} selectedIds={selected} onChange={onChange} search={search} />
        )}
      </div>
    </div>
  );
}
