import { describe, expect, it } from 'vitest';
import type { BookingHistoryEvent } from '@/services/reservationsService';
import { bookingHistoryLine, visibleHistory } from './bookingHistory';

const ev = (event_type: string, extra: Partial<BookingHistoryEvent> = {}): BookingHistoryEvent => ({
  id: `${event_type}-${extra.created_at ?? '1'}`,
  event_type,
  created_at: '2026-12-21T18:00:00Z',
  ...extra,
});

const names = (id: string) => ({ '12': 'T12', '3': 'T3' } as Record<string, string>)[id];

describe('bookingHistoryLine', () => {
  it('création par le personnel, avec la source et son auteur', () => {
    expect(
      bookingHistoryLine(ev('booking_created', { source: 'backoffice', actor_name: 'Marie Martin', metadata: { channel: 'staff', party_size: 4 } }))
    ).toBe('Réservation créée (4 couverts) depuis le back-office · Marie Martin');
  });

  it('création en ligne depuis le site du restaurant', () => {
    expect(bookingHistoryLine(ev('booking_created', { source: 'public', metadata: { channel: 'widget', party_size: 2 } }))).toBe(
      'Réservation créée en ligne (site du restaurant) (2 couverts)'
    );
  });

  it('modification : écarts lisibles, jamais le texte de la note', () => {
    const line = bookingHistoryLine(
      ev('booking_modified', {
        source: 'pos',
        metadata: { party_size: { from: 2, to: 4 }, comment_changed: true, location_ids: { from: ['3'], to: ['12'] } },
      }),
      names
    );
    expect(line).toBe('Réservation modifiée : couverts : 2 → 4 ; note modifiée ; tables : T12 depuis la caisse');
  });

  it('modification et annulation par le client', () => {
    expect(bookingHistoryLine(ev('booking_modified', { source: 'public', metadata: { party_size: { from: 2, to: 3 } } }))).toBe(
      'Modifiée par le client : couverts : 2 → 3'
    );
    expect(bookingHistoryLine(ev('booking_cancelled', { source: 'public', metadata: { late_cancellation: true } }))).toBe(
      'Annulée par le client (annulation tardive)'
    );
    expect(bookingHistoryLine(ev('booking_cancelled', { source: 'system', metadata: { reason: 'pending_expired' } }))).toBe(
      'Demande expirée sans réponse'
    );
  });

  it('tables, messages et empreinte', () => {
    expect(bookingHistoryLine(ev('booking_tables_changed', { source: 'pos', metadata: { to_location_ids: ['12', '99'] } }), names)).toBe(
      'Tables : T12, table 99 depuis la caisse'
    );
    expect(bookingHistoryLine(ev('booking_message_sent', { source: 'system', metadata: { kind: 'reminder', channel: 'sms' } }))).toBe(
      'Rappel envoyé par SMS'
    );
    expect(bookingHistoryLine(ev('booking_message_sent', { source: 'system', metadata: { kind: 'confirmation', channel: 'email' } }))).toBe(
      'Confirmation envoyée par e-mail'
    );
    // Montant formaté par Intl (espace insécable avant €).
    expect(bookingHistoryLine(ev('guarantee_charge_failed', { source: 'backoffice', metadata: { amount_cents: 8000 } }))).toMatch(
      /^Prélèvement refusé 80,00\s€ depuis le back-office$/
    );
    expect(bookingHistoryLine(ev('booking_accepted', { source: 'system', metadata: { auto: true } }))).toBe(
      'Confirmée automatiquement (carte enregistrée)'
    );
  });
});

describe('placement et réorganisation', () => {
  it('déplacement pour faire de la place, et son origine', () => {
    expect(
      bookingHistoryLine(ev('booking_moved', { source: 'system', metadata: { from_location_ids: ['3'], to_location_ids: ['12'], for_booking_id: '9' } }), names),
    ).toContain('Déplacée de T3 vers T12 pour faire de la place à une autre réservation');
    expect(
      bookingHistoryLine(ev('booking_auto_placed', { source: 'system', metadata: { location_ids: ['12'], moved_booking_ids: ['4', '5'], trigger: 'manual' } }), names),
    ).toContain('Placée automatiquement : T12 en déplaçant 2 autres réservations (bouton « Placement automatique »)');
    expect(bookingHistoryLine(ev('booking_needs_placement', { metadata: { trigger: 'closure:7' } }), names)).toBe(
      'À placer : aucune table libre ne convenait (table fermée à la réservation)',
    );
  });
});

describe('visibleHistory', () => {
  it('du plus récent au plus ancien, sans le doublon de rappel', () => {
    const list = visibleHistory([
      ev('booking_created', { created_at: '1' }),
      ev('booking_reminder_sent', { created_at: '2' }),
      ev('booking_message_sent', { created_at: '3', metadata: { kind: 'reminder', channel: 'email' } }),
    ]);
    expect(list.map((e) => e.event_type)).toEqual(['booking_message_sent', 'booking_created']);
  });

  it("garde l'ancien rappel quand le message n'est pas noté", () => {
    const list = visibleHistory([ev('booking_created', { created_at: '1' }), ev('booking_reminder_sent', { created_at: '2' })]);
    expect(list.map((e) => e.event_type)).toEqual(['booking_reminder_sent', 'booking_created']);
  });
});
