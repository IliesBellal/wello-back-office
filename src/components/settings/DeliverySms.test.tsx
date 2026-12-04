import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import { DeliverySmsForm } from './DeliverySms';
import type { DeliverySmsSettings } from '@/types/settings';

vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ canManageSettings: true }) }));
vi.mock('@/services/settingsService', () => ({ settingsService: {} }));

const render = (overrides: Partial<DeliverySmsSettings> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <DeliverySmsForm
        initial={{
          enabled: true,
          template: 'Suivi : {tracking_url}',
          sender_name: 'Chez Nous',
          premium: true,
          sms_available: true,
          ...overrides,
        }}
      />
    </MemoryRouter>,
  );

// L'attribut seul, ni data-disabled ni les classes « disabled:… ».
const disabledCount = (html: string) => html.split(' disabled=""').length - 1;

describe('DeliverySmsForm', () => {
  it('livraison premium : champs ouverts, sans message', () => {
    const html = render();
    expect(html).toContain('Suivi : [lien de suivi]');
    expect(html).not.toContain('livraison premium');
    expect(disabledCount(html)).toBe(0);
  });

  it("sans livraison premium : champs visibles mais bloqués, bouton vers l'abonnement", () => {
    const html = render({ premium: false });
    expect(html).toContain('Réservé à la livraison premium');
    expect(html).toContain('Voir l&#x27;abonnement');
    expect(html).toContain('Chez Nous');
    // Interrupteur (2 éléments), message, 2 boutons d'ajout, expéditeur, Enregistrer.
    expect(disabledCount(html)).toBe(7);
  });

  it('SMS désactivés pour cet établissement : bloqué, sans renvoi vers l’abonnement', () => {
    const html = render({ sms_available: false });
    expect(html).toContain('Contactez le support');
    expect(html).not.toContain('Voir l&#x27;abonnement');
    expect(disabledCount(html)).toBe(7);
  });
});
