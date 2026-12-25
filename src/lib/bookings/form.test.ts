import { describe, expect, it } from "vitest";
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import { calendarDays, calendarTitle, shiftCalendar } from "./calendar";
import { durationFor, durationOptions, endLabel, formErrors, slotGroups } from "./form";
import { serviceSheetHtml } from "./serviceSheet";

const services = [
  { id: "l", hour_from: "12:00:00", hour_to: "14:30:00", booking_capacity: 30 },
  { id: "d", hour_from: "19:00:00", hour_to: "23:00:00", booking_capacity: 40 },
];

describe("formulaire de réservation", () => {
  it("prévoit la durée selon la taille du groupe", () => {
    const rules = [
      { rule_id: "1", min_party_size: 5, max_party_size: 20, duration_minutes: 120, enabled: true },
      { rule_id: "2", min_party_size: 1, max_party_size: 4, duration_minutes: 60, enabled: false },
    ] as never;
    expect([durationFor(6, rules, 90), durationFor(2, rules, 90), durationFor(2, [], 0)]).toEqual([120, 90, 90]);
    expect(durationOptions(100)).toContain(100);
    expect(endLabel("23:15", 90)).toBe("00:45");
  });

  it("range les créneaux par service et garde ceux qui sont complets", () => {
    const slots = [
      { date_from: "2026-12-28 20:00:00", remaining_capacity: 0 },
      { date_from: "2026-12-28T12:15:00", remaining_capacity: 8 },
      { date_from: "2026-12-28 20:00:00", remaining_capacity: 0 },
      { date_from: "2026-12-29 20:00:00", remaining_capacity: 9 },
    ];
    expect(slotGroups(slots, services, "2026-12-28")).toEqual([
      { label: "Midi", slots: [{ time: "12:15", minutes: 735, remaining: 8 }] },
      { label: "Soir", slots: [{ time: "20:00", minutes: 1200, remaining: 0 }] },
    ]);
  });

  it("demande un nom, une heure et des coordonnées lisibles", () => {
    const ok = { name: "Paul", tel: "", email: "", partySize: 2, date: "2026-12-28", time: "20:00" };
    expect(formErrors(ok)).toEqual({});
    expect(Object.keys(formErrors({ ...ok, name: " ", tel: "0612", email: "paul@", partySize: 0, time: "" })).sort()).toEqual(["email", "name", "partySize", "tel", "time"]);
  });
});

describe("calendrier", () => {
  it("affiche des semaines entières", () => {
    const month = calendarDays("2026-12-28", "month");
    expect([month[0], month[month.length - 1], month.length]).toEqual(["2026-11-30", "2027-01-03", 35]);
    expect(calendarDays("2026-12-28", "week")).toHaveLength(7);
    // L'API accepte 62 jours au plus.
    for (let m = 1; m <= 12; m++) expect(calendarDays(`2026-${String(m).padStart(2, "0")}-15`, "month").length).toBeLessThanOrEqual(42);
  });

  it("avance d'une semaine ou d'un mois", () => {
    expect(shiftCalendar("2026-12-28", "week", 1)).toBe("2027-01-04");
    expect(shiftCalendar("2027-01-31", "month", 1)).toBe("2027-02-01");
    expect(calendarTitle("2026-12-28", "week")).toBe("28 décembre – 3 janvier");
  });
});

describe("feuille de service", () => {
  const b = (over: Partial<DayBooking>): DayBooking => ({
    booking_id: "1", booking_number: "R1", status: "confirmed", source: "web", party_size: 3, comment: "",
    booking_date_from: Date.parse("2026-12-28T20:00:00+01:00") / 1000, booking_date_to: Date.parse("2026-12-28T21:30:00+01:00") / 1000,
    customer: { customer_id: "1", name: "Paul", tel: "", email: "", note: "", vip: false, visits: 0, no_shows: 0, cancellations: 0 },
    tables: [], needs_placement: false, ...over,
  });
  const day: BookingDay = { date: "2026-12-28", timezone: "Europe/Paris", table_mode: "covers", services, closed_location_ids: [], bookings: [] };

  it("n'exécute jamais ce qu'un client a écrit", () => {
    const html = serviceSheetHtml(day, [b({ comment: '<img src=x onerror="alert(1)">' })], null);
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("compte les couverts attendus, sans les annulées", () => {
    const html = serviceSheetHtml(day, [b({}), b({ booking_id: "2", status: "cancelled" })], null);
    expect(html).toContain("1 réservation, 3 couverts");
    expect(html).toContain("20:00");
  });
});
