import type { TableQrCode } from "@/services/tableQrCodesService";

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

/** Thèmes de la planche : fond blanc, fond nuit (charte WelloResto), fond à la couleur de l'établissement. */
export type QrSheetTheme = "light" | "night" | "brand";

export const QR_SHEET_THEMES: { id: QrSheetTheme; label: string }[] = [
  { id: "light", label: "Clair" },
  { id: "night", label: "Nuit" },
  { id: "brand", label: "Couleur" },
];

/** Bleu WelloResto, quand l'établissement n'a pas de couleur valide. */
export const DEFAULT_QR_ACCENT = "#0036d9";

export interface QrSheetBrand {
  restaurantName: string;
  /** Logo de l'établissement (URL publique) ; sinon son nom en titre. */
  logoUrl?: string | null;
  /** Couleur de l'établissement (#rrggbb). */
  accent?: string | null;
  theme: QrSheetTheme;
}

const HEX = /^#([0-9a-f]{6})$/i;

/** Couleur #rrggbb valide, sinon le bleu WelloResto. */
export const normalizeAccent = (color: string | null | undefined): string => {
  const c = (color ?? "").trim();
  if (HEX.test(c)) return c.toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  return DEFAULT_QR_ACCENT;
};

/** Texte lisible sur une couleur de fond (luminance relative WCAG). */
export const readableOn = (hex: string): "#ffffff" | "#050817" => {
  const n = parseInt(normalizeAccent(hex).slice(1), 16);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  return l > 0.4 ? "#050817" : "#ffffff";
};

interface Palette {
  bg: string;
  ink: string;
  soft: string;
  accent: string;
  line: string;
}

const paletteFor = (theme: QrSheetTheme, accentInput: string | null | undefined): Palette => {
  const accent = normalizeAccent(accentInput);
  switch (theme) {
    case "night":
      return { bg: "#050817", ink: "#edf3fc", soft: "#8294c2", accent, line: "rgba(237,243,252,.16)" };
    case "brand": {
      const ink = readableOn(accent);
      const soft = ink === "#ffffff" ? "rgba(255,255,255,.78)" : "rgba(5,8,23,.68)";
      return { bg: accent, ink, soft, accent: ink, line: ink === "#ffffff" ? "rgba(255,255,255,.28)" : "rgba(5,8,23,.18)" };
    }
    default:
      return { bg: "#ffffff", ink: "#050817", soft: "#506390", accent, line: "#dbe5f7" };
  }
};

/** Pictogramme « table » (plateau et pieds), à la couleur du texte. */
const TABLE_ICON = `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h18"/><path d="M5 8l-1.5 11"/><path d="M19 8l1.5 11"/><path d="M7.5 8v6h9V8"/></svg>`;

const STEP_ICONS = {
  scan: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M20 16v2a2 2 0 0 1-2 2h-2"/><path d="M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>`,
  order: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>`,
  enjoy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M12 7V4"/><path d="M8.5 7.5 7 5.5"/><path d="M15.5 7.5 17 5.5"/></svg>`,
};

const cardHtml = (qr: TableQrCode, svg: string, brand: QrSheetBrand): string => {
  const header = brand.logoUrl
    ? `<img class="logo" src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.restaurantName)}"/>`
    : `<p class="resto">${escapeHtml(brand.restaurantName)}</p>`;
  return `<section class="card">
  <header>${header}</header>
  <div class="qr-wrap"><div class="qr">${svg}</div></div>
  <p class="table">${TABLE_ICON}<span>${escapeHtml(qr.locationName)}</span></p>
  <div class="text">
    <h2>Commandez depuis votre table</h2>
    <p>Visez le QR code avec l'appareil photo de votre téléphone.</p>
  </div>
  <ol class="steps">
    <li>${STEP_ICONS.scan}<span>Scannez</span></li>
    <li>${STEP_ICONS.order}<span>Commandez</span></li>
    <li>${STEP_ICONS.enjoy}<span>Savourez</span></li>
  </ol>
  <footer>ScanNOrder · WelloResto</footer>
</section>`;
};

const sheetCss = (p: Palette): string => `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #edf3fc; }
  .sheet { width: 210mm; height: 297mm; display: grid; grid-template-columns: 105mm 105mm; grid-template-rows: 148.5mm 148.5mm; page-break-after: always; break-after: page; background: #fff; position: relative; margin: 0 auto; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  /* Traits de coupe, en dehors des étiquettes */
  .sheet::before, .sheet::after { content: ""; position: absolute; border: 0 dashed #b9c4dc; }
  .sheet::before { left: 105mm; top: 0; bottom: 0; border-left-width: .25mm; }
  .sheet::after { top: 148.5mm; left: 0; right: 0; border-top-width: .25mm; }
  .slot { padding: 5mm; display: flex; }
  .card { flex: 1; background: ${p.bg}; color: ${p.ink}; border-radius: 6mm; padding: 8mm 7mm 6mm; display: flex; flex-direction: column; align-items: center; text-align: center; overflow: hidden; position: relative; border: .3mm solid ${p.line}; }
  header { height: 13mm; display: flex; align-items: center; justify-content: center; max-width: 100%; }
  .logo { max-height: 13mm; max-width: 60mm; object-fit: contain; }
  .resto { margin: 0; font-size: 17pt; font-weight: 800; letter-spacing: -.01em; line-height: 1.1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 80mm; }
  .qr-wrap { margin-top: 5mm; padding: 1.2mm; border-radius: 6mm; background: ${p.accent}; }
  .qr { background: #fff; border-radius: 5mm; padding: 4mm; width: 58mm; height: 58mm; }
  .qr svg { width: 100%; height: 100%; display: block; }
  .table { margin: 5mm 0 0; display: inline-flex; align-items: center; gap: 2mm; font-size: 17pt; font-weight: 800; letter-spacing: -.01em; padding: 1.5mm 5mm; border-radius: 99mm; border: .35mm solid ${p.line}; line-height: 1; }
  .table .ico { width: 6mm; height: 6mm; color: ${p.accent}; flex: none; }
  .text { margin-top: 4.5mm; }
  .text h2 { margin: 0; font-size: 12pt; font-weight: 800; letter-spacing: -.01em; }
  .text p { margin: 1.2mm 0 0; font-size: 8pt; color: ${p.soft}; font-weight: 500; }
  .steps { list-style: none; margin: auto 0 0; padding: 4mm 0 0; display: flex; gap: 6mm; font-size: 7.5pt; font-weight: 700; color: ${p.soft}; }
  .steps li { display: flex; flex-direction: column; align-items: center; gap: 1.2mm; }
  .steps svg { width: 5.5mm; height: 5.5mm; color: ${p.accent}; }
  footer { margin-top: 3.5mm; font-size: 6pt; letter-spacing: .14em; text-transform: uppercase; color: ${p.soft}; opacity: .8; font-weight: 600; }
  @media screen { body { padding: 8mm 0; } .sheet { margin-bottom: 8mm; box-shadow: 0 30px 70px -40px rgba(5,8,23,.35); } }
  @media print { body { background: #fff; } }
`;

/** Aperçu dans le back-office : la page seule, sans marge ni ombre. */
const PREVIEW_CSS = "body{padding:0!important;background:#fff}.sheet{margin:0!important;box-shadow:none!important}";

const FONT_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com"/><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>' +
  '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet"/>';

/** Impression une seule fois, une fois polices et logo chargés (et au plus tard après 2,5 s). */
const PRINT_SCRIPT = `<script>
(function(){var done=false;function go(){if(done)return;done=true;window.focus();window.print();}
function ready(){(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(function(){setTimeout(go,200);});}
if(document.readyState==="complete"){ready();}else{window.addEventListener("load",ready);}
setTimeout(go,2500);})();
</script>`;

/**
 * Planche A4 à imprimer : 4 étiquettes A6 par page (traits de coupe), à poser
 * sur chevalet ou à coller sur la table. `svgs` associe le code du QR à son
 * image vectorielle (balise <svg>, nette à l'impression). Une table sans image
 * est ignorée. `autoPrint` : ouvre la fenêtre d'impression une fois prête ;
 * `preview` : page seule, pour l'aperçu du back-office.
 */
export const buildTableQrSheetHtml = (
  codes: TableQrCode[],
  svgs: Record<string, string>,
  brand: QrSheetBrand,
  options: { autoPrint?: boolean; preview?: boolean } = {}
): string => {
  const cards = codes.filter((qr) => svgs[qr.code]).map((qr) => cardHtml(qr, svgs[qr.code], brand));
  const pages: string[] = [];
  for (let i = 0; i < cards.length; i += 4) {
    const slots = cards.slice(i, i + 4).map((c) => `<div class="slot">${c}</div>`).join("\n");
    pages.push(`<main class="sheet">\n${slots}\n</main>`);
  }
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"/><title>QR codes des tables · ${escapeHtml(brand.restaurantName)}</title>
${FONT_LINK}
<style>${sheetCss(paletteFor(brand.theme, brand.accent))}${options.preview ? PREVIEW_CSS : ""}</style></head>
<body>
${pages.join("\n")}
${options.autoPrint ? PRINT_SCRIPT : ""}
</body></html>`;
};
