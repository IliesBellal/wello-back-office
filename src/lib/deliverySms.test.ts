import { describe, expect, it } from 'vitest';

import { deliverySmsError, previewText, templateToText, textToTemplate } from './deliverySms';

const template = 'Commande #{order_id} en route : {tracking_url}';
const text = 'Commande #[numéro de commande] en route : [lien de suivi]';

describe('texte du SMS de livraison', () => {
  it('traduit les marqueurs dans les deux sens', () => {
    expect(templateToText(template)).toBe(text);
    expect(textToTemplate(text)).toBe(template);
  });

  it("montre un exemple de ce que reçoit le client", () => {
    expect(previewText(text)).toBe('Commande #17 en route : https://scannorder.welloresto.fr/…');
  });
});

describe('deliverySmsError', () => {
  const check = (overrides: Partial<Parameters<typeof deliverySmsError>[0]> = {}) =>
    deliverySmsError({ enabled: true, text, senderName: 'Pizza 57', ...overrides });

  it('accepte un réglage correct, expéditeur vide compris', () => {
    expect(check()).toBeNull();
    expect(check({ senderName: '' })).toBeNull();
  });

  it('demande le lien de suivi', () => {
    expect(check({ text: 'Votre commande arrive' })).toContain('lien de suivi');
  });

  it('refuse un message trop long ou avec des accolades', () => {
    expect(check({ text: text + 'a'.repeat(160) })).toContain('trop long');
    expect(check({ text: `${text} {nom}` })).toContain('accolades');
  });

  it("vérifie le nom d'expéditeur", () => {
    expect(check({ senderName: 'Pizzeria Roma' })).toContain('11 caractères');
    expect(check({ senderName: 'Café' })).toContain('sans accent');
    expect(check({ senderName: '57000' })).toContain('une lettre');
  });

  it("n'empêche jamais d'éteindre", () => {
    expect(check({ enabled: false, text: '', senderName: "Chez l'Ami" })).toBeNull();
  });
});
