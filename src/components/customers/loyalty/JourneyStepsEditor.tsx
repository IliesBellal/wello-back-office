import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { LoyaltyRewardType, LoyaltySelectionProduct } from '@/services/customersService';
import { ProductChecklist } from './ProductChecklist';
import { MAX_JOURNEY_STEPS, newJourneyStep, type JourneyStepForm } from './journeySteps';

interface JourneyStepsEditorProps {
  steps: JourneyStepForm[];
  onChange: (steps: JourneyStepForm[]) => void;
  products: LoyaltySelectionProduct[];
  productsLoading?: boolean;
}

/** « Produit offert », « −10 % », « −5 € » : la récompense d'une étape en quelques mots. */
const rewardSummary = (step: JourneyStepForm) =>
  step.reward_type === 'free_product'
    ? 'Produit offert'
    : step.reward_type === 'percent_discount'
      ? `−${step.reward_value || 0} %`
      : `−${step.reward_value || 0} €`;

/** Éditeur des étapes d'un parcours de récompenses (ordre, récompense, validité). */
export function JourneyStepsEditor({ steps, onChange, products, productsLoading }: JourneyStepsEditorProps) {
  // Étapes dépliées (par position). À l'ouverture, seules les étapes encore vides le sont.
  const [open, setOpen] = useState<number[]>(() => steps.flatMap((s, i) => (s.label.trim() ? [] : [i])));
  const toggle = (index: number) => setOpen((o) => (o.includes(index) ? o.filter((i) => i !== index) : [...o, index]));
  const update = (index: number, patch: Partial<JourneyStepForm>) =>
    onChange(steps.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    setOpen((o) => o.map((i) => (i === index ? target : i === target ? index : i)));
    onChange(next);
  };
  const remove = (index: number) => {
    setOpen((o) => o.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)));
    onChange(steps.filter((_, i) => i !== index));
  };
  // Ajouter une étape replie les autres et déplie la nouvelle.
  const add = () => {
    setOpen([steps.length]);
    onChange([...steps, newJourneyStep()]);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Chaque étape est offerte quand le client atteint son nombre de commandes. Le client la découvre à la fin de sa
        commande (« À votre prochaine visite : … ») et l'utilise à la suivante.
      </p>

      {steps.map((step, index) => {
        const isOpen = open.includes(index);
        return (
        <div key={index} className="space-y-3 rounded-md border border-border p-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
              onClick={() => toggle(index)}
              aria-expanded={isOpen}
            >
              {isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
              <span className="text-sm font-semibold">Étape {index + 1}</span>
              {!isOpen && (
                <span className="truncate text-sm text-muted-foreground">
                  {step.label.trim() || 'Sans libellé'} · {rewardSummary(step)} · après {step.orders_required} commande
                  {step.orders_required > 1 ? 's' : ''}
                </span>
              )}
            </button>
            <div className="flex gap-1">
              <Button type="button" size="icon" variant="ghost" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Monter l'étape">
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={index === steps.length - 1}
                onClick={() => move(index, 1)}
                aria-label="Descendre l'étape"
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => remove(index)}
                aria-label="Supprimer l'étape"
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </div>

          {isOpen && (
          <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Libellé affiché au client</Label>
              <Input
                className="mt-1"
                placeholder="Entrée offerte"
                maxLength={80}
                value={step.label}
                onChange={(e) => update(index, { label: e.target.value })}
              />
            </div>
            <div>
              <Label>{index === 0 ? 'Commandes pour l\'obtenir' : 'Commandes après la récompense précédente'}</Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                value={step.orders_required}
                onChange={(e) => update(index, { orders_required: Number.parseInt(e.target.value, 10) || 1 })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {index === 0
                  ? 'Depuis le début du parcours.'
                  : `Comptées à partir de l'étape ${index} (« ${steps[index - 1].label.trim() || 'sans libellé'} »), pas depuis le début.`}
              </p>
            </div>
            <div>
              <Label>Récompense</Label>
              <Select value={step.reward_type} onValueChange={(value: LoyaltyRewardType) => update(index, { reward_type: value })}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free_product">Produit offert</SelectItem>
                  <SelectItem value="fixed_discount">Réduction en euros</SelectItem>
                  <SelectItem value="percent_discount">Réduction en pourcentage</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valable (jours)</Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                value={step.validity_days}
                onChange={(e) => update(index, { validity_days: Number.parseInt(e.target.value, 10) || 90 })}
              />
            </div>
            {step.reward_type !== 'free_product' && (
              <div>
                <Label>{step.reward_type === 'fixed_discount' ? 'Réduction (€)' : 'Réduction (%)'}</Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={0}
                  value={step.reward_value}
                  onChange={(e) => update(index, { reward_value: Number.parseFloat(e.target.value) || 0 })}
                />
              </div>
            )}
            {step.reward_type === 'percent_discount' && (
              <div>
                <Label>Plafond (€, 0 = aucun)</Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={0}
                  value={step.max_discount_value}
                  onChange={(e) => update(index, { max_discount_value: Number.parseFloat(e.target.value) || 0 })}
                />
              </div>
            )}
            <div>
              <Label>Minimum de commande (€)</Label>
              <Input
                className="mt-1"
                type="number"
                min={0}
                value={step.min_order_value}
                onChange={(e) => update(index, { min_order_value: Number.parseFloat(e.target.value) || 0 })}
              />
            </div>
          </div>

          {step.reward_type === 'free_product' && (
            <div>
              <Label>Produits au choix (l'unité la moins chère est offerte)</Label>
              <div className="mt-1">
                <ProductChecklist
                  products={products}
                  loading={productsLoading}
                  selected={step.product_ids}
                  onChange={(ids) => update(index, { product_ids: ids })}
                />
              </div>
            </div>
          )}
          </>
          )}
        </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        disabled={steps.length >= MAX_JOURNEY_STEPS}
        onClick={add}
      >
        <Plus className="mr-2 h-4 w-4" />
        Ajouter une étape
      </Button>
    </div>
  );
}
