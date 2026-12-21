import type { BookingClosure, BookingClosureResult, TableFillMode } from "@/services/reservationsService";

// Textes du placement par table (API : docs/reservation-tables-v2.md §3 et §4).

export const FILL_MODES: { value: TableFillMode; label: string; description: string }[] = [
  {
    value: "best_fit",
    label: "Remplir au mieux",
    description:
      "Le moins de places vides possible, quitte à rapprocher des tables. Les grandes tables restent libres pour les grands groupes.",
  },
  {
    value: "avoid_joining",
    label: "Éviter de rapprocher des tables",
    description: "Une table seule d'abord ; des tables rapprochées seulement si aucune table ne suffit.",
  },
  {
    value: "priority",
    label: "Ordre de priorité",
    description:
      "La première table de votre liste qui suffit, salle par salle. Seul le minimum de couverts protège les grandes tables.",
  },
];

export const fillModeOf = (value: string | undefined): TableFillMode =>
  value === "avoid_joining" || value === "priority" ? value : "best_fit";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dayMonthFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

const parseDay = (value: string): Date => new Date(`${value}T00:00:00Z`);

/** « le 24 décembre 2026 », « du 1er novembre au 31 mars, chaque année », « à partir du 5 janvier 2027 ». */
export const closurePeriodText = (closure: Pick<BookingClosure, "starts_on" | "ends_on" | "yearly">): string => {
  const fmt = closure.yearly ? dayMonthFormatter : dateFormatter;
  const day = (value: string) => {
    const text = fmt.format(parseDay(value));
    return text.startsWith("1 ") ? `1er ${text.slice(2)}` : text;
  };
  if (!closure.ends_on) return `à partir du ${day(closure.starts_on)}`;
  if (closure.ends_on === closure.starts_on && !closure.yearly) return `le ${day(closure.starts_on)}`;
  const range = `du ${day(closure.starts_on)} au ${day(closure.ends_on)}`;
  return closure.yearly ? `${range}, chaque année` : range;
};

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** Ce qu'a fait une fermeture ou une réouverture, pour le message après l'enregistrement. */
export const closureEffectsText = (result: BookingClosureResult, reopened = false): string => {
  const { replaced = [], needs_placement = [], staff_kept = [] } = result.effects ?? {};
  const parts: string[] = [];
  if (replaced.length) {
    parts.push(
      reopened
        ? `${plural(replaced.length, "réservation à placer a retrouvé", "réservations à placer ont retrouvé")} une table.`
        : `${plural(replaced.length, "réservation déplacée", "réservations déplacées")} sur une autre table.`,
    );
  }
  if (needs_placement.length) {
    parts.push(`${plural(needs_placement.length, "réservation à replacer", "réservations à replacer")} : plus de table libre.`);
  }
  if (staff_kept.length) {
    parts.push(
      `${plural(staff_kept.length, "réservation placée par l'équipe reste", "réservations placées par l'équipe restent")} sur la table fermée.`,
    );
  }
  if (!parts.length) return reopened ? "Aucune réservation à replacer." : "Aucune réservation à venir n'est concernée.";
  return parts.join(" ");
};

/** Message après le bouton « Placement automatique ». */
export const autoPlaceText = (placed: boolean, moved: number): string => {
  if (!placed) return "Aucune table libre : la réservation reste à placer.";
  if (moved > 0) return `Réservation placée ; ${plural(moved, "autre réservation a été déplacée", "autres réservations ont été déplacées")} pour faire de la place.`;
  return "Réservation placée.";
};
