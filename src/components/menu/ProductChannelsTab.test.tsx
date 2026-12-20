import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import type { Product } from '@/types/menu';
import { ProductChannelsTab } from './ProductChannelsTab';

const product = {
  product_id: 'p1',
  name: 'Pizza',
  price: 1250,
  price_take_away: 1200,
  price_delivery: 1400,
  available_in: true,
  available_take_away: true,
  available_delivery: false,
  is_available_on_sno: true,
} as unknown as Product;

const noop = () => {};
const render = (props: Partial<Parameters<typeof ProductChannelsTab>[0]> = {}) =>
  renderToStaticMarkup(
    <ProductChannelsTab
      product={product}
      isEditMode
      formData={product}
      setFormData={noop}
      priceDisplayValues={{ price: '12,50', price_take_away: '12,00', price_delivery: '14,00' }}
      setPriceDisplayValues={noop}
      tvaSelection={{ in: '1', takeAway: '1', delivery: '' }}
      setTvaSelection={noop}
      tvaRates={{ in: [], takeAway: [], delivery: [] }}
      tvaLabels={{ in: '10%', takeAway: '10%', delivery: '—' }}
      invalidTva={{ in: false, takeAway: false, delivery: false }}
      platforms={{ uberEats: false, deliveroo: false, kiosks: false }}
      {...props}
    />,
  );

describe('ProductChannelsTab', () => {
  it('replie les modes non vendus', () => {
    const html = render();
    expect(html).toContain('id="product-price"');
    expect(html).not.toContain('id="product-price_delivery"');
    expect(html).toContain('Non vendu');
  });

  it('rouvre un mode non vendu dont la TVA manque', () => {
    const html = render({ invalidTva: { in: false, takeAway: false, delivery: true } });
    expect(html).toContain('id="product-price_delivery"');
    expect(html).toContain('La TVA livraison est requise, même si ce mode');
  });

  it("ne propose que les plateformes ouvertes à l'établissement", () => {
    expect(render()).not.toContain('Uber Eats');
    expect(render({ platforms: { uberEats: true, deliveroo: false, kiosks: true } })).toMatch(/Uber Eats[\s\S]*Borne de commande/);
  });

  it('ne montre aucune case en consultation', () => {
    const html = render({ isEditMode: false });
    expect(html).not.toContain('role="checkbox"');
    expect(html.replace(/[\u00a0\u202f]/g, ' ')).toContain('12,50 € · TVA 10%');
  });
});
