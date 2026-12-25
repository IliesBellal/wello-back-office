/** Logique pure du calendrier des réservations (semaine et mois). */
import { addDays, weekday } from "./day";

export type CalendarSpan = "week" | "month";

const monthStart = (date: string): string => `${date.slice(0, 7)}-01`;

const addMonths = (date: string, months: number): string => {
  const [y, m] = date.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
  return d.toISOString().slice(0, 10);
};

/** Jours affichés, du lundi au dimanche, semaines entières. */
export const calendarDays = (anchor: string, span: CalendarSpan): string[] => {
  const first = span === "week" ? anchor : monthStart(anchor);
  const last = span === "week" ? anchor : addDays(addMonths(first, 1), -1);
  const start = addDays(first, 1 - weekday(first));
  const end = addDays(last, 7 - weekday(last));
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
};

export const shiftCalendar = (anchor: string, span: CalendarSpan, step: 1 | -1): string =>
  span === "week" ? addDays(anchor, 7 * step) : addMonths(monthStart(anchor), step);

const month = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const at = (date: string) => new Date(`${date}T00:00:00Z`);

export const calendarTitle = (anchor: string, span: CalendarSpan): string => {
  if (span === "month") return month.format(at(anchor));
  const days = calendarDays(anchor, "week");
  return `${short.format(at(days[0]))} – ${short.format(at(days[6]))}`;
};
