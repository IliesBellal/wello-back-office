import { describe, expect, it } from 'vitest';

import { PREVIEW_LINK, previewParts, smsBillingText, templateToText } from './deliverySms';

const template = 'Commande #{order_id} en route : {tracking_url}';

describe('texte du SMS de livraison', () => {
  it('remplace les marqueurs par des mots simples', () => {
    expect(templateToText(template)).toBe('Commande #[numéro de commande] en route : [lien de suivi]');
  });

  it('donne le SMS tel que le client le voit', () => {
    expect(previewParts(template)).toEqual([
      { text: 'Commande #17 en route : ', isLink: false },
      { text: PREVIEW_LINK, isLink: true },
    ]);
  });
});

describe('smsBillingText', () => {
  it('donne le prix et un exemple', () => {
    expect(smsBillingText(7)).toBe(
      'Chaque SMS envoyé est facturé 0,07 € à votre établissement. Pour 100 livraisons : 7,00 €.',
    );
  });

  it('annonce la facturation même sans prix', () => {
    expect(smsBillingText()).toContain('facturé');
  });
});
