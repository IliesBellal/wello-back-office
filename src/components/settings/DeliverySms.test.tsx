import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import { DeliverySmsForm } from './DeliverySms';
import type { DeliverySmsSettings } from '@/types/settings';

const rights = vi.hoisted(() => ({ canManageSettings: true }));
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => rights }));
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
          sms_unit_price: 7,
          ...overrides,
        }}
      />
    </MemoryRouter>,
  );

const switchIsLocked = (html: string) => /<button[^>]*role="switch"[^>]* disabled=""/.test(html);

describe('DeliverySmsForm', () => {
  it('livraison premium : seul l’interrupteur se règle, le reste est affiché', () => {
    const html = render();
    expect(switchIsLocked(html)).toBe(false);
    expect(html).not.toContain('livraison premium');
    expect(html).not.toContain('<textarea');
    expect(html).not.toContain('type="text"');
    expect(html).toContain('Suivi : [lien de suivi]');
    expect(html).toContain('contactez le support');
    expect(html).toContain('facturé 0,07 €');
  });

  it('montre le SMS tel que le client le reçoit, avec son expéditeur', () => {
    expect(render()).toContain('Exemple de SMS envoyé par Chez Nous : Suivi : https://scannorder.welloresto.fr/…');
  });

  it("sans livraison premium : tout est visible mais bloqué, bouton vers l'abonnement", () => {
    const html = render({ premium: false });
    expect(html).toContain('Réservé à la livraison premium');
    expect(html).toContain('Voir l&#x27;abonnement');
    expect(html).toContain('Chez Nous');
    expect(html).toContain('facturé 0,07 €');
    expect(switchIsLocked(html)).toBe(true);
  });

  it('compte sans le droit de régler : bloqué, et la raison est dite', () => {
    rights.canManageSettings = false;
    const html = render();
    rights.canManageSettings = true;
    expect(html).toContain('Demandez à un responsable');
    expect(html).not.toContain('Voir l&#x27;abonnement');
    expect(switchIsLocked(html)).toBe(true);
  });
});
