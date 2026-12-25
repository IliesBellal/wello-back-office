/** reservationsService : la fiche s'ouvre quel que soit le code de succès de l'API. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() }));

vi.mock("@/services/apiClient", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/services/apiClient")>();
  return { ...original, apiClient: api };
});

import { getBookingById, listBookings } from "../reservationsService";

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

  it("signale toujours un refus", async () => {
    api.get.mockResolvedValue({ id: "bookings.get", data: { status: "error", message: "introuvable" } });
    await expect(getBookingById("12")).rejects.toThrow("introuvable");
  });
});
