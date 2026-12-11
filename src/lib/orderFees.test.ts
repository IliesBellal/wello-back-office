import { describe, expect, it } from 'vitest';

import type { OrderFee } from '@/services/ordersService';

import { extraOrderFees, orderFeeLabel } from './orderFees';

const noShow: OrderFee = { id: 9, type: 'no_show', label: 'Frais de non-présentation', amount: 3000, tva_rate: 10 };

describe('extraOrderFees', () => {
  it('exclut la livraison, affichée par delivery_fees', () => {
    const delivery: OrderFee = { id: 1, type: 'delivery', label: 'Frais de livraison', amount: 250 };
    expect(extraOrderFees([delivery, noShow])).toEqual([noShow]);
  });

  it('tolère un champ absent ou une API sans frais', () => {
    expect(extraOrderFees(undefined)).toEqual([]);
    expect(extraOrderFees(null)).toEqual([]);
    expect(extraOrderFees([])).toEqual([]);
  });

  it('ignore un montant nul ou absent', () => {
    expect(extraOrderFees([{ ...noShow, amount: 0 }])).toEqual([]);
  });
});

describe('orderFeeLabel', () => {
  it("garde le libellé de l'API", () => {
    expect(orderFeeLabel(noShow)).toBe('Frais de non-présentation');
  });

  it('libellé vide : libellé du type', () => {
    expect(orderFeeLabel({ ...noShow, label: '' })).toBe('Frais de non-présentation');
    expect(orderFeeLabel({ ...noShow, type: 'service', label: ' ' })).toBe('Frais');
  });
});
