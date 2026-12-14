import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { qk } from '@/lib/queryKeys';
import type { BookingSettings } from '@/services/reservationsService';
import { TableModeSettingsCard } from './TableModeSettingsCard';
import { readinessMessage, tableModeActivationMessage } from './tableModeTexts';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

const settings = (overrides: Partial<BookingSettings> = {}): BookingSettings => ({
  enabled: true,
  code: 'resto',
  auto_accept_reserve_bookings: true,
  slot_interval_minutes: 15,
  default_booking_duration: 90,
  reserve_maximum_party_size: 10,
  reserve_minimum_party_size: 1,
  last_booking_offset_minutes: 0,
  min_booking_notice_minutes: 0,
  max_booking_horizon_days: 30,
  overbooking_percent: 0,
  cancelable_by_customer: true,
  cancel_booking_limit_offset_hours: 24,
  pending_expiration_hours: 24,
  sms_enabled: false,
  email_enabled: true,
  waitlist_enabled: false,
  waitlist_max_size: 0,
  waitlist_slot_expiry_minutes: 0,
  duration_rules: [],
  capacity_warning: false,
  physical_capacity: 40,
  table_mode: 'covers',
  table_mode_readiness: { ready: true, active_tables_with_seats: 12, combinations: 5, reasons: [] },
  ...overrides,
});

const render = (data: BookingSettings) => {
  const client = new QueryClient();
  client.setQueryData(qk.reservations.settings, data);
  return plain(
    renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <TableModeSettingsCard />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  );
};

describe('textes du placement automatique', () => {
  it('explique pourquoi le plan ne permet pas encore de l’activer', () => {
    expect(readinessMessage(['no_tables'])).toContain('Dessinez vos tables');
    expect(readinessMessage(['too_many_tables'])).toContain('plus de 300 tables');
    expect(readinessMessage(['unavailable'])).toContain("pas encore disponible");
    expect(readinessMessage([])).toContain("pas encore disponible");
  });

  it('récapitule les réservations à placer après l’activation', () => {
    expect(tableModeActivationMessage(0)).toBe('Toutes les réservations à venir ont déjà une table.');
    expect(tableModeActivationMessage(1)).toContain('1 réservation à venir');
    expect(tableModeActivationMessage(3)).toContain('3 réservations à venir');
  });
});

describe('TableModeSettingsCard', () => {
  it('rien sans le mode dans les réglages (API sans la fonctionnalité)', () => {
    expect(render(settings({ table_mode: undefined, table_mode_readiness: undefined }))).toBe('');
  });

  it('désactivé et plan prêt : interrupteur disponible, sans message', () => {
    const html = render(settings());
    expect(html).toContain('Placement automatique par table');
    expect(html).not.toContain('Dessinez vos tables');
    expect(html).toMatch(/role="switch"[^>]*aria-checked="false"/);
    expect(html).not.toMatch(/role="switch"[^>]*\sdisabled=""/);
  });

  it('plan sans table : interrupteur grisé, explication et lien vers le plan', () => {
    const html = render(
      settings({ table_mode_readiness: { ready: false, active_tables_with_seats: 0, combinations: 0, reasons: ['no_tables'] } }),
    );
    expect(html).toContain('Dessinez vos tables et leurs places dans le plan de salle');
    expect(html).toContain('href="/locations"');
    expect(html).toMatch(/role="switch"[^>]*\sdisabled=""/);
  });

  it('activé : tables et combinaisons utilisées, toujours désactivable', () => {
    const html = render(
      settings({
        table_mode: 'tables',
        table_mode_readiness: { ready: false, active_tables_with_seats: 12, combinations: 5, reasons: ['too_many_tables'] },
      }),
    );
    expect(html).toContain('12 tables et 5 combinaisons de tables utilisées');
    expect(html).toContain('« À placer »');
    expect(html).toMatch(/role="switch"[^>]*aria-checked="true"/);
    expect(html).not.toMatch(/role="switch"[^>]*\sdisabled=""/);
    expect(html).not.toContain('plus de 300 tables');
  });
});
