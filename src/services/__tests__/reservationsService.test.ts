/** reservationsService : la fiche s'ouvre quel que soit le code de succès de l'API. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }));

vi.mock("@/services/apiClient", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/services/apiClient")>();
  return { ...original, apiClient: api };
});

import { getBookingAvailability, getBookingById, listBookings } from "../reservationsService";

beforeEach(() => Object.values(api).forEach((fn) => fn.mockReset()));

describe("reservationsService", () => {
  it("ouvre la fiche : GET /bookings/{id} répond « ok »", async () => {
    api.get.mockResolvedValue({ id: "bookings.get", data: { status: "ok", booking: { booking_id: "12", booking_date_from: 1798225200 } } });
    await expect(getBookingById("12")).resolves.toMatchObject({ booking_id: "12", booking_date_from: 1798225200 });
  });

  it("lit la liste : GET /bookings répond « 1 »", async () => {
    api.get.mockResolvedValue({ id: "bookings.list", data: { status: "1", bookings: [{ booking_id: "12" }], metadata: { total_items: 1 } } });
    const { data, metadata } = await listBookings({});
    expect(data).toHaveLength(1);
    expect(metadata.totalItems).toBe(1);
  });

  it("lit les tables et les créneaux d'une journée", async () => {
    api.get.mockResolvedValue({
      id: "bookings.get_availability",
      data: { status: "1", locations: [{ location_id: "7", location_name: "T7" }], time_ranges: [], booking_slots: [{ date_from: "2026-12-28 19:00:00" }], requested_date: "2026-12-28" },
    });
    const availability = await getBookingAvailability("2026-12-28");
    expect(availability.locations).toHaveLength(1);
    expect(availability.booking_slots).toHaveLength(1);
  });

  it("signale toujours un refus", async () => {
    api.get.mockResolvedValue({ id: "bookings.get", data: { status: "error", message: "introuvable" } });
    await expect(getBookingById("12")).rejects.toThrow("introuvable");
  });
});
