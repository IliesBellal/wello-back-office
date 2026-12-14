import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  combinationErrorCode,
  combinationErrorMessage,
  tableCombinationsService,
  type TableCombination,
  type TableCombinationsList
} from '@/services/tableCombinationsService';

const KEY = ['locations', 'combinations'] as const;

// Après une publication, l'API recalcule les combinaisons en arrière-plan :
// on les relit un peu plus tard, deux fois (calcul rapide, puis plan chargé).
const RELOAD_AFTER_PUBLISH_MS = [2500, 7000];

/**
 * Combinaisons de tables de l'éditeur du plan (réservation lot E). Elles ne
 * portent que sur le plan publié et se rechargent après chaque publication
 * (`publishCount`). Sans la fonctionnalité côté API (`combinations_unavailable`),
 * `available` est faux et l'éditeur n'affiche rien. Les échecs des actions
 * sont affichés en toast (message de l'API) et ne lèvent pas.
 */
export function useTableCombinations(publishCount: number) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const query = useQuery({
    queryKey: KEY,
    queryFn: () => tableCombinationsService.list(),
    retry: false,
    refetchOnWindowFocus: false
  });

  const lastPublishCount = useRef(publishCount);
  useEffect(() => {
    if (publishCount === lastPublishCount.current) return;
    lastPublishCount.current = publishCount;
    const timers = RELOAD_AFTER_PUBLISH_MS.map(ms =>
      setTimeout(() => void queryClient.invalidateQueries({ queryKey: KEY }), ms)
    );
    return () => timers.forEach(clearTimeout);
  }, [publishCount, queryClient]);

  const setList = useCallback(
    (update: (list: TableCombinationsList) => TableCombinationsList) =>
      queryClient.setQueryData<TableCombinationsList>(KEY, previous => update(previous ?? { combinations: [], too_many_tables: false })),
    [queryClient]
  );

  const run = useCallback(async <T,>(action: () => Promise<T>, success?: string): Promise<T | null> => {
    setBusy(true);
    try {
      const result = await action();
      if (success) toast.success(success);
      return result;
    } catch (error) {
      toast.error(combinationErrorMessage(error));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  const replace = useCallback(
    (updated: TableCombination) =>
      setList(list => ({ ...list, combinations: list.combinations.map(c => (c.id === updated.id ? updated : c)) })),
    [setList]
  );

  const update = useCallback(
    async (id: number, patch: { enabled?: boolean; seats?: number }) => {
      const updated = await run(() => tableCombinationsService.update(id, patch));
      if (updated) replace(updated);
      return updated !== null;
    },
    [run, replace]
  );

  const remove = useCallback(
    async (id: number) => {
      const done = await run(() => tableCombinationsService.remove(id).then(() => true), 'Combinaison supprimée');
      if (done) setList(list => ({ ...list, combinations: list.combinations.filter(c => c.id !== id) }));
      return done === true;
    },
    [run, setList]
  );

  const create = useCallback(
    async (locationIds: string[]) => {
      const created = await run(() => tableCombinationsService.create(locationIds), 'Tables combinées');
      if (created) setList(list => ({ ...list, combinations: [...list.combinations, created] }));
      return created;
    },
    [run, setList]
  );

  const recompute = useCallback(async () => {
    const list = await run(() => tableCombinationsService.recompute(), 'Combinaisons recalculées');
    if (list) queryClient.setQueryData(KEY, list);
  }, [run, queryClient]);

  const unavailable = query.isError && combinationErrorCode(query.error) === 'combinations_unavailable';

  return {
    available: !unavailable,
    combinations: query.data?.combinations ?? [],
    tooManyTables: query.data?.too_many_tables ?? false,
    isLoading: query.isLoading,
    loadFailed: query.isError && !unavailable,
    reload: () => void query.refetch(),
    busy,
    update,
    remove,
    create,
    recompute
  };
}

export type UseTableCombinationsReturn = ReturnType<typeof useTableCombinations>;
