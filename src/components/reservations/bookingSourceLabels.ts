// Origine d'une réservation (bookings.source) : libellés communs à la liste
// des réservations et à l'onglet Réservation de la page Analyse.

const SHORT_LABELS: Record<string, string> = {
  staff: "Staff",
  web: "Web",
  widget: "Widget",
};

/** Libellé court (badge de la liste des réservations). */
export const bookingSourceLabel = (source: string): string => SHORT_LABELS[source.toLowerCase()] ?? source;

export const bookingSourceClassName = (source: string): string => {
  const key = source.toLowerCase();
  if (key === "staff") return "bg-slate-100 text-slate-700 border-transparent";
  if (key === "web") return "bg-indigo-100 text-indigo-800 border-transparent";
  if (key === "widget") return "bg-violet-100 text-violet-800 border-transparent";
  return "bg-zinc-100 text-zinc-700 border-transparent";
};

const CHANNEL_LABELS: Record<string, string> = {
  widget: "Widget sur votre site",
  web: "Page de réservation",
  staff: "Équipe (téléphone, sur place)",
};

/** Libellé descriptif d'un canal (page Analyse). */
export const bookingChannelLabel = (channel: string): string => CHANNEL_LABELS[channel.toLowerCase()] ?? channel;

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  seated: "Installée",
  completed: "Terminée",
  cancelled: "Annulée",
  denied: "Refusée",
  no_show: "Absent",
  awaiting_guarantee: "Carte en attente",
};

export const bookingStatusLabel = (status: string): string => STATUS_LABELS[status.toLowerCase()] ?? status;
