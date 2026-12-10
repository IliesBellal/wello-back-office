import { describe, expect, it } from 'vitest';
import {
  describeJourneyStep,
  journeyStepsFromProgram,
  journeyStepsToPayload,
  newJourneyStep,
  validateJourneySteps,
} from './journeySteps';

describe('parcours de récompenses : étapes', () => {
  it('convertit les montants en centimes et garde les produits du seul produit offert', () => {
    const payload = journeyStepsToPayload([
      { ...newJourneyStep(), label: ' Entrée offerte ', product_ids: ['12'] },
      { ...newJourneyStep(), reward_type: 'fixed_discount', reward_value: 5.5, min_order_value: 15, product_ids: ['9'] },
      { ...newJourneyStep(), reward_type: 'percent_discount', reward_value: 10, max_discount_value: 8, orders_required: 2 },
    ]);
    expect(payload[0]).toMatchObject({ label: 'Entrée offerte', reward_value: 0, product_ids: ['12'], validity_days: 90 });
    expect(payload[1]).toMatchObject({ reward_value: 550, min_order_value: 1500, product_ids: [] });
    expect(payload[2]).toMatchObject({ reward_value: 10, max_discount_value: 800, orders_required: 2 });
  });

  it('relit un parcours de l\'API en euros', () => {
    const steps = journeyStepsFromProgram({
      end: 'loop',
      steps: [
        { label: '5 €', orders_required: 1, reward_type: 'fixed_discount', reward_value: 500, min_order_value: 1000, validity_days: 60, products: [] },
      ],
    });
    expect(steps[0]).toMatchObject({ reward_value: 5, min_order_value: 10, validity_days: 60 });
  });

  it('refuse un parcours incomplet', () => {
    expect(validateJourneySteps([])).toMatch(/au moins une étape/);
    expect(validateJourneySteps([newJourneyStep()])).toMatch(/produit offert/);
    expect(validateJourneySteps([{ ...newJourneyStep(), reward_type: 'percent_discount', reward_value: 150 }])).toMatch(/entre 1 et 100/);
    expect(validateJourneySteps([{ ...newJourneyStep(), product_ids: ['1'] }])).toBeNull();
  });

  it('résume une étape', () => {
    expect(describeJourneyStep({ label: 'Dessert offert', reward_type: 'free_product', reward_value: 0 })).toBe('Dessert offert');
    expect(describeJourneyStep({ label: '', reward_type: 'fixed_discount', reward_value: 500 })).toBe('5,00 € de réduction');
    expect(describeJourneyStep({ label: '', reward_type: 'percent_discount', reward_value: 10 })).toBe('–10 %');
  });
});
