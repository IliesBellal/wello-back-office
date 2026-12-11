import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { GoogleReviewRequestForm } from './GoogleReviewRequestSettings';

vi.mock('@/services/scannorderSeoService', () => ({
  scannorderSeoService: {},
  seoErrorMessage: () => '',
}));

const render = (reviewUrl: string, enabled: boolean, sent30d = 0) =>
  renderToStaticMarkup(<GoogleReviewRequestForm initial={{ reviewUrl, enabled, sent30d }} />);

const switchIsLocked = (html: string) => /<button[^>]*role="switch"[^>]* disabled=""/.test(html);
const switchIsOn = (html: string) => /<button[^>]*role="switch"[^>]*aria-checked="true"/.test(html);

describe('GoogleReviewRequestForm', () => {
  it('sans lien : interrupteur bloqué, test impossible', () => {
    const html = render('', false);
    expect(switchIsLocked(html)).toBe(true);
    expect(html).toContain("Renseignez d&#x27;abord le lien pour laisser un avis.");
    expect(html).toContain('Aucune demande envoyée ces 30 derniers jours.');
  });

  it('lien enregistré et demande active : interrupteur ouvert et allumé', () => {
    const html = render('https://g.page/r/Cabc/review', true, 3);
    expect(switchIsLocked(html)).toBe(false);
    expect(switchIsOn(html)).toBe(true);
    expect(html).toContain('3 demandes envoyées ces 30 derniers jours.');
    expect(html).toContain('commande ou réservation');
  });
});
