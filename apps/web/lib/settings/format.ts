import type { Locale } from '@sms/i18n';

export type DateFormat = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' | 'DD MMM YYYY';
export type TimeFormat = '12h' | '24h';
export type CalendarDisplay = 'GREGORIAN' | 'HIJRI';
export type NumberFormat = 'latn' | 'arab';

export interface DisplayFormatOptions {
  locale: Locale;
  timeZone?: string;
  dateFormat?: DateFormat;
  timeFormat?: TimeFormat;
  calendar?: CalendarDisplay;
  numberFormat?: NumberFormat;
}

function asDate(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function numberingSystem(numberFormat: NumberFormat | undefined): 'latn' | 'arab' {
  return numberFormat === 'arab' ? 'arab' : 'latn';
}

function dateFormatter(options: DisplayFormatOptions, month: '2-digit' | 'short') {
  const locale = options.locale;
  const calendar = options.calendar === 'HIJRI' ? 'islamic-umalqura' : 'gregory';
  return new Intl.DateTimeFormat(
    `${locale}-u-ca-${calendar}-nu-${numberingSystem(options.numberFormat)}`,
    {
      timeZone: options.timeZone ?? 'UTC',
      day: '2-digit',
      month,
      year: 'numeric',
    },
  );
}

export function formatDate(value: Date | string | number, options: DisplayFormatOptions): string {
  const date = asDate(value);
  if (!date) return '';
  const pattern = options.dateFormat ?? 'DD/MM/YYYY';
  const month = pattern === 'DD MMM YYYY' ? 'short' : '2-digit';
  const parts = dateFormatter(options, month).formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  const monthValue = parts.find((part) => part.type === 'month')?.value ?? '';
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  switch (pattern) {
    case 'MM/DD/YYYY':
      return `${monthValue}/${day}/${year}`;
    case 'YYYY-MM-DD':
      return `${year}-${monthValue}-${day}`;
    case 'DD MMM YYYY':
      return `${day} ${monthValue} ${year}`;
    default:
      return `${day}/${monthValue}/${year}`;
  }
}

export function formatTime(value: Date | string | number, options: DisplayFormatOptions): string {
  const date = asDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(
    `${options.locale}-u-nu-${numberingSystem(options.numberFormat)}`,
    {
      timeZone: options.timeZone ?? 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: (options.timeFormat ?? '24h') === '12h',
    },
  ).format(date);
}

export function formatDateTime(
  value: Date | string | number,
  options: DisplayFormatOptions,
): string {
  const date = formatDate(value, options);
  const time = formatTime(value, options);
  return date && time ? `${date} ${time}` : date || time;
}

export function formatNumber(
  value: number,
  options: DisplayFormatOptions & {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  } = {
    locale: 'en',
  },
): string {
  return new Intl.NumberFormat(`${options.locale}-u-nu-${numberingSystem(options.numberFormat)}`, {
    minimumFractionDigits: options.minimumFractionDigits,
    maximumFractionDigits: options.maximumFractionDigits,
  }).format(value);
}

export function formatMinorCurrency(
  amountMinor: number,
  currencyCode: string,
  precision: number,
  options: DisplayFormatOptions,
): string {
  const divisor = 10 ** Math.max(0, Math.min(4, precision));
  return new Intl.NumberFormat(`${options.locale}-u-nu-${numberingSystem(options.numberFormat)}`, {
    style: 'currency',
    currency: currencyCode,
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).format(amountMinor / divisor);
}

export function formatPercent(
  ratio: number,
  options: DisplayFormatOptions & { maximumFractionDigits?: number } = { locale: 'en' },
): string {
  return new Intl.NumberFormat(`${options.locale}-u-nu-${numberingSystem(options.numberFormat)}`, {
    style: 'percent',
    maximumFractionDigits: options.maximumFractionDigits ?? 1,
  }).format(ratio);
}

export function formatDateRange(
  start: Date | string | number,
  end: Date | string | number,
  options: DisplayFormatOptions,
): string {
  const from = formatDate(start, options);
  const to = formatDate(end, options);
  return from && to ? `${from} – ${to}` : from || to;
}
