import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import { DayListView } from "./DayListView";
import { TodoStripContent } from "./TodoStrip";
import { DayColumn } from "./WeekView";
import type { BookingActions } from "./useBookingActions";

const at = (time: string) => Date.parse(`2026-12-28T${time}:00+01:00`) / 1000;

const booking = (id: string, time: string, name: string, over: Partial<DayBooking> = {}): DayBooking => ({
  booking_id: id,
  booking_number: `R-${id}`,
  status: "confirmed",
  source: "web",
  booking_date_from: at(time),
  booking_date_to: at(time) + 5400,
  party_size: 2,
  comment: "",
  customer: { customer_id: id, name, tel: "", email: "", note: "", vip: false, visits: 0, no_shows: 0, cancellations: 0 },
  tables: [],
  needs_placement: false,
  ...over,
});

const day = (bookings: DayBooking[], services = true): BookingDay => ({
  date: "2026-12-28",
  timezone: "Europe/Paris",
  table_mode: "covers",
  services: services
    ? [
        { id: "l", hour_from: "12:00:00", hour_to: "14:30:00", booking_capacity: 30 },
        { id: "d", hour_from: "19:00:00", hour_to: "23:00:00", booking_capacity: 4 },
      ]
    : [],
  closed_location_ids: [],
  bookings,
});

const actions = (over: Partial<BookingActions> = {}): BookingActions => ({
  accept: vi.fn(),
  seat: vi.fn(),
  complete: vi.fn(),
  askDeny: vi.fn(),
  askCancel: vi.fn(),
  askNoShow: vi.fn(),
  busyId: null,
  dialogs: null,
  ...over,
});

const list = (bookings: DayBooking[], over: Partial<Parameters<typeof DayListView>[0]> = {}) =>
  renderToStaticMarkup(
    <DayListView day={day(bookings)} bookings={bookings} searching={false} actions={actions()} onOpen={vi.fn()} onEdit={vi.fn()} onCreate={vi.fn()} {...over} />,
  );

describe("liste de la journée", () => {
  it("propose l'action suivante de chaque réservation", () => {
    expect(list([booking("1", "20:00", "Paul", { status: "pending" })])).toMatch(/Accepter[\s\S]*Refuser/);
    expect(list([booking("1", "20:00", "Paul")])).toContain("Installer");
    expect(list([booking("1", "20:00", "Paul", { status: "seated" })])).toContain("Terminer");
    expect(list([booking("1", "20:00", "Paul", { status: "no_show" })])).toContain("Client arrivé");
    const done = list([booking("1", "20:00", "Paul", { status: "completed" })]);
    expect(done).not.toMatch(/Installer|Terminer<|Accepter/);
  });

  it("montre ce qu'il faut savoir du client", () => {
    const html = list([
      booking("1", "20:00", "Élodie", {
        comment: "Chaise haute",
        customer: { customer_id: "1", name: "Élodie", tel: "", email: "", note: "Près de la fenêtre", vip: true, visits: 6, no_shows: 2, cancellations: 0 },
      }),
    ]);
    expect(html).toContain("Client VIP");
    expect(html).toContain("6 visites");
    expect(html).toContain("2 absences");
    expect(html).toContain("Chaise haute · Près de la fenêtre");
    expect(html).toContain("À placer");
  });

  it("distingue une journée vide d'une recherche sans résultat", () => {
    expect(list([])).toContain("Nouvelle réservation");
    expect(list([], { searching: true })).toContain("ne correspond à cette recherche");
  });
});

describe("à traiter", () => {
  const strip = (requests: number, guarantees: number) =>
    renderToStaticMarkup(
      <TodoStripContent
        requests={Array.from({ length: requests }, (_, i) => ({ booking_id: String(i), status: "pending", customer_name: "Paul", party_size: 2, booking_date_from: at("20:00") })) as never}
        guarantees={Array.from({ length: guarantees }, (_, i) => ({ booking_id: `g${i}` })) as never}
        timezone="Europe/Paris"
        actions={actions()}
        onOpen={vi.fn()}
        initialTab={guarantees ? undefined : "pending"}
      />,
    );

  it("disparaît quand il n'y a rien à faire", () => {
    expect(strip(0, 0)).toBe("");
  });

  it("annonce les demandes, avec la date et l'heure du restaurant", () => {
    const html = strip(2, 0);
    expect(html).toContain("2 demandes en attente de réponse");
    expect(html).toContain("lundi 28 décembre à 20:00");
    expect(html).toContain("Accepter");
  });

  it("annonce les absences à facturer ou non", () => {
    expect(strip(1, 1)).toContain("1 absence ou annulation à facturer ou non");
  });
});

describe("semaine", () => {
  const column = (d: BookingDay) =>
    renderToStaticMarkup(
      <MemoryRouter>
        <DayColumn day={d} />
      </MemoryRouter>,
    );

  it("compte chaque service et ouvre la réservation", () => {
    const html = column(day([booking("1", "12:30", "Karim", { party_size: 6 }), booking("2", "20:00", "Hugo", { party_size: 5 }), booking("3", "20:00", "Marc", { status: "cancelled" })]));
    expect(html).toContain("Midi");
    expect(html).toContain("Soir");
    expect(html).toContain("/ 30");
    expect(html).toContain("bg-rose-500"); // 5 couverts pour 4 places
    expect(html).toContain("booking=2");
    expect(html).toContain("1 à placer");
    expect(html).not.toContain("Marc");
  });

  it("dit quand le restaurant ne prend pas de réservation", () => {
    expect(column(day([], false))).toContain("Fermé à la réservation");
  });
});
