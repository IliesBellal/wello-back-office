import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { qk } from '@/lib/queryKeys';
import type { WidgetView } from '@/services/bookingWidgetService';
import { DEFAULT_WIDGET_SETTINGS } from '@/services/bookingWidgetService';
import { funnelSteps } from '@/components/analytics/bookingFunnel';
import { bookingChannelLabel, bookingSourceLabel } from './bookingSourceLabels';
import {
  normalizeHex,
  settingsChanged,
  settingsToSave,
  widgetPreviewUrl,
} from './widgetTexts';

vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ canManageBookings: true }) }));
vi.mock('@/components/dashboard/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ReservationsWidgetPage from '@/pages/reservations/Widget';

const plain = (s: string) =>
  s.replace(/[\u00a0\u202f]/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const view = (overrides: Partial<WidgetView> = {}): WidgetView => ({
  settings: { ...DEFAULT_WIDGET_SETTINGS },
  available: true,
  slug: 'le-bistrot',
  booking_enabled: true,
  merchant_color: '#1F3D7A',
  script_url: 'https://rsv-staging.onrender.com/widget/v1.js',
  booking_url: 'https://rsv-staging.onrender.com/restaurant/le-bistrot',
  preview_url: 'https://rsv-staging.onrender.com/widget/preview.html',
  snippets: {
    script: '<script src="https://rsv-staging.onrender.com/widget/v1.js" data-restaurant="le-bistrot" async></script>',
    button: '<button type="button" data-wr-action="open">Réserver une table</button>',
    link: '<a href="#wr-reservation">Réserver une table</a>',
    inline: '<div data-wr-booking-inline></div>',
  },
  ...overrides,
});

const render = (data: WidgetView) => {
  const client = new QueryClient();
  client.setQueryData(qk.reservations.widget, data);
  return plain(
    renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ReservationsWidgetPage />
        </QueryClientProvider>
      </MemoryRouter>,
    ),
  );
};

describe('réglages du widget', () => {
  it('couleur : normalisée ou refusée', () => {
    expect(normalizeHex('aa3300')).toBe('#AA3300');
    expect(normalizeHex(' #aa3300 ')).toBe('#AA3300');
    expect(normalizeHex('#abc')).toBeNull();
    expect(normalizeHex('rouge')).toBeNull();
  });

  it('enregistrement : texte vide → texte par défaut, espaces réduits', () => {
    expect(settingsToSave({ ...DEFAULT_WIDGET_SETTINGS, button_text: '   ', color: 'aa3300' })).toMatchObject({
      button_text: null,
      color: '#AA3300',
    });
    expect(settingsToSave({ ...DEFAULT_WIDGET_SETTINGS, button_text: '  Réserver   ici ' }).button_text).toBe('Réserver ici');
  });

  it('modifications détectées, texte vide égal au texte par défaut', () => {
    const saved = { ...DEFAULT_WIDGET_SETTINGS };
    expect(settingsChanged({ ...saved, button_text: '' }, saved)).toBe(false);
    expect(settingsChanged({ ...saved, position: 'bottom-left' }, saved)).toBe(true);
    expect(settingsChanged({ ...saved, color: '#AA3300' }, saved)).toBe(true);
  });

  it('aperçu : réglages en cours dans l’adresse de la fausse page', () => {
    const url = new URL(
      widgetPreviewUrl(
        'https://rsv.example/widget/preview.html',
        'le-bistrot',
        { ...DEFAULT_WIDGET_SETTINGS, color: '#AA3300', button_text: 'Réserver', show_button: false, auto_open_seconds: 10 },
        'inline',
      ),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      restaurant: 'le-bistrot',
      color: '#AA3300',
      button_text: 'Réserver',
      position: 'bottom-right',
      show_button: 'false',
      auto_open: '10',
      mode: 'inline',
    });
    expect(widgetPreviewUrl('', 'x', DEFAULT_WIDGET_SETTINGS)).toBe('');
    expect(widgetPreviewUrl('https://rsv.example/widget/preview.html', '', DEFAULT_WIDGET_SETTINGS)).toBe('');
  });
});

describe('page Réservations › Widget', () => {
  it('réglages, aperçu, code à copier et instructions par plateforme', () => {
    const html = render(view());
    expect(html).toContain('Widget de réservation');
    expect(html).toContain('Couleur de l\'établissement');
    expect(html).toContain('widget/preview.html?restaurant=le-bistrot');
    expect(html).toContain('data-restaurant="le-bistrot"');
    for (const platform of ['HTML', 'WordPress', 'Wix', 'Squarespace', 'Webflow']) expect(html).toContain(platform);
    expect(html).toContain('Le widget ne dépose aucun cookie sur votre site.');
    expect(html).toContain('Pour votre prestataire web');
  });

  it('réservation en ligne fermée : le dit, sans texte technique', () => {
    const html = render(view({ booking_enabled: false }));
    expect(html).toContain('La réservation en ligne est fermée');
  });

  it('sans adresse de réservation : pas de code à copier', () => {
    const html = render(view({ slug: '', booking_url: '', snippets: { script: '', button: '', link: '', inline: '' } }));
    expect(html).toContain("n'a pas encore d'adresse");
    expect(html).not.toContain('Installer le widget');
  });

  it('enregistrement pas encore possible : réglages par défaut annoncés', () => {
    const html = render(view({ available: false }));
    expect(html).toContain('bientôt disponible');
  });
});

describe('onglet Réservation de la page Analyse', () => {
  const row = {
    channel: 'widget',
    widget_loads: 1000,
    widget_opens: 200,
    form_views: 190,
    slots_views: 150,
    slot_selected: 90,
    details_views: 70,
    guarantee_views: 0,
    bookings: 50,
  };

  it('entonnoir du widget, sans l’étape carte si l’empreinte n’a pas servi', () => {
    expect(funnelSteps(row).map((s) => s.key)).toEqual([
      'widget_loads',
      'widget_opens',
      'form_views',
      'slots_views',
      'slot_selected',
      'details_views',
      'bookings',
    ]);
    expect(funnelSteps({ ...row, guarantee_views: 12 }).map((s) => s.key)).toContain('guarantee_views');
  });

  it('page de réservation : commence au formulaire', () => {
    expect(funnelSteps({ ...row, channel: 'web' })[0]).toMatchObject({ key: 'form_views', value: 190 });
  });

  it('libellés des canaux et des origines', () => {
    expect(bookingSourceLabel('widget')).toBe('Widget');
    expect(bookingSourceLabel('WEB')).toBe('Web');
    expect(bookingChannelLabel('widget')).toBe('Widget sur votre site');
    expect(bookingChannelLabel('pos')).toBe('pos');
  });
});
