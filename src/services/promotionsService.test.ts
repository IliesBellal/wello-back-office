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

describe('transformPromotionForAPI — canaux de vente', () => {
  it('envoie la sélection de canaux telle quelle', () => {
    expect(transformPromotionForAPI({ channels: ['POS', 'KIOSK'] }).channels).toEqual(['POS', 'KIOSK']);
  });

  it('liste vide = tous les canaux (envoyée, pour retirer une limitation)', () => {
    expect(transformPromotionForAPI({ channels: [] }).channels).toEqual([]);
  });

  it('champ absent = canaux inchangés (rien envoyé)', () => {
    expect('channels' in transformPromotionForAPI({ name: 'x' })).toBe(false);
  });
});
