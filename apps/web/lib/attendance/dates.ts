const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const TIME_ONLY = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function dateOnly(value: string | Date): Date {
  if (typeof value === 'string' && DATE_ONLY.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date');
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function dateKey(value: string | Date): string {
  return dateOnly(value).toISOString().slice(0, 10);
}

export function addDays(value: string | Date, days: number): Date {
  const date = dateOnly(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

export function endOfDate(value: string | Date): Date {
  const date = dateOnly(value);
  date.setUTCHours(23, 59, 59, 999);
  return date;
}

export function startOfDate(value: string | Date): Date {
  return dateOnly(value);
}

export function isBefore(a: string | Date, b: string | Date): boolean {
  return dateOnly(a).getTime() < dateOnly(b).getTime();
}

export function isAfter(a: string | Date, b: string | Date): boolean {
  return dateOnly(a).getTime() > dateOnly(b).getTime();
}

export function isSameOrAfter(a: string | Date, b: string | Date): boolean {
  return dateOnly(a).getTime() >= dateOnly(b).getTime();
}

export function isSameOrBefore(a: string | Date, b: string | Date): boolean {
  return dateOnly(a).getTime() <= dateOnly(b).getTime();
}

export function rangesOverlap(
  fromA: string | Date,
  toA: string | Date,
  fromB: string | Date,
  toB: string | Date,
): boolean {
  return isSameOrBefore(fromA, toB) && isSameOrAfter(toA, fromB);
}

export function enumerateDates(from: string | Date, to: string | Date): Date[] {
  const start = dateOnly(from);
  const end = dateOnly(to);
  if (start.getTime() > end.getTime()) return [];
  const dates: Date[] = [];
  for (let cursor = start; cursor.getTime() <= end.getTime(); cursor = addDays(cursor, 1)) {
    dates.push(cursor);
  }
  return dates;
}

export function parseTime(value: string): number {
  const match = TIME_ONLY.exec(value);
  if (!match) throw new Error('Invalid time');
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isValidTime(value: string): boolean {
  return TIME_ONLY.test(value);
}

export function timeToMinutes(value: string): number {
  return parseTime(value);
}

export function minutesToTime(minutes: number): string {
  const bounded = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  const hours = Math.floor(bounded / 60);
  const mins = bounded % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function currentDateOnly(): Date {
  return dateOnly(new Date());
}

export function monthBounds(date: string | Date): { from: Date; to: Date } {
  const value = dateOnly(date);
  const from = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1));
  const to = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0));
  return { from, to };
}

export function dateWithin(value: string | Date, from: string | Date, to: string | Date): boolean {
  return isSameOrAfter(value, from) && isSameOrBefore(value, to);
}
