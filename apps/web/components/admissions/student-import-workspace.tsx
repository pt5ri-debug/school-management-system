'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  StudentImportBatchView,
  StudentImportPreview,
  StudentImportRowView,
} from '@/lib/admissions/import';

interface Option {
  value: string;
  label: string;
  disabled?: boolean;
}

interface StudentImportWorkspaceProps {
  locale: string;
  csrfToken: string | null;
  branches: Option[];
  academicYears: Option[];
  canViewAcademicYears: boolean;
  canForceImport: boolean;
  history: StudentImportBatchView[];
}

const UI = {
  titleAr: 'استيراد تسجيل الطلاب من Excel',
  titleEn: 'Student registration Excel import',
  subtitleAr:
    'ارفع ملف Excel مطابقًا للقالب الرسمي. يعرض النظام معاينة كاملة قبل أي حفظ، ولا تُستورد الصفوف إلا بعد التأكيد.',
  subtitleEn:
    'Upload an Excel workbook that matches the official template. The system previews every row before saving; rows are imported only after confirmation.',
  templateAr: 'تنزيل قالب Excel',
  templateEn: 'Download Excel template',
  branchAr: 'الفرع',
  branchEn: 'Branch',
  yearAr: 'السنة الدراسية',
  yearEn: 'Academic year',
  fileAr: 'ملف Excel',
  fileEn: 'Excel workbook',
  previewAr: 'معاينة الملف',
  previewEn: 'Preview workbook',
  previewingAr: 'جارٍ تحليل الملف…',
  previewingEn: 'Parsing workbook…',
  confirmAr: 'تأكيد استيراد الصفوف الصالحة',
  confirmEn: 'Import valid rows',
  confirmIgnoreAr: 'استيراد الصفوف الصالحة وتجاهل الأخطاء',
  confirmIgnoreEn: 'Import valid rows and ignore errors',
  readyTitleAr: 'الملف جاهز للاستيراد',
  readyTitleEn: 'Workbook is ready to import',
  invalidTitleAr: 'توجد صفوف بها أخطاء',
  invalidTitleEn: 'Some rows contain errors',
  noValidRowsAr: 'لا توجد صفوف صالحة للاستيراد. صحّح الأخطاء ثم أعد المعاينة.',
  noValidRowsEn: 'No valid rows to import. Correct the errors and preview again.',
  forceAr: 'استيراد كل الصفوف (قسري)',
  forceEn: 'Import all rows (force)',
  forceConfirmAr:
    'سيتم إنشاء ملفات طلاب غير مكتملة للصفوف غير الصالحة باستخدام بيانات بديلة، مع استيراد بيانات الأسرة والقيد عند توفرها. الصفوف التي لا تحتوي على اسم الطالب لن تُستورد. هل تريد المتابعة؟',
  forceConfirmEn:
    'Incomplete student profiles will be created for invalid rows using placeholder data, and family/enrollment data will be imported when available. Rows without a student name will not be imported. Continue?',
  forceHintAr:
    'الاستيراد القسري ينشئ ملفات غير مكتملة للصفوف غير الصالحة لتصحيحها لاحقًا. تُستورد البيانات المتاحة، ويتم القيد إذا كانت الشعبة والصف وتاريخ الالتحاق صالحة. تبقى الصفوف المكررة متجاهلة، ولا تُستورد الصفوف التي ينقصها اسم الطالب.',
  forceHintEn:
    'Force import creates incomplete student profiles for invalid rows for later correction. Available data is imported, and enrollment is created when section, grade, and enrollment date are valid. Duplicate rows remain skipped, and rows without a student name are not imported.',
  forceResultAr: 'تم الاستيراد القسري. راجع الصفوف ذات الحالة «تم استيراده مع أخطاء» لتصحيحها.',
  forceResultEn:
    'Force import completed. Review rows marked "Imported with errors" and correct them.',
  forcedAr: 'استيراد قسري',
  forcedEn: 'Forced',
  confirmingAr: 'جارٍ الاستيراد…',
  confirmingEn: 'Importing…',
  chooseFileAr: 'اختر ملف .xlsx',
  chooseFileEn: 'Choose an .xlsx workbook',
  selectBranchAr: 'اختر الفرع',
  selectBranchEn: 'Select a branch',
  selectYearAr: 'اختر السنة الدراسية',
  selectYearEn: 'Select an academic year',
  yearPermissionAr:
    'ليس لديك صلاحية عرض السنوات الدراسية. اطلب من مدير النظام منحك صلاحية عرض السنوات الدراسية.',
  yearPermissionEn:
    'You do not have permission to view academic years. Ask an administrator to grant academic year view access.',
  noYearsAr: 'لا توجد سنوات دراسية. أنشئ سنة دراسية أولًا.',
  noYearsEn: 'No academic years exist. Create an academic year first.',
  noActiveYearAr: 'لا توجد سنة دراسية مفعّلة. فعّل سنة دراسية قبل الاستيراد.',
  noActiveYearEn: 'No academic year is active. Activate one before importing.',
  manageYearsAr: 'إدارة السنوات الدراسية',
  manageYearsEn: 'Manage academic years',
  totalAr: 'إجمالي الصفوف',
  totalEn: 'Total rows',
  validAr: 'صالح',
  validEn: 'Valid',
  invalidAr: 'به أخطاء',
  invalidEn: 'Invalid',
  duplicateAr: 'مكرر',
  duplicateEn: 'Duplicate',
  importedAr: 'تم استيراده',
  importedEn: 'Imported',
  skippedAr: 'تم تخطيه',
  skippedEn: 'Skipped',
  failedAr: 'فشل',
  failedEn: 'Failed',
  rowAr: 'الصف',
  rowEn: 'Row',
  nameAr: 'اسم الطالب',
  nameEn: 'Student name',
  nationalIdAr: 'الرقم القومي',
  nationalIdEn: 'National ID',
  gradeAr: 'الصف الدراسي',
  gradeEn: 'Grade',
  sectionAr: 'الشعبة',
  sectionEn: 'Section',
  statusAr: 'الحالة',
  statusEn: 'Status',
  errorsAr: 'الأخطاء',
  errorsEn: 'Errors',
  searchAr: 'بحث بالاسم أو الرقم القومي',
  searchEn: 'Search by name or national ID',
  allStatusesAr: 'كل الحالات',
  allStatusesEn: 'All statuses',
  previousAr: 'السابق',
  previousEn: 'Previous',
  nextAr: 'التالي',
  nextEn: 'Next',
  historyAr: 'سجل عمليات الاستيراد',
  historyEn: 'Import history',
  noHistoryAr: 'لا توجد عمليات استيراد سابقة.',
  noHistoryEn: 'No previous imports.',
  downloadResultsAr: 'تنزيل تقرير النتائج',
  downloadResultsEn: 'Download results report',
  noPreviewAr: 'اختر فرعًا وسنة دراسية وملفًا ثم اضغط معاينة.',
  noPreviewEn: 'Select a branch, academic year, and workbook, then preview.',
  fileTypeAr: 'يُسمح بملفات .xlsx حتى 5 ميجابايت وبحد أقصى 1000 صف.',
  fileTypeEn: '.xlsx workbooks up to 5 MB and 1000 data rows are allowed.',
  headerWarningsAr: 'عناوين تم تجاهلها',
  headerWarningsEn: 'Ignored headers',
  duplicateSkippedAr: 'سيتم تخطي الصفوف المكررة تلقائيًا.',
  duplicateSkippedEn: 'Duplicate rows will be skipped automatically.',
  resultAr: 'اكتملت المعالجة.',
  resultEn: 'Processing completed.',
  failedRequestAr: 'تعذر إكمال الطلب.',
  failedRequestEn: 'The request could not be completed.',
  pageAr: 'صفحة',
  pageEn: 'Page',
  ofAr: 'من',
  ofEn: 'of',
  rowsAr: 'صفوف',
  rowsEn: 'rows',
} as const;

function statusLabel(status: string, locale: string): string {
  const labels: Record<string, [string, string]> = {
    PREVIEWED: ['معاينة', 'Previewed'],
    PROCESSING: ['قيد المعالجة', 'Processing'],
    COMPLETED: ['مكتمل', 'Completed'],
    PARTIAL: ['مكتمل جزئيًا', 'Partially completed'],
    FAILED: ['فشل', 'Failed'],
    VALID: ['صالح', 'Valid'],
    INVALID: ['به أخطاء', 'Invalid'],
    DUPLICATE: ['مكرر', 'Duplicate'],
    IMPORTED: ['تم استيراده', 'Imported'],
    IMPORTED_WITH_ERRORS: ['تم استيراده مع أخطاء', 'Imported with errors'],
    SKIPPED: ['تم تخطيه', 'Skipped'],
  };
  const pair = labels[status] ?? [status, status];
  return locale === 'ar' ? pair[0] : pair[1];
}

function statusClass(status: string): string {
  if (['COMPLETED', 'IMPORTED', 'VALID'].includes(status)) {
    return 'bg-emerald-50 text-emerald-800';
  }
  if (['FAILED', 'INVALID'].includes(status)) return 'bg-red-50 text-red-800';
  if (['DUPLICATE', 'SKIPPED', 'PARTIAL', 'IMPORTED_WITH_ERRORS'].includes(status)) {
    return 'bg-amber-50 text-amber-800';
  }
  return 'bg-sky-50 text-sky-800';
}

export function StudentImportWorkspace({
  locale,
  csrfToken,
  branches,
  academicYears,
  canViewAcademicYears,
  canForceImport,
  history,
}: StudentImportWorkspaceProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [branchId, setBranchId] = useState(branches[0]?.value ?? '');
  const [academicYearId, setAcademicYearId] = useState(
    academicYears.find((year) => !year.disabled)?.value ?? '',
  );
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StudentImportPreview | null>(null);
  const [busy, setBusy] = useState<'preview' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const templateHref = useMemo(() => {
    const params = new URLSearchParams();
    if (branchId) params.set('branchId', branchId);
    if (academicYearId) params.set('academicYearId', academicYearId);
    return `/api/v1/admin/students/import/template${params.size ? `?${params.toString()}` : ''}`;
  }, [branchId, academicYearId]);

  const filteredRows = useMemo(() => {
    const rows = preview?.rows ?? [];
    const wanted = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!wanted) return true;
      return [row.name, row.nationalId, row.grade, row.section]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(wanted));
    });
  }, [preview, search, statusFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const hasActiveAcademicYear = academicYears.some((year) => !year.disabled);
  const yearNotice = !canViewAcademicYears
    ? locale === 'ar'
      ? UI.yearPermissionAr
      : UI.yearPermissionEn
    : academicYears.length === 0
      ? locale === 'ar'
        ? UI.noYearsAr
        : UI.noYearsEn
      : !hasActiveAcademicYear
        ? locale === 'ar'
          ? UI.noActiveYearAr
          : UI.noActiveYearEn
        : null;
  const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  async function previewFile(): Promise<void> {
    if (!file || !branchId || !academicYearId) {
      setError(locale === 'ar' ? UI.noPreviewAr : UI.noPreviewEn);
      return;
    }
    setBusy('preview');
    setError(null);
    setNotice(null);
    setPreview(null);
    try {
      const form = new FormData();
      form.set('file', file);
      form.set('branchId', branchId);
      form.set('academicYearId', academicYearId);
      const response = await fetch('/api/v1/admin/students/import/preview', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken ?? '' },
        body: form,
      });
      const body = (await response.json().catch(() => null)) as
        | (StudentImportPreview & { message?: string; details?: { missingRequired?: string[] } })
        | null;
      if (!response.ok || !body) {
        const missing = body?.details?.missingRequired?.join(', ');
        throw new Error(
          missing
            ? `${body?.message ?? ''} ${missing}`
            : (body?.message ?? (locale === 'ar' ? UI.failedRequestAr : UI.failedRequestEn)),
        );
      }
      setPreview(body);
      setPage(1);
    } catch (previewError) {
      setError(
        previewError instanceof Error
          ? previewError.message
          : locale === 'ar'
            ? UI.failedRequestAr
            : UI.failedRequestEn,
      );
    } finally {
      setBusy(null);
    }
  }

  async function confirmImport(forceImport = false): Promise<void> {
    if (!preview) return;
    if (forceImport && !window.confirm(locale === 'ar' ? UI.forceConfirmAr : UI.forceConfirmEn)) {
      return;
    }
    setBusy('confirm');
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/v1/admin/students/import/confirm', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken ?? '',
        },
        body: JSON.stringify({
          batchId: preview.batch.id,
          duplicateStrategy: 'SKIP',
          forceImport,
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        batch?: StudentImportBatchView;
        rows?: StudentImportRowView[];
        message?: string;
      } | null;
      if (!response.ok || !body?.batch || !body.rows) {
        throw new Error(
          body?.message ?? (locale === 'ar' ? UI.failedRequestAr : UI.failedRequestEn),
        );
      }
      setPreview({ batch: body.batch, rows: body.rows, headerWarnings: [] });
      setNotice(
        forceImport
          ? locale === 'ar'
            ? UI.forceResultAr
            : UI.forceResultEn
          : locale === 'ar'
            ? UI.resultAr
            : UI.resultEn,
      );
      router.refresh();
    } catch (confirmError) {
      setError(
        confirmError instanceof Error
          ? confirmError.message
          : locale === 'ar'
            ? UI.failedRequestAr
            : UI.failedRequestEn,
      );
    } finally {
      setBusy(null);
    }
  }

  const summary = preview?.batch;
  const hasValidRows = (summary?.validRows ?? 0) > 0;
  const hasInvalidRows = (summary?.invalidRows ?? 0) > 0;
  const importActionSummary = summary
    ? hasValidRows
      ? locale === 'ar'
        ? `سيتم استيراد ${summary.validRows} صفًا صالحًا${hasInvalidRows ? ` وتجاهل ${summary.invalidRows} صفًا به أخطاء` : ''}.`
        : `${summary.validRows} valid row(s) will be imported${hasInvalidRows ? `; ${summary.invalidRows} invalid row(s) will be ignored` : ''}.`
      : locale === 'ar'
        ? UI.noValidRowsAr
        : UI.noValidRowsEn
    : '';
  const importButtonLabel =
    busy === 'confirm'
      ? locale === 'ar'
        ? UI.confirmingAr
        : UI.confirmingEn
      : hasInvalidRows
        ? locale === 'ar'
          ? UI.confirmIgnoreAr
          : UI.confirmIgnoreEn
        : locale === 'ar'
          ? UI.confirmAr
          : UI.confirmEn;
  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-ink">
              {locale === 'ar' ? UI.titleAr : UI.titleEn}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-ink/65">
              {locale === 'ar' ? UI.subtitleAr : UI.subtitleEn}
            </p>
          </div>
          <a
            href={templateHref}
            className="rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm font-semibold text-brand"
          >
            {locale === 'ar' ? UI.templateAr : UI.templateEn}
          </a>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-sm text-ink">
            <span className="block font-medium">{locale === 'ar' ? UI.branchAr : UI.branchEn}</span>
            <select
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              value={branchId}
              onChange={(event) => {
                setBranchId(event.target.value);
                setPreview(null);
              }}
            >
              <option value="">{locale === 'ar' ? UI.selectBranchAr : UI.selectBranchEn}</option>
              {branches.map((branch) => (
                <option key={branch.value} value={branch.value}>
                  {branch.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm text-ink">
            <span className="block font-medium">{locale === 'ar' ? UI.yearAr : UI.yearEn}</span>
            <select
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
              value={academicYearId}
              onChange={(event) => {
                setAcademicYearId(event.target.value);
                setPreview(null);
              }}
            >
              <option value="">{locale === 'ar' ? UI.selectYearAr : UI.selectYearEn}</option>
              {academicYears.map((year) => (
                <option key={year.value} value={year.value} disabled={year.disabled}>
                  {year.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm text-ink">
            <span className="block font-medium">{locale === 'ar' ? UI.fileAr : UI.fileEn}</span>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="w-full rounded-lg border border-ink/15 bg-white px-3 py-1.5 text-sm"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
            <span className="block text-xs text-ink/55">
              {locale === 'ar' ? UI.fileTypeAr : UI.fileTypeEn}
            </span>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={previewFile}
              disabled={busy !== null || !file || !branchId || !academicYearId}
              className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'preview'
                ? locale === 'ar'
                  ? UI.previewingAr
                  : UI.previewingEn
                : locale === 'ar'
                  ? UI.previewAr
                  : UI.previewEn}
            </button>
          </div>
        </div>
        {yearNotice ? (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {yearNotice}
            {canViewAcademicYears ? (
              <Link
                href={`/${locale}/admin/academic-years`}
                className="ms-2 font-semibold underline"
              >
                {locale === 'ar' ? UI.manageYearsAr : UI.manageYearsEn}
              </Link>
            ) : null}
          </p>
        ) : null}
      </section>

      {error ? (
        <p className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          className="rounded-lg bg-emerald-50 p-4 text-sm font-medium text-emerald-800"
          role="status"
        >
          {notice}
        </p>
      ) : null}

      {!preview ? (
        <p className="rounded-2xl border border-dashed border-ink/20 bg-card p-8 text-center text-sm text-ink/55">
          {locale === 'ar' ? UI.noPreviewAr : UI.noPreviewEn}
        </p>
      ) : (
        <section className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [UI.totalAr, UI.totalEn, summary?.totalRows ?? 0],
              [UI.validAr, UI.validEn, summary?.validRows ?? 0],
              [UI.invalidAr, UI.invalidEn, summary?.invalidRows ?? 0],
              [UI.duplicateAr, UI.duplicateEn, summary?.duplicateRows ?? 0],
              [UI.importedAr, UI.importedEn, summary?.importedRows ?? 0],
              [UI.forcedAr, UI.forcedEn, summary?.forcedRows ?? 0],
              [UI.failedAr, UI.failedEn, summary?.failedRows ?? 0],
            ].map(([ar, en, value]) => (
              <div key={String(en)} className="rounded-xl border border-ink/10 bg-card p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-ink/45">
                  {locale === 'ar' ? ar : en}
                </div>
                <div className="mt-1 text-2xl font-semibold text-ink">{value}</div>
              </div>
            ))}
          </div>

          {preview.headerWarnings.length > 0 ? (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              {locale === 'ar' ? UI.headerWarningsAr : UI.headerWarningsEn}:{' '}
              {preview.headerWarnings.join(', ')}
            </p>
          ) : null}

          {summary?.status === 'PREVIEWED' ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                hasInvalidRows ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <div>
                <p
                  className={`font-semibold ${
                    hasInvalidRows ? 'text-amber-950' : 'text-emerald-950'
                  }`}
                >
                  {hasInvalidRows
                    ? locale === 'ar'
                      ? UI.invalidTitleAr
                      : UI.invalidTitleEn
                    : locale === 'ar'
                      ? UI.readyTitleAr
                      : UI.readyTitleEn}
                </p>
                <p
                  className={`mt-1 text-sm ${
                    hasInvalidRows ? 'text-amber-900' : 'text-emerald-900'
                  }`}
                >
                  {importActionSummary}
                </p>
                {hasInvalidRows && canForceImport ? (
                  <p className="mt-1 text-xs text-amber-800">
                    {locale === 'ar' ? UI.forceHintAr : UI.forceHintEn}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => confirmImport(false)}
                  disabled={busy !== null || !hasValidRows}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {importButtonLabel}
                </button>
                {hasInvalidRows && canForceImport ? (
                  <button
                    type="button"
                    onClick={() => confirmImport(true)}
                    disabled={busy !== null}
                    className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy === 'confirm'
                      ? locale === 'ar'
                        ? UI.confirmingAr
                        : UI.confirmingEn
                      : locale === 'ar'
                        ? UI.forceAr
                        : UI.forceEn}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder={locale === 'ar' ? UI.searchAr : UI.searchEn}
              className="min-w-64 flex-1 rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{locale === 'ar' ? UI.allStatusesAr : UI.allStatusesEn}</option>
              {[
                'VALID',
                'INVALID',
                'DUPLICATE',
                'IMPORTED',
                'IMPORTED_WITH_ERRORS',
                'SKIPPED',
                'FAILED',
              ].map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status, locale)}
                </option>
              ))}
            </select>
            {summary ? (
              <a
                href={`/api/v1/admin/students/import/batches/${summary.id}/results`}
                className="rounded-lg border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/75"
              >
                {locale === 'ar' ? UI.downloadResultsAr : UI.downloadResultsEn}
              </a>
            ) : null}
          </div>
          <p className="text-xs text-ink/55">
            {locale === 'ar' ? UI.duplicateSkippedAr : UI.duplicateSkippedEn}
          </p>

          <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
            <table className="min-w-full text-sm">
              <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                <tr>
                  <th className="px-3 py-2 text-start">{locale === 'ar' ? UI.rowAr : UI.rowEn}</th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.statusAr : UI.statusEn}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.nameAr : UI.nameEn}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.nationalIdAr : UI.nationalIdEn}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.gradeAr : UI.gradeEn}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.sectionAr : UI.sectionEn}
                  </th>
                  <th className="px-3 py-2 text-start">
                    {locale === 'ar' ? UI.errorsAr : UI.errorsEn}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} className="border-t border-ink/5 align-top">
                    <td className="px-3 py-2 font-mono text-xs">{row.rowNumber}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(row.status)}`}
                      >
                        {statusLabel(row.status, locale)}
                      </span>
                    </td>
                    <td className="px-3 py-2">{row.name ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-xs" dir="ltr">
                      {row.nationalId ?? '—'}
                    </td>
                    <td className="px-3 py-2">{row.grade ?? '—'}</td>
                    <td className="px-3 py-2">{row.section ?? '—'}</td>
                    <td className="px-3 py-2 text-xs text-red-700">
                      {row.errors.length > 0
                        ? row.errors.map((error) => errorMessage(error, locale)).join(' | ')
                        : row.duplicateReason
                          ? `${locale === 'ar' ? UI.duplicateAr : UI.duplicateEn}: ${row.duplicateReason}`
                          : '—'}
                    </td>
                  </tr>
                ))}
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-ink/55">
                      {locale === 'ar' ? UI.noPreviewAr : UI.noPreviewEn}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink/65">
            <span>
              {locale === 'ar' ? UI.pageAr : UI.pageEn} {page} {locale === 'ar' ? UI.ofAr : UI.ofEn}{' '}
              {totalPages} · {filteredRows.length} {locale === 'ar' ? UI.rowsAr : UI.rowsEn}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded border border-ink/15 px-3 py-1.5 disabled:opacity-40"
              >
                {locale === 'ar' ? UI.previousAr : UI.previousEn}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                className="rounded border border-ink/15 px-3 py-1.5 disabled:opacity-40"
              >
                {locale === 'ar' ? UI.nextAr : UI.nextEn}
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="text-lg font-semibold text-ink">
          {locale === 'ar' ? UI.historyAr : UI.historyEn}
        </h3>
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
          <table className="min-w-full text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="px-3 py-2 text-start">{locale === 'ar' ? UI.fileAr : UI.fileEn}</th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.statusAr : UI.statusEn}
                </th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.totalAr : UI.totalEn}
                </th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.importedAr : UI.importedEn}
                </th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.forcedAr : UI.forcedEn}
                </th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.failedAr : UI.failedEn}
                </th>
                <th className="px-3 py-2 text-start">
                  {locale === 'ar' ? UI.downloadResultsAr : UI.downloadResultsEn}
                </th>
              </tr>
            </thead>
            <tbody>
              {history.map((batch) => (
                <tr key={batch.id} className="border-t border-ink/5">
                  <td className="px-3 py-2">
                    <div className="font-medium text-ink">{batch.fileName}</div>
                    <div className="text-xs text-ink/50">
                      {batch.branchNameAr || batch.branchNameEn} · {batch.academicYearName}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(batch.status)}`}
                    >
                      {statusLabel(batch.status, locale)}
                    </span>
                  </td>
                  <td className="px-3 py-2">{batch.totalRows}</td>
                  <td className="px-3 py-2">{batch.importedRows}</td>
                  <td className="px-3 py-2">{batch.forcedRows}</td>
                  <td className="px-3 py-2">{batch.failedRows}</td>
                  <td className="px-3 py-2">
                    <a
                      className="rounded border border-ink/15 px-2 py-1 text-xs font-semibold"
                      href={`/api/v1/admin/students/import/batches/${batch.id}/results`}
                    >
                      {locale === 'ar' ? UI.downloadResultsAr : UI.downloadResultsEn}
                    </a>
                  </td>
                </tr>
              ))}
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-ink/55">
                    {locale === 'ar' ? UI.noHistoryAr : UI.noHistoryEn}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function errorMessage(error: { messageAr: string; messageEn: string }, locale: string): string {
  return locale === 'ar' ? error.messageAr : error.messageEn;
}
