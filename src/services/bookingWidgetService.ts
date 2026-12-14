import { apiClient, isApiHttpError, type WelloApiResponse } from "@/services/apiClient";

// Widget de réservation pour le site du restaurant (API : ib-welloresto-api
// docs/reservation-widget.md §6). Les refus de l'API portent un code stable et
// un message en français (`message`), affichés tels quels.

export type WidgetPosition = "bottom-right" | "bottom-left";

export interface WidgetSettings {
  enabled: boolean;
  /** #RRGGBB ; null = couleur de l'établissement */
  color: string | null;
  /** null = texte par défaut (« Réserver une table ») */
  button_text: string | null;
  position: WidgetPosition;
  show_button: boolean;
  /** 0 = jamais */
  auto_open_seconds: number;
}

export interface WidgetSnippets {
  script: string;
  button: string;
  link: string;
  inline: string;
}

export interface WidgetView {
  settings: WidgetSettings;
  /** false : les réglages ne peuvent pas encore être enregistrés (valeurs par défaut) */
  available: boolean;
  /** Adresse publique de la page de réservation ; vide si non définie */
  slug: string;
  /** Réservation en ligne ouverte */
  booking_enabled: boolean;
  merchant_color: string;
  script_url: string;
  booking_url: string;
  preview_url: string;
  snippets: WidgetSnippets;
}

const quiet = { suppressErrorToast: true } as const;

export const DEFAULT_WIDGET_SETTINGS: WidgetSettings = {
  enabled: true,
  color: null,
  button_text: null,
  position: "bottom-right",
  show_button: true,
  auto_open_seconds: 0,
};

/** Message à afficher pour un refus de l'API (ou un message générique). */
export const widgetErrorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
    if (error.status === 403) return "Vous n'avez pas les droits nécessaires pour cette action.";
  }
  return "Impossible d'enregistrer les réglages du widget. Réessayez dans un instant.";
};

const normalizeView = (view: Partial<WidgetView> | undefined): WidgetView => ({
  settings: { ...DEFAULT_WIDGET_SETTINGS, ...(view?.settings ?? {}) },
  available: view?.available ?? false,
  slug: view?.slug ?? "",
  booking_enabled: view?.booking_enabled ?? false,
  merchant_color: view?.merchant_color || "#212529",
  script_url: view?.script_url ?? "",
  booking_url: view?.booking_url ?? "",
  preview_url: view?.preview_url ?? "",
  snippets: { script: "", button: "", link: "", inline: "", ...(view?.snippets ?? {}) },
});

export const bookingWidgetService = {
  get: async (): Promise<WidgetView> => {
    const res = await apiClient.get<WelloApiResponse<WidgetView>>("/bookings/widget", quiet);
    return normalizeView(res.data);
  },

  put: async (settings: WidgetSettings): Promise<WidgetView> => {
    const res = await apiClient.put<WelloApiResponse<WidgetView>>("/bookings/widget", settings, quiet);
    return normalizeView(res.data);
  },
};
