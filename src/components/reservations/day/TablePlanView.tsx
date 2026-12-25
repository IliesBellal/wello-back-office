import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Check, LayoutGrid, Loader2, Undo2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { clock, isActive, isUnplaced, serviceBounds, type ServiceView } from "@/lib/bookings/day";
import {
  changesOf,
  holdersOf,
  isAutoPlaced,
  occupancy,
  planDrop,
  tableFit,
  tableIdsOf,
  tableNames,
  type PlanContext,
} from "@/lib/bookings/tablePlan";
import type { AutoPlaceServiceResult, BookingDay, DayBooking } from "@/services/bookingDayService";
import { CustomerHabits, VipStar } from "./BookingChips";
import { DraggableBooking, FloorMap } from "./FloorMap";
import { Segmented } from "./Segmented";
import type { PlanEditor } from "./usePlanEditor";
import type { PlanRoom } from "./usePlanRoom";

interface TablePlanViewProps {
  day: BookingDay;
  /** Réservations du service affiché. */
  bookings: DayBooking[];
  service: ServiceView | null;
  room: PlanRoom;
  context: PlanContext;
  editor: PlanEditor;
  onOpen: (booking: DayBooking) => void;
}

/**
 * Plan de table d'un service : les réservations à gauche, la salle à droite.
 * On glisse une réservation sur une table, ou on touche l'une puis l'autre.
 */
export function TablePlanView({ day, bookings, service, room, context, editor, onOpen }: TablePlanViewProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const roomRef = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const [dragged, setDragged] = useState<DayBooking | null>(null);
  const [floorId, setFloorId] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AutoPlaceServiceResult["reorganize"] | null>(null);

  const current = useMemo(() => bookings.filter(isActive), [bookings]);
  const unplaced = current.filter((b) => b.tables.length === 0);
  const placed = current.filter((b) => b.tables.length > 0);
  const selected = current.find((b) => b.booking_id === selectedId) ?? null;
  const active = dragged ?? selected;
  const held = useMemo(() => occupancy(current), [current]);

  // La proposition ne vaut que pour l'état où elle a été faite.
  const planKey = current.map((b) => `${b.booking_id}:${tableIdsOf(b).join("+")}`).join(",");
  useEffect(() => setProposal(null), [planKey, service?.key, day.date]);
  useEffect(() => setAdding(false), [selectedId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelectedId(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (room.loading) return <Skeleton className="h-full min-h-[320px] w-full" />;
  if (room.failed || !room.plan) {
    return <Empty title="Le plan de salle n'a pas pu être chargé." text="Vérifiez votre connexion puis rechargez la page." />;
  }
  if (room.tables.length === 0) {
    return (
      <Empty title="Votre salle n'est pas encore dessinée" text="Ajoutez vos tables et leur nombre de places : vous pourrez ensuite y placer vos réservations.">
        <Button asChild>
          <Link to="/locations">Dessiner ma salle</Link>
        </Button>
      </Empty>
    );
  }

  const plan = room.plan;
  const floors = plan.floors.filter((f) => plan.locations.some((l) => l.enabled && l.floor_id === f.id));
  const floor = floors.find((f) => f.id === floorId) ?? floors[0];

  const place = async (booking: DayBooking, tableId: string): Promise<void> => {
    const table = tableNames([tableId], room.tables);
    const name = booking.customer.name || "Client";
    const drop = planDrop(booking, tableId, context);
    if (drop.kind === "none") return;
    if (drop.kind === "taken") {
      toast.error(`${table} est prise par ${drop.by.customer.name || "un client"} à ${clock(drop.by.booking_date_from, day.timezone)}.`, { id: "booking-plan" });
      return;
    }
    setSelectedId(null);
    const names = tableNames(drop.tableIds, room.tables);
    const text =
      drop.kind === "swap"
        ? `${name} et ${drop.other.customer.name || "Client"} ont échangé leurs tables.`
        : drop.tooSmall
          ? `${name} est sur ${names}, plus petite que son groupe (${booking.party_size} couverts).`
          : `${name} est sur ${names}.`;
    await editor.apply(changesOf(booking, drop), text);
  };

  /** « Ajouter une table » : réunit une table de plus à celles déjà choisies. */
  const addTable = async (booking: DayBooking, tableId: string): Promise<void> => {
    const ids = tableIdsOf(booking);
    const next = ids.includes(tableId) ? ids.filter((id) => id !== tableId) : [...ids, tableId];
    if (next.length === 0) return;
    const holder = holdersOf([tableId], booking, context.bookings)[0];
    if (!ids.includes(tableId) && holder) {
      toast.error(`${tableNames([tableId], room.tables)} est prise par ${holder.customer.name || "un client"}.`, { id: "booking-plan" });
      return;
    }
    await editor.apply([{ booking_id: booking.booking_id, location_ids: next }], `${booking.customer.name || "Client"} est sur ${tableNames(next, room.tables)}.`);
  };

  const removeTables = async (booking: DayBooking): Promise<void> => {
    if (booking.tables.length === 0 || booking.status === "seated") return;
    setSelectedId(null);
    await editor.apply([{ booking_id: booking.booking_id, location_ids: [] }], `${booking.customer.name || "Client"} n'a plus de table.`);
  };

  const onTable = (tableId: string) => {
    if (selected) {
      void (adding ? addTable(selected, tableId) : place(selected, tableId));
      return;
    }
    const first = held.get(tableId)?.[0];
    if (first) setSelectedId(first.booking_id);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const booking = event.active.data.current?.booking as DayBooking | undefined;
    setDragged(null);
    const target = event.over ? String(event.over.id) : "";
    if (!booking) return;
    if (target.startsWith("table:")) void place(booking, target.slice("table:".length));
    else if (target === "unplaced") void removeTables(booking);
  };

  const autoPlace = async (reorganize: boolean) => {
    setSelectedId(null);
    const result = await editor.autoPlace(serviceBounds(service), reorganize);
    setProposal(result?.reorganize ?? null);
  };

  const toPlace = current.filter(isUnplaced).length;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(e: DragStartEvent) => {
        setSelectedId(null);
        setDragged((e.active.data.current?.booking as DayBooking | undefined) ?? null);
      }}
      onDragCancel={() => setDragged(null)}
      onDragEnd={onDragEnd}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <aside className="flex max-h-[42vh] w-full shrink-0 flex-col gap-3 lg:max-h-none lg:w-72 xl:w-80">
          <div className="flex gap-2">
            <Button className="flex-1" disabled={editor.placing || toPlace === 0} onClick={() => void autoPlace(false)}>
              {editor.placing ? <Loader2 className="animate-spin" /> : <Wand2 />}
              Placement automatique
            </Button>
            <Button variant="outline" size="icon" aria-label="Annuler le dernier changement" title="Annuler le dernier changement" disabled={!editor.canUndo} onClick={editor.undo}>
              <Undo2 />
            </Button>
          </div>

          {proposal && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p>
                En changeant {proposal.moved} réservation{proposal.moved > 1 ? "s" : ""} de table, {proposal.placed} de plus{" "}
                {proposal.placed > 1 ? "auraient" : "aurait"} une place. Celles que vous avez placées vous-même ne bougent pas.
              </p>
              <Button size="sm" variant="outline" className="mt-2" disabled={editor.placing} onClick={() => void autoPlace(true)}>
                Réorganiser les tables
              </Button>
            </div>
          )}

          <BookingQueue
            day={day}
            unplaced={unplaced}
            placed={placed}
            selectedId={selectedId}
            dragging={dragged !== null && dragged.tables.length > 0}
            onSelect={(b) => {
              const next = selectedId === b.booking_id ? null : b.booking_id;
              setSelectedId(next);
              // Écran étroit : la salle est sous la liste, on l'amène à l'écran.
              if (next && window.matchMedia("(max-width: 1023px)").matches) roomRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        </aside>

        <section ref={roomRef} className="flex min-h-[360px] min-w-0 flex-1 flex-col max-md:h-[70vh] max-md:flex-none overflow-hidden rounded-lg border bg-card" aria-label="Salle">
          {(floors.length > 1 || selected) && (
            <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
              {floors.length > 1 ? (
                <Segmented
                  label="Salle"
                  value={floor.id}
                  onChange={setFloorId}
                  options={floors.map((f) => ({ value: f.id, label: f.name }))}
                />
              ) : (
                <span />
              )}
              {selected && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">
                    {clock(selected.booking_date_from, day.timezone)} {selected.customer.name || "Client"}, {selected.party_size} couverts
                  </span>
                  <span className="text-muted-foreground">{adding ? "Touchez les tables à réunir" : "Touchez une table"}</span>
                  {selected.tables.length > 0 && (
                    <Button size="sm" variant={adding ? "default" : "outline"} onClick={() => setAdding((v) => !v)}>
                      {adding ? "Terminé" : "Réunir des tables"}
                    </Button>
                  )}
                  {selected.tables.length > 0 && selected.status !== "seated" && (
                    <Button size="sm" variant="outline" onClick={() => void removeTables(selected)}>
                      Retirer la table
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => onOpen(selected)}>
                    Ouvrir
                  </Button>
                  <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Ne plus choisir" onClick={() => setSelectedId(null)}>
                    <X />
                  </Button>
                </div>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1 bg-muted/30 p-2">
            <FloorMap
              plan={plan}
              floorId={floor.id}
              timezone={day.timezone}
              held={held}
              closedTableIds={day.closed_location_ids}
              active={active}
              fitOf={(tableId) =>
                active
                  ? adding && selected
                    ? holdersOf([tableId], selected, context.bookings).length > 0
                      ? "taken"
                      : tableIdsOf(selected).includes(tableId)
                        ? "current"
                        : day.closed_location_ids.includes(tableId)
                          ? "closed"
                          : "fits"
                    : tableFit(active, tableId, context)
                  : "fits"
              }
              selectedId={selectedId}
              onTable={onTable}
              onBooking={(b, tableId) => (selected && selected.booking_id !== b.booking_id ? onTable(tableId) : setSelectedId((id) => (id === b.booking_id ? null : b.booking_id)))}
            />
          </div>
        </section>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="flex w-max max-w-64 cursor-grabbing items-center gap-2 rounded-lg border border-primary bg-card px-3 py-2 text-sm shadow-lg">
            <span className="font-semibold tabular-nums">{clock(dragged.booking_date_from, day.timezone)}</span>
            <span className="truncate">{dragged.customer.name || "Client"}</span>
            <span className="tabular-nums text-muted-foreground">{dragged.party_size}</span>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

interface BookingQueueProps {
  day: BookingDay;
  unplaced: DayBooking[];
  placed: DayBooking[];
  selectedId: string | null;
  /** Une réservation placée est en main : la liste accepte de la reprendre. */
  dragging: boolean;
  onSelect: (booking: DayBooking) => void;
}

function BookingQueue({ day, unplaced, placed, selectedId, dragging, onSelect }: BookingQueueProps) {
  const { setNodeRef, isOver } = useDroppable({ id: "unplaced" });
  return (
    <div
      ref={setNodeRef}
      className={cn("min-h-0 flex-1 overflow-y-auto rounded-lg border bg-card", dragging && "border-dashed border-primary", isOver && dragging && "bg-primary/5")}
    >
      <QueueTitle text={dragging ? "Déposez ici pour retirer la table" : "À placer"} count={unplaced.length} />
      {unplaced.length === 0 ? (
        <p className="flex items-center gap-2 px-3 pb-3 text-sm text-muted-foreground">
          <Check className="h-4 w-4 text-emerald-600" />
          {placed.length === 0 ? "Aucune réservation sur ce service." : "Tout le monde a une table."}
        </p>
      ) : (
        <ul className="space-y-1.5 px-2 pb-3">
          {unplaced.map((b) => (
            <QueueItem key={b.booking_id} booking={b} day={day} selected={selectedId === b.booking_id} onSelect={onSelect} />
          ))}
        </ul>
      )}
      {placed.length > 0 && (
        <>
          <QueueTitle text="Placées" count={placed.length} />
          <ul className="space-y-1 px-2 pb-2">
            {placed.map((b) => (
              <QueueItem key={b.booking_id} booking={b} day={day} selected={selectedId === b.booking_id} onSelect={onSelect} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const QueueTitle = ({ text, count }: { text: string; count: number }) => (
  <h2 className="sticky top-0 z-10 flex items-center justify-between bg-card px-3 py-2 text-sm font-semibold">
    {text}
    <span className="tabular-nums text-muted-foreground">{count}</span>
  </h2>
);

function QueueItem({ booking: b, day, selected, onSelect }: { booking: DayBooking; day: BookingDay; selected: boolean; onSelect: (b: DayBooking) => void }) {
  const placed = b.tables.length > 0;
  return (
    <li>
      <DraggableBooking booking={b} from="list">
        {(drag) => (
          <button
            type="button"
            {...drag}
            onClick={() => onSelect(b)}
            aria-pressed={selected}
            className={cn(
              "flex w-full cursor-grab touch-manipulation items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              placed ? "border-transparent" : "bg-card",
              selected && "border-primary bg-primary/5",
            )}
          >
            <span className="text-sm font-semibold tabular-nums">{clock(b.booking_date_from, day.timezone)}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-sm font-medium">
                <VipStar customer={b.customer} />
                <span className="truncate">{b.customer.name || "Client"}</span>
              </span>
              {placed ? (
                <span className="block truncate text-xs text-muted-foreground">
                  {b.tables.map((t) => t.location_name).join(" + ")}
                  {isAutoPlaced(b) && ", automatique"}
                </span>
              ) : (
                <span className="block truncate text-xs text-muted-foreground">
                  {b.status === "pending" ? <span className="font-medium text-amber-700">En attente de réponse</span> : b.comment ? b.comment : <CustomerHabits customer={b.customer} />}
                </span>
              )}
            </span>
            <span className="shrink-0 text-sm tabular-nums" aria-label={`${b.party_size} couverts`}>
              {b.party_size} pers.
            </span>
          </button>
        )}
      </DraggableBooking>
    </li>
  );
}

export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-card p-8 text-center">
      <LayoutGrid className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      <div className="max-w-md space-y-1">
        <p className="font-medium">{title}</p>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </div>
      {children}
    </div>
  );
}
