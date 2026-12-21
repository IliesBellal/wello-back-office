import { describe, expect, it } from "vitest";
import { buildDaySchedules, rangeDays, toPayload } from "./openingHoursPayload";
import type { HourOfOperation } from "@/types/settings";

const hour = (patch: Partial<HourOfOperation>): HourOfOperation => ({
  id: "h1",
  day_of_week_from: 1,
  day_of_week_to: 5,
  hour_from: "12:00:00",
  hour_to: "14:30:00",
  booking_capacity: 30,
  first_booking_time: "12:15:00",
  last_booking_time: "13:30:00",
  valid_from: "2020-01-01 00:00:00",
  enabled: true,
  bookings_enabled: false,
  ...patch,
});

describe("rangeDays", () => {
  it("couvre une plage simple et une plage en boucle", () => {
    expect(rangeDays(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(rangeDays(6, 1)).toEqual([6, 7, 1]);
    expect(rangeDays(3, 3)).toEqual([3]);
  });
});

describe("horaires d'ouverture et réglages de réservation", () => {
  it("n'envoie aucun réglage de réservation sur une mise à jour", () => {
    const schedules = buildDaySchedules([hour({})]);
    const monday = schedules.find((s) => s.day === 1)!;
    const payload = toPayload(1, { ...monday.slots[0], hour_to: "15:00" }, false);
    expect(payload).not.toHaveProperty("booking_capacity");
    expect(payload).not.toHaveProperty("first_booking_time");
    expect(payload).not.toHaveProperty("bookings_enabled");
    expect(payload.hour_to).toBe("15:00:00");
  });

  it("reporte ceux de la plage d'origine sur les autres jours créés", () => {
    const schedules = buildDaySchedules([hour({})]);
    const tuesday = schedules.find((s) => s.day === 2)!;
    expect(tuesday.slots[0].id).toBeUndefined();
    const payload = toPayload(2, tuesday.slots[0], true);
    expect(payload.booking_capacity).toBe(30);
    expect(payload.first_booking_time).toBe("12:15:00");
    expect(payload.last_booking_time).toBe("13:30:00");
    expect(payload.bookings_enabled).toBe(false);
  });

  it("n'invente pas de places pour une plage toute nouvelle", () => {
    const payload = toPayload(1, { hour_from: "09:00", hour_to: "22:00" }, true);
    expect(payload).not.toHaveProperty("booking_capacity");
  });
});
