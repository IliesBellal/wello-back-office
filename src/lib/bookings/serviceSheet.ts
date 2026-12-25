/** Feuille de service imprimable : une page A4 que la salle garde sous la main. */
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import { dayLabel, groupByTime, isExpected, summarize, type ServiceView } from "./day";

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 12px/1.35 system-ui, sans-serif; color: #111; }
  h1 { font-size: 19px; margin: 0 0 2px; }
  p { margin: 0 0 12px; color: #444; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; color: #555; border-bottom: 1.5px solid #111; padding: 4px 6px; }
  td { padding: 6px; border-bottom: 1px solid #ccc; vertical-align: top; }
  tr { break-inside: avoid; }
  .time { font-weight: 700; font-size: 14px; white-space: nowrap; }
  .num { font-weight: 700; font-size: 14px; text-align: center; width: 48px; }
  .table { width: 90px; font-weight: 600; }
  .check { width: 34px; }
  .box { display: inline-block; width: 14px; height: 14px; border: 1.5px solid #111; border-radius: 3px; }
  .first td { border-top: 1.5px solid #111; }
  .muted { color: #555; }
`;

const row = (b: DayBooking, time: string, first: boolean): string => {
  const notes = [b.status === "pending" ? "En attente de réponse" : "", b.comment, b.customer.note].filter(Boolean).map(escapeHtml).join("<br>");
  return `<tr class="${first ? "first" : ""}"><td class="time">${first ? time : ""}</td><td class="num">${b.party_size}</td><td><strong>${b.customer.vip ? "★ " : ""}${escapeHtml(b.customer.name || "Client")}</strong><br><span class="muted">${escapeHtml(b.customer.tel)}</span></td><td class="table">${escapeHtml(b.tables.map((t) => t.location_name).join(" + "))}</td><td>${notes}</td><td class="check"><span class="box"></span></td></tr>`;
};

export const serviceSheetHtml = (day: BookingDay, bookings: DayBooking[], service: ServiceView | null): string => {
  const expected = bookings.filter(isExpected);
  const { covers } = summarize(expected);
  const date = dayLabel(day.date, true);
  const title = `${service ? `${service.label}, ` : ""}${date}`;
  const rows = groupByTime(expected, day.timezone)
    .flatMap((g) => g.bookings.map((b, i) => row(b, g.time, i === 0)))
    .join("");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(`Réservations ${title}`)}</title><style>${CSS}</style></head><body>
<h1>${escapeHtml(title.charAt(0).toUpperCase() + title.slice(1))}</h1>
<p>${expected.length} réservation${expected.length > 1 ? "s" : ""}, ${covers} couvert${covers > 1 ? "s" : ""}</p>
<table><thead><tr><th>Heure</th><th>Couverts</th><th>Client</th><th>Table</th><th>Notes</th><th>Arrivé</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Aucune réservation.</td></tr>'}</tbody></table>
</body></html>`;
};

/** Imprime sans quitter la page (cadre invisible, retiré après l'impression). */
export const printHtml = (html: string): void => {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.onload = () => {
    const target = frame.contentWindow;
    if (!target) return;
    target.onafterprint = () => frame.remove();
    target.focus();
    target.print();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
};
