import type { ReportingCategory } from './constants';

export interface ReportColumn {
  key: string;
  labelEn: string;
  labelAr: string;
  type: 'text' | 'number' | 'money' | 'date' | 'percent';
}

export interface ReportResult {
  reportKey: string;
  titleEn: string;
  titleAr: string;
  category: ReportingCategory;
  generatedAt: string;
  scope: Record<string, unknown>;
  filters: Record<string, unknown>;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number | boolean | null>>;
  totals: Record<string, string | number>;
  notes: string[];
  page: number;
  pageSize: number;
  total: number;
}
