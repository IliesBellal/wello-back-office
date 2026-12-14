// Textes et calculs de la page Réservations › Widget (réservation lot F,
// API : ib-welloresto-api docs/reservation-widget.md §6.3).

import type { WidgetSettings } from "@/services/bookingWidgetService";

export const DEFAULT_BUTTON_TEXT = "Réserver une table";
export const MAX_BUTTON_TEXT = 40;

const HEX = /^#[0-9a-f]{6}$/i;

export const isValidHex = (value: string): boolean => HEX.test(value.trim());

/** « #aa3300 », « aa3300 » → « #AA3300 » ; null si ce n'est pas une couleur. */
export const normalizeHex = (value: string): string | null => {
  const v = value.trim();
  const withHash = v.startsWith("#") ? v : `#${v}`;
  return HEX.test(withHash) ? withHash.toUpperCase() : null;
};

export const AUTO_OPEN_OPTIONS: { value: number; label: string }[] = [
  { value: 0, label: "Jamais" },
  { value: 5, label: "Après 5 secondes" },
  { value: 10, label: "Après 10 secondes" },
  { value: 20, label: "Après 20 secondes" },
  { value: 30, label: "Après 30 secondes" },
  { value: 60, label: "Après 1 minute" },
];

export type PreviewMode = "button" | "inline";

/**
 * Adresse de l'aperçu : la fausse page du site de réservation charge le vrai
 * script avec les réglages en cours, avant leur enregistrement.
 */
export const widgetPreviewUrl = (
  previewUrl: string,
  slug: string,
  settings: WidgetSettings,
  mode: PreviewMode = "button",
): string => {
  if (!previewUrl || !slug) return "";
  const params = new URLSearchParams({ restaurant: slug });
  if (settings.color && isValidHex(settings.color)) params.set("color", settings.color);
  const text = (settings.button_text ?? "").trim();
  if (text) params.set("button_text", text);
  params.set("position", settings.position);
  params.set("show_button", settings.show_button ? "true" : "false");
  if (settings.auto_open_seconds > 0) params.set("auto_open", String(settings.auto_open_seconds));
  if (mode === "inline") params.set("mode", "inline");
  return `${previewUrl}?${params.toString()}`;
};

/** Origine d'une adresse (https://exemple.fr), vide si illisible. */
export const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
};

/** Réglages modifiés par rapport à ceux enregistrés. */
export const settingsChanged = (a: WidgetSettings, b: WidgetSettings): boolean =>
  a.enabled !== b.enabled ||
  (a.color ?? null) !== (b.color ?? null) ||
  ((a.button_text ?? "").trim() || null) !== ((b.button_text ?? "").trim() || null) ||
  a.position !== b.position ||
  a.show_button !== b.show_button ||
  a.auto_open_seconds !== b.auto_open_seconds;

/** Réglages envoyés : texte vide → texte par défaut, couleur illisible → couleur de l'établissement. */
export const settingsToSave = (s: WidgetSettings): WidgetSettings => ({
  ...s,
  color: s.color ? normalizeHex(s.color) : null,
  button_text: (s.button_text ?? "").replace(/\s+/g, " ").trim() || null,
});

export interface PlatformGuide {
  id: string;
  label: string;
  steps: string[];
  note?: string;
}

export const PLATFORM_GUIDES: PlatformGuide[] = [
  {
    id: "html",
    label: "HTML",
    steps: [
      "Ouvrez le modèle commun à toutes les pages de votre site (souvent le pied de page).",
      "Collez le code juste avant la balise de fin </body>.",
      "Publiez : le bouton « Réserver » apparaît sur toutes vos pages.",
    ],
  },
  {
    id: "wordpress",
    label: "WordPress",
    steps: [
      "Installez l'extension gratuite « WPCode » (Extensions › Ajouter), ou ouvrez l'outil d'ajout de code de votre thème.",
      "Créez un extrait de type HTML, collez le code et choisissez l'emplacement « Pied de page du site ».",
      "Activez l'extrait et enregistrez.",
    ],
  },
  {
    id: "wix",
    label: "Wix",
    steps: [
      "Dans le tableau de bord, ouvrez Paramètres › Code personnalisé.",
      "Ajoutez un code, collez-le, appliquez-le à toutes les pages et placez-le en fin de « Body ».",
      "Enregistrez, puis publiez le site.",
    ],
    note: "Wix demande un forfait Premium et un nom de domaine connecté pour ajouter du code.",
  },
  {
    id: "squarespace",
    label: "Squarespace",
    steps: [
      "Ouvrez Paramètres › Avancé › Injection de code.",
      "Collez le code dans la zone « Pied de page ».",
      "Enregistrez : le bouton apparaît sur toutes vos pages.",
    ],
    note: "L'injection de code est proposée à partir du forfait Business de Squarespace.",
  },
  {
    id: "webflow",
    label: "Webflow",
    steps: [
      "Ouvrez les paramètres du site, onglet « Code personnalisé ».",
      "Collez le code dans la zone « Footer code ».",
      "Enregistrez, puis publiez le site.",
    ],
    note: "Webflow demande un forfait de site payant pour ajouter du code.",
  },
];
