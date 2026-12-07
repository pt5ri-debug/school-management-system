import type { z } from 'zod';

export function queryObject(request: Request): Record<string, string> {
  const url = new URL(request.url);
  const result: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (value !== '') result[key] = value;
  }
  return result;
}

export function parseQuery<T extends z.ZodType>(schema: T, request: Request): z.infer<T> {
  return schema.parse(queryObject(request));
}

export function csvResponse(
  filename: string,
  rows: Array<Array<string | number | null>>,
): Response {
  const escape = (value: string | number | null) => {
    const text = value === null ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const body = rows.map((row) => row.map(escape).join(',')).join('\n');
  return new Response(`\uFEFF${body}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
