import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Check, Minus, MonitorSmartphone } from 'lucide-react';

import { ChoiceCard } from '@/components/shared/ChoiceCard';
import { PriceInput } from '@/components/shared/PriceInput';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCents } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Product, TvaRate } from '@/types/menu';
import { parsePriceInput, priceToDisplayValue } from '@/utils/priceInputUtils';

import { RequiredFieldHint, TvaRateSelect } from './productSheetFields';

type TvaKey = 'in' | 'takeAway' | 'delivery';
type PriceKey = 'price' | 'price_take_away' | 'price_delivery';
type AvailabilityKey = 'available_in' | 'available_take_away' | 'available_delivery';
type PlatformKey = 'uber_eats' | 'deliveroo';

const SALES_MODES: { tva: TvaKey; price: PriceKey; available: AvailabilityKey; label: string; tvaError: string }[] = [
  { tva: 'in', price: 'price', available: 'available_in', label: 'Sur place', tvaError: 'La TVA sur place est requise.' },
  { tva: 'takeAway', price: 'price_take_away', available: 'available_take_away', label: 'À emporter', tvaError: 'La TVA à emporter est requise.' },
  { tva: 'delivery', price: 'price_delivery', available: 'available_delivery', label: 'Livraison', tvaError: 'La TVA livraison est requise.' },
];

const NOT_SOLD = 'Non vendu';

const Logo = ({ src }: { src: string }) => <img src={src} alt="" className="h-5 w-5 rounded object-contain" />;

const Summary = ({ children }: { children: ReactNode }) => (
  <span className="shrink-0 text-sm leading-5 text-muted-foreground">{children}</span>
);

/** Ligne de consultation : l'état du canal, sans case qui aurait l'air modifiable. */
const ReadOnlyRow = ({ enabled, icon, label, summary }: { enabled: boolean; icon?: ReactNode; label: string; summary?: string }) => {
  const Mark = enabled ? Check : Minus;
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <Mark className={cn('h-4 w-4 shrink-0', enabled ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
      {icon}
      <span className={cn('flex-1', enabled ? 'font-medium text-foreground' : 'text-muted-foreground')}>{label}</span>
      <span className="text-muted-foreground">{enabled ? summary ?? 'Actif' : NOT_SOLD}</span>
    </li>
  );
};

interface ProductChannelsTabProps {
  /** Produit enregistré, lu en consultation. */
  product: Product;
  isEditMode: boolean;
  formData: Partial<Product>;
  setFormData: Dispatch<SetStateAction<Partial<Product>>>;
  priceDisplayValues: Record<PriceKey, string>;
  setPriceDisplayValues: Dispatch<SetStateAction<Record<PriceKey, string>>>;
  tvaSelection: Record<TvaKey, string>;
  setTvaSelection: Dispatch<SetStateAction<Record<TvaKey, string>>>;
  tvaRates: Record<TvaKey, TvaRate[]>;
  /** Taux affichés en consultation (« 10% »). */
  tvaLabels: Record<TvaKey, string>;
  /** Taux manquants à signaler, après une tentative de création. */
  invalidTva: Record<TvaKey, boolean>;
  /** Canaux ouverts à l'établissement : les autres ne sont pas proposés. */
  platforms: { uberEats: boolean; deliveroo: boolean; kiosks: boolean };
}

/**
 * Onglet « Tarif » de la fiche produit, commun au mobile et au bureau : où le
 * produit est vendu, à quel prix et à quelle TVA. Cocher un mode ouvre ses
 * champs. L'API exige les trois TVA à la création, même pour un mode non
 * vendu : une carte décochée dont la TVA manque reste donc ouverte.
 */
export const ProductChannelsTab = ({
  product,
  isEditMode,
  formData,
  setFormData,
  priceDisplayValues,
  setPriceDisplayValues,
  tvaSelection,
  setTvaSelection,
  tvaRates,
  tvaLabels,
  invalidTva,
  platforms,
}: ProductChannelsTabProps) => {
  const platformOptions: { key: PlatformKey; label: string; icon: ReactNode }[] = [
    ...(platforms.uberEats ? [{ key: 'uber_eats' as const, label: 'Uber Eats', icon: <Logo src="/uber_eats_logo.png" /> }] : []),
    ...(platforms.deliveroo ? [{ key: 'deliveroo' as const, label: 'Deliveroo', icon: <Logo src="/deliveroo_logo.png" /> }] : []),
  ];
  const simpleOptions: { key: 'is_available_on_sno' | 'is_available_on_kiosk'; label: string; icon: ReactNode }[] = [
    { key: 'is_available_on_sno', label: 'ScanNOrder', icon: <Logo src="/scannorder_logo.png" /> },
    ...(platforms.kiosks
      ? [{ key: 'is_available_on_kiosk' as const, label: 'Borne de commande', icon: <MonitorSmartphone className="h-5 w-5" /> }]
      : []),
  ];

  const updatePlatform = (key: PlatformKey, patch: { enabled?: boolean; price_override?: number }) =>
    setFormData((prev) => {
      const current = prev.integrations?.[key];
      return {
        ...prev,
        integrations: { ...prev.integrations, [key]: { ...current, id: current?.id || '', ...patch } },
      };
    });

  if (!isEditMode) {
    return (
      <div className="space-y-5">
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Modes de vente</h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {SALES_MODES.map((mode) => (
              <ReadOnlyRow
                key={mode.price}
                enabled={Boolean(product[mode.available])}
                label={mode.label}
                summary={`${formatCents(product[mode.price] || 0)} · TVA ${tvaLabels[mode.tva]}`}
              />
            ))}
          </ul>
        </section>
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Plateformes externes</h3>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {platformOptions.map(({ key, label, icon }) => (
              <ReadOnlyRow
                key={key}
                enabled={Boolean(product.integrations?.[key]?.enabled)}
                icon={icon}
                label={label}
                summary={formatCents(product.integrations?.[key]?.price_override || 0)}
              />
            ))}
            {simpleOptions.map(({ key, label, icon }) => (
              <ReadOnlyRow key={key} enabled={Boolean(product[key])} icon={icon} label={label} />
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Modes de vente</h3>
        <div className="space-y-2">
          {SALES_MODES.map((mode) => {
            const checked = Boolean(formData[mode.available]);
            const invalid = invalidTva[mode.tva];
            const priceId = `product-${mode.price}`;
            return (
              <ChoiceCard
                key={mode.price}
                checked={checked}
                onCheckedChange={(value) => setFormData((prev) => ({ ...prev, [mode.available]: value }))}
                title={mode.label}
                trailing={!checked && <Summary>{NOT_SOLD}</Summary>}
                invalid={invalid}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor={priceId} className="text-xs">Prix (€)</Label>
                    <Input
                      id={priceId}
                      type="text"
                      inputMode="decimal"
                      value={priceDisplayValues[mode.price]}
                      onChange={(e) => {
                        const { value } = e.target;
                        setPriceDisplayValues((prev) => ({ ...prev, [mode.price]: value }));
                        setFormData((prev) => ({ ...prev, [mode.price]: parsePriceInput(value) }));
                      }}
                      onBlur={(e) => {
                        const formatted = priceToDisplayValue(parsePriceInput(e.target.value));
                        setPriceDisplayValues((prev) => ({ ...prev, [mode.price]: formatted }));
                      }}
                      placeholder="0,00"
                      className="mt-1 h-9 bg-card text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Taux TVA</Label>
                    <TvaRateSelect
                      rates={tvaRates[mode.tva]}
                      value={tvaSelection[mode.tva]}
                      onValueChange={(value) => setTvaSelection((prev) => ({ ...prev, [mode.tva]: value }))}
                      invalid={invalid}
                    />
                    <RequiredFieldHint show={invalid}>
                      {checked ? mode.tvaError : `${mode.tvaError.slice(0, -1)}, même si ce mode n'est pas vendu.`}
                    </RequiredFieldHint>
                  </div>
                </div>
              </ChoiceCard>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Plateformes externes</h3>
        <div className="space-y-2">
          {platformOptions.map(({ key, label, icon }) => {
            const checked = Boolean(formData.integrations?.[key]?.enabled);
            const priceId = `product-price-${key}`;
            return (
              <ChoiceCard
                key={key}
                checked={checked}
                onCheckedChange={(value) => updatePlatform(key, { enabled: value })}
                icon={icon}
                title={label}
                trailing={!checked && <Summary>{NOT_SOLD}</Summary>}
              >
                <div className="sm:max-w-[50%]">
                  <Label htmlFor={priceId} className="text-xs">Prix (€)</Label>
                  <PriceInput
                    id={priceId}
                    value={formData.integrations?.[key]?.price_override || 0}
                    valueInCents
                    onChange={(e) => updatePlatform(key, { price_override: parsePriceInput(e.target.value) })}
                    placeholder="0,00"
                    className="mt-1 h-9 bg-card text-sm font-semibold"
                  />
                </div>
              </ChoiceCard>
            );
          })}
          {simpleOptions.map(({ key, label, icon }) => (
            <ChoiceCard
              key={key}
              checked={Boolean(formData[key])}
              onCheckedChange={(value) => setFormData((prev) => ({ ...prev, [key]: value }))}
              icon={icon}
              title={label}
              trailing={!formData[key] && <Summary>{NOT_SOLD}</Summary>}
            />
          ))}
        </div>
      </section>
    </div>
  );
};
