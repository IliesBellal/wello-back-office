import type { GuaranteeStatus } from "@/services/bookingGuaranteeService";

// Texte de la politique d'empreinte bancaire vu par le client, construit comme
// l'API (bookingguarantee.PolicyText) pour l'aperçu des réglages. Textes
// regroupés ici pour une future traduction.

const fr = {
  leadNoShow: "En cas d'absence",
  leadLate: (hours: number) => `En cas d'absence ou d'annulation moins de ${hours} h avant votre réservation`,
  amountOne: (perPerson: string) => `des frais de ${perPerson}`,
  amountMany: (perPerson: string, total: string, partySize: number) =>
    `des frais de ${perPerson} par personne (${total} pour ${partySize} personnes)`,
  tail: "pourront être prélevés sur cette carte, au plus tard 7 jours après la date de la réservation.",
  autoCharge: (days: number) =>
    ` Sans geste du restaurant, ils le seront automatiquement ${days} jours après cette date, après un e-mail pour vous prévenir.`,
  today: " Aucun montant n'est prélevé aujourd'hui.",
};

const euros = (cents: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

/** autoChargeDays : délai du prélèvement automatique, null s'il n'est pas activé. */
export function guaranteePolicyPreview(
  amountPerPersonCents: number,
  freeCancellationHours: number,
  partySize: number,
  autoChargeDays: number | null = null,
): string {
  const lead = freeCancellationHours > 0 ? fr.leadLate(freeCancellationHours) : fr.leadNoShow;
  const perPerson = euros(amountPerPersonCents);
  const amount =
    partySize > 1 ? fr.amountMany(perPerson, euros(amountPerPersonCents * partySize), partySize) : fr.amountOne(perPerson);
  const auto = autoChargeDays ? fr.autoCharge(autoChargeDays) : "";
  return `${lead}, ${amount} ${fr.tail}${auto}${fr.today}`;
}

export const GUARANTEE_SETTINGS_KEY = ["reservations", "guarantee-settings"] as const;
export const guaranteeDetailKey = (bookingId: string) => ["reservations", "guarantee", bookingId] as const;
export const GUARANTEES_TO_PROCESS_KEY = ["reservations", "guarantees-to-process"] as const;

const STATUS_CLASSES: Partial<Record<GuaranteeStatus, string>> = {
  active: "bg-emerald-100 text-emerald-800",
  charged: "bg-sky-100 text-sky-800",
  charge_failed: "bg-rose-100 text-rose-800",
  requires_action: "bg-amber-100 text-amber-800",
  charge_pending: "bg-amber-100 text-amber-800",
  disputed: "bg-rose-100 text-rose-800",
  awaiting: "bg-amber-100 text-amber-800",
};

export const guaranteeStatusClassName = (status: GuaranteeStatus): string =>
  `border-transparent ${STATUS_CLASSES[status] ?? "bg-zinc-100 text-zinc-700"}`;

/**
 * Pastille de la liste des réservations : seulement ce qui compte en service,
 * mêmes mots que la caisse. Rien sans empreinte (établissement qui ne l'a pas
 * activée, réservation sous le minimum de couverts) ni pour une carte
 * libérée, un délai dépassé, un remboursement…
 */
const LIST_BADGES: Partial<Record<GuaranteeStatus, string>> = {
  active: "Empreinte",
  charge_pending: "Empreinte",
  unavailable: "Sans empreinte",
  charge_failed: "Prélèvement refusé",
  requires_action: "Prélèvement refusé",
  charged: "Prélevé",
};

export function guaranteeListBadge(status?: string | null): { label: string; className: string } | null {
  if (!status) return null;
  const label = LIST_BADGES[status as GuaranteeStatus];
  return label ? { label, className: guaranteeStatusClassName(status as GuaranteeStatus) } : null;
}

/**
 * Explication sous les champs (§4) : délai gratuit et délai d'annulation en
 * ligne (réglage « Annulation par le client » de cette page).
 */
export function cancellationExplanation(freeHours: number, cancelLimitHours: number): string {
  const online =
    cancelLimitHours > 0
      ? `Vos clients peuvent annuler en ligne jusqu'à ${cancelLimitHours} h avant leur réservation.`
      : "Vos clients peuvent annuler en ligne jusqu'à l'heure de leur réservation.";
  if (freeHours === 0) {
    return `${online} Sans délai d'annulation gratuite, seule l'absence est facturée.`;
  }
  if (cancelLimitHours >= freeHours) {
    return `${online} Une annulation en ligne n'est donc jamais tardive : une annulation tardive (moins de ${freeHours} h avant) passe par votre équipe, depuis la caisse.`;
  }
  const span =
    cancelLimitHours > 0 ? `Entre ${freeHours} h et ${cancelLimitHours} h avant` : `Moins de ${freeHours} h avant`;
  return `${online} ${span}, l'annulation en ligne reste possible mais elle est tardive : les frais pourront être prélevés.`;
}

