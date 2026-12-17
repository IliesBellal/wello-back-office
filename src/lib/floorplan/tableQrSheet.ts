import type { TableQrCode } from "@/services/tableQrCodesService";
import {
  BODY_FONT,
  QR_FORMATS,
  QR_MESSAGES,
  type QrDesign,
  type QrFormat,
  type ResolvedQrStyle,
} from "./qrDesign";
import { buildQrSymbolSvg, type QrCenter, type QrMatrix } from "./qrSymbol";

/** Libellé d'étage pour regrouper les QR (« Sans étage » si la table n'en a plus). */
export const groupQrCodesByFloor = (
  codes: TableQrCode[],
  floors: { id: string; name: string }[]
): { floorId: string | null; floorName: string; codes: TableQrCode[] }[] => {
  const names = new Map(floors.map((f) => [f.id, f.name]));
  const groups = new Map<string | null, TableQrCode[]>();
  for (const qr of codes) {
    const key = qr.floorId !== null && names.has(qr.floorId) ? qr.floorId : null;
    groups.set(key, [...(groups.get(key) ?? []), qr]);
  }
  const byName = (a: TableQrCode, b: TableQrCode) =>
    a.locationName.localeCompare(b.locationName, "fr", { numeric: true });
  const ordered: { floorId: string | null; floorName: string; codes: TableQrCode[] }[] = floors
    .filter((f) => groups.has(f.id))
    .map((f) => ({ floorId: f.id, floorName: f.name, codes: [...groups.get(f.id)!].sort(byName) }));
  if (groups.has(null)) {
    ordered.push({ floorId: null, floorName: "Sans étage", codes: [...groups.get(null)!].sort(byName) });
  }
  return ordered;
};

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export interface QrSheetBrand {
  restaurantName: string;
  /** Logo de l'établissement (URL publique). */
  logoUrl?: string | null;
}

/* ------------------------------------------------------------- dimensions */

/** Étiquette : largeur, hauteur, hauteur utile (sans les marges intérieures), en mm. */
const CARD_MM: Record<QrFormat, { w: number; h: number; inner: number; textWidth: number; gap: number }> = {
  a6: { w: 95, h: 138.5, inner: 126.5, textWidth: 83, gap: 2.6 },
  square: { w: 100, h: 100, inner: 86, textWidth: 86, gap: 2.2 },
  round: { w: 80, h: 80, inner: 66, textWidth: 60, gap: 1.6 },
};
const QR_LIMITS: Record<QrFormat, [number, number]> = { a6: [26, 58], square: [26, 46], round: [24, 40] };
const CTA_MM: Record<QrFormat, number> = { a6: 6, square: 5, round: 4.2 };

/** Miniatures du configurateur : étiquettes A6 en grille de 3 (mm). */
export const QR_GALLERY_LAYOUT = { columns: 3, cardW: CARD_MM.a6.w, cardH: CARD_MM.a6.h, colGap: 6, rowGap: 42 };

const lines = (text: string, sizeMm: number, charWidth: number, widthMm: number) =>
  Math.max(1, Math.ceil((text.length * sizeMm * charWidth) / widthMm));

/** « 12 » devient « Table 12 » ; un nom libre (« Terrasse 3 ») reste tel quel. */
const tableLabel = (name: string): { prefix: string | null; value: string } =>
  /^\d{1,4}$/.test(name.trim()) ? { prefix: "Table", value: name.trim() } : { prefix: null, value: name.trim() };

const shortUrl = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/**
 * Côté du QR (mm) : le plus grand qui laisse la place aux textes et options
 * choisis, entre un minimum lisible et un maximum par format.
 */
export const qrSizeMm = (style: ResolvedQrStyle, design: QrDesign, brand: QrSheetBrand, url = ""): number => {
  const f = design.format;
  const dims = CARD_MM[f];
  const hs = style.headScale;
  const compact = f !== "a6";
  const hasLogo = design.logoHeader && !!brand.logoUrl;
  const heights: number[] = [];

  if (f !== "round") {
    if (style.layout === "band") {
      const content = hasLogo ? (f === "a6" ? 10 : 8) : CTA_MM[f] * hs * 1.1;
      heights.push((f === "a6" ? 9 : 7) + content - 7);
    } else {
      heights.push(hasLogo ? (f === "a6" ? 11 : 8) : 3.4);
    }
  }
  if (style.number === "large") heights.push((compact ? 7 : 10) * hs);
  if (style.number === "badge") heights.push(compact ? 11 : 15);

  const message = QR_MESSAGES.find((m) => m.id === design.message) ?? QR_MESSAGES[0];
  const ctaSize = CTA_MM[f] * hs;
  heights.push(lines(message.fr, ctaSize, style.font.charWidth, dims.textWidth) * ctaSize * 1.1);
  if (design.bilingual) heights.push(1.9);

  let panel = 5;
  if (style.layout === "frame") panel += 2.4 + 3;
  heights.push(panel);

  if (style.number === "discreet") heights.push(4);
  if (!compact) {
    if (design.shortUrl && url) heights.push(lines(shortUrl(url), 2.3, 0.55, 75) * 2.9);
    const extras: number[] = [];
    if (design.noApp) extras.push(3.4);
    if (design.steps) extras.push(10);
    if (design.payments) extras.push(4);
    if (design.review) extras.push(3.4);
    if (design.wifi) extras.push(3.4);
    if (design.instagram) extras.push(3.4);
    if (extras.length > 0) heights.push(extras.reduce((a, b) => a + b, 0) + 1.4 * (extras.length - 1));
    heights.push(2.4); // pied de page
  }

  const used = heights.reduce((a, b) => a + b, 0) + dims.gap * (heights.length - 1);
  const [min, max] = QR_LIMITS[f];
  let size = Math.min(max, Math.max(min, dims.inner - used));
  if (f === "round") {
    // Contenu centré dans le disque (rayon 40 mm) : les coins bas du cartouche
    // doivent y rester, avec 2 mm de marge (le cadre ou le halo débordent sinon).
    const panelWidth = 5 + (style.layout === "frame" ? 2.4 : 0);
    while (size > min && Math.hypot((size + panelWidth) / 2, (used + size) / 2) > 38) size -= 0.5;
  }
  return Math.round(size * 10) / 10;
};

/* ------------------------------------------------------------------ étiquette */

/** Pictogrammes des trois étapes, à la couleur d'accent. */
const STEP_ICONS = {
  scan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M20 16v2a2 2 0 0 1-2 2h-2"/><path d="M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>`,
  order: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>`,
  enjoy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M12 7V4"/><path d="M8.5 7.5 7 5.5"/><path d="M15.5 7.5 17 5.5"/></svg>`,
};

const initialOf = (name: string) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "W").toUpperCase();

const qrCenter = (style: ResolvedQrStyle, design: QrDesign, brand: QrSheetBrand): QrCenter | null => {
  if (!design.logoCenter) return null;
  if (brand.logoUrl) return { kind: "image", url: brand.logoUrl };
  return { kind: "initial", text: initialOf(brand.restaurantName), color: style.accent, textColor: style.accentInk, fontFamily: style.font.css };
};

const cardHtml = (qr: TableQrCode, matrix: QrMatrix, style: ResolvedQrStyle, design: QrDesign, brand: QrSheetBrand): string => {
  const f = design.format;
  const compact = f !== "a6";
  const label = tableLabel(qr.locationName);
  const message = QR_MESSAGES.find((m) => m.id === design.message) ?? QR_MESSAGES[0];
  const logo = design.logoHeader && brand.logoUrl
    ? `<img class="brand-logo" src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.restaurantName)}"/>`
    : null;
  const vars = [
    `--bg:${style.bg}`, `--ink:${style.ink}`, `--accent:${style.accent}`, `--accent-ink:${style.accentInk}`,
    `--qr-bg:${style.qrBg}`, `--head:${style.font.css.replace(/"/g, "'")}`, `--hw:${style.headWeight}`,
    `--hi:${style.headItalic ? "italic" : "normal"}`, `--hs:${style.headScale}`, `--radius:${style.radius}mm`,
    `--qr:${qrSizeMm(style, design, brand, qr.url)}mm`,
  ].join(";");
  const classes = ["card", `f-${f}`, `l-${style.layout}`, `d-${style.decor}`].join(" ");
  const parts: string[] = [];

  if (f !== "round") {
    if (style.layout === "band") {
      parts.push(`<header class="band">${logo ?? `<p class="brand-name head">${escapeHtml(brand.restaurantName)}</p>`}</header>`);
    } else {
      parts.push(`<header class="brand">${logo ?? `<p class="brand-text">${escapeHtml(brand.restaurantName)}</p>`}</header>`);
    }
  }
  if (style.number === "large") {
    parts.push(`<p class="num-large head">${label.prefix ? `${label.prefix} ` : ""}${escapeHtml(label.value)}</p>`);
  }
  if (style.number === "badge") {
    parts.push(
      `<p class="badge${style.badgeSquare ? " sq" : ""}">${label.prefix ? `<small>${label.prefix}</small>` : ""}<b class="head">${escapeHtml(label.value)}</b></p>`
    );
  }
  parts.push(`<p class="cta head">${escapeHtml(message.fr)}</p>`);
  if (design.bilingual) parts.push(`<p class="cta-en">${escapeHtml(message.en)}</p>`);

  const tab = style.layout === "frame" ? `<span class="tab">${design.bilingual ? "Scannez-moi · Scan me" : "Scannez-moi"}</span>` : "";
  const symbol = buildQrSymbolSvg(
    matrix,
    { modules: style.modules, eyes: style.eyes, ink: style.qrInk, eyeInk: style.eyeInk, background: style.qrBg, center: qrCenter(style, design, brand) },
    `QR code ${qr.locationName}`
  );
  parts.push(`<div class="qr-panel">${tab}${symbol}</div>`);

  if (style.number === "discreet") {
    parts.push(`<p class="num-discreet">${label.prefix ? `${label.prefix} ` : ""}${escapeHtml(label.value)}</p>`);
  }

  if (!compact) {
    if (design.shortUrl && qr.url) parts.push(`<p class="url">ou ouvrez ${escapeHtml(shortUrl(qr.url))}</p>`);
    const extras: string[] = [];
    if (design.noApp) extras.push(`<p class="strong">Sans appli, sans inscription</p>`);
    if (design.steps) {
      extras.push(
        `<ol class="steps"><li>${STEP_ICONS.scan}<span>Scannez</span></li><li>${STEP_ICONS.order}<span>Commandez</span></li><li>${STEP_ICONS.enjoy}<span>Savourez</span></li></ol>`
      );
    }
    if (design.payments) {
      extras.push(`<p class="chips"><span>CB</span><span>Apple Pay</span><span>Google Pay</span><span>Titres-resto</span></p>`);
    }
    if (design.review) extras.push(`<p>★ Un avis Google ? Ça nous aide beaucoup</p>`);
    if (design.wifi) {
      const wifi = [design.wifiName.trim(), design.wifiPassword.trim()].filter(Boolean).join(" · ");
      extras.push(`<p>Wi-Fi ${escapeHtml(wifi || "[réseau] · [mot de passe]")}</p>`);
    }
    if (design.instagram) {
      const handle = design.instagramHandle.trim().replace(/^@/, "");
      extras.push(`<p>Instagram @${escapeHtml(handle || "[compte]")}</p>`);
    }
    parts.push(`<div class="extras">${extras.join("")}</div>`);
    parts.push(`<footer>ScanNOrder · WelloResto</footer>`);
  }

  return `<section class="${classes}" style="${vars}"><i class="decor" aria-hidden="true"></i>${parts.join("")}</section>`;
};

/* ------------------------------------------------------------------- styles */

const BODY = BODY_FONT.css.replace(/"/g, "'");

const CARD_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: ${BODY}; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .card { position: relative; overflow: hidden; flex: none; background: var(--bg); color: var(--ink); border-radius: var(--radius); display: flex; flex-direction: column; align-items: center; text-align: center; }
  .card p { margin: 0; }
  .f-a6 { width: 95mm; height: 138.5mm; padding: 7mm 6mm 5mm; gap: 2.6mm; }
  .f-square { width: 100mm; height: 100mm; padding: 7mm; gap: 2.2mm; }
  .f-round { width: 80mm; height: 80mm; border-radius: 50%; padding: 7mm 9mm; gap: 1.6mm; justify-content: center; }
  .head { font-family: var(--head); font-weight: var(--hw); font-style: var(--hi); }
  .brand { display: flex; align-items: center; justify-content: center; max-width: 100%; }
  .brand-text { font-size: 8pt; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; line-height: 1.2; max-width: 80mm; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .brand-logo { display: block; max-height: 11mm; max-width: 60mm; object-fit: contain; }
  .f-square .brand-logo { max-height: 8mm; }
  .band { align-self: stretch; margin: -7mm -6mm 0; padding: 4.5mm 6mm; background: var(--accent); color: var(--accent-ink); display: flex; align-items: center; justify-content: center; }
  .f-square .band { margin: -7mm -7mm 0; padding: 3.5mm 7mm; }
  .band .brand-name { font-size: calc(6mm * var(--hs)); line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .f-square .band .brand-name { font-size: calc(5mm * var(--hs)); }
  .band .brand-logo { max-height: 10mm; }
  .f-square .band .brand-logo { max-height: 8mm; }
  .num-large { font-size: calc(10mm * var(--hs)); line-height: 1; color: var(--accent); }
  .f-square .num-large, .f-round .num-large { font-size: calc(7mm * var(--hs)); }
  .badge { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 15mm; height: 15mm; padding: 0 2.5mm; border-radius: 99mm; background: var(--accent); color: var(--accent-ink); line-height: 1; }
  .badge.sq { border-radius: 1.5mm; }
  .badge small { font-size: 2.1mm; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
  .badge b { font-size: calc(6.5mm * var(--hs)); }
  .f-square .badge, .f-round .badge { min-width: 11mm; height: 11mm; padding: 0 2mm; }
  .f-square .badge small, .f-round .badge small { font-size: 1.6mm; }
  .f-square .badge b, .f-round .badge b { font-size: calc(4.8mm * var(--hs)); }
  .cta { font-size: calc(6mm * var(--hs)); line-height: 1.1; }
  .f-square .cta { font-size: calc(5mm * var(--hs)); }
  .f-round .cta { font-size: calc(4.2mm * var(--hs)); }
  .cta-en { margin-top: -1.5mm !important; font-size: 8pt; line-height: 1.2; }
  .f-round .cta-en { font-size: 6.5pt; }
  .qr-panel { position: relative; flex: none; padding: 2.5mm; background: var(--qr-bg); border-radius: 2.5mm; line-height: 0; }
  .qr-panel svg { display: block; width: var(--qr); height: var(--qr); }
  .l-frame .qr-panel { border: 1.2mm solid var(--ink); border-radius: 4.5mm; margin-top: 3mm; }
  .tab { position: absolute; top: -3.9mm; left: 50%; transform: translateX(-50%); background: var(--ink); color: var(--bg); font-family: var(--head); font-weight: var(--hw); font-size: 3mm; letter-spacing: .08em; text-transform: uppercase; padding: 1.6mm 3.2mm; border-radius: 99mm; line-height: 1; white-space: nowrap; }
  .d-glow .qr-panel { box-shadow: 0 0 0 .9mm var(--accent), 0 0 7mm var(--accent); }
  .decor { position: absolute; inset: 2.5mm; border-radius: max(0mm, calc(var(--radius) - 1.5mm)); pointer-events: none; }
  .f-round .decor { border-radius: 50%; }
  .d-thin .decor { border: .3mm solid var(--accent); }
  .d-double .decor { border: 1mm double var(--accent); }
  .d-dashed .decor { border: .4mm dashed var(--ink); }
  .url { font-size: 6.5pt; line-height: 1.25; word-break: break-all; max-width: 75mm; opacity: .85; }
  .num-discreet { font-size: 9pt; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; line-height: 1.2; }
  .extras { margin-top: auto; display: flex; flex-direction: column; align-items: center; gap: 1.4mm; font-size: 7.5pt; line-height: 1.3; }
  .strong { font-weight: 700; }
  .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 1mm; font-size: 6.5pt; font-weight: 600; }
  .chips span { border: .25mm solid currentColor; border-radius: 1mm; padding: .5mm 1.4mm; }
  .steps { list-style: none; margin: 0; padding: 0; display: flex; gap: 6mm; font-size: 7pt; font-weight: 700; }
  .steps li { display: flex; flex-direction: column; align-items: center; gap: 1mm; }
  .steps svg { width: 5mm; height: 5mm; color: var(--accent); }
  footer { font-size: 5.5pt; letter-spacing: .14em; text-transform: uppercase; font-weight: 600; opacity: .7; line-height: 1.2; }
`;

const SHEET_CSS = `
  @page { size: A4; margin: 0; }
  body { background: #edf3fc; }
  .sheet { width: 210mm; height: 297mm; display: grid; grid-template-columns: 105mm 105mm; background: #fff; margin: 0 auto; page-break-after: always; break-after: page; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .s-a6, .s-square { grid-template-rows: 148.5mm 148.5mm; }
  .s-round { grid-template-rows: 99mm 99mm 99mm; }
  .slot { display: flex; align-items: center; justify-content: center; outline: .25mm dashed #b9c4dc; outline-offset: -.125mm; }
  @media screen { body { padding: 8mm 0; } .sheet { margin-bottom: 8mm; box-shadow: 0 30px 70px -40px rgba(5,8,23,.35); } }
  @media print { body { background: #fff; } }
`;

/** Aperçu dans le back-office : la page seule, sans marge ni ombre. */
const PREVIEW_CSS = "body{padding:0!important;background:#fff}.sheet{margin:0!important;box-shadow:none!important}";

const fontLink = (styles: ResolvedQrStyle[]): string => {
  const families = Array.from(new Set([BODY_FONT.google, ...styles.map((s) => s.font.google)].filter(Boolean)));
  return (
    '<link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>' +
    `<link href="https://fonts.googleapis.com/css2?${families.map((f) => `family=${f}`).join("&amp;")}&amp;display=swap" rel="stylesheet"/>`
  );
};

/** Impression une seule fois, une fois polices et logo chargés (et au plus tard après 2,5 s). */
const PRINT_SCRIPT = `<script>
(function(){var done=false;function go(){if(done)return;done=true;window.focus();window.print();}
function ready(){(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(go,200);});}
if(document.readyState==="complete"){ready();}else{window.addEventListener("load",ready);}
setTimeout(go,2500);})();
</script>`;

const documentHtml = (title: string, styles: ResolvedQrStyle[], css: string, body: string) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
${fontLink(styles)}
<style>${CARD_CSS}${css}</style></head>
<body>
${body}
</body></html>`;

/* ---------------------------------------------------------------- documents */

export const perPage = (format: QrFormat): number => QR_FORMATS.find((f) => f.id === format)?.perPage ?? 4;

/**
 * Planches A4 à imprimer : 4 étiquettes A6 ou cartes carrées, ou 6 stickers
 * ronds par page, avec traits de coupe. `matrices` associe le code du QR à sa
 * grille ; une table sans grille est ignorée. `autoPrint` : ouvre la fenêtre
 * d'impression une fois prête ; `preview` : page seule, pour l'aperçu.
 */
export const buildTableQrSheetHtml = (
  codes: TableQrCode[],
  matrices: Record<string, QrMatrix>,
  style: ResolvedQrStyle,
  design: QrDesign,
  brand: QrSheetBrand,
  options: { autoPrint?: boolean; preview?: boolean } = {}
): string => {
  const cards = codes.filter((qr) => matrices[qr.code]).map((qr) => cardHtml(qr, matrices[qr.code], style, design, brand));
  const n = perPage(design.format);
  const pages: string[] = [];
  for (let i = 0; i < cards.length; i += n) {
    const slots = cards.slice(i, i + n).map((c) => `<div class="slot">${c}</div>`).join("\n");
    pages.push(`<main class="sheet s-${design.format}">\n${slots}\n</main>`);
  }
  const body = pages.join("\n") + (options.autoPrint ? PRINT_SCRIPT : "");
  return documentHtml(`QR codes des tables · ${brand.restaurantName}`, [style], SHEET_CSS + (options.preview ? PREVIEW_CSS : ""), body);
};

/** Une seule étiquette, sur fond transparent : aperçu en taille réelle. */
export const buildQrLabelHtml = (
  qr: TableQrCode,
  matrix: QrMatrix,
  style: ResolvedQrStyle,
  design: QrDesign,
  brand: QrSheetBrand
): string =>
  documentHtml(
    `Étiquette ${qr.locationName}`,
    [style],
    "body{background:transparent;display:flex;align-items:flex-start;justify-content:flex-start}",
    cardHtml(qr, matrix, style, design, brand)
  );

/** Dimensions de l'étiquette d'un format, en mm. */
export const cardSizeMm = (format: QrFormat): { w: number; h: number } => ({ w: CARD_MM[format].w, h: CARD_MM[format].h });

/** Miniatures des styles : une étiquette A6 par style, en grille (QR_GALLERY_LAYOUT). */
export const buildQrStyleGalleryHtml = (
  qr: TableQrCode,
  matrix: QrMatrix,
  styles: ResolvedQrStyle[],
  design: QrDesign,
  brand: QrSheetBrand
): string => {
  const g = QR_GALLERY_LAYOUT;
  const a6 = { ...design, format: "a6" as const };
  const css = `body{background:transparent}.gallery{display:grid;grid-template-columns:repeat(${g.columns},${g.cardW}mm);column-gap:${g.colGap}mm;row-gap:${g.rowGap}mm;align-items:start}`;
  const cards = styles.map((s) => cardHtml(qr, matrix, s, a6, brand)).join("\n");
  return documentHtml("Styles", styles, css, `<div class="gallery">${cards}</div>`);
};
