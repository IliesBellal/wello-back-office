import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import type { BookingHistoryEvent } from "@/services/reservationsService";
import { historyLine as guaranteeHistoryLine } from "./guaranteeHistory";

// Historique d'une réservation, en français (ib-welloresto-api
// docs/reservation-tables-v2.md §2). Le journal ne contient que des
// identifiants et des écarts : les noms de tables viennent de la fiche.

const SOURCE_LABELS: Record<string, string> = {
  pos: "depuis la caisse",
  backoffice: "depuis le back-office",
  public: "",
  system: "",
  sms: "",
};

const MESSAGE_LABELS: Record<string, string> = {
  confirmation: "Confirmation envoyée",
  reminder: "Rappel envoyé",
  modification: "Avis de modification envoyé",
  cancellation: "Avis d'annulation envoyé",
  reconfirmation: "Demande de confirmation envoyée",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "en attente",
  confirmed: "confirmée",
  awaiting_guarantee: "en attente de la carte",
  seated: "installée",
  completed: "terminée",
  cancelled: "annulée",
  denied: "refusée",
  no_show: "absent",
};

type TableNames = (id: string) => string | undefined;

const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const change = (v: unknown): { from?: unknown; to?: unknown } | undefined =>
  v && typeof v === "object" ? (v as { from?: unknown; to?: unknown }) : undefined;

const shortDate = (value: unknown): string => {
  const s = str(value);
  if (!s) return "-";
  const d = parseISO(s);
  return Number.isNaN(d.getTime()) ? "-" : format(d, "dd/MM 'à' HH:mm", { locale: fr });
};

const tableList = (list: string[], names: TableNames): string =>
  list.length === 0 ? "aucune table" : list.map((id) => names(id) ?? `table ${id}`).join(", ");

const status = (v: unknown): string => STATUS_LABELS[str(v) ?? ""] ?? str(v) ?? "-";

// Écarts d'une modification : « date : 24/12 à 19:00 → 24/12 à 20:00 ; couverts : 2 → 4 ».
function modificationDetails(md: Record<string, unknown>, names: TableNames): string {
  const parts: string[] = [];
  const date = change(md.booking_date_from);
  if (date) parts.push(`date : ${shortDate(date.from)} → ${shortDate(date.to)}`);
  const party = change(md.party_size);
  if (party) parts.push(`couverts : ${num(party.from) ?? "-"} → ${num(party.to) ?? "-"}`);
  if (change(md.customer_id)) parts.push("client changé");
  if (md.comment_changed === true) parts.push("note modifiée");
  if (md.customer_note_changed === true) parts.push("note du client modifiée");
  if (typeof md.customer_vip === "boolean") parts.push(md.customer_vip ? "client noté VIP" : "client plus noté VIP");
  const st = change(md.status);
  if (st) parts.push(`statut : ${status(st.from)} → ${status(st.to)}`);
  const tables = change(md.location_ids);
  if (tables) parts.push(`tables : ${tableList(ids(tables.to), names)}`);
  if (md.over_capacity === true) parts.push("enregistrée malgré un créneau complet");
  return parts.join(" ; ");
}

// Origine d'un placement (API : trigger).
function triggerText(trigger: unknown): string {
  const t = str(trigger) ?? "";
  if (t === "manual") return " (bouton « Placement automatique »)";
  if (t.startsWith("closure:")) return " (table fermée à la réservation)";
  if (t.startsWith("reopen:")) return " (table rouverte à la réservation)";
  return "";
}

function label(item: BookingHistoryEvent, names: TableNames): string {
  const md = item.metadata ?? {};
  switch (item.event_type) {
    case "booking_created": {
      const party = num(md.party_size);
      const where =
        md.channel === "widget" ? " en ligne (site du restaurant)" : md.channel && md.channel !== "staff" ? " en ligne" : "";
      return `Réservation créée${where}${party ? ` (${party} couverts)` : ""}`;
    }
    case "booking_accepted":
      return md.auto === true ? "Confirmée automatiquement (carte enregistrée)" : "Demande acceptée";
    case "booking_denied":
      return "Demande refusée";
    case "booking_cancelled": {
      const late = md.late_cancellation === true ? " (annulation tardive)" : "";
      if (md.reason === "pending_expired") return "Demande expirée sans réponse";
      if (md.reason === "guarantee_abandoned") return "Annulée : carte non enregistrée par le client";
      if (item.source === "public") return `Annulée par le client${late}`;
      return `Réservation annulée${late}`;
    }
    case "booking_modified": {
      const details = modificationDetails(md, names);
      const who = item.source === "public" ? "Modifiée par le client" : "Réservation modifiée";
      return details ? `${who} : ${details}` : who;
    }
    case "booking_tables_changed":
      return `Tables : ${tableList(ids(md.to_location_ids), names)}`;
    case "booking_auto_placed": {
      const moved = ids(md.moved_booking_ids).length;
      const how = moved
        ? ` en déplaçant ${moved} autre${moved > 1 ? "s" : ""} réservation${moved > 1 ? "s" : ""}`
        : "";
      return `Placée automatiquement : ${tableList(ids(md.location_ids), names)}${how}${triggerText(md.trigger)}`;
    }
    case "booking_needs_placement":
      return `À placer : aucune table libre ne convenait${triggerText(md.trigger)}`;
    case "booking_moved":
      return `Déplacée de ${tableList(ids(md.from_location_ids), names)} vers ${tableList(ids(md.to_location_ids), names)} pour faire de la place à une autre réservation${triggerText(md.trigger)}`;
    case "booking_seated":
      return "Client installé";
    case "booking_completed":
      return "Réservation terminée";
    case "no_show":
      return "Client absent";
    case "booking_message_sent": {
      const what = MESSAGE_LABELS[str(md.kind) ?? ""] ?? "Message envoyé";
      return `${what} ${md.channel === "sms" ? "par SMS" : "par e-mail"}`;
    }
    case "booking_reminder_sent":
      return "Rappel envoyé";
    case "sms_reconfirmed":
      return "Venue confirmée par le client (SMS)";
    case "sms_cancelled":
      return "Annulée par le client (SMS)";
    case "order_customer_kept":
      return "Commande liée : son client a été gardé";
    default:
      if (item.event_type.startsWith("guarantee_")) {
        // Libellés de l'empreinte, sans la source : ajoutée plus bas.
        return guaranteeHistoryLine({ ...item, source: undefined });
      }
      return item.event_type;
  }
}

export function bookingHistoryLine(item: BookingHistoryEvent, names: TableNames = () => undefined): string {
  const source = item.source ? SOURCE_LABELS[item.source] ?? "" : "";
  const actor = item.actor_name ? ` · ${item.actor_name}` : "";
  return `${label(item, names)}${source ? ` ${source}` : ""}${actor}`;
}

// Du plus récent au plus ancien. L'ancien événement de rappel est caché quand
// le message lui-même est noté (doublon depuis décembre 2026).
export function visibleHistory(events: BookingHistoryEvent[]): BookingHistoryEvent[] {
  const reminderLogged = events.some((e) => e.event_type === "booking_message_sent" && e.metadata?.kind === "reminder");
  return events.filter((e) => !(reminderLogged && e.event_type === "booking_reminder_sent")).reverse();
}
