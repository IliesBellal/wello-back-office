// Entonnoir de l'onglet Réservation de la page Analyse (réservation lot F,
// ib-welloresto-api docs/reservation-widget.md §7.3).

import type { BookingAnalyticsFunnel } from '@/services/analyticsService';

type FunnelKey = Exclude<keyof BookingAnalyticsFunnel, 'channel'>;

const WIDGET_STEPS: { key: FunnelKey; label: string }[] = [
  { key: 'widget_loads', label: 'Pages de votre site avec le widget' },
  { key: 'widget_opens', label: 'Réservation ouverte' },
  { key: 'form_views', label: 'Formulaire affiché' },
  { key: 'slots_views', label: 'Horaires consultés' },
  { key: 'slot_selected', label: 'Horaire choisi' },
  { key: 'details_views', label: 'Coordonnées' },
  { key: 'guarantee_views', label: 'Carte bancaire' },
  { key: 'bookings', label: 'Réservation envoyée' },
];

const WEB_STEPS = WIDGET_STEPS.filter((s) => s.key !== 'widget_loads' && s.key !== 'widget_opens');

/** Étapes affichées : la carte bancaire seulement si l'empreinte a servi. */
export const funnelSteps = (row: BookingAnalyticsFunnel) =>
  (row.channel === 'widget' ? WIDGET_STEPS : WEB_STEPS)
    .filter((s) => s.key !== 'guarantee_views' || row.guarantee_views > 0)
    .map((s) => ({ ...s, value: row[s.key] }));
