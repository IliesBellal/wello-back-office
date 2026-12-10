import type {
  LoyaltyJourney,
  LoyaltyJourneyStepPayload,
  LoyaltyRewardType,
} from '@/services/customersService';

/** Étape telle que saisie (montants en euros). */
export interface JourneyStepForm {
  label: string;
  orders_required: number;
  reward_type: LoyaltyRewardType;
  /** Euros pour une réduction en montant, % pour un pourcentage. */
  reward_value: number;
  /** Euros. */
  min_order_value: number;
  /** Euros, 0 = sans plafond. */
  max_discount_value: number;
  validity_days: number;
  product_ids: string[];
}

export const MAX_JOURNEY_STEPS = 10;

export const newJourneyStep = (): JourneyStepForm => ({
  label: '',
  orders_required: 1,
  reward_type: 'free_product',
  reward_value: 0,
  min_order_value: 0,
  max_discount_value: 0,
  validity_days: 90,
  product_ids: [],
});

export const journeyStepsFromProgram = (journey?: LoyaltyJourney): JourneyStepForm[] =>
  (journey?.steps ?? []).map((step) => ({
    label: step.label,
    orders_required: step.orders_required,
    reward_type: step.reward_type,
    reward_value: step.reward_type === 'fixed_discount' ? step.reward_value / 100 : step.reward_value,
    min_order_value: step.min_order_value / 100,
    max_discount_value: (step.max_discount_value ?? 0) / 100,
    validity_days: step.validity_days,
    product_ids: step.products.map((p) => p.id),
  }));

const cents = (euros: number) => Math.round((Number.isFinite(euros) ? euros : 0) * 100);

export const journeyStepsToPayload = (steps: JourneyStepForm[]): LoyaltyJourneyStepPayload[] =>
  steps.map((step) => ({
    label: step.label.trim(),
    orders_required: Math.max(1, Math.round(step.orders_required || 1)),
    reward_type: step.reward_type,
    reward_value:
      step.reward_type === 'fixed_discount'
        ? cents(step.reward_value)
        : step.reward_type === 'percent_discount'
          ? Math.round(step.reward_value || 0)
          : 0,
    min_order_value: cents(step.min_order_value),
    ...(step.reward_type === 'percent_discount' && step.max_discount_value > 0
      ? { max_discount_value: cents(step.max_discount_value) }
      : {}),
    validity_days: Math.max(1, Math.round(step.validity_days || 90)),
    product_ids: step.reward_type === 'free_product' ? step.product_ids : [],
  }));

/** Renvoie le premier problème d'un parcours, ou null s'il est valide. */
export const validateJourneySteps = (steps: JourneyStepForm[]): string | null => {
  if (steps.length === 0) return 'Ajoutez au moins une étape au parcours.';
  if (steps.length > MAX_JOURNEY_STEPS) return `Un parcours compte au plus ${MAX_JOURNEY_STEPS} étapes.`;
  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    const n = `Étape ${i + 1}`;
    if (step.reward_type === 'free_product' && step.product_ids.length === 0) return `${n} : choisissez au moins un produit offert.`;
    if (step.reward_type === 'fixed_discount' && !(step.reward_value > 0)) return `${n} : la réduction doit être supérieure à 0 €.`;
    if (step.reward_type === 'percent_discount' && !(step.reward_value > 0 && step.reward_value <= 100))
      return `${n} : le pourcentage doit être entre 1 et 100.`;
  }
  return null;
};

/** Résumé lisible d'une étape : « Entrée offerte », « 5,00 € de réduction », « –10 % ». */
export const describeJourneyStep = (step: { label?: string; reward_type: LoyaltyRewardType; reward_value: number }, valueInCents = true) => {
  if (step.label && step.label.trim()) return step.label.trim();
  if (step.reward_type === 'fixed_discount') {
    const euros = valueInCents ? step.reward_value / 100 : step.reward_value;
    return `${euros.toFixed(2).replace('.', ',')} € de réduction`;
  }
  if (step.reward_type === 'percent_discount') return `–${step.reward_value} %`;
  return 'Produit offert';
};

