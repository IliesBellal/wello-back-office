import { apiClient, isApiHttpError, logAPI, withMock, type WelloApiResponse } from "@/services/apiClient";

// Combinaisons de tables (réservation lot E, API : ib-welloresto-api
// docs/reservation-tables.md §4) : tables qu'on rapproche pour un grand groupe.
// Calculées par l'API d'après le plan publié (source « auto »), corrigeables
// (désactiver, changer les places) ou créées à la main (source « manual »).
// Elles ne portent que sur des tables publiées : elles vivent à côté du
// brouillon du plan, pas dedans. Les refus de l'API portent un message en
// français (`message`), affiché tel quel : le toast générique est coupé.

export interface TableCombination {
  id: number;
  floor_id: string;
  location_ids: string[];
  seats: number;
  seats_overridden: boolean;
  source: "auto" | "manual";
  enabled: boolean;
}

export interface TableCombinationsList {
  combinations: TableCombination[];
  /** Une salle a trop de tables : ses combinaisons ne sont pas calculées. */
  too_many_tables: boolean;
}

const quiet = { suppressErrorToast: true } as const;
const BASE = "/locations/combinations";

/** Message à afficher pour un refus de l'API (ou un message générique). */
export const combinationErrorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
    if (error.status === 403) return "Vous n'avez pas les droits nécessaires pour cette action.";
  }
  return "Une erreur est survenue. Réessayez dans un instant.";
};

/** Code du refus de l'API (ex. combinations_unavailable), s'il y en a un. */
export const combinationErrorCode = (error: unknown): string | undefined => {
  if (!isApiHttpError(error)) return undefined;
  const body = error.responseBody as { status?: unknown } | undefined;
  return typeof body?.status === "string" ? body.status : undefined;
};

const normalize = (raw: Partial<TableCombination> | null | undefined): TableCombination | null => {
  if (!raw || typeof raw.id !== "number" || !Array.isArray(raw.location_ids)) return null;
  return {
    id: raw.id,
    floor_id: String(raw.floor_id ?? ""),
    location_ids: raw.location_ids.map(String),
    seats: Number(raw.seats ?? 0),
    seats_overridden: Boolean(raw.seats_overridden),
    source: raw.source === "manual" ? "manual" : "auto",
    enabled: raw.enabled !== false,
  };
};

const normalizeList = (raw: Partial<TableCombinationsList> | null | undefined): TableCombinationsList => ({
  combinations: (raw?.combinations ?? []).map(normalize).filter((c): c is TableCombination => c !== null),
  too_many_tables: Boolean(raw?.too_many_tables),
});

// ============= Mock (VITE_USE_MOCK=true) =============

let mockCombinations: TableCombination[] = [
  { id: 1, floor_id: "1", location_ids: ["1", "3"], seats: 8, seats_overridden: false, source: "auto", enabled: true },
  { id: 2, floor_id: "1", location_ids: ["3", "5"], seats: 9, seats_overridden: false, source: "auto", enabled: false },
];
let mockSeq = 10;

const mockError = (status: number, code: string, message: string): Error =>
  Object.assign(new Error(message), { status, responseBody: { status: code, message } });

const findMock = (id: number): TableCombination => {
  const found = mockCombinations.find((c) => c.id === id);
  if (!found) throw mockError(404, "combination_not_found", "Cette combinaison n'existe plus.");
  return found;
};

// ============= Fonctions d'API =============

export const tableCombinationsService = {
  list: async (): Promise<TableCombinationsList> => {
    logAPI("GET", BASE);
    return withMock(
      () => ({ combinations: mockCombinations.map((c) => ({ ...c })), too_many_tables: false }),
      async () => {
        const res = await apiClient.get<WelloApiResponse<TableCombinationsList>>(BASE, quiet);
        return normalizeList(res.data);
      },
    );
  },

  /** Recalcule les combinaisons d'après le plan publié (les choix du restaurateur sont gardés). */
  recompute: async (): Promise<TableCombinationsList> => {
    logAPI("POST", `${BASE}/recompute`);
    return withMock(
      () => ({ combinations: mockCombinations.map((c) => ({ ...c })), too_many_tables: false }),
      async () => {
        const res = await apiClient.post<WelloApiResponse<TableCombinationsList>>(`${BASE}/recompute`, {}, quiet);
        return normalizeList(res.data);
      },
    );
  },

  /** Combinaison manuelle de 2 ou 3 tables publiées de la même salle. */
  create: async (locationIds: string[], seats?: number): Promise<TableCombination> => {
    const body = { location_ids: locationIds, ...(seats ? { seats } : {}) };
    logAPI("POST", BASE, body);
    return withMock(
      () => {
        const ids = [...locationIds].sort();
        if (mockCombinations.some((c) => [...c.location_ids].sort().join(",") === ids.join(","))) {
          throw mockError(409, "combination_exists", "Ces tables sont déjà combinées.");
        }
        const created: TableCombination = {
          id: ++mockSeq,
          floor_id: "1",
          location_ids: ids,
          seats: seats ?? 4 * ids.length,
          seats_overridden: Boolean(seats),
          source: "manual",
          enabled: true,
        };
        mockCombinations = [...mockCombinations, created];
        return { ...created };
      },
      async () => {
        const res = await apiClient.post<WelloApiResponse<TableCombination>>(BASE, body, quiet);
        const created = normalize(res.data);
        if (!created) throw new Error("Réponse inattendue");
        return created;
      },
    );
  },

  update: async (id: number, patch: { enabled?: boolean; seats?: number }): Promise<TableCombination> => {
    logAPI("PATCH", `${BASE}/${id}`, patch);
    return withMock(
      () => {
        const current = findMock(id);
        const updated: TableCombination = {
          ...current,
          ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
          ...(patch.seats !== undefined ? { seats: patch.seats, seats_overridden: true } : {}),
        };
        mockCombinations = mockCombinations.map((c) => (c.id === id ? updated : c));
        return { ...updated };
      },
      async () => {
        const res = await apiClient.patch<WelloApiResponse<TableCombination>>(`${BASE}/${id}`, patch, quiet);
        const updated = normalize(res.data);
        if (!updated) throw new Error("Réponse inattendue");
        return updated;
      },
    );
  },

  /** Supprime une combinaison manuelle (une combinaison « auto » se désactive). */
  remove: async (id: number): Promise<void> => {
    logAPI("DELETE", `${BASE}/${id}`);
    return withMock(
      () => {
        const current = findMock(id);
        if (current.source === "auto") {
          throw mockError(
            409,
            "combination_auto",
            "Cette combinaison est proposée d'après le plan de salle : désactivez-la plutôt que de la supprimer.",
          );
        }
        mockCombinations = mockCombinations.filter((c) => c.id !== id);
      },
      async () => {
        await apiClient.delete<WelloApiResponse<unknown>>(`${BASE}/${id}`, quiet);
      },
    );
  },
};
