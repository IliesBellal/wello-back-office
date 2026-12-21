import type { CreateBookingClosureRequest } from "@/services/reservationsService";

// Formulaire de fermeture à la réservation (BookingClosuresCard).

export interface ClosureDraft {
  target: string; // "floor:<id>" | "table:<id>"
  startsOn: string;
  endsOn: string;
  openEnded: boolean;
  yearly: boolean;
  label: string;
}

export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const emptyClosureDraft = (): ClosureDraft => ({ target: "", startsOn: localToday(), endsOn: localToday(), openEnded: false, yearly: false, label: "" });

/** Contrôle du formulaire ; null si la demande peut partir. */
export const closureDraftError = (d: ClosureDraft): string | null => {
  if (!d.target) return "Choisissez une salle ou une table.";
  if (!d.startsOn) return "Indiquez la date de début.";
  if (!d.openEnded && !d.endsOn) return "Indiquez la date de fin, ou cochez « Sans limite ».";
  if (!d.openEnded && d.endsOn < d.startsOn) return "La date de fin doit suivre la date de début.";
  return null;
};

export const closureRequest = (d: ClosureDraft): CreateBookingClosureRequest => {
  const [kind, id] = d.target.split(":");
  return {
    ...(kind === "floor" ? { floor_id: id } : { location_id: id }),
    starts_on: d.startsOn,
    ends_on: d.openEnded ? null : d.endsOn,
    yearly: !d.openEnded && d.yearly,
    label: d.label.trim() || undefined,
  };
};

