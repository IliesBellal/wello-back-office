import type { DayBooking } from "@/services/bookingDayService";

// Libellés et couleurs des statuts de réservation, communs à toutes les vues
// (journée, plan de table, planning, liste, fiche).

const LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  seated: "Installée",
  completed: "Terminée",
  "0": "Terminée",
  denied: "Refusée",
  cancelled: "Annulée",
  no_show: "Absent",
  // Réservation en ligne qui attend l'enregistrement de la carte bancaire.
  awaiting_guarantee: "Carte en attente",
};

const keyOf = (status: string): string => String(status).toLowerCase();

export const bookingStatusLabel = (status: string): string => LABELS[keyOf(status)] ?? keyOf(status);

export const bookingStatusClassName = (status: string): string => {
  switch (keyOf(status)) {
    case "pending":
    case "awaiting_guarantee":
      return "bg-amber-100 text-amber-800 border-transparent";
    case "confirmed":
      return "bg-emerald-100 text-emerald-800 border-transparent";
    case "seated":
      return "bg-sky-100 text-sky-800 border-transparent";
    case "completed":
    case "0":
      return "bg-zinc-100 text-zinc-700 border-transparent";
    default:
      return "bg-rose-100 text-rose-800 border-transparent";
  }
};

/** Blocs du plan de table et du planning. */
export const bookingBlockClassName = (b: Pick<DayBooking, "status">): string => {
  switch (keyOf(b.status)) {
    case "pending":
      return "border-amber-300 bg-amber-50 text-amber-950";
    case "seated":
      return "border-sky-300 bg-sky-100 text-sky-950";
    case "completed":
      return "border-zinc-200 bg-zinc-100 text-zinc-600";
    case "no_show":
      return "border-rose-200 bg-rose-50 text-rose-900";
    default:
      return "border-emerald-300 bg-emerald-50 text-emerald-950";
  }
};
