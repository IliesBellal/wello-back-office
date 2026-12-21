import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, ListOrdered } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { qk } from "@/lib/queryKeys";
import { isApiHttpError } from "@/services/apiClient";
import { getTablePriority, putTablePriority, type PriorityFloor, type PriorityTable } from "@/services/reservationsService";
import { fillModeOf } from "./placementTexts";

// Ordre de priorité (salles puis tables) et couverts minimum par table
// (API : docs/reservation-tables-v2.md §3.2).

const errorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
  }
  return "Impossible d'enregistrer l'ordre des tables.";
};

const sameFloors = (a: PriorityFloor[], b: PriorityFloor[]): boolean => JSON.stringify(a) === JSON.stringify(b);

function SortableRow({ id, children }: { id: string; children: (handle: JSX.Element) => JSX.Element }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button
      type="button"
      className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing"
      aria-label="Déplacer"
      {...attributes}
      {...listeners}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "relative z-10" : undefined}
    >
      {children(handle)}
    </li>
  );
}

function useListSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

function MoveButtons({ index, count, onMove }: { index: number; count: number; onMove: (direction: -1 | 1) => void }) {
  return (
    <>
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={index === 0} onClick={() => onMove(-1)} title="Monter">
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        disabled={index === count - 1}
        onClick={() => onMove(1)}
        title="Descendre"
      >
        <ArrowDown className="h-4 w-4" />
      </Button>
    </>
  );
}

function FloorTables({
  floor,
  priorityMode,
  onChange,
}: {
  floor: PriorityFloor;
  priorityMode: boolean;
  onChange: (tables: PriorityTable[]) => void;
}) {
  const sensors = useListSensors();
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = floor.tables.findIndex((t) => t.location_id === active.id);
    const to = floor.tables.findIndex((t) => t.location_id === over.id);
    onChange(arrayMove(floor.tables, from, to));
  };
  const setMin = (id: string, value: number) =>
    onChange(floor.tables.map((t) => (t.location_id === id ? { ...t, booking_min_covers: value } : t)));

  if (floor.tables.length === 0) {
    return <p className="px-2 text-sm text-muted-foreground">Aucune table réservable dans cette salle.</p>;
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={floor.tables.map((t) => t.location_id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-1.5">
          {floor.tables.map((table, index) => (
            <SortableRow key={table.location_id} id={table.location_id}>
              {(handle) => (
                <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-2">
                  {priorityMode && handle}
                  {priorityMode && (
                    <Badge variant="outline" className="tabular-nums">
                      {index + 1}
                    </Badge>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{table.location_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {table.seats} place{table.seats > 1 ? "s" : ""}
                      {table.walk_in_only ? " · réservée au passage" : ""}
                    </p>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    Minimum
                    <Input
                      type="number"
                      min={0}
                      max={table.seats}
                      className="h-8 w-16"
                      value={table.booking_min_covers || ""}
                      placeholder="—"
                      aria-label={`Couverts minimum pour ${table.location_name}`}
                      onChange={(event) => setMin(table.location_id, Math.max(0, Number(event.target.value || 0)))}
                    />
                  </label>
                  {priorityMode && (
                    <MoveButtons
                      index={index}
                      count={floor.tables.length}
                      onMove={(d) => onChange(arrayMove(floor.tables, index, index + d))}
                    />
                  )}
                </div>
              )}
            </SortableRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

export function TablePriorityCard({ fillMode }: { fillMode?: string }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: qk.reservations.tablePriority, queryFn: getTablePriority });
  const original = useMemo(() => query.data?.floors ?? [], [query.data]);
  const [floors, setFloors] = useState<PriorityFloor[]>([]);
  const sensors = useListSensors();
  const priorityMode = fillModeOf(fillMode) === "priority";

  useEffect(() => setFloors(original), [original]);

  const mutation = useMutation({
    mutationFn: (next: PriorityFloor[]) => putTablePriority(next),
    onSuccess: (saved) => {
      queryClient.setQueryData(qk.reservations.tablePriority, saved);
      toast({ title: "Tables enregistrées" });
    },
    onError: (error) => toast({ title: "Erreur", description: errorMessage(error), variant: "destructive" }),
  });

  if (query.isLoading || floors.length === 0) return null;

  const invalid = floors.some((f) => f.tables.some((t) => t.booking_min_covers > t.seats));
  const changed = !sameFloors(floors, original);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = floors.findIndex((f) => `floor-${f.floor_id}` === active.id);
    const to = floors.findIndex((f) => `floor-${f.floor_id}` === over.id);
    setFloors(arrayMove(floors, from, to));
  };
  const setTables = (floorID: string, tables: PriorityTable[]) =>
    setFloors(floors.map((f) => (f.floor_id === floorID ? { ...f, tables } : f)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListOrdered className="h-5 w-5" aria-hidden />
          {priorityMode ? "Ordre de priorité et couverts minimum" : "Couverts minimum par table"}
        </CardTitle>
        <CardDescription>
          {priorityMode
            ? "Faites glisser les salles puis les tables : la première qui suffit est choisie. "
            : "L'ordre des tables ne compte qu'avec le type de remplissage « Ordre de priorité ». "}
          Le minimum de couverts (facultatif) réserve une table aux groupes d'au moins ce nombre, en ligne et au
          placement automatique ; l'équipe peut toujours y placer qui elle veut.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={floors.map((f) => `floor-${f.floor_id}`)} strategy={verticalListSortingStrategy}>
            <ul className="space-y-4">
              {floors.map((floor, index) => (
                <SortableRow key={floor.floor_id} id={`floor-${floor.floor_id}`}>
                  {(handle) => (
                    <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                      <div className="flex items-center gap-2">
                        {priorityMode && handle}
                        <p className="flex-1 font-medium">
                          {priorityMode ? `${index + 1}. ` : ""}
                          {floor.name}
                        </p>
                        {priorityMode && (
                          <MoveButtons index={index} count={floors.length} onMove={(d) => setFloors(arrayMove(floors, index, index + d))} />
                        )}
                      </div>
                      <FloorTables floor={floor} priorityMode={priorityMode} onChange={(tables) => setTables(floor.floor_id, tables)} />
                    </div>
                  )}
                </SortableRow>
              ))}
            </ul>
          </SortableContext>
        </DndContext>

        {invalid && (
          <p className="text-sm text-destructive">Le minimum de couverts ne peut pas dépasser le nombre de places de la table.</p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={!changed || mutation.isPending} onClick={() => setFloors(original)}>
            Annuler
          </Button>
          <Button disabled={!changed || invalid || mutation.isPending} onClick={() => mutation.mutate(floors)}>
            {mutation.isPending ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
