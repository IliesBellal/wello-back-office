import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { GuaranteeSettingsForm } from './GuaranteeSettingsCard';
import { GuaranteeDetailView } from './BookingGuaranteePanel';
import { historyLine } from './guaranteeHistory';
import { cancellationExplanation, guaranteeListBadge, guaranteePolicyPreview } from './guaranteeTexts';
import { GuaranteeListBadge } from './GuaranteeListBadge';
import { parseEurosToCents, type GuaranteeDetail, type GuaranteeSettings } from '@/services/bookingGuaranteeService';

vi.mock('@/services/integrationsService', () => ({ integrationsService: {} }));

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

const wrap = (node: ReactNode) =>
  plain(renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>));

const settings = (overrides: Partial<GuaranteeSettings> = {}): GuaranteeSettings => ({
  guarantee_enabled: true,
  guarantee_amount_per_person_cents: 2000,
  guarantee_min_party_size: 2,
  guarantee_free_cancellation_hours: 24,
  stripe_status: 'ready',
  stripe_ready: true,
  policy_preview: '',
  policy_preview_party_size: 2,
  tva_rate: 10,
  tva_available: true,
  cancel_booking_limit_offset_hours: 48,
  charge_window_days: 7,
  ...overrides,
});

describe('texte de la politique', () => {
  it("reprend le texte de l'API (PolicyText)", () => {
    expect(plain(guaranteePolicyPreview(2000, 24, 4))).toBe(
      "En cas d'absence ou d'annulation moins de 24 h avant votre réservation, des frais de 20,00 € par personne (80,00 € pour 4 personnes) pourront être prélevés sur cette carte, au plus tard 7 jours après la date de la réservation. Aucun montant n'est prélevé aujourd'hui.",
    );
  });
  it("prélèvement automatique annoncé (PolicyText avec autoCharge)", () => {
    expect(plain(guaranteePolicyPreview(2000, 0, 1, 5))).toBe(
      "En cas d'absence, des frais de 20,00 € pourront être prélevés sur cette carte, au plus tard 7 jours après la date de la réservation. Sans geste du restaurant, ils le seront automatiquement 5 jours après cette date, après un e-mail pour vous prévenir. Aucun montant n'est prélevé aujourd'hui.",
    );
  });
});

describe('explication des délais (§4)', () => {
  it('annulation en ligne plus tôt que le délai gratuit : jamais tardive en ligne', () => {
    expect(cancellationExplanation(24, 48)).toContain("n'est donc jamais tardive");
  });
  it('annulation en ligne possible dans le délai gratuit : tardive', () => {
    expect(cancellationExplanation(24, 12)).toContain('Entre 24 h et 12 h avant');
    expect(cancellationExplanation(24, 0)).toContain('Moins de 24 h avant');
  });
  it('sans délai gratuit : seule l’absence', () => {
    expect(cancellationExplanation(0, 48)).toContain("seule l'absence est facturée");
  });
});

describe('saisie des montants', () => {
  it('accepte la virgule, refuse le reste', () => {
    expect(parseEurosToCents('20')).toBe(2000);
    expect(parseEurosToCents('20,5')).toBe(2050);
    expect(parseEurosToCents('1 000,00')).toBe(100000);
    expect(parseEurosToCents('abc')).toBeNull();
    expect(parseEurosToCents('-3')).toBeNull();
  });
});

describe('GuaranteeSettingsForm', () => {
  it('compte prêt : réglages, aperçu pour le client, TVA et délai', () => {
    const html = wrap(<GuaranteeSettingsForm settings={settings()} />);
    expect(html).toContain('Activée');
    expect(html).toContain('Ce que verra votre client (2 couverts)');
    expect(html).toContain('40,00 € pour 2 personnes');
    expect(html).toContain('10 %');
    expect(html).toContain("Jusqu&#x27;à 7 jours après la réservation");
    expect(html).not.toContain('Activer les paiements');
  });

  it('compte Stripe non prêt : bouton « Activer les paiements », interrupteur bloqué', () => {
    const html = wrap(
      <GuaranteeSettingsForm settings={settings({ guarantee_enabled: false, stripe_ready: false, stripe_status: 'not_connected' })} />,
    );
    expect(html).toContain('Activer les paiements');
    expect(/<button[^>]*role="switch"[^>]* disabled=""/.test(html)).toBe(true);
  });

  it('prélèvement automatique : interrupteur, explication et aperçu', () => {
    const off = wrap(<GuaranteeSettingsForm settings={settings({ auto_charge_delay_days: 5 })} />);
    expect(off).toContain('Prélever automatiquement');
    expect(off).toContain('5 jours après la réservation');
    expect(off).not.toContain('automatiquement 5 jours après cette date');
    const on = wrap(
      <GuaranteeSettingsForm settings={settings({ guarantee_auto_charge: true, auto_charge_delay_days: 5 })} />,
    );
    expect(on).toContain('automatiquement 5 jours après cette date');
  });
});

const detail = (overrides: Partial<GuaranteeDetail> = {}): GuaranteeDetail => ({
  guarantee: {
    id: 1,
    booking_id: '42',
    status: 'active',
    amount_per_person_cents: 2000,
    party_size: 4,
    free_cancellation_hours: 24,
    policy_text: 'Conditions.',
    card_brand: 'visa',
    card_last4: '4242',
    refunded_amount_cents: 0,
    charge_deadline: '2026-12-20T20:00:00Z',
    created_at: '2026-12-12T10:00:00Z',
  },
  card: 'Visa •••• 4242',
  booking_status: 'no_show',
  late_cancellation: false,
  fee_label: 'Frais de non-présentation',
  max_amount_cents: 8000,
  refundable_cents: 0,
  can_charge: true,
  can_send_link: false,
  can_release: true,
  can_refund: false,
  attempts: [],
  history: [
    { event_type: 'guarantee_saved', source: 'public', created_at: '2026-12-12T10:00:00Z' },
    { event_type: 'guarantee_charge_failed', source: 'backoffice', metadata: { amount_cents: 8000 }, created_at: '2026-12-13T10:00:00Z' },
  ],
  ...overrides,
});

describe('GuaranteeDetailView', () => {
  it('absence : prélever les frais prévus (sans saisie) et libérer', () => {
    const html = wrap(<GuaranteeDetailView bookingId="42" detail={detail()} />);
    expect(html).toContain('Visa •••• 4242');
    expect(html).toContain('80,00 €');
    expect(html).toContain('(20,00 € × 4)');
    expect(html).toContain('Frais de non-présentation : <span class="font-medium">80,00 €</span>');
    expect(html).toContain('Prélever 80,00 €');
    expect(html).not.toContain('id="guarantee-charge-amount"');
    expect(html).toContain('Libérer la carte');
    expect(html).not.toContain('Envoyer un lien de paiement');
    expect(html).not.toContain('Rembourser');
    expect(html).toContain('Prélèvement refusé 80,00 € depuis le back-office');
    expect(html).toContain('Carte enregistrée par le client<');
  });

  it('refus de la banque : lien de paiement proposé', () => {
    const html = wrap(
      <GuaranteeDetailView bookingId="42" detail={detail({ can_charge: false, can_send_link: true })} />,
    );
    expect(html).toContain('Envoyer un lien de paiement');
    expect(html).not.toContain('>Prélever<');
  });

  it('frais prélevés : remboursement', () => {
    const g = { ...detail().guarantee, status: 'charged' as const, charged_amount_cents: 8000 };
    const html = wrap(
      <GuaranteeDetailView
        bookingId="42"
        detail={detail({ guarantee: g, can_charge: false, can_release: false, can_refund: true, refundable_cents: 8000 })}
      />,
    );
    expect(html).toContain('Prélevé');
    expect(html).toContain('Rembourser');
    expect(html).toContain('À rembourser (au plus 80,00 €)');
  });
});

describe('prélèvement automatique', () => {
  it('prévu : date, montant et « Annuler le prélèvement »', () => {
    const html = wrap(
      <GuaranteeDetailView bookingId="42" detail={detail({ auto_charge_at: '2026-12-19T09:00:00Z' })} />,
    );
    expect(html).toContain('Prélèvement automatique');
    expect(html).toContain('19/12/2026');
    expect(html).toContain('Annuler le prélèvement');
    expect(html).not.toContain('Libérer la carte');
  });

  it('historique : prévu, annulé, système, e-mail', () => {
    expect(
      historyLine({
        event_type: 'guarantee_auto_charge_scheduled',
        source: 'pos',
        metadata: { auto_charge_at: '2026-12-19T09:00:00Z', amount_cents: 8000 },
        created_at: '',
      }),
    ).toMatch(/^Prélèvement automatique prévu le 19\/12\/2026 à \d\d:00 80,00\s€ depuis la caisse$/);
    expect(
      historyLine({
        event_type: 'guarantee_auto_charge_cancelled',
        source: 'pos',
        metadata: { reason: 'customer_arrived' },
        created_at: '',
      }),
    ).toBe('Prélèvement automatique annulé (client arrivé) depuis la caisse');
    expect(
      historyLine({
        event_type: 'guarantee_released',
        source: 'backoffice',
        metadata: { reason: 'staff', auto_charge_cancelled: true },
        created_at: '',
      }),
    ).toBe('Carte libérée (prélèvement automatique annulé) depuis le back-office');
    expect(
      plain(
        historyLine({
          event_type: 'guarantee_charge_attempted',
          source: 'system',
          metadata: { amount_cents: 8000 },
          created_at: '',
        }),
      ),
    ).toBe('Prélèvement demandé 80,00 € automatiquement');
    expect(
      historyLine({
        event_type: 'guarantee_payment_link_sent',
        source: 'backoffice',
        metadata: { amount_cents: 8000, channel: 'email' },
        created_at: '',
      }),
    ).toContain('par e-mail depuis le back-office');
  });
});

describe('pastille de la liste des réservations', () => {
  it('seulement ce qui compte en service, mêmes mots que la caisse', () => {
    expect(guaranteeListBadge('active')?.label).toBe('Empreinte');
    expect(guaranteeListBadge('charge_pending')?.label).toBe('Empreinte');
    expect(guaranteeListBadge('unavailable')?.label).toBe('Sans empreinte');
    expect(guaranteeListBadge('charge_failed')?.label).toBe('Prélèvement refusé');
    expect(guaranteeListBadge('requires_action')?.label).toBe('Prélèvement refusé');
    expect(guaranteeListBadge('charged')?.label).toBe('Prélevé');
    for (const status of ['released', 'expired', 'refunded', 'awaiting', 'disputed', 'inconnu']) {
      expect(guaranteeListBadge(status)).toBeNull();
    }
  });
  it("sans empreinte (non activée, sous le minimum de couverts) : rien n'est affiché", () => {
    expect(renderToStaticMarkup(<GuaranteeListBadge status={undefined} />)).toBe('');
    expect(renderToStaticMarkup(<GuaranteeListBadge status="" />)).toBe('');
    expect(renderToStaticMarkup(<GuaranteeListBadge status="released" />)).toBe('');
    expect(renderToStaticMarkup(<GuaranteeListBadge status="active" />)).toContain('Empreinte');
  });
  it("l'annulation tardive passe par la caisse (pas d'annulation au back-office)", () => {
    expect(cancellationExplanation(24, 48)).toContain('depuis la caisse.');
    expect(cancellationExplanation(24, 48)).not.toContain('back-office');
  });
});
