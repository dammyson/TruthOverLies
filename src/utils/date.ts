/**
 * A calendar date as YYYY-MM-DD in the phone's own time zone.
 *
 * Don't use `toISOString().slice(0, 10)` for this: that gives the UTC date, which is
 * already tomorrow (or still yesterday) for users far from UTC, e.g. from 7 pm in New York.
 */
export function localDateKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
