import type { QrEyeShape, QrModuleShape } from "./qrSymbol";

/**
 * Configurateur des étiquettes QR de table : styles prêts à l'emploi
 * (palette, police, forme du QR, mise en page) et réglages de l'utilisateur
 * par-dessus. `resolveQrStyle` combine les deux en un style à dessiner.
 */

export type QrLayout = "classic" | "frame" | "band";
export type QrNumberStyle = "large" | "badge" | "discreet";
export type QrDecor = "none" | "thin" | "double" | "dashed" | "glow";
export type QrFormat = "a6" | "round" | "square";
export type QrMessage = "order" | "pay" | "scanme" | "menu";
export type QrEyeColor = "ink" | "accent";

export interface QrFont {
  /** Pile CSS. */
  css: string;
  /** Paramètre `family=` de Google Fonts (null : police du corps). */
  google: string | null;
  /** Largeur moyenne d'un caractère, en em : sert à estimer les retours à la ligne. */
  charWidth: number;
}

export interface QrStylePreset {
  id: string;
  name: string;
  /** Pour qui : aide au choix. */
  tag: string;
  bg: string;
  ink: string;
  accent: string;
  /** Texte posé sur l'accent (pastille, bandeau). */
  accentInk: string;
  /** Fond du cartouche du QR : toujours clair, pour un scan fiable. */
  qrBg: string;
  qrInk: string;
  eyeColor: QrEyeColor;
  font: QrFont;
  headWeight: number;
  headItalic: boolean;
  /** Échelle des titres : les polices manuscrites paraissent plus petites. */
  headScale: number;
  modules: QrModuleShape;
  eyes: QrEyeShape;
  layout: QrLayout;
  number: QrNumberStyle;
  decor: QrDecor;
  /** Arrondi de l'étiquette, en mm. */
  radius: number;
  /** Pastille du numéro carrée plutôt que ronde. */
  badgeSquare: boolean;
  /** Accent = couleur de l'établissement (carte ScanNOrder). */
  useBrandColor?: boolean;
}

/** Police du corps de texte (charte WelloResto). */
export const BODY_FONT: QrFont = {
  css: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  google: "Plus+Jakarta+Sans:wght@500;600;700;800",
  charWidth: 0.56,
};

const font = (css: string, google: string, charWidth: number): QrFont => ({ css, google, charWidth });

export const QR_STYLE_PRESETS: QrStylePreset[] = [
  {
    id: "brand", name: "Ma marque", tag: "Couleurs ScanNOrder",
    bg: "#ffffff", ink: "#050817", accent: "#0036d9", accentInk: "#ffffff", qrBg: "#ffffff", qrInk: "#050817", eyeColor: "accent",
    font: font('"Space Grotesk", sans-serif', "Space+Grotesk:wght@700", 0.52), headWeight: 700, headItalic: false, headScale: 1,
    modules: "rounded", eyes: "rounded", layout: "band", number: "badge", decor: "none", radius: 5, badgeSquare: false, useBrandColor: true,
  },
  {
    id: "clean", name: "Épuré", tag: "Passe-partout",
    bg: "#ffffff", ink: "#111111", accent: "#111111", accentInk: "#ffffff", qrBg: "#ffffff", qrInk: "#111111", eyeColor: "ink",
    font: { ...BODY_FONT }, headWeight: 800, headItalic: false, headScale: 1,
    modules: "square", eyes: "square", layout: "classic", number: "large", decor: "none", radius: 4, badgeSquare: false,
  },
  {
    id: "slate", name: "Ardoise", tag: "Bistrot",
    bg: "#1e2b25", ink: "#f2ead8", accent: "#e7c26a", accentInk: "#1e2b25", qrBg: "#f2ead8", qrInk: "#1e2b25", eyeColor: "ink",
    font: font('"Caveat", cursive', "Caveat:wght@700", 0.42), headWeight: 700, headItalic: false, headScale: 1.35,
    modules: "rounded", eyes: "rounded", layout: "classic", number: "large", decor: "dashed", radius: 3, badgeSquare: false,
  },
  {
    id: "deco", name: "Art déco", tag: "Brasserie",
    bg: "#12263a", ink: "#eadbb8", accent: "#c9a45c", accentInk: "#12263a", qrBg: "#f4ebd6", qrInk: "#12263a", eyeColor: "ink",
    font: font('"Poiret One", sans-serif', "Poiret+One", 0.55), headWeight: 400, headItalic: false, headScale: 1.1,
    modules: "square", eyes: "square", layout: "classic", number: "badge", decor: "double", radius: 1.5, badgeSquare: false,
  },
  {
    id: "gold", name: "Noir & or", tag: "Gastronomique",
    bg: "#0c0c0c", ink: "#f4efe6", accent: "#c8a24a", accentInk: "#0c0c0c", qrBg: "#f4efe6", qrInk: "#0c0c0c", eyeColor: "ink",
    font: font('"Cormorant Garamond", serif', "Cormorant+Garamond:ital,wght@1,600", 0.45), headWeight: 600, headItalic: true, headScale: 1.2,
    modules: "dots", eyes: "circle", layout: "classic", number: "discreet", decor: "thin", radius: 1, badgeSquare: false,
  },
  {
    id: "kraft", name: "Kraft", tag: "Bio & local",
    bg: "#c8a47e", ink: "#2a1d12", accent: "#2a1d12", accentInk: "#c8a47e", qrBg: "#c8a47e", qrInk: "#2a1d12", eyeColor: "ink",
    font: font('"Special Elite", monospace', "Special+Elite", 0.6), headWeight: 400, headItalic: false, headScale: 0.95,
    modules: "square", eyes: "rounded", layout: "classic", number: "large", decor: "dashed", radius: 2, badgeSquare: false,
  },
  {
    id: "trattoria", name: "Trattoria", tag: "Italien",
    bg: "#f7f0e4", ink: "#2b2622", accent: "#b8432b", accentInk: "#ffffff", qrBg: "#ffffff", qrInk: "#2b2622", eyeColor: "accent",
    font: font('"Playfair Display", serif', "Playfair+Display:ital,wght@1,700", 0.5), headWeight: 700, headItalic: true, headScale: 1,
    modules: "rounded", eyes: "rounded", layout: "band", number: "badge", decor: "none", radius: 5, badgeSquare: false,
  },
  {
    id: "pop", name: "Pop", tag: "Street food",
    bg: "#ffd43b", ink: "#111111", accent: "#111111", accentInk: "#ffd43b", qrBg: "#ffffff", qrInk: "#111111", eyeColor: "ink",
    font: font('"Archivo Black", sans-serif', "Archivo+Black", 0.68), headWeight: 400, headItalic: false, headScale: 0.95,
    modules: "square", eyes: "rounded", layout: "frame", number: "badge", decor: "none", radius: 6, badgeSquare: false,
  },
  {
    id: "neon", name: "Néon", tag: "Bar & nuit",
    bg: "#170b33", ink: "#ffffff", accent: "#ff3ea5", accentInk: "#170b33", qrBg: "#ffffff", qrInk: "#170b33", eyeColor: "ink",
    font: font('"Righteous", sans-serif', "Righteous", 0.55), headWeight: 400, headItalic: false, headScale: 1,
    modules: "dots", eyes: "rounded", layout: "frame", number: "large", decor: "glow", radius: 6, badgeSquare: false,
  },
  {
    id: "pastel", name: "Pastel", tag: "Coffee shop",
    bg: "#f5e4da", ink: "#4a3a34", accent: "#4f7a5f", accentInk: "#ffffff", qrBg: "#ffffff", qrInk: "#3e302b", eyeColor: "accent",
    font: font('"Fraunces", serif', "Fraunces:wght@600", 0.55), headWeight: 600, headItalic: false, headScale: 1,
    modules: "dots", eyes: "rounded", layout: "classic", number: "badge", decor: "none", radius: 8, badgeSquare: false,
  },
  {
    id: "zen", name: "Zen", tag: "Asiatique",
    bg: "#f6f2ea", ink: "#1c1a17", accent: "#b3302a", accentInk: "#ffffff", qrBg: "#f6f2ea", qrInk: "#1c1a17", eyeColor: "ink",
    font: font('"Zen Old Mincho", serif', "Zen+Old+Mincho:wght@700", 0.55), headWeight: 700, headItalic: false, headScale: 1,
    modules: "square", eyes: "square", layout: "classic", number: "badge", decor: "none", radius: 1.5, badgeSquare: true,
  },
  {
    id: "sea", name: "Méditerranée", tag: "Terrasse & mer",
    bg: "#ffffff", ink: "#0f3b68", accent: "#1d6fb8", accentInk: "#ffffff", qrBg: "#ffffff", qrInk: "#0f3b68", eyeColor: "accent",
    font: font('"DM Serif Display", serif', "DM+Serif+Display", 0.5), headWeight: 400, headItalic: false, headScale: 1.05,
    modules: "dots", eyes: "circle", layout: "band", number: "discreet", decor: "none", radius: 5, badgeSquare: false,
  },
];

export const presetById = (id: string): QrStylePreset => QR_STYLE_PRESETS.find((p) => p.id === id) ?? QR_STYLE_PRESETS[0];

export const QR_FORMATS: { id: QrFormat; label: string; dims: string; perPage: number }[] = [
  { id: "a6", label: "Chevalet A6", dims: "105 × 148 mm", perPage: 4 },
  { id: "round", label: "Sticker rond", dims: "Ø 80 mm", perPage: 6 },
  { id: "square", label: "Carte carrée", dims: "100 × 100 mm", perPage: 4 },
];

export const QR_MESSAGES: { id: QrMessage; fr: string; en: string }[] = [
  { id: "order", fr: "Scannez pour commander", en: "Scan to order" },
  { id: "pay", fr: "Commandez & payez à table", en: "Order & pay at your table" },
  { id: "scanme", fr: "Scannez-moi !", en: "Scan me!" },
  { id: "menu", fr: "La carte est ici", en: "Our menu is here" },
];

/** Choix de l'utilisateur : `null` = valeur du style choisi. */
export interface QrDesign {
  presetId: string;
  format: QrFormat;
  modules: QrModuleShape | null;
  eyes: QrEyeShape | null;
  eyeColor: QrEyeColor | null;
  number: QrNumberStyle | null;
  accent: string | null;
  qrInk: string | null;
  message: QrMessage;
  bilingual: boolean;
  /** Logo de l'établissement en tête de l'étiquette (sinon son nom). */
  logoHeader: boolean;
  /** Logo (ou initiale) au centre du QR. */
  logoCenter: boolean;
  noApp: boolean;
  steps: boolean;
  payments: boolean;
  review: boolean;
  wifi: boolean;
  instagram: boolean;
  shortUrl: boolean;
  wifiName: string;
  wifiPassword: string;
  instagramHandle: string;
}

export const DEFAULT_QR_DESIGN: QrDesign = {
  presetId: "brand",
  format: "a6",
  modules: null,
  eyes: null,
  eyeColor: null,
  number: null,
  accent: null,
  qrInk: null,
  message: "order",
  bilingual: false,
  logoHeader: true,
  logoCenter: false,
  noApp: true,
  steps: false,
  payments: false,
  review: false,
  wifi: false,
  instagram: false,
  shortUrl: false,
  wifiName: "",
  wifiPassword: "",
  instagramHandle: "",
};

/** Revient au style tel qu'il a été conçu (garde les textes et options). */
export const STYLE_OVERRIDES_RESET: Pick<QrDesign, "modules" | "eyes" | "eyeColor" | "number" | "accent" | "qrInk"> = {
  modules: null,
  eyes: null,
  eyeColor: null,
  number: null,
  accent: null,
  qrInk: null,
};

/* ------------------------------------------------------------------ couleurs */

/** Bleu WelloResto, quand l'établissement n'a pas de couleur valide. */
export const DEFAULT_QR_ACCENT = "#0036d9";

const HEX = /^#([0-9a-f]{6})$/i;

/** Couleur #rrggbb valide, sinon le bleu WelloResto. */
export const normalizeAccent = (color: string | null | undefined): string => {
  const c = (color ?? "").trim();
  if (HEX.test(c)) return c.toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  return DEFAULT_QR_ACCENT;
};

/** Luminance relative WCAG d'une couleur #rrggbb. */
export const luminance = (hex: string): number => {
  const n = parseInt(normalizeAccent(hex).slice(1), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

export const contrastRatio = (a: string, b: string): number => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Texte lisible sur une couleur de fond. */
export const readableOn = (hex: string): "#ffffff" | "#050817" => (luminance(hex) > 0.4 ? "#050817" : "#ffffff");

/* ------------------------------------------------------------- style résolu */

export interface ResolvedQrStyle extends QrStylePreset {
  eyeInk: string;
}

/** Style à dessiner : le style choisi, avec les réglages de l'utilisateur par-dessus. */
export const resolveQrStyle = (design: QrDesign, brandAccent?: string | null): ResolvedQrStyle => {
  const p = presetById(design.presetId);
  const baseAccent = p.useBrandColor ? normalizeAccent(brandAccent) : p.accent;
  const accent = design.accent ? normalizeAccent(design.accent) : baseAccent;
  const accentInk = design.accent || p.useBrandColor ? readableOn(accent) : p.accentInk;
  const qrInk = design.qrInk ? normalizeAccent(design.qrInk) : p.qrInk;
  // Coins à l'accent seulement s'ils restent bien visibles (sauf choix explicite).
  const eyeColor = design.eyeColor ?? (p.eyeColor === "accent" && contrastRatio(accent, p.qrBg) < 3 ? "ink" : p.eyeColor);
  return {
    ...p,
    eyeColor,
    accent,
    accentInk,
    qrInk,
    eyeInk: eyeColor === "accent" ? accent : qrInk,
    modules: design.modules ?? p.modules,
    eyes: design.eyes ?? p.eyes,
    number: design.number ?? p.number,
  };
};

export interface QrReadability {
  level: "excellent" | "good" | "risky";
  label: string;
  message: string;
}

/** Le QR se scannera-t-il bien ? (contraste des modules et des coins sur le cartouche). */
export const qrReadability = (style: ResolvedQrStyle, logoCenter: boolean): QrReadability => {
  if (luminance(style.qrInk) > luminance(style.qrBg)) {
    return { level: "risky", label: "Risquée", message: "QR clair sur fond foncé : certains téléphones ne le lisent pas." };
  }
  const ratio = Math.min(contrastRatio(style.qrInk, style.qrBg), contrastRatio(style.eyeInk, style.qrBg));
  if (ratio < 4.5) {
    return { level: "risky", label: "Risquée", message: "Contraste trop faible : foncez l'encre ou les coins du QR." };
  }
  if (ratio < 7) {
    return { level: "good", label: "Bonne", message: "Se scanne bien en salle ; évitez un éclairage très tamisé." };
  }
  return {
    level: "excellent",
    label: "Excellente",
    message: logoCenter ? "Le logo au centre est compensé par une correction d'erreur renforcée." : "Contraste maximal, scan instantané.",
  };
};

/* --------------------------------------------------------------- mémorisation */

const STORAGE_PREFIX = "wello.table-qr-design.";

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
const pickOrNull = <T extends string>(value: unknown, allowed: readonly T[]): T | null =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null;
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const color = (value: unknown) => (typeof value === "string" && HEX.test(value) ? value.toLowerCase() : null);

/** Relit un réglage enregistré, en ignorant toute valeur inconnue. */
export const sanitizeQrDesign = (raw: unknown): QrDesign => {
  const d = DEFAULT_QR_DESIGN;
  if (!raw || typeof raw !== "object") return { ...d };
  const r = raw as Record<string, unknown>;
  return {
    presetId: pick(r.presetId, QR_STYLE_PRESETS.map((p) => p.id), d.presetId),
    format: pick(r.format, ["a6", "round", "square"] as const, d.format),
    modules: pickOrNull(r.modules, ["square", "dots", "rounded"] as const),
    eyes: pickOrNull(r.eyes, ["square", "rounded", "circle"] as const),
    eyeColor: pickOrNull(r.eyeColor, ["ink", "accent"] as const),
    number: pickOrNull(r.number, ["large", "badge", "discreet"] as const),
    accent: color(r.accent),
    qrInk: color(r.qrInk),
    message: pick(r.message, ["order", "pay", "scanme", "menu"] as const, d.message),
    bilingual: bool(r.bilingual, d.bilingual),
    logoHeader: bool(r.logoHeader, d.logoHeader),
    logoCenter: bool(r.logoCenter, d.logoCenter),
    noApp: bool(r.noApp, d.noApp),
    steps: bool(r.steps, d.steps),
    payments: bool(r.payments, d.payments),
    review: bool(r.review, d.review),
    wifi: bool(r.wifi, d.wifi),
    instagram: bool(r.instagram, d.instagram),
    shortUrl: bool(r.shortUrl, d.shortUrl),
    wifiName: text(r.wifiName, 40),
    wifiPassword: text(r.wifiPassword, 40),
    instagramHandle: text(r.instagramHandle, 40),
  };
};

/** Réglage mémorisé pour cet établissement, sur ce navigateur. */
export const loadQrDesign = (merchantId: string | null | undefined): QrDesign => {
  if (!merchantId) return { ...DEFAULT_QR_DESIGN };
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + merchantId);
    return sanitizeQrDesign(raw ? JSON.parse(raw) : null);
  } catch {
    return { ...DEFAULT_QR_DESIGN };
  }
};

export const saveQrDesign = (merchantId: string | null | undefined, design: QrDesign): void => {
  if (!merchantId) return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + merchantId, JSON.stringify(design));
  } catch {
    // Stockage plein ou désactivé : le réglage vaut pour cette session seulement.
  }
};
