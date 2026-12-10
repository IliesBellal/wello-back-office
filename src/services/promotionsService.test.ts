import { describe, expect, it } from 'vitest';

import { transformPromotionForAPI } from './promotionsService';

describe('transformPromotionForAPI — prix individuels', () => {
  it('0 € (produit offert) part à 0, un prix non saisi à null', () => {
    const payload = transformPromotionForAPI({
      product_ids: ['10', '11', '12'],
      product_prices: { '10': 0, '11': 450 },
    });
    expect(payload.products).toEqual([
      { product_id: '10', new_price: 0 },
      { product_id: '11', new_price: 450 },
      { product_id: '12', new_price: null },
    ]);
  });
});
