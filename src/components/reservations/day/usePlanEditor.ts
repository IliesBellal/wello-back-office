import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { qk } from "@/lib/queryKeys";
import { autoPlaceServiceText, tableNames, undoOf, type PlanTable } from "@/lib/bookings/tablePlan";
import {
  autoPlaceService,
  bookingErrorMessage,
  setServiceTables,
  type AutoPlaceServiceResult,
  type BookingDay,
  type TableChange,
} from "@/services/bookingDayService";

/** Un seul message à la fois : « Annuler » porte toujours sur le dernier geste. */
const PLAN_TOAST = "booking-plan";

const withTables = (day: BookingDay, changes: TableChange[], tables: PlanTable[]): BookingDay => ({
  ...day,
  bookings: day.bookings.map((b) => {
    const change = changes.find((c) => c.booking_id === b.booking_id);
    if (!change) return b;
    return {
      ...b,
      needs_placement: b.needs_placement && change.location_ids.length === 0,
      tables: change.location_ids.map((id) => ({
        booking_id: b.booking_id,
        location_id: id,
        location_name: tableNames([id], tables),
        location_desc: "",
        assigned_by: change.auto ? "auto" : "staff",
      })),
    };
  }),
});

export interface PlanEditor {
  /** Enregistre des tables ; `text` s'affiche avec « Annuler ». */
  apply: (changes: TableChange[], text: string) => Promise<boolean>;
  autoPlace: (bounds: { from?: string; to?: string }, reorganize?: boolean) => Promise<AutoPlaceServiceResult | null>;
  undo: () => void;
  canUndo: boolean;
  placing: boolean;
}

/**
 * Modifie les tables d'une journée. Tout est enregistré tout de suite (l'écran
 * change avant la réponse, et revient en arrière en cas de refus) ; chaque
 * geste peut être annulé, du dernier au premier.
 */
export function usePlanEditor(date: string, tables: PlanTable[]): PlanEditor {
  const queryClient = useQueryClient();
  const [history, setHistory] = useState<TableChange[][]>([]);
  const [placing, setPlacing] = useState(false);
  const historyRef = useRef(history);
  historyRef.current = history;

  const save = useCallback(
    async (changes: TableChange[]): Promise<TableChange[] | null> => {
      const key = qk.reservations.day(date);
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<BookingDay>(key);
      if (!before) return null;
      queryClient.setQueryData(key, withTables(before, changes, tables));
      try {
        await setServiceTables(changes);
        return undoOf(changes, before.bookings);
      } catch (error) {
        queryClient.setQueryData(key, before);
        toast.error(bookingErrorMessage(error, "Les tables n'ont pas pu être enregistrées."));
        return null;
      } finally {
        void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
      }
    },
    [date, queryClient, tables],
  );

  const undo = useCallback(async () => {
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    if (await save(last)) toast.success("Changement annulé.");
  }, [save]);

  const apply = useCallback(
    async (changes: TableChange[], text: string) => {
      const back = await save(changes);
      if (!back) return false;
      setHistory((h) => [...h.slice(-29), back]);
      toast.success(text, { id: PLAN_TOAST, action: { label: "Annuler", onClick: () => void undo() } });
      return true;
    },
    [save, undo],
  );

  const autoPlace = useCallback(
    async (bounds: { from?: string; to?: string }, reorganize = false) => {
      setPlacing(true);
      try {
        const before = queryClient.getQueryData<BookingDay>(qk.reservations.day(date));
        const result = await autoPlaceService({ date, ...bounds, reorganize });
        const back = undoOf(result.changes, before?.bookings ?? []);
        await queryClient.invalidateQueries({ queryKey: qk.reservations.all });
        if (back.length > 0) {
          setHistory((h) => [...h.slice(-29), back]);
          toast.success(autoPlaceServiceText(result), { id: PLAN_TOAST, action: { label: "Annuler", onClick: () => void undo() } });
        } else {
          toast.info(autoPlaceServiceText(result));
        }
        return result;
      } catch (error) {
        toast.error(bookingErrorMessage(error, "Le placement automatique n'a pas abouti. Réessayez."));
        return null;
      } finally {
        setPlacing(false);
      }
    },
    [date, queryClient, undo],
  );

  return { apply, autoPlace, undo: () => void undo(), canUndo: history.length > 0, placing };
}
