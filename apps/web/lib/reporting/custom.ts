import 'server-only';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import { assertPermission, reportingError } from './shared';
import { getCustomDataSource, type CustomField } from './sources';
import { fetchCustomRows } from './custom-fetch';
import type { ReportColumn, ReportResult } from './types';

type Row = Record<string, string | number | boolean | null>;

export interface CustomInput {
  dataSource: string;
  columns: string[];
  filters?: Record<string, string | number | boolean | null>;
  groupBy?: string;
  aggregations?: Array<{ field: string; operation: 'COUNT' | 'SUM' | 'AVG' | 'MIN' | 'MAX' }>;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

function applyFilter(
  rows: Row[],
  filters: Record<string, string | number | boolean | null>,
): Row[] {
  const entries = Object.entries(filters).filter(
    ([key]) => !['from', 'to', 'branchId'].includes(key),
  );
  if (entries.length === 0) return rows;
  return rows.filter((row) =>
    entries.every(([key, value]) => {
      if (value === null || value === '') return true;
      return String(row[key] ?? '') === String(value);
    }),
  );
}

function aggregate(
  rows: Row[],
  groupBy: string,
  aggregations: NonNullable<CustomInput['aggregations']>,
  fields: Map<string, CustomField>,
): { rows: Row[]; columns: ReportColumn[] } {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const key = String(row[groupBy] ?? '');
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const groupField = fields.get(groupBy);
  const columns: ReportColumn[] = [
    {
      key: groupBy,
      labelEn: groupField?.labelEn ?? groupBy,
      labelAr: groupField?.labelAr ?? groupBy,
      type: groupField?.type ?? 'text',
    },
  ];
  for (const item of aggregations) {
    columns.push({
      key: `${item.operation}_${item.field}`,
      labelEn: `${item.operation} ${fields.get(item.field)?.labelEn ?? item.field}`,
      labelAr: `${item.operation} ${fields.get(item.field)?.labelAr ?? item.field}`,
      type: item.operation === 'COUNT' ? 'number' : (fields.get(item.field)?.type ?? 'number'),
    });
  }
  const output = [...groups.entries()].map(([key, group]) => {
    const result: Row = { [groupBy]: key };
    for (const item of aggregations) {
      const values = group
        .map((row) => row[item.field])
        .filter((value): value is number => typeof value === 'number');
      const target = `${item.operation}_${item.field}`;
      if (item.operation === 'COUNT') result[target] = group.length;
      else if (values.length === 0) result[target] = 0;
      else if (item.operation === 'SUM')
        result[target] = values.reduce((sum, value) => sum + value, 0);
      else if (item.operation === 'AVG')
        result[target] = Number(
          (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2),
        );
      else if (item.operation === 'MIN') result[target] = Math.min(...values);
      else result[target] = Math.max(...values);
    }
    return result;
  });
  return { rows: output, columns };
}

export async function runCustomReport(
  context: AuthContext,
  scope: ReportingScope,
  input: CustomInput,
): Promise<ReportResult> {
  const source = getCustomDataSource(input.dataSource);
  if (!source) {
    throw reportingError(400, 'invalid_data_source', 'The selected data source is not available');
  }
  assertPermission(context, source.permission);
  const allowed = new Map(source.fields.map((field) => [field.key, field]));
  const selected = input.columns.filter((key) => allowed.has(key));
  if (selected.length !== input.columns.length || selected.length === 0) {
    throw reportingError(400, 'invalid_column', 'One or more selected columns are not permitted');
  }
  if (input.groupBy && !allowed.has(input.groupBy)) {
    throw reportingError(400, 'invalid_group', 'The selected grouping field is not permitted');
  }
  for (const item of input.aggregations ?? []) {
    if (!allowed.has(item.field)) {
      throw reportingError(400, 'invalid_aggregation', 'An aggregation field is not permitted');
    }
  }
  if (input.sortBy && !allowed.has(input.sortBy)) {
    throw reportingError(400, 'invalid_sort', 'The selected sort field is not permitted');
  }
  const filters = input.filters ?? {};
  const rows = applyFilter(await fetchCustomRows(context, scope, source.key), filters);
  let outputRows = rows;
  let columns: ReportColumn[];
  if (input.groupBy && input.aggregations && input.aggregations.length > 0) {
    const grouped = aggregate(rows, input.groupBy, input.aggregations, allowed);
    outputRows = grouped.rows;
    columns = grouped.columns;
  } else {
    columns = selected.map((key) => {
      const field = allowed.get(key) as CustomField;
      return { key, labelEn: field.labelEn, labelAr: field.labelAr, type: field.type };
    });
    outputRows = rows.map((row) => {
      const selectedRow: Row = {};
      for (const key of selected) selectedRow[key] = row[key] ?? null;
      return selectedRow;
    });
  }
  const sortBy = input.sortBy ?? columns[0]?.key;
  if (sortBy) {
    const direction = input.sortDirection === 'desc' ? -1 : 1;
    outputRows.sort((left, right) => {
      const a = left[sortBy];
      const b = right[sortBy];
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
      return String(a ?? '').localeCompare(String(b ?? '')) * direction;
    });
  }
  const page = input.page ?? 1;
  const pageSize = Math.min(input.pageSize ?? 50, 100);
  const start = (page - 1) * pageSize;
  const totals: Record<string, string | number> = { rows: outputRows.length };
  for (const column of columns) {
    if (column.type === 'money') {
      totals[column.key] = outputRows.reduce(
        (sum, row) => sum + (typeof row[column.key] === 'number' ? (row[column.key] as number) : 0),
        0,
      );
    }
  }
  return {
    reportKey: `CUSTOM_${source.key}`,
    titleEn: `${source.labelEn} custom report`,
    titleAr: `تقرير مخصص: ${source.labelAr}`,
    category: source.category,
    generatedAt: new Date().toISOString(),
    scope: { ...scope, from: scope.fromKey, to: scope.toKey },
    filters,
    columns,
    rows: outputRows.slice(start, start + pageSize),
    totals,
    notes: ['Custom report results are bounded to 5,000 filtered source rows.'],
    page,
    pageSize,
    total: outputRows.length,
  };
}
