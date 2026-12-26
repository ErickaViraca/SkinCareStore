/**
 * Fechas en la zona horaria de Bolivia (docs/guias/typescript.md §4.5).
 * Las fechas sin hora (compra, vencimiento) viajan como texto "AAAA-MM-DD".
 */

const BOLIVIA_TIME_ZONE = "America/La_Paz";

const ISO_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: BOLIVIA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Hoy en Bolivia, como "AAAA-MM-DD". */
export function todayInBolivia(now: Date = new Date()): string {
  return ISO_DATE.format(now);
}

/** `true` si el texto es una fecha real "AAAA-MM-DD" (rechaza, por ejemplo, el 31 de febrero). */
export function isIsoDate(text: string): boolean {
  const match = ISO_DATE_PATTERN.exec(text);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 0) - 1, day ?? 0));
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

/** "2026-12-26" → "26/12/2026". */
export function formatIsoDate(text: string): string {
  const match = ISO_DATE_PATTERN.exec(text);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}
