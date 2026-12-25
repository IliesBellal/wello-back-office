/**
 * Logique pure du plan de table d'un service : qui occupe quoi, ce que
 * donnerait le dépôt d'une réservation sur une table, et comment l'annuler.
 * L'API contrôle à nouveau tout changement (PUT /bookings/plan/tables).
 */
import type { DayBooking, TableChange } from "@/services/bookingDayService";
import { isActive } from "./day";

export interface PlanTable {
  id: string;
  name: string;
  seats: number;
}

export interface PlanCombination {
  tableIds: string[];
  seats: number;
}

export interface PlanContext {
  tables: PlanTable[];
  combinations: PlanCombination[];
  bookings: DayBooking[];
  closedTableIds: string[];
}

export const tableIdsOf = (b: DayBooking): string[] => b.tables.map((t) => t.location_id);

/** Toutes ses tables ont été choisies par le placement automatique. */
export const isAutoPlaced = (b: DayBooking): boolean => b.tables.length > 0 && b.tables.every((t) => t.assigned_by === "auto");

export const overlaps = (a: DayBooking, b: DayBooking): boolean =>
  a.booking_date_from < b.booking_date_to && b.booking_date_from < a.booking_date_to;

/** Réservations en cours sur chaque table, par heure d'arrivée. */
export const occupancy = (bookings: DayBooking[]): Map<string, DayBooking[]> => {
  const out = new Map<string, DayBooking[]>();
  for (const b of bookings.filter(isActive).sort((x, y) => x.booking_date_from - y.booking_date_from)) {
    for (const id of tableIdsOf(b)) out.set(id, [...(out.get(id) ?? []), b]);
  }
  return out;
};

/** Autres réservations qui tiennent une de ces tables en même temps. */
export const holdersOf = (tableIds: string[], booking: DayBooking, bookings: DayBooking[]): DayBooking[] =>
  bookings.filter(
    (o) => o.booking_id !== booking.booking_id && isActive(o) && overlaps(o, booking) && tableIdsOf(o).some((id) => tableIds.includes(id)),
  );

const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && a.every((id) => b.includes(id));

/** Plus petite réunion de tables libres qui contient `tableId` et suffit. */
const bestCombination = (booking: DayBooking, tableId: string, ctx: PlanContext): PlanCombination | null => {
  let best: PlanCombination | null = null;
  for (const c of ctx.combinations) {
    if (!c.tableIds.includes(tableId) || c.seats < booking.party_size) continue;
    if (c.tableIds.some((id) => ctx.closedTableIds.includes(id)) || holdersOf(c.tableIds, booking, ctx.bookings).length > 0) continue;
    if (!best || c.seats < best.seats || (c.seats === best.seats && c.tableIds.length < best.tableIds.length)) best = c;
  }
  return best;
};

export type DropResult =
  | { kind: "none" }
  /** Table libre. tooSmall : l'équipe décide, on la prévient. */
  | { kind: "assign"; tableIds: string[]; combined: boolean; tooSmall: boolean }
  /** Table prise par une seule réservation : les deux échangent. */
  | { kind: "swap"; tableIds: string[]; other: DayBooking; otherTableIds: string[] }
  | { kind: "taken"; by: DayBooking };

/** Ce que donne le dépôt de `booking` sur `tableId`. */
export const planDrop = (booking: DayBooking, tableId: string, ctx: PlanContext): DropResult => {
  const table = ctx.tables.find((t) => t.id === tableId);
  if (!table) return { kind: "none" };
  const current = tableIdsOf(booking);
  const holders = holdersOf([tableId], booking, ctx.bookings);

  if (holders.length === 0) {
    const combination = table.seats < booking.party_size ? bestCombination(booking, tableId, ctx) : null;
    const tableIds = combination ? combination.tableIds : [tableId];
    if (sameSet(current, tableIds) || (current.length > 1 && current.includes(tableId))) return { kind: "none" };
    return { kind: "assign", tableIds, combined: Boolean(combination), tooSmall: !combination && table.seats < booking.party_size };
  }

  const other = holders[0];
  if (holders.length > 1 || current.length === 0 || other.status === "seated" || booking.status === "seated") {
    return { kind: "taken", by: other };
  }
  // Échange : chacun reprend toutes les tables de l'autre, si personne d'autre
  // ne les tient à l'heure de chacun.
  const others = ctx.bookings.filter((b) => b.booking_id !== booking.booking_id && b.booking_id !== other.booking_id);
  const otherTables = tableIdsOf(other);
  if (holdersOf(otherTables, booking, others).length > 0 || holdersOf(current, other, others).length > 0) {
    return { kind: "taken", by: other };
  }
  return { kind: "swap", tableIds: otherTables, other, otherTableIds: current };
};

export type TableFit = "fits" | "combined" | "small" | "swap" | "taken" | "closed" | "current";

/** État d'une table pour la réservation en main (couleurs du plan). */
export const tableFit = (booking: DayBooking, tableId: string, ctx: PlanContext): TableFit => {
  if (tableIdsOf(booking).includes(tableId)) return "current";
  const drop = planDrop(booking, tableId, ctx);
  if (drop.kind === "swap") return "swap";
  if (drop.kind !== "assign") return "taken";
  if (ctx.closedTableIds.includes(tableId)) return "closed";
  if (drop.combined) return "combined";
  return drop.tooSmall ? "small" : "fits";
};

export const changesOf = (booking: DayBooking, drop: DropResult): TableChange[] => {
  if (drop.kind === "assign") return [{ booking_id: booking.booking_id, location_ids: drop.tableIds }];
  if (drop.kind === "swap") {
    return [
      { booking_id: booking.booking_id, location_ids: drop.tableIds },
      { booking_id: drop.other.booking_id, location_ids: drop.otherTableIds },
    ];
  }
  return [];
};

/** Changements qui remettent les réservations dans leur état actuel. */
export const undoOf = (changes: Array<Pick<TableChange, "booking_id">>, bookings: DayBooking[]): TableChange[] =>
  changes.flatMap(({ booking_id }) => {
    const b = bookings.find((x) => x.booking_id === booking_id);
    return b ? [{ booking_id, location_ids: tableIdsOf(b), auto: isAutoPlaced(b) }] : [];
  });

export const tableNames = (ids: string[], tables: PlanTable[]): string =>
  ids.map((id) => tables.find((t) => t.id === id)?.name ?? "?").join(" + ");

/** Tables et réunions libres pour un créneau, de la plus juste à la plus grande. */
export const freeOptions = (
  slot: { party_size: number; from: number; to: number; excludeId?: string },
  ctx: PlanContext,
): Array<{ tableIds: string[]; seats: number }> => {
  const probe = {
    booking_id: slot.excludeId ?? "",
    party_size: slot.party_size,
    booking_date_from: slot.from,
    booking_date_to: slot.to,
  } as DayBooking;
  const free = (ids: string[]) =>
    !ids.some((id) => ctx.closedTableIds.includes(id)) && holdersOf(ids, probe, ctx.bookings).length === 0;
  return [
    ...ctx.tables.filter((t) => t.seats > 0).map((t) => ({ tableIds: [t.id], seats: t.seats })),
    ...ctx.combinations.map((c) => ({ tableIds: c.tableIds, seats: c.seats })),
  ]
    .filter((o) => o.seats >= slot.party_size && free(o.tableIds))
    .sort((a, b) => a.seats - b.seats || a.tableIds.length - b.tableIds.length);
};

/** Texte du résultat du placement automatique d'un service. */
export const autoPlaceServiceText = (r: { placed: number; moved: number; unplaced: string[] }): string => {
  const parts: string[] = [];
  if (r.placed > 0) parts.push(`${r.placed} réservation${r.placed > 1 ? "s" : ""} placée${r.placed > 1 ? "s" : ""}`);
  if (r.moved > 0) parts.push(`${r.moved} changée${r.moved > 1 ? "s" : ""} de table`);
  const left = r.unplaced.length;
  if (left > 0) parts.push(`${left} sans table libre`);
  if (parts.length === 0) return "Toutes les réservations ont déjà une table.";
  return `${parts.join(", ")}.`;
};
