import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { qk } from '@/lib/queryKeys';
import type { BookingClosure, TablePriority } from '@/services/reservationsService';
import { BookingClosuresCard } from './BookingClosuresCard';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"');

const render = (closures: BookingClosure[]) => {
  const client = new QueryClient();
  client.setQueryData(qk.reservations.closures, closures);
  client.setQueryData<TablePriority>(qk.reservations.tablePriority, {
    floors: [{ floor_id: '1', name: 'Terrasse', tables: [{ location_id: '5', location_name: 'T5', seats: 4, walk_in_only: false, booking_min_covers: 0 }] }],
  });
  return plain(
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <BookingClosuresCard />
      </QueryClientProvider>,
    ),
  );
};

describe('BookingClosuresCard', () => {
  it('liste les fermetures avec leur période et leur auteur', () => {
    const html = render([
      { id: '1', floor_id: '1', name: 'Terrasse', starts_on: '2026-11-01', ends_on: '2027-03-31', yearly: true, label: 'Hiver', source: 'backoffice', created_by_name: 'Marie Martin', created_at: '' },
      { id: '2', location_id: '5', name: 'T5', starts_on: '2026-12-24', ends_on: '2026-12-24', yearly: false, source: 'pos', created_at: '' },
    ]);
    expect(html).toContain('Fermée du 1er novembre au 31 mars, chaque année · Hiver · par Marie Martin');
    expect(html).toContain('Fermée le 24 décembre 2026');
    expect(html).toContain('Salle');
    expect(html).toContain('Rouvrir');
  });

  it('sans fermeture', () => {
    expect(render([])).toContain('Aucune fermeture en cours ou à venir.');
  });
});
