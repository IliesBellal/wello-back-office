import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { formatCents, type GuaranteeHistoryItem } from "@/services/bookingGuaranteeService";

// Historique de l'empreinte bancaire d'une réservation, en français (mêmes
// mots que la caisse).

const EVENT_LABELS: Record<string, string> = {
  guarantee_requested: "Carte demandée à la réservation en ligne",
  guarantee_saved: "Carte enregistrée par le client",
  guarantee_unavailable: "Réservation confirmée sans carte (paiement indisponible)",
  guarantee_charge_attempted: "Prélèvement demandé",
  guarantee_charged: "Frais prélevés",
  guarantee_charge_failed: "Prélèvement refusé",
  guarantee_payment_link_sent: "Lien de paiement envoyé",
  guarantee_released: "Carte libérée",
  guarantee_expired: "Délai de prélèvement dépassé",
  guarantee_refund_requested: "Remboursement demandé",
  guarantee_refunded: "Frais remboursés",
  guarantee_disputed: "Paiement contesté par le client",
  guarantee_dispute_closed: "Contestation close",
  guarantee_receipt_email_failed: "Ticket non envoyé par e-mail",
  guarantee_late_cancellation: "Annulation tardive",
  guarantee_auto_charge_scheduled: "Prélèvement automatique prévu",
  guarantee_auto_charge_cancelled: "Prélèvement automatique annulé",
};

const AUTO_CHARGE_CANCEL_REASONS: Record<string, string> = {
  customer_arrived: "client arrivé",
};

const SOURCE_LABELS: Record<string, string> = {
  pos: "depuis la caisse",
  backoffice: "depuis le back-office",
  // Événements du client : le libellé le dit déjà.
  public: "",
  system: "automatiquement",
  sms: "par SMS",
};

export const formatDateTime = (value?: string): string => {
  if (!value) return "-";
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? "-" : format(parsed, "dd/MM/yyyy 'à' HH:mm", { locale: fr });
};

export function historyLine(item: GuaranteeHistoryItem): string {
  const label = EVENT_LABELS[item.event_type] ?? item.event_type;
  const when =
    item.event_type === "guarantee_auto_charge_scheduled" && typeof item.metadata?.auto_charge_at === "string"
      ? ` le ${formatDateTime(item.metadata.auto_charge_at)}`
      : "";
  const amount = typeof item.metadata?.amount_cents === "number" ? ` ${formatCents(item.metadata.amount_cents)}` : "";
  // Liens envoyés par SMS avant décembre 2026 : historique gardé.
  const channel =
    item.event_type === "guarantee_payment_link_sent" && typeof item.metadata?.channel === "string"
      ? item.metadata.channel === "sms"
        ? " par SMS"
        : " par e-mail"
      : "";
  const reason =
    item.event_type === "guarantee_auto_charge_cancelled" && typeof item.metadata?.reason === "string"
      ? AUTO_CHARGE_CANCEL_REASONS[item.metadata.reason]
      : undefined;
  const detail = reason
    ? ` (${reason})`
    : item.event_type === "guarantee_released" && item.metadata?.auto_charge_cancelled === true
      ? " (prélèvement automatique annulé)"
      : "";
  const source = item.source && SOURCE_LABELS[item.source] ? ` ${SOURCE_LABELS[item.source]}` : "";
  return `${label}${when}${amount}${channel}${detail}${source}`;
}
