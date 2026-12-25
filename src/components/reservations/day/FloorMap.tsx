import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import { areaBounds, obstacleBounds, tableBounds } from "@/lib/floorplan/geometry";
import type { Location, PlanSnapshot } from "@/lib/floorplan/types";
import { clock } from "@/lib/bookings/day";
import type { TableFit } from "@/lib/bookings/tablePlan";
import type { DayBooking } from "@/services/bookingDayService";
import { bookingBlockClassName } from "@/components/reservations/bookingStatus";

// Salle vue du dessus. Mêmes positions que l'éditeur du plan, mais cadrée sur
// ce qui est dessiné et avec des tables toujours assez grandes pour y lire
// l'heure et le nom : une grande salle défile au lieu de rapetisser.

const MARGIN = 30;
/** Côté minimum d'une table à l'écran, en pixels. */
const MIN_TABLE = 64;
/** Largeur utile d'une étiquette (heure + nom), quand la place existe autour de la table. */
const LABEL_WIDTH = 132;
const MAX_SCALE = 1.7;

const FIT_CLASS: Record<TableFit, string> = {
  current: "border-primary bg-primary/10 ring-2 ring-primary",
  fits: "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400",
  combined: "border-emerald-500 border-dashed bg-emerald-50 ring-2 ring-emerald-300",
  small: "border-amber-400 bg-amber-50 ring-2 ring-amber-300",
  swap: "border-violet-400 bg-violet-50 ring-2 ring-violet-300",
  closed: "border-dashed border-zinc-300 bg-zinc-100 opacity-70",
  taken: "border-border bg-muted opacity-45",
};

const FIT_LABEL: Record<TableFit, string> = {
  current: "Sa table",
  fits: "Libre",
  combined: "À réunir",
  small: "Trop petite",
  swap: "Échanger",
  closed: "Fermée",
  taken: "Prise",
};

interface FloorMapProps {
  plan: PlanSnapshot;
  floorId: string;
  timezone: string;
  /** Réservations de chaque table, par heure. */
  held: Map<string, DayBooking[]>;
  closedTableIds: string[];
  /** Réservation en main (glissée ou choisie). */
  active: DayBooking | null;
  fitOf: (tableId: string) => TableFit;
  selectedId: string | null;
  onTable: (tableId: string) => void;
  onBooking: (booking: DayBooking, tableId: string) => void;
}

export function FloorMap(props: FloorMapProps) {
  const { plan, floorId } = props;
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const tables = useMemo(() => plan.locations.filter((l) => l.enabled && l.floor_id === floorId), [plan.locations, floorId]);
  const obstacles = useMemo(() => plan.obstacles.filter((o) => o.floorId === floorId), [plan.obstacles, floorId]);
  const areas = useMemo(() => plan.areas.filter((a) => a.floorId === floorId), [plan.areas, floorId]);

  const box = useMemo(() => {
    const rects = [...tables.map(tableBounds), ...obstacles.map(obstacleBounds), ...areas.map(areaBounds)];
    if (rects.length === 0) return { x: 0, y: 0, width: 1000, height: 1000 };
    const x = Math.min(...rects.map((r) => r.x)) - MARGIN;
    const y = Math.min(...rects.map((r) => r.y)) - MARGIN;
    return {
      x,
      y,
      width: Math.max(...rects.map((r) => r.x + r.width)) + MARGIN - x,
      height: Math.max(...rects.map((r) => r.y + r.height)) + MARGIN - y,
    };
  }, [tables, obstacles, areas]);

  const fit = size.width ? Math.min(size.width / box.width, size.height / box.height) : 1;
  const smallest = Math.min(...tables.map((t) => Math.min(t.width, t.height)), 1000);
  const scale = Math.min(Math.max(fit, MIN_TABLE / smallest), Math.max(MAX_SCALE, MIN_TABLE / smallest));
  const px = (v: number) => v * scale;
  const labels = useMemo(() => labelWidths(tables, scale), [tables, scale]);

  return (
    <div ref={frame} className="h-full w-full overflow-auto">
      <div
        className="relative mx-auto"
        style={{ width: px(box.width), height: px(box.height), marginTop: Math.max(0, (size.height - px(box.height)) / 2) }}
      >
        <svg className="absolute inset-0" width={px(box.width)} height={px(box.height)} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true">
          {areas.map((a) => (
            <g key={a.id}>
              <polygon points={a.points.map((p) => `${p.x},${p.y}`).join(" ")} fill={a.color} stroke={a.strokeColor} strokeWidth={1.5} opacity={0.5} />
              {a.points[0] && (
                <text x={a.points[0].x + 8} y={a.points[0].y + 18} fontSize={14} className="fill-muted-foreground">
                  {a.name}
                </text>
              )}
            </g>
          ))}
          {obstacles.map((o) => (
            <rect
              key={o.id}
              x={o.x - o.width / 2}
              y={o.y - o.height / 2}
              width={o.width}
              height={o.height}
              rx={o.type === "plant" || o.type === "pillar" ? Math.min(o.width, o.height) / 2 : 3}
              transform={`rotate(${o.angle} ${o.x} ${o.y})`}
              className={o.type === "window" ? "fill-sky-200" : o.type === "plant" ? "fill-emerald-200" : "fill-zinc-300"}
            />
          ))}
        </svg>
        {tables.map((t) => (
          <MapTable key={t.location_id} table={t} box={box} scale={scale} labelWidth={labels.get(t.location_id) ?? MIN_TABLE} {...props} />
        ))}
      </div>
    </div>
  );
}

/**
 * Une étiquette peut dépasser d'une petite table, jusqu'à la moitié de
 * l'espace qui la sépare de sa voisine : le nom se lit sans agrandir la salle.
 */
function labelWidths(tables: Location[], scale: number): Map<string, number> {
  const rects = tables.map((t) => ({ id: t.location_id, ...tableBounds(t) }));
  return new Map(
    rects.map((r) => {
      let gap = Infinity;
      for (const o of rects) {
        if (o.id === r.id || o.y >= r.y + r.height || o.y + o.height <= r.y) continue;
        gap = Math.min(gap, o.x >= r.x ? o.x - (r.x + r.width) : r.x - (o.x + o.width));
      }
      const inside = r.width * scale - 8;
      const available = r.width * scale + Math.max(0, gap) * scale - 6;
      return [r.id, Math.max(inside, Math.min(LABEL_WIDTH, available))];
    }),
  );
}

function MapTable({
  table,
  box,
  scale,
  labelWidth,
  timezone,
  held,
  closedTableIds,
  active,
  fitOf,
  selectedId,
  onTable,
  onBooking,
}: FloorMapProps & { table: Location; box: { x: number; y: number }; scale: number; labelWidth: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: `table:${table.location_id}` });
  const bookings = held.get(table.location_id) ?? [];
  const closed = closedTableIds.includes(table.location_id);
  const fit = active ? fitOf(table.location_id) : null;
  const bounds = tableBounds(table);
  const round = table.shape === "circle" || table.shape === "oval";
  const allowed = fit !== null && fit !== "taken" && fit !== "current";

  return (
    <div
      ref={setNodeRef}
      className="absolute"
      style={{ left: (bounds.x - box.x) * scale, top: (bounds.y - box.y) * scale, width: bounds.width * scale, height: bounds.height * scale }}
    >
      <button
        type="button"
        aria-label={`Table ${table.location_name}, ${table.seats} places${fit ? `, ${FIT_LABEL[fit].toLowerCase()}` : ""}`}
        aria-disabled={active ? !allowed : undefined}
        onClick={() => onTable(table.location_id)}
        className={cn(
          "absolute left-1/2 top-1/2 border-2 transition-[background-color,border-color,opacity,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          round ? "rounded-[50%]" : "rounded-xl",
          fit ? FIT_CLASS[fit] : closed ? "border-dashed border-zinc-300 bg-zinc-100" : bookings.length > 0 ? "border-border bg-card shadow-sm" : "border-dashed border-zinc-300 bg-card/70",
          isOver && allowed && "bg-emerald-200 ring-4",
          active && !allowed && "cursor-not-allowed",
        )}
        style={{ width: table.width * scale, height: table.height * scale, transform: `translate(-50%, -50%) rotate(${table.angle}deg)` }}
      />
      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-0.5 text-center" style={{ width: labelWidth }}>
        <p className="max-w-full truncate text-xs font-semibold leading-tight">
          {table.location_name} <span className="font-normal text-muted-foreground">{table.seats} pl.</span>
        </p>
        {fit && fit !== "taken" && bookings.length === 0 && <p className="text-[11px] leading-tight text-muted-foreground">{FIT_LABEL[fit]}</p>}
        {closed && !fit && bookings.length === 0 && <p className="text-[11px] leading-tight text-muted-foreground">Fermée</p>}
        {bookings.map((b) => (
          <DraggableBooking key={b.booking_id} booking={b} from={table.location_id}>
            {(drag) => (
              <button
                type="button"
                {...drag}
                onClick={() => onBooking(b, table.location_id)}
                title={`${clock(b.booking_date_from, timezone)} · ${b.customer.name || "Client"} · ${b.party_size} couverts`}
                className={cn(
                  "pointer-events-auto flex max-w-full cursor-grab touch-none items-center gap-1 rounded-md border px-1.5 py-0.5 shadow-sm text-[11px] leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  bookingBlockClassName(b),
                  selectedId === b.booking_id && "ring-2 ring-primary",
                )}
              >
                <span className="font-semibold tabular-nums">{clock(b.booking_date_from, timezone)}</span>
                <span className="truncate">{b.customer.name || "Client"}</span>
                <span className="tabular-nums opacity-70">{b.party_size}</span>
              </button>
            )}
          </DraggableBooking>
        ))}
      </div>
    </div>
  );
}

interface DraggableBookingProps {
  booking: DayBooking;
  /** D'où part le geste : une réservation sur deux tables a deux poignées. */
  from: string;
  disabled?: boolean;
  children: (props: Record<string, unknown>) => ReactNode;
}

export function DraggableBooking({ booking, from, disabled, children }: DraggableBookingProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `booking:${booking.booking_id}:${from}`,
    data: { booking },
    disabled,
  });
  return <>{children({ ref: setNodeRef, ...attributes, ...listeners, style: isDragging ? { opacity: 0.4 } : undefined })}</>;
}
