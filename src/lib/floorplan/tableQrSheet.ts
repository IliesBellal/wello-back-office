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

/**
 * Page à imprimer : une étiquette par table (QR, nom, consigne), 6 par page A4.
 * `images` associe le code du QR à son image (data URL).
 */
export const buildTableQrSheetHtml = (
  codes: TableQrCode[],
  images: Record<string, string>,
  restaurantName: string
): string => {
  const cards = codes
    .filter((qr) => images[qr.code])
    .map(
      (qr) => `<section class="card">
  <p class="name">${escapeHtml(qr.locationName)}</p>
  <img src="${images[qr.code]}" alt="QR code ${escapeHtml(qr.locationName)}" />
  <p class="hint">Scannez pour commander<br/>depuis votre table</p>
  <p class="resto">${escapeHtml(restaurantName)}</p>
</section>`
    )
    .join("\n");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"/><title>QR codes des tables</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: system-ui, sans-serif; margin: 0; }
  .sheet { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6mm; }
  .card { border: 1px dashed #999; border-radius: 4mm; padding: 6mm; text-align: center; break-inside: avoid; height: 88mm; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
  .name { font-size: 22pt; font-weight: 700; margin: 0; }
  img { width: 50mm; height: 50mm; image-rendering: pixelated; }
  .hint { font-size: 11pt; margin: 0; }
  .resto { font-size: 9pt; color: #555; margin: 0; }
</style></head>
<body><main class="sheet">
${cards}
</main></body></html>`;
};
