import { describe, expect, it } from "vitest";
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import {
  addDays,
  apiDateTime,
  clock,
  defaultServiceKey,
  groupByTime,
  inService,
  matchesSearch,
  minutesOfDay,
  serviceBounds,
  servicesOf,
  summarize,
  weekday,
} from "./day";
import { autoPlaceServiceText, changesOf, freeOptions, planDrop, tableFit, undoOf, type PlanContext } from "./tablePlan";

const TZ = "Europe/Paris";
const at = (time: string, date = "2026-12-28") => Date.parse(`${date}T${time}:00+01:00`) / 1000;

let next = 1;
const booking = (over: Partial<DayBooking> & { time?: string; tableIds?: string[]; auto?: boolean } = {}): DayBooking => {
  const { time = "20:00", tableIds = [], auto = false, ...rest } = over;
  const id = String(next++);
  return {
    booking_id: id,
    booking_number: `R-${id}`,
    status: "confirmed",
    source: "staff",
    booking_date_from: at(time),
    booking_date_to: at(time) + 90 * 60,
    party_size: 2,
    comment: "",
    customer: { customer_id: id, name: "Élodie Martin", tel: "+33612345678", email: "", note: "", vip: false, visits: 0, no_shows: 0, cancellations: 0 },
    tables: tableIds.map((t) => ({ booking_id: id, location_id: t, location_name: t, location_desc: "", assigned_by: auto ? "auto" : "staff" })),
    needs_placement: false,
    ...rest,
  };
};

const services = [
  { id: "d", hour_from: "19:00:00", hour_to: "23:00:00", booking_capacity: 40 },
  { id: "l", hour_from: "12:00:00", hour_to: "14:30:00", booking_capacity: 30 },
];
const day = (bookings: DayBooking[]): BookingDay => ({ date: "2026-12-28", timezone: TZ, table_mode: "covers", services, closed_location_ids: [], bookings });

describe("journée", () => {
  it("lit les heures dans le fuseau du restaurant, pas celui du navigateur", () => {
    expect(clock(at("20:00"), TZ)).toBe("20:00");
    expect(clock(at("20:00"), "America/New_York")).toBe("14:00");
    expect(minutesOfDay(at("00:30", "2026-12-29"), "2026-12-28", TZ)).toBe(1470);
    expect(apiDateTime("2026-12-28", 1470)).toBe("2026-12-29 00:30:00");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(weekday("2026-12-27")).toBe(7);
  });

  it("range chaque réservation dans un seul service", () => {
    const [lunch, dinner] = servicesOf(services);
    expect([lunch.label, dinner.label]).toEqual(["Midi", "Soir"]);
    expect(lunch.to).toBe(dinner.from);
    expect(serviceBounds(lunch)).toEqual({ to: "16:45" });
    expect(serviceBounds(dinner)).toEqual({ from: "16:45" });
    expect(serviceBounds(null)).toEqual({});
    const late = booking({ time: "14:45" });
    expect([inService(late, lunch, day([])), inService(late, dinner, day([]))]).toEqual([true, false]);
  });

  it("distingue deux services du même moment", () => {
    const two = servicesOf([
      { id: "a", hour_from: "18:30:00", hour_to: "20:30:00", booking_capacity: 40 },
      { id: "b", hour_from: "21:00:00", hour_to: "00:00:00", booking_capacity: 40 },
    ]);
    expect(two.map((s) => s.label)).toEqual(["Soir 18:30", "Soir 21:00"]);
    expect(two[1].close).toBe(1440);
  });

  it("ouvre le service en cours aujourd'hui, le plus rempli un autre jour", () => {
    const d = day([booking({ time: "12:30", party_size: 6 }), booking()]);
    expect(defaultServiceKey(d, at("10:00"))).toBe("0");
    expect(defaultServiceKey(d, at("15:00"))).toBe("1");
    expect(defaultServiceKey(d, at("10:00", "2026-12-25"))).toBe("0");
    expect(defaultServiceKey(day([]), at("10:00", "2026-12-25"))).toBe("1");
    expect(defaultServiceKey({ ...d, services: [services[0]] }, at("10:00"))).toBe("all");
  });

  it("compte ce qui est attendu, sans les annulées", () => {
    const list = [
      booking({ party_size: 4 }),
      booking({ status: "pending" }),
      booking({ status: "seated", party_size: 3, tableIds: ["1"] }),
      booking({ status: "cancelled", party_size: 10 }),
      booking({ status: "no_show", party_size: 10 }),
    ];
    expect(summarize(list)).toEqual({ bookings: 3, covers: 9, pending: 1, unplaced: 1, seatedCovers: 3 });
    expect(groupByTime([booking({ time: "21:00" }), ...list], TZ).map((g) => [g.time, g.covers, g.bookings.length])).toEqual([
      ["20:00", 9, 5],
      ["21:00", 2, 1],
    ]);
  });

  it("cherche sans accent et avec un numéro tapé à la française", () => {
    const b = booking();
    expect(["elodie", "06 12", "MARTIN", ""].every((q) => matchesSearch(b, q))).toBe(true);
    expect(matchesSearch(b, "dupont")).toBe(false);
  });
});

describe("plan de table", () => {
  const ctx = (bookings: DayBooking[], closedTableIds: string[] = []): PlanContext => ({
    tables: [
      { id: "1", name: "T1", seats: 2 },
      { id: "2", name: "T2", seats: 2 },
      { id: "4", name: "T4", seats: 4 },
    ],
    combinations: [{ tableIds: ["1", "2"], seats: 4 }],
    bookings,
    closedTableIds,
  });

  it("pose sur une table libre, propose la réunion, prévient si c'est trop petit", () => {
    const couple = booking();
    const four = booking({ party_size: 4 });
    const six = booking({ party_size: 6 });
    const c = ctx([couple, four, six]);
    expect(planDrop(couple, "1", c)).toMatchObject({ kind: "assign", tableIds: ["1"], combined: false, tooSmall: false });
    expect(planDrop(four, "1", c)).toMatchObject({ kind: "assign", tableIds: ["1", "2"], combined: true });
    expect(planDrop(six, "4", c)).toMatchObject({ kind: "assign", tableIds: ["4"], tooSmall: true });
    expect([tableFit(couple, "1", c), tableFit(four, "1", c), tableFit(six, "4", c)]).toEqual(["fits", "combined", "small"]);
    expect(tableFit(couple, "1", ctx([couple], ["1"]))).toBe("closed");
  });

  it("ne réunit pas une table déjà prise", () => {
    const holder = booking({ tableIds: ["2"] });
    const four = booking({ party_size: 4 });
    expect(planDrop(four, "1", ctx([holder, four]))).toMatchObject({ kind: "assign", tableIds: ["1"], tooSmall: true });
  });

  it("échange deux réservations, et l'annule", () => {
    const a = booking({ tableIds: ["1"], auto: true });
    const b = booking({ tableIds: ["4"], party_size: 4 });
    const c = ctx([a, b]);
    const drop = planDrop(a, "4", c);
    expect(drop).toMatchObject({ kind: "swap", tableIds: ["4"], otherTableIds: ["1"] });
    const changes = changesOf(a, drop);
    expect(changes).toEqual([
      { booking_id: a.booking_id, location_ids: ["4"] },
      { booking_id: b.booking_id, location_ids: ["1"] },
    ]);
    expect(undoOf(changes, c.bookings)).toEqual([
      { booking_id: a.booking_id, location_ids: ["1"], auto: true },
      { booking_id: b.booking_id, location_ids: ["4"], auto: false },
    ]);
  });

  it("ne déplace pas un client installé et refuse un échange qui en gêne un troisième", () => {
    const seated = booking({ tableIds: ["4"], status: "seated" });
    const a = booking({ tableIds: ["1"] });
    expect(planDrop(a, "4", ctx([seated, a]))).toMatchObject({ kind: "taken", by: seated });
    // T4 à 21 h passerait à T1, déjà reprise à 22 h par un autre.
    const late = booking({ tableIds: ["4"], time: "21:00" });
    const third = booking({ tableIds: ["1"], time: "22:00" });
    expect(planDrop(a, "4", ctx([late, a, third]))).toMatchObject({ kind: "taken" });
    const unplaced = booking();
    expect(planDrop(unplaced, "1", ctx([a, unplaced]))).toMatchObject({ kind: "taken", by: a });
  });

  it("accepte deux services sur la même table", () => {
    const first = booking({ tableIds: ["1"], time: "18:30" });
    const second = booking({ time: "20:00" });
    expect(planDrop(second, "1", ctx([first, second]))).toMatchObject({ kind: "assign", tableIds: ["1"] });
  });

  it("liste les tables libres d'un créneau, la plus juste d'abord", () => {
    const c = ctx([booking({ tableIds: ["1"] })]);
    expect(freeOptions({ party_size: 2, from: at("20:30"), to: at("22:00") }, c).map((o) => o.tableIds)).toEqual([["2"], ["4"]]);
    expect(freeOptions({ party_size: 2, from: at("22:00"), to: at("23:00") }, c).map((o) => o.tableIds)).toEqual([["1"], ["2"], ["4"], ["1", "2"]]);
  });

  it("résume le placement automatique", () => {
    expect(autoPlaceServiceText({ placed: 8, moved: 0, unplaced: [] })).toBe("8 réservations placées.");
    expect(autoPlaceServiceText({ placed: 1, moved: 1, unplaced: ["3"] })).toBe("1 réservation placée, 1 changée de table, 1 sans table libre.");
    expect(autoPlaceServiceText({ placed: 0, moved: 0, unplaced: [] })).toBe("Toutes les réservations ont déjà une table.");
  });
});
