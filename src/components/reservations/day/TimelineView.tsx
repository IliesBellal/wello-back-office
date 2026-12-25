import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DndContext, MouseSensor, TouchSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { clock, isClosed, isEditable, minutesOfDay, minutesToClock, servicesOf, type ServiceView } from "@/lib/bookings/day";
import { changesOf, holdersOf, planDrop, tableIdsOf, tableNames, type PlanContext } from "@/lib/bookings/tablePlan";
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import { bookingBlockClassName } from "@/components/reservations/bookingStatus";
import { VipStar } from "./BookingChips";
import type { PlanEditor } from "./usePlanEditor";
import type { PlanRoom } from "./usePlanRoom";

/** Échelle minimum ; le planning s'élargit pour remplir l'écran. */
const MIN_PX_PER_MINUTE = 2;
const STEP = 15;
const ROW = 44;
const LABEL = 108;

/** Changement d'heure demandé par un glissement, à confirmer. */
export interface MoveRequest {
  booking: DayBooking;
  /** Minutes depuis minuit. */
  start: number;
  /** Absent : tables inchangées. */
  tableIds?: string[];
}

interface TimelineViewProps {
  day: BookingDay;
  bookings: DayBooking[];
  service: ServiceView | null;
  room: PlanRoom;
  context: PlanContext;
  editor: PlanEditor;
  nowSeconds: number;
  onOpen: (booking: DayBooking) => void;
  onMove: (request: MoveRequest) => void;
  onCreateAt: (minutes: number, tableId: string | null) => void;
}

/**
 * Planning tables × heures. Glisser de haut en bas change la table ; de gauche
 * à droite, l'heure (avec confirmation : le client est prévenu).
 */
export function TimelineView({ day, bookings, service, room, context, editor, nowSeconds, onOpen, onMove, onCreateAt }: TimelineViewProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );
  const visible = useMemo(() => bookings.filter((b) => !isClosed(b)), [bookings]);
  const minutes = (seconds: number) => minutesOfDay(seconds, day.date, day.timezone);

  // Fenêtre : les heures du service, élargies aux réservations qui en sortent.
  const services = service ? [service] : servicesOf(day.services);
  const starts = [...services.map((s) => s.open), ...visible.map((b) => minutes(b.booking_date_from))];
  const ends = [...services.map((s) => s.close), ...visible.map((b) => minutes(b.booking_date_to))];
  const from = Math.floor((starts.length ? Math.min(...starts) : 720) / 60) * 60;
  const to = Math.ceil((ends.length ? Math.max(...ends) : 1380) / 60) * 60;
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  useLayoutEffect(() => {
    if (!frame) return;
    const measure = () => setFrameWidth(frame.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame]);
  const scale = Math.max(MIN_PX_PER_MINUTE, (frameWidth - LABEL) / (to - from));
  const width = (to - from) * scale;
  const hours = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
  const now = minutes(nowSeconds);

  const rows = useMemo(() => {
    const floors = room.plan?.floors ?? [];
    return floors
      .map((f) => ({ floor: f, tables: (room.plan?.locations ?? []).filter((l) => l.enabled && l.floor_id === f.id) }))
      .filter((f) => f.tables.length > 0);
  }, [room.plan]);

  if (room.loading) return <Skeleton className="h-full min-h-[320px] w-full" />;

  const unplaced = visible.filter((b) => b.tables.length === 0);
  const lanes = lanesOf(unplaced);

  const onDragEnd = (event: DragEndEvent) => {
    const booking = event.active.data.current?.booking as DayBooking | undefined;
    if (!booking) return;
    const source = String(event.active.data.current?.tableId ?? "");
    const target = event.over ? String(event.over.id).replace(/^row:/, "") : source;
    const start = minutes(booking.booking_date_from);
    const shift = isEditable(booking) ? Math.round(event.delta.x / scale / STEP) * STEP : 0;
    const tableChanged = target !== source;

    if (shift === 0) {
      if (!tableChanged) return;
      if (target === "none") {
        if (booking.status !== "seated") {
          void editor.apply([{ booking_id: booking.booking_id, location_ids: [] }], `${booking.customer.name || "Client"} n'a plus de table.`);
        }
        return;
      }
      const drop = planDrop(booking, target, context);
      if (drop.kind === "taken") {
        toast.error(`${tableNames([target], room.tables)} est prise par ${drop.by.customer.name || "un client"} à ${clock(drop.by.booking_date_from, day.timezone)}.`, { id: "booking-plan" });
      } else if (drop.kind !== "none") {
        void editor.apply(changesOf(booking, drop), `${booking.customer.name || "Client"} est sur ${tableNames(drop.tableIds, room.tables)}.`);
      }
      return;
    }

    // Heure changée, et peut-être la table : contrôlée à la nouvelle heure.
    const moved: DayBooking = {
      ...booking,
      booking_date_from: booking.booking_date_from + shift * 60,
      booking_date_to: booking.booking_date_to + shift * 60,
    };
    let tableIds: string[] | undefined;
    if (tableChanged) {
      if (target === "none") tableIds = [];
      else {
        const drop = planDrop({ ...moved, tables: [] }, target, context);
        if (drop.kind !== "assign") {
          toast.error(`${tableNames([target], room.tables)} est prise à ${minutesToClock(start + shift)}.`, { id: "booking-plan" });
          return;
        }
        tableIds = drop.tableIds;
      }
    } else if (tableIdsOf(booking).length > 0 && holdersOf(tableIdsOf(booking), moved, context.bookings).length > 0) {
      toast.error(`${tableNames(tableIdsOf(booking), room.tables)} est prise à ${minutesToClock(start + shift)}.`, { id: "booking-plan" });
      return;
    }
    onMove({ booking, start: start + shift, tableIds });
  };

  const block = (b: DayBooking, tableId: string, top = 0) => (
    <Block
      key={`${b.booking_id}:${tableId}`}
      booking={b}
      tableId={tableId}
      day={day}
      scale={scale}
      left={(minutes(b.booking_date_from) - from) * scale}
      width={Math.max(minutes(b.booking_date_to) - minutes(b.booking_date_from), 30) * scale}
      top={top}
      onOpen={onOpen}
    />
  );

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragEnd={onDragEnd}>
      <div ref={setFrame} className="min-h-0 flex-1 overflow-auto rounded-lg border bg-card max-md:max-h-[75vh]">
        <div style={{ width: LABEL + width }}>
          <div className="sticky top-0 z-30 flex border-b bg-card">
            <div className="sticky left-0 z-10 shrink-0 border-r bg-card" style={{ width: LABEL }} />
            {hours.map((h) => (
              <div key={h} className="shrink-0 border-r px-2 py-1.5 last:border-r-0 text-xs font-medium tabular-nums text-muted-foreground" style={{ width: 60 * scale }}>
                {minutesToClock(h)}
              </div>
            ))}
          </div>

          <div className="relative">
            {now >= from && now <= to && (
              <div className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-brand-orange" style={{ left: LABEL + (now - from) * scale }} aria-hidden="true" />
            )}
            <Lane id="none" label="Sans table" detail={unplaced.length ? String(unplaced.length) : ""} height={Math.max(lanes.length, 1) * ROW} width={width} scale={scale} highlight={unplaced.length > 0} onEmpty={(m) => onCreateAt(from + m, null)}>
              {lanes.flatMap((lane, i) => lane.map((b) => block(b, "none", i * ROW)))}
            </Lane>
            {rows.map(({ floor, tables }) => (
              <div key={floor.id}>
                {rows.length > 1 && (
                  <div className="border-b bg-muted">
                    <p className="sticky left-0 w-max px-3 py-1 text-xs font-semibold">{floor.name}</p>
                  </div>
                )}
                {tables.map((t) => (
                  <Lane
                    key={t.location_id}
                    id={t.location_id}
                    label={t.location_name}
                    detail={day.closed_location_ids.includes(t.location_id) ? "Fermée" : `${t.seats} pl.`}
                    height={ROW}
                    width={width}
                    scale={scale}
                    closed={day.closed_location_ids.includes(t.location_id)}
                    onEmpty={(m) => onCreateAt(from + m, t.location_id)}
                  >
                    {visible.filter((b) => tableIdsOf(b).includes(t.location_id)).map((b) => block(b, t.location_id))}
                  </Lane>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </DndContext>
  );
}

/** Lignes sans chevauchement pour les réservations sans table. */
const lanesOf = (bookings: DayBooking[]): DayBooking[][] => {
  const lanes: DayBooking[][] = [];
  for (const b of [...bookings].sort((x, y) => x.booking_date_from - y.booking_date_from)) {
    const lane = lanes.find((l) => l[l.length - 1].booking_date_to <= b.booking_date_from);
    if (lane) lane.push(b);
    else lanes.push([b]);
  }
  return lanes;
};

interface LaneProps {
  id: string;
  label: string;
  detail: string;
  height: number;
  width: number;
  /** Pixels par minute. */
  scale: number;
  closed?: boolean;
  highlight?: boolean;
  /** Clic dans le vide : minutes depuis le début de la ligne. */
  onEmpty: (minutes: number) => void;
  children: ReactNode;
}

function Lane({ id, label, detail, height, width, scale, closed, highlight, onEmpty, children }: LaneProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `row:${id}` });
  return (
    <div className="flex border-b last:border-b-0">
      <div className={cn("sticky left-0 z-20 flex shrink-0 items-center justify-between gap-1 border-r px-3 text-sm", highlight ? "bg-orange-50" : "bg-card")} style={{ width: LABEL, height }}>
        <span className="truncate font-medium">{label}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{detail}</span>
      </div>
      <div
        ref={setNodeRef}
        onClick={(e) => {
          if (e.target !== e.currentTarget) return;
          const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
          onEmpty(Math.floor(x / scale / STEP) * STEP);
        }}
        title="Cliquez pour ajouter une réservation"
        className={cn("relative cursor-copy", closed && "bg-muted", highlight && "bg-orange-50/50", isOver && "bg-primary/10")}
        style={{
          width,
          height,
          backgroundImage: "linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px)",
          backgroundSize: `${30 * scale}px 100%`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Block({
  booking: b,
  tableId,
  day,
  scale,
  left,
  width,
  top,
  onOpen,
}: {
  booking: DayBooking;
  tableId: string;
  day: BookingDay;
  scale: number;
  left: number;
  width: number;
  top: number;
  onOpen: (b: DayBooking) => void;
}) {
  const movable = isEditable(b) || b.status === "seated";
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `block:${b.booking_id}:${tableId}`,
    data: { booking: b, tableId },
    disabled: !movable,
  });
  const shift = transform && isEditable(b) ? Math.round(transform.x / scale / STEP) * STEP : 0;
  const start = minutesOfDay(b.booking_date_from, day.date, day.timezone) + shift;
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      // Le clic qui termine un glissement est déjà arrêté par dnd-kit.
      onClick={() => onOpen(b)}
      title={`${clock(b.booking_date_from, day.timezone)} – ${clock(b.booking_date_to, day.timezone)} · ${b.customer.name || "Client"} · ${b.party_size} couverts`}
      className={cn(
        "absolute flex touch-manipulation items-center gap-1.5 overflow-hidden rounded-md border px-2 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        bookingBlockClassName(b),
        movable ? "cursor-grab" : "cursor-pointer",
        isDragging && "z-40 cursor-grabbing shadow-lg ring-2 ring-primary",
      )}
      style={{
        left: left + shift * scale,
        width: width - 3,
        top: top + 4,
        height: ROW - 8,
        transform: transform ? `translateY(${transform.y}px)` : undefined,
      }}
    >
      <span className="font-semibold tabular-nums">{minutesToClock(start)}</span>
      <VipStar customer={b.customer} />
      <span className="truncate">{b.customer.name || "Client"}</span>
      <span className="ml-auto tabular-nums opacity-70">{b.party_size}</span>
    </button>
  );
}
