'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '@sms/i18n';

type Tab =
  'overview' | 'register' | 'new' | 'categories' | 'settings' | 'retention' | 'audit' | 'detail';

interface Category {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  defaultConfidentiality: string;
  isSensitive: boolean;
  requiresApproval: boolean;
  customFields: string[];
  accessRoleCodes: string[];
  isActive: boolean;
}

interface BranchOption {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
}

interface Version {
  id: string;
  versionNumber: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  revisionDescription: string | null;
  isCurrent: boolean;
  status: string;
  createdAt: string;
}

interface DocumentItem {
  id: string;
  reference: string;
  titleEn: string;
  titleAr: string;
  description: string | null;
  category: { id: string; code: string; nameEn: string; nameAr: string; isSensitive: boolean };
  branchId: string | null;
  status: string;
  confidentiality: string;
  registrationDate: string;
  expiryDate: string | null;
  issuingAuthority: string | null;
  referenceNumber: string | null;
  notes: string | null;
  currentVersionNumber: number;
  isArchived: boolean;
  legalHold: boolean;
  disposedAt: string | null;
  tags: string[];
  versions: Version[];
  associations: Array<{
    id: string;
    entityType: string;
    entityId: string;
    label: string | null;
    typeLabelEn: string;
    typeLabelAr: string;
  }>;
}

interface Dashboard {
  total: number;
  pendingApprovals: number;
  byStatus: Array<{ status: string; count: number }>;
  expiring: Array<{
    id: string;
    reference: string;
    titleEn: string;
    titleAr: string;
    expiryDate: string | null;
  }>;
  recentlyAdded: Array<{
    id: string;
    reference: string;
    titleEn: string;
    titleAr: string;
    status: string;
    createdAt: string;
  }>;
}

interface Settings {
  id: string;
  branchId: string | null;
  referencePrefix: string;
  maxUploadBytes: number;
  allowedMimeTypes: string[];
  requireApproval: boolean;
  separationOfDuties: boolean;
  retentionReviewDays: number | null;
}

interface Policy {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  retentionMonths: number | null;
  reviewMonths: number | null;
  disposalRequiresApproval: boolean;
  isActive: boolean;
}

interface AuditData {
  audit: Array<{
    id: string;
    action: string;
    entityId: string | null;
    actorId: string | null;
    branchId: string | null;
    createdAt: string;
  }>;
  access: Array<{
    id: string;
    documentId: string;
    action: string;
    userId: string;
    ipAddress: string | null;
    createdAt: string;
  }>;
}

const API = '/api/v1/admin/documents';

const TEXT = {
  en: {
    tabs: {
      overview: 'Overview',
      register: 'Register',
      new: 'Register document',
      categories: 'Categories',
      settings: 'Settings',
      retention: 'Retention',
      audit: 'Audit and access',
    },
    loading: 'Loading…',
    error: 'The request could not be completed.',
    save: 'Save',
    saving: 'Saving…',
    create: 'Create',
    creating: 'Creating…',
    cancel: 'Cancel',
    view: 'View',
    download: 'Download',
    preview: 'Preview',
    submit: 'Submit for review',
    approve: 'Approve',
    reject: 'Reject',
    activate: 'Activate',
    archive: 'Archive',
    restore: 'Restore',
    search: 'Search',
    filter: 'Filter',
    all: 'All',
    noItems: 'No records were found.',
    total: 'Total documents',
    pending: 'Pending approvals',
    expiring: 'Expiring in 30 days',
    recent: 'Recently added',
    reference: 'Reference',
    title: 'Title',
    category: 'Category',
    status: 'Status',
    confidentiality: 'Confidentiality',
    branch: 'Branch',
    actions: 'Actions',
    englishTitle: 'English title',
    arabicTitle: 'Arabic title',
    description: 'Description',
    file: 'File',
    tags: 'Tags (comma separated)',
    issuingAuthority: 'Issuing authority',
    referenceNumber: 'External reference',
    documentDate: 'Document date',
    effectiveDate: 'Effective date',
    expiryDate: 'Expiry date',
    notes: 'Notes',
    branchOptional: 'Branch (optional)',
    categoryRequired: 'Category',
    confidentialityLevel: 'Confidentiality',
    registerButton: 'Register document',
    detail: 'Document details',
    versions: 'Versions',
    version: 'Version',
    uploaded: 'Uploaded',
    restoreVersion: 'Restore as new version',
    newVersion: 'Upload new version',
    revisionDescription: 'Revision description',
    associations: 'Linked records',
    addAssociation: 'Link a record',
    entityType: 'Record type',
    entityId: 'Record identifier',
    label: 'Display label',
    remove: 'Remove',
    retention: 'Retention',
    assignRetention: 'Assign retention',
    policy: 'Retention policy',
    retentionStart: 'Retention start date',
    reviewDate: 'Review date',
    legalHold: 'Legal hold',
    approveDisposal: 'Approve disposal',
    executeDisposal: 'Record disposal',
    reason: 'Reason',
    categoryCode: 'Code',
    nameEn: 'English name',
    nameAr: 'Arabic name',
    sensitive: 'Sensitive',
    requiresApproval: 'Requires approval',
    customFields: 'Custom fields (comma separated)',
    accessRoles: 'Access role codes (comma separated)',
    prefix: 'Reference prefix',
    maxBytes: 'Maximum upload bytes',
    allowedMimeTypes: 'Allowed MIME types (comma separated)',
    separation: 'Separation of duties',
    reviewDays: 'Retention review days',
    policyCode: 'Policy code',
    retentionMonths: 'Retention months',
    reviewMonths: 'Review months',
    disposalApproval: 'Disposal requires approval',
    auditAction: 'Action',
    actor: 'Actor',
    target: 'Target',
    date: 'Date',
    accessAction: 'Access action',
    user: 'User',
    ip: 'IP address',
    success: 'Saved.',
  },
  ar: {
    tabs: {
      overview: 'نظرة عامة',
      register: 'السجل',
      new: 'تسجيل مستند',
      categories: 'التصنيفات',
      settings: 'الإعدادات',
      retention: 'الاحتفاظ',
      audit: 'التدقيق والوصول',
    },
    loading: 'جارٍ التحميل…',
    error: 'تعذر إكمال الطلب.',
    save: 'حفظ',
    saving: 'جارٍ الحفظ…',
    create: 'إنشاء',
    creating: 'جارٍ الإنشاء…',
    cancel: 'إلغاء',
    view: 'عرض',
    download: 'تنزيل',
    preview: 'معاينة',
    submit: 'إرسال للمراجعة',
    approve: 'اعتماد',
    reject: 'رفض',
    activate: 'تفعيل',
    archive: 'أرشفة',
    restore: 'استعادة',
    search: 'بحث',
    filter: 'تصفية',
    all: 'الكل',
    noItems: 'لا توجد سجلات.',
    total: 'إجمالي المستندات',
    pending: 'اعتمادات معلقة',
    expiring: 'تنتهي خلال 30 يومًا',
    recent: 'أضيفت مؤخرًا',
    reference: 'الرقم المرجعي',
    title: 'العنوان',
    category: 'التصنيف',
    status: 'الحالة',
    confidentiality: 'السرية',
    branch: 'الفرع',
    actions: 'الإجراءات',
    englishTitle: 'العنوان الإنجليزي',
    arabicTitle: 'العنوان العربي',
    description: 'الوصف',
    file: 'الملف',
    tags: 'الوسوم (مفصولة بفواصل)',
    issuingAuthority: 'جهة الإصدار',
    referenceNumber: 'المرجع الخارجي',
    documentDate: 'تاريخ المستند',
    effectiveDate: 'تاريخ السريان',
    expiryDate: 'تاريخ الانتهاء',
    notes: 'ملاحظات',
    branchOptional: 'الفرع (اختياري)',
    categoryRequired: 'التصنيف',
    confidentialityLevel: 'مستوى السرية',
    registerButton: 'تسجيل المستند',
    detail: 'تفاصيل المستند',
    versions: 'الإصدارات',
    version: 'الإصدار',
    uploaded: 'تم الرفع',
    restoreVersion: 'استعادة كإصدار جديد',
    newVersion: 'رفع إصدار جديد',
    revisionDescription: 'وصف التعديل',
    associations: 'السجلات المرتبطة',
    addAssociation: 'ربط سجل',
    entityType: 'نوع السجل',
    entityId: 'معرف السجل',
    label: 'اسم العرض',
    remove: 'إزالة',
    retention: 'الاحتفاظ',
    assignRetention: 'تعيين الاحتفاظ',
    policy: 'سياسة الاحتفاظ',
    retentionStart: 'بداية الاحتفاظ',
    reviewDate: 'تاريخ المراجعة',
    legalHold: 'حجز قانوني',
    approveDisposal: 'اعتماد الإتلاف',
    executeDisposal: 'تسجيل الإتلاف',
    reason: 'السبب',
    categoryCode: 'الرمز',
    nameEn: 'الاسم الإنجليزي',
    nameAr: 'الاسم العربي',
    sensitive: 'حساس',
    requiresApproval: 'يتطلب اعتمادًا',
    customFields: 'حقول مخصصة (مفصولة بفواصل)',
    accessRoles: 'رموز الأدوار المسموحة (مفصولة بفواصل)',
    prefix: 'بادئة المرجع',
    maxBytes: 'الحد الأقصى لحجم الملف',
    allowedMimeTypes: 'أنواع MIME المسموحة (مفصولة بفواصل)',
    separation: 'فصل المهام',
    reviewDays: 'أيام مراجعة الاحتفاظ',
    policyCode: 'رمز السياسة',
    retentionMonths: 'أشهر الاحتفاظ',
    reviewMonths: 'أشهر المراجعة',
    disposalApproval: 'الإتلاف يتطلب اعتمادًا',
    auditAction: 'الإجراء',
    actor: 'المنفذ',
    target: 'الهدف',
    date: 'التاريخ',
    accessAction: 'إجراء الوصول',
    user: 'المستخدم',
    ip: 'عنوان IP',
    success: 'تم الحفظ.',
  },
} as const;

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...(options.headers ?? {}),
    },
  });
  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json')
    ? ((await response.json()) as { message?: string } & T)
    : ((await response.text()) as unknown as T);
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'message' in payload
        ? String(payload.message)
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

function dateValue(value: string | null): string {
  return value ? value.slice(0, 10) : '';
}

export function DocumentsShell({
  locale,
  csrfToken,
  initialTab,
  documentId,
}: {
  locale: Locale;
  csrfToken: string;
  initialTab: Tab;
  documentId?: string;
}) {
  const text = TEXT[locale];
  const [tab] = useState<Tab>(initialTab);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [document, setDocument] = useState<DocumentItem | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [audit, setAudit] = useState<AuditData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [archivedFilter, setArchivedFilter] = useState(false);

  const load = useCallback(
    async (target: Tab, id?: string) => {
      setLoading(true);
      setError(null);
      try {
        if (target === 'overview') {
          const data = await request<Dashboard>('/dashboard');
          setDashboard(data);
          const recent = await request<{ items: DocumentItem[] }>('/documents?pageSize=8');
          setDocuments(recent.items);
        } else if (target === 'register') {
          const params = new URLSearchParams({ pageSize: '50' });
          if (search.trim()) params.set('search', search.trim());
          if (statusFilter) params.set('status', statusFilter);
          if (categoryFilter) params.set('categoryId', categoryFilter);
          if (archivedFilter) params.set('archived', 'true');
          const data = await request<{ items: DocumentItem[] }>(`/documents?${params.toString()}`);
          setDocuments(data.items);
        } else if (target === 'detail') {
          if (!id) throw new Error('Document identifier is missing');
          const data = await request<{ item: DocumentItem }>(`/documents/${id}`);
          setDocument(data.item);
        } else if (target === 'categories') {
          const data = await request<{ items: Category[] }>('/categories?includeInactive=true');
          setCategories(data.items);
        } else if (target === 'settings') {
          setSettings(await request<Settings>('/settings'));
        } else if (target === 'retention') {
          const data = await request<{ items: Policy[] }>('/retention-policies');
          setPolicies(data.items);
        } else if (target === 'audit') {
          setAudit(await request<AuditData>('/audit'));
        }
        if (target === 'new' || target === 'register' || target === 'overview') {
          const [categoryData, branchData] = await Promise.all([
            request<{ items: Category[] }>('/categories'),
            request<{ items: BranchOption[] }>('/branches'),
          ]);
          setCategories(categoryData.items);
          setBranches(branchData.items);
        }
      } catch (caught) {
        setError(errorMessage(caught, text.error));
      } finally {
        setLoading(false);
      }
    },
    [archivedFilter, categoryFilter, search, statusFilter, text.error],
  );

  useEffect(() => {
    void load(tab, documentId);
  }, [tab, documentId, load]);

  function tabLink(target: Tab, label: string) {
    const href =
      target === 'overview'
        ? `/${locale}/admin/documents`
        : target === 'detail' && documentId
          ? `/${locale}/admin/documents/${documentId}`
          : `/${locale}/admin/documents/${target}`;
    return (
      <Link
        key={target}
        href={href}
        className={`rounded-lg px-3 py-2 text-sm font-medium ${
          tab === target ? 'bg-ink text-white' : 'bg-white text-ink/70 hover:bg-ink/5'
        }`}
      >
        {label}
      </Link>
    );
  }

  async function mutate(path: string, options: RequestInit, success: string) {
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const response = await fetch(`${API}${path}`, {
        ...options,
        credentials: 'same-origin',
        headers: {
          ...(options.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
          'x-csrf-token': csrfToken,
          ...(options.headers ?? {}),
        },
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? `Request failed (${response.status})`);
      setMessage(success);
      await load(tab, documentId);
    } catch (caught) {
      setError(errorMessage(caught, text.error));
    } finally {
      setLoading(false);
    }
  }

  const title =
    tab === 'detail'
      ? text.detail
      : tab === 'categories'
        ? text.category
        : tab === 'settings'
          ? text.tabs.settings
          : tab === 'retention'
            ? text.tabs.retention
            : tab === 'audit'
              ? text.tabs.audit
              : tab === 'new'
                ? text.tabs.new
                : tab === 'register'
                  ? text.tabs.register
                  : text.tabs.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabLink('overview', text.tabs.overview)}
        {tabLink('register', text.tabs.register)}
        {tabLink('new', text.tabs.new)}
        {tabLink('categories', text.tabs.categories)}
        {tabLink('settings', text.tabs.settings)}
        {tabLink('retention', text.tabs.retention)}
        {tabLink('audit', text.tabs.audit)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm text-ink/60">
            {tab === 'detail' && document ? document.reference : text.tabs.overview}
          </p>
        </div>
        {loading ? <span className="text-sm text-ink/50">{text.loading}</span> : null}
      </div>
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      ) : null}

      {tab === 'overview' && dashboard ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label={text.total} value={dashboard.total} />
            <Stat label={text.pending} value={dashboard.pendingApprovals} />
            <Stat label={text.expiring} value={dashboard.expiring.length} />
          </div>
          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="font-semibold text-ink">{text.recent}</h3>
            <div className="mt-3 divide-y divide-ink/10">
              {dashboard.recentlyAdded.length === 0 ? (
                <p className="py-3 text-sm text-ink/50">{text.noItems}</p>
              ) : (
                dashboard.recentlyAdded.map((item) => (
                  <Link
                    key={item.id}
                    href={`/${locale}/admin/documents/${item.id}`}
                    className="flex items-center justify-between gap-3 py-3 text-sm hover:text-accent"
                  >
                    <span className="font-medium">{item.reference}</span>
                    <span className="truncate text-ink/60">
                      {locale === 'ar' ? item.titleAr : item.titleEn}
                    </span>
                    <span className="rounded-full bg-ink/5 px-2 py-1 text-xs">{item.status}</span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'register' ? (
        <div className="space-y-4">
          <form
            className="grid gap-3 rounded-2xl border border-ink/10 bg-white p-4 sm:grid-cols-4"
            onSubmit={(event) => {
              event.preventDefault();
              void load('register');
            }}
          >
            <input
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
              placeholder={text.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <select
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">{text.all}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {locale === 'ar' ? category.nameAr : category.nameEn}
                </option>
              ))}
            </select>
            <select
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">{text.all}</option>
              {[
                'DRAFT',
                'PENDING_REVIEW',
                'APPROVED',
                'ACTIVE',
                'ARCHIVED',
                'EXPIRED',
                'CANCELLED',
              ].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm text-ink/70">
                <input
                  type="checkbox"
                  checked={archivedFilter}
                  onChange={(event) => setArchivedFilter(event.target.checked)}
                />
                {text.archive}
              </label>
              <button className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white">
                {text.filter}
              </button>
            </div>
          </form>
          <DocumentTable locale={locale} text={text} items={documents} />
        </div>
      ) : null}

      {tab === 'new' ? (
        <form
          className="grid gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const file = form.get('file');
            if (!(file instanceof File) || file.size === 0) {
              setError(text.file);
              return;
            }
            const metadata = {
              titleEn: String(form.get('titleEn') ?? ''),
              titleAr: String(form.get('titleAr') ?? ''),
              description: String(form.get('description') ?? ''),
              categoryId: String(form.get('categoryId') ?? ''),
              branchId: String(form.get('branchId') ?? '') || null,
              confidentiality: String(form.get('confidentiality') ?? 'INTERNAL'),
              issuingAuthority: String(form.get('issuingAuthority') ?? ''),
              referenceNumber: String(form.get('referenceNumber') ?? ''),
              documentDate: String(form.get('documentDate') ?? '') || null,
              effectiveDate: String(form.get('effectiveDate') ?? '') || null,
              expiryDate: String(form.get('expiryDate') ?? '') || null,
              notes: String(form.get('notes') ?? ''),
              tags: String(form.get('tags') ?? '')
                .split(',')
                .map((tag) => tag.trim())
                .filter(Boolean),
            };
            const payload = new FormData();
            payload.set('metadata', JSON.stringify(metadata));
            payload.set('file', file);
            void mutate('/documents', { method: 'POST', body: payload }, text.success);
          }}
        >
          <Field label={text.englishTitle}>
            <input name="titleEn" required maxLength={200} className="input" />
          </Field>
          <Field label={text.arabicTitle}>
            <input name="titleAr" required maxLength={200} className="input" dir="rtl" />
          </Field>
          <Field label={text.categoryRequired}>
            <select name="categoryId" required className="input">
              <option value="">—</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {locale === 'ar' ? category.nameAr : category.nameEn}
                </option>
              ))}
            </select>
          </Field>
          <Field label={text.branchOptional}>
            <select name="branchId" className="input">
              <option value="">{text.all}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn} ({branch.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label={text.confidentialityLevel}>
            <select name="confidentiality" className="input" defaultValue="INTERNAL">
              <option value="INTERNAL">INTERNAL</option>
              <option value="PUBLIC">PUBLIC</option>
              <option value="CONFIDENTIAL">CONFIDENTIAL</option>
              <option value="HIGHLY_CONFIDENTIAL">HIGHLY_CONFIDENTIAL</option>
            </select>
          </Field>
          <Field label={text.issuingAuthority}>
            <input name="issuingAuthority" className="input" />
          </Field>
          <Field label={text.referenceNumber}>
            <input name="referenceNumber" className="input" />
          </Field>
          <Field label={text.documentDate}>
            <input type="date" name="documentDate" className="input" />
          </Field>
          <Field label={text.effectiveDate}>
            <input type="date" name="effectiveDate" className="input" />
          </Field>
          <Field label={text.expiryDate}>
            <input type="date" name="expiryDate" className="input" />
          </Field>
          <Field label={text.tags}>
            <input name="tags" className="input" />
          </Field>
          <Field label={text.description}>
            <textarea name="description" className="input min-h-20" />
          </Field>
          <Field label={text.notes}>
            <textarea name="notes" className="input min-h-20" />
          </Field>
          <Field label={text.file}>
            <input
              name="file"
              type="file"
              required
              accept=".pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png,.tif,.tiff,.txt"
              className="input"
            />
          </Field>
          <div className="sm:col-span-2">
            <button
              disabled={loading}
              className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loading ? text.creating : text.registerButton}
            </button>
          </div>
        </form>
      ) : null}

      {tab === 'categories' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <section className="rounded-2xl border border-ink/10 bg-white p-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-ink/50">
                  <tr>
                    <th className="px-2 py-2 text-start">{text.categoryCode}</th>
                    <th className="px-2 py-2 text-start">{text.nameEn}</th>
                    <th className="px-2 py-2 text-start">{text.nameAr}</th>
                    <th className="px-2 py-2 text-start">{text.sensitive}</th>
                    <th className="px-2 py-2 text-start">{text.requiresApproval}</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category) => (
                    <tr key={category.id} className="border-t border-ink/10">
                      <td className="px-2 py-2 font-mono text-xs">{category.code}</td>
                      <td className="px-2 py-2">{category.nameEn}</td>
                      <td className="px-2 py-2" dir="rtl">
                        {category.nameAr}
                      </td>
                      <td className="px-2 py-2">{category.isSensitive ? '✓' : '—'}</td>
                      <td className="px-2 py-2">{category.requiresApproval ? '✓' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <form
            className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body = {
                code: String(form.get('code') ?? ''),
                nameEn: String(form.get('nameEn') ?? ''),
                nameAr: String(form.get('nameAr') ?? ''),
                defaultConfidentiality: String(form.get('defaultConfidentiality') ?? 'INTERNAL'),
                isSensitive: form.get('isSensitive') === 'on',
                requiresApproval: form.get('requiresApproval') === 'on',
                customFields: String(form.get('customFields') ?? '')
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
                accessRoleCodes: String(form.get('accessRoleCodes') ?? '')
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
              };
              void mutate(
                '/categories',
                { method: 'POST', body: JSON.stringify(body) },
                text.success,
              );
            }}
          >
            <h3 className="font-semibold text-ink">{text.tabs.categories}</h3>
            <Field label={text.categoryCode}>
              <input name="code" required className="input" />
            </Field>
            <Field label={text.nameEn}>
              <input name="nameEn" required className="input" />
            </Field>
            <Field label={text.nameAr}>
              <input name="nameAr" required className="input" dir="rtl" />
            </Field>
            <Field label={text.confidentialityLevel}>
              <select name="defaultConfidentiality" className="input">
                <option value="INTERNAL">INTERNAL</option>
                <option value="PUBLIC">PUBLIC</option>
                <option value="CONFIDENTIAL">CONFIDENTIAL</option>
                <option value="HIGHLY_CONFIDENTIAL">HIGHLY_CONFIDENTIAL</option>
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="isSensitive" /> {text.sensitive}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="requiresApproval" /> {text.requiresApproval}
            </label>
            <Field label={text.customFields}>
              <input name="customFields" className="input" />
            </Field>
            <Field label={text.accessRoles}>
              <input name="accessRoleCodes" className="input" />
            </Field>
            <button
              disabled={loading}
              className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loading ? text.creating : text.create}
            </button>
          </form>
        </div>
      ) : null}

      {tab === 'settings' && settings ? (
        <form
          className="grid max-w-3xl gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const body = {
              referencePrefix: String(form.get('referencePrefix') ?? 'DOC'),
              maxUploadBytes: Number(form.get('maxUploadBytes') ?? 0),
              allowedMimeTypes: String(form.get('allowedMimeTypes') ?? '')
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
              requireApproval: form.get('requireApproval') === 'on',
              separationOfDuties: form.get('separationOfDuties') === 'on',
              retentionReviewDays: Number(form.get('retentionReviewDays') ?? 0) || null,
            };
            void mutate('/settings', { method: 'POST', body: JSON.stringify(body) }, text.success);
          }}
        >
          <Field label={text.prefix}>
            <input
              name="referencePrefix"
              defaultValue={settings.referencePrefix}
              className="input"
            />
          </Field>
          <Field label={text.maxBytes}>
            <input
              name="maxUploadBytes"
              type="number"
              min={1}
              defaultValue={settings.maxUploadBytes}
              className="input"
            />
          </Field>
          <Field label={text.allowedMimeTypes}>
            <textarea
              name="allowedMimeTypes"
              defaultValue={settings.allowedMimeTypes.join(', ')}
              className="input min-h-24"
            />
          </Field>
          <Field label={text.reviewDays}>
            <input
              name="retentionReviewDays"
              type="number"
              min={0}
              defaultValue={settings.retentionReviewDays ?? 0}
              className="input"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="requireApproval"
              defaultChecked={settings.requireApproval}
            />
            {text.requiresApproval}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="separationOfDuties"
              defaultChecked={settings.separationOfDuties}
            />
            {text.separation}
          </label>
          <div className="sm:col-span-2">
            <button
              disabled={loading}
              className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loading ? text.saving : text.save}
            </button>
          </div>
        </form>
      ) : null}

      {tab === 'retention' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <section className="rounded-2xl border border-ink/10 bg-white p-4">
            <table className="w-full text-sm">
              <thead className="text-ink/50">
                <tr>
                  <th className="px-2 py-2 text-start">{text.policyCode}</th>
                  <th className="px-2 py-2 text-start">{text.nameEn}</th>
                  <th className="px-2 py-2 text-start">{text.retentionMonths}</th>
                  <th className="px-2 py-2 text-start">{text.reviewMonths}</th>
                </tr>
              </thead>
              <tbody>
                {policies.map((policy) => (
                  <tr key={policy.id} className="border-t border-ink/10">
                    <td className="px-2 py-2 font-mono text-xs">{policy.code}</td>
                    <td className="px-2 py-2">{locale === 'ar' ? policy.nameAr : policy.nameEn}</td>
                    <td className="px-2 py-2">{policy.retentionMonths ?? '—'}</td>
                    <td className="px-2 py-2">{policy.reviewMonths ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <form
            className="space-y-3 rounded-2xl border border-ink/10 bg-white p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body = {
                code: String(form.get('code') ?? ''),
                nameEn: String(form.get('nameEn') ?? ''),
                nameAr: String(form.get('nameAr') ?? ''),
                retentionMonths: Number(form.get('retentionMonths') ?? 0) || null,
                reviewMonths: Number(form.get('reviewMonths') ?? 0) || null,
                disposalRequiresApproval: true,
              };
              void mutate(
                '/retention-policies',
                { method: 'POST', body: JSON.stringify(body) },
                text.success,
              );
            }}
          >
            <Field label={text.policyCode}>
              <input name="code" required className="input" />
            </Field>
            <Field label={text.nameEn}>
              <input name="nameEn" required className="input" />
            </Field>
            <Field label={text.nameAr}>
              <input name="nameAr" required className="input" dir="rtl" />
            </Field>
            <Field label={text.retentionMonths}>
              <input name="retentionMonths" type="number" min={0} className="input" />
            </Field>
            <Field label={text.reviewMonths}>
              <input name="reviewMonths" type="number" min={0} className="input" />
            </Field>
            <button
              disabled={loading}
              className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {loading ? text.creating : text.create}
            </button>
          </form>
        </div>
      ) : null}

      {tab === 'audit' && audit ? (
        <div className="space-y-6">
          <section className="rounded-2xl border border-ink/10 bg-white p-4">
            <h3 className="font-semibold text-ink">{text.tabs.audit}</h3>
            <table className="mt-3 w-full text-sm">
              <thead className="text-ink/50">
                <tr>
                  <th className="px-2 py-2 text-start">{text.auditAction}</th>
                  <th className="px-2 py-2 text-start">{text.actor}</th>
                  <th className="px-2 py-2 text-start">{text.target}</th>
                  <th className="px-2 py-2 text-start">{text.date}</th>
                </tr>
              </thead>
              <tbody>
                {audit.audit.map((row) => (
                  <tr key={row.id} className="border-t border-ink/10">
                    <td className="px-2 py-2 font-mono text-xs">{row.action}</td>
                    <td className="px-2 py-2">{row.actorId ?? '—'}</td>
                    <td className="px-2 py-2">{row.entityId ?? '—'}</td>
                    <td className="px-2 py-2">{new Date(row.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="rounded-2xl border border-ink/10 bg-white p-4">
            <h3 className="font-semibold text-ink">{text.accessAction}</h3>
            <table className="mt-3 w-full text-sm">
              <thead className="text-ink/50">
                <tr>
                  <th className="px-2 py-2 text-start">{text.accessAction}</th>
                  <th className="px-2 py-2 text-start">{text.user}</th>
                  <th className="px-2 py-2 text-start">{text.target}</th>
                  <th className="px-2 py-2 text-start">{text.ip}</th>
                  <th className="px-2 py-2 text-start">{text.date}</th>
                </tr>
              </thead>
              <tbody>
                {audit.access.map((row) => (
                  <tr key={row.id} className="border-t border-ink/10">
                    <td className="px-2 py-2">{row.action}</td>
                    <td className="px-2 py-2">{row.userId}</td>
                    <td className="px-2 py-2">{row.documentId}</td>
                    <td className="px-2 py-2">{row.ipAddress ?? '—'}</td>
                    <td className="px-2 py-2">{new Date(row.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      ) : null}

      {tab === 'detail' && document ? (
        <div className="space-y-6">
          <section className="grid gap-4 rounded-2xl border border-ink/10 bg-white p-5 sm:grid-cols-2">
            <Detail label={text.reference} value={document.reference} />
            <Detail label={text.status} value={document.status} />
            <Detail label={text.englishTitle} value={document.titleEn} />
            <Detail label={text.arabicTitle} value={document.titleAr} />
            <Detail
              label={text.category}
              value={locale === 'ar' ? document.category.nameAr : document.category.nameEn}
            />
            <Detail label={text.confidentiality} value={document.confidentiality} />
            <Detail label={text.issuingAuthority} value={document.issuingAuthority ?? '—'} />
            <Detail label={text.referenceNumber} value={document.referenceNumber ?? '—'} />
            <Detail label={text.documentDate} value={dateValue(document.registrationDate)} />
            <Detail label={text.expiryDate} value={dateValue(document.expiryDate)} />
            <Detail label={text.description} value={document.description ?? '—'} />
            <Detail label={text.notes} value={document.notes ?? '—'} />
          </section>
          <div className="flex flex-wrap gap-2">
            {document.status === 'DRAFT' || document.status === 'REJECTED' ? (
              <ActionButton
                label={text.submit}
                onClick={() =>
                  void mutate(`/documents/${document.id}/submit`, { method: 'POST' }, text.success)
                }
              />
            ) : null}
            {document.status === 'PENDING_REVIEW' ? (
              <>
                <ActionButton
                  label={text.approve}
                  onClick={() =>
                    void mutate(
                      `/documents/${document.id}/review`,
                      { method: 'POST', body: JSON.stringify({ decision: 'APPROVE' }) },
                      text.success,
                    )
                  }
                />
                <ActionButton
                  label={text.reject}
                  onClick={() => {
                    const reason = window.prompt(text.reason);
                    if (reason) {
                      void mutate(
                        `/documents/${document.id}/review`,
                        {
                          method: 'POST',
                          body: JSON.stringify({ decision: 'REJECT', comments: reason }),
                        },
                        text.success,
                      );
                    }
                  }}
                />
              </>
            ) : null}
            {document.status === 'APPROVED' ? (
              <ActionButton
                label={text.activate}
                onClick={() =>
                  void mutate(
                    `/documents/${document.id}/activate`,
                    { method: 'POST' },
                    text.success,
                  )
                }
              />
            ) : null}
            {!document.isArchived ? (
              <ActionButton
                label={text.archive}
                onClick={() => {
                  if (window.confirm(text.archive)) {
                    void mutate(
                      `/documents/${document.id}/archive`,
                      { method: 'POST' },
                      text.success,
                    );
                  }
                }}
              />
            ) : (
              <ActionButton
                label={text.restore}
                onClick={() =>
                  void mutate(`/documents/${document.id}/restore`, { method: 'POST' }, text.success)
                }
              />
            )}
            <a
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm font-semibold text-ink"
              href={`${API}/documents/${document.id}/file`}
            >
              {text.download}
            </a>
            <a
              className="rounded-lg border border-ink/15 px-3 py-2 text-sm font-semibold text-ink"
              href={`${API}/documents/${document.id}/file?mode=preview`}
              target="_blank"
              rel="noreferrer"
            >
              {text.preview}
            </a>
          </div>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="font-semibold text-ink">{text.versions}</h3>
            <table className="mt-3 w-full text-sm">
              <thead className="text-ink/50">
                <tr>
                  <th className="px-2 py-2 text-start">{text.version}</th>
                  <th className="px-2 py-2 text-start">{text.file}</th>
                  <th className="px-2 py-2 text-start">{text.uploaded}</th>
                  <th className="px-2 py-2 text-start">{text.actions}</th>
                </tr>
              </thead>
              <tbody>
                {document.versions.map((version) => (
                  <tr key={version.id} className="border-t border-ink/10">
                    <td className="px-2 py-2">
                      {version.versionNumber} {version.isCurrent ? '●' : ''}
                    </td>
                    <td className="px-2 py-2">{version.originalName}</td>
                    <td className="px-2 py-2">{new Date(version.createdAt).toLocaleString()}</td>
                    <td className="flex gap-2 px-2 py-2">
                      <a
                        className="text-accent"
                        href={`${API}/documents/${document.id}/file?versionId=${version.id}`}
                      >
                        {text.download}
                      </a>
                      {!version.isCurrent ? (
                        <button
                          className="text-accent"
                          onClick={() =>
                            void mutate(
                              `/documents/${document.id}/versions/${version.id}/restore`,
                              { method: 'POST' },
                              text.success,
                            )
                          }
                        >
                          {text.restoreVersion}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <form
              className="mt-4 flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const payload = new FormData();
                const file = form.get('file');
                if (file instanceof File) payload.set('file', file);
                payload.set('revisionDescription', String(form.get('revisionDescription') ?? ''));
                void mutate(
                  `/documents/${document.id}/versions`,
                  { method: 'POST', body: payload },
                  text.success,
                );
              }}
            >
              <Field label={text.newVersion}>
                <input type="file" name="file" required className="input" />
              </Field>
              <Field label={text.revisionDescription}>
                <input name="revisionDescription" className="input" />
              </Field>
              <button className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
                {text.uploaded}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="font-semibold text-ink">{text.associations}</h3>
            <div className="mt-3 divide-y divide-ink/10">
              {document.associations.length === 0 ? (
                <p className="py-3 text-sm text-ink/50">{text.noItems}</p>
              ) : (
                document.associations.map((association) => (
                  <div
                    key={association.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <span>
                      {locale === 'ar' ? association.typeLabelAr : association.typeLabelEn}:{' '}
                      <span className="font-mono text-xs">{association.entityId}</span>
                      {association.label ? ` — ${association.label}` : ''}
                    </span>
                    <button
                      className="text-red-600"
                      onClick={() =>
                        void mutate(
                          `/documents/${document.id}/associations/${association.id}`,
                          { method: 'DELETE' },
                          text.success,
                        )
                      }
                    >
                      {text.remove}
                    </button>
                  </div>
                ))
              )}
            </div>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const association = {
                  entityType: String(form.get('entityType') ?? ''),
                  entityId: String(form.get('entityId') ?? ''),
                  label: String(form.get('label') ?? ''),
                };
                void mutate(
                  `/documents/${document.id}/associations`,
                  { method: 'POST', body: JSON.stringify(association) },
                  text.success,
                );
              }}
            >
              <Field label={text.entityType}>
                <select name="entityType" className="input">
                  <option value="STUDENT">STUDENT</option>
                  <option value="GUARDIAN">GUARDIAN</option>
                  <option value="ADMISSION_APPLICATION">ADMISSION_APPLICATION</option>
                  <option value="STUDENT_ENROLLMENT">STUDENT_ENROLLMENT</option>
                  <option value="STUDENT_AFFAIRS_REQUEST">STUDENT_AFFAIRS_REQUEST</option>
                  <option value="EXAM">EXAM</option>
                  <option value="INVOICE">INVOICE</option>
                  <option value="PAYMENT">PAYMENT</option>
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="SUPPLIER">SUPPLIER</option>
                  <option value="PURCHASE_ORDER">PURCHASE_ORDER</option>
                  <option value="INVENTORY_ITEM">INVENTORY_ITEM</option>
                  <option value="FIXED_ASSET">FIXED_ASSET</option>
                  <option value="WORK_ORDER">WORK_ORDER</option>
                  <option value="VEHICLE">VEHICLE</option>
                  <option value="LIBRARY_TITLE">LIBRARY_TITLE</option>
                  <option value="ANNOUNCEMENT">ANNOUNCEMENT</option>
                </select>
              </Field>
              <Field label={text.entityId}>
                <input name="entityId" required className="input" />
              </Field>
              <Field label={text.label}>
                <input name="label" className="input" />
              </Field>
              <button className="mt-5 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
                {text.addAssociation}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-ink/10 bg-white p-5">
            <h3 className="font-semibold text-ink">{text.retention}</h3>
            <form
              className="mt-3 grid gap-3 sm:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void mutate(
                  `/documents/${document.id}/retention`,
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      policyId: String(form.get('policyId') ?? '') || null,
                      retentionStartDate: String(form.get('retentionStartDate') ?? '') || null,
                      reviewDate: String(form.get('reviewDate') ?? '') || null,
                      legalHold: form.get('legalHold') === 'on',
                    }),
                  },
                  text.success,
                );
              }}
            >
              <Field label={text.policy}>
                <select name="policyId" className="input">
                  <option value="">—</option>
                  {policies.map((policy) => (
                    <option key={policy.id} value={policy.id}>
                      {locale === 'ar' ? policy.nameAr : policy.nameEn}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={text.retentionStart}>
                <input type="date" name="retentionStartDate" className="input" />
              </Field>
              <Field label={text.reviewDate}>
                <input type="date" name="reviewDate" className="input" />
              </Field>
              <label className="mt-5 flex items-center gap-2 text-sm">
                <input type="checkbox" name="legalHold" defaultChecked={document.legalHold} />
                {text.legalHold}
              </label>
              <button className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
                {text.assignRetention}
              </button>
            </form>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700"
                onClick={() => {
                  const reason = window.prompt(text.reason);
                  if (reason) {
                    void mutate(
                      `/documents/${document.id}/disposal/approve`,
                      { method: 'POST', body: JSON.stringify({ reason }) },
                      text.success,
                    );
                  }
                }}
              >
                {text.approveDisposal}
              </button>
              <button
                className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-700"
                onClick={() => {
                  const reason = window.prompt(text.reason);
                  if (reason && window.confirm(text.executeDisposal)) {
                    void mutate(
                      `/documents/${document.id}/disposal/execute`,
                      { method: 'POST', body: JSON.stringify({ reason }) },
                      text.success,
                    );
                  }
                }}
              >
                {text.executeDisposal}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-5">
      <p className="text-sm text-ink/50">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-ink">{value}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-ink/70">{label}</span>
      {children}
    </label>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-ink/40">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{value}</p>
    </div>
  );
}

function ActionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      className="rounded-lg border border-ink/15 px-3 py-2 text-sm font-semibold text-ink"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function DocumentTable({
  locale,
  text,
  items,
}: {
  locale: Locale;
  text: (typeof TEXT)['en'] | (typeof TEXT)['ar'];
  items: DocumentItem[];
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
      <table className="w-full text-sm">
        <thead className="text-ink/50">
          <tr>
            <th className="px-3 py-3 text-start">{text.reference}</th>
            <th className="px-3 py-3 text-start">{text.title}</th>
            <th className="px-3 py-3 text-start">{text.category}</th>
            <th className="px-3 py-3 text-start">{text.status}</th>
            <th className="px-3 py-3 text-start">{text.confidentiality}</th>
            <th className="px-3 py-3 text-start">{text.expiryDate}</th>
            <th className="px-3 py-3 text-start">{text.actions}</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td className="px-3 py-6 text-center text-ink/50" colSpan={7}>
                {text.noItems}
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <tr key={item.id} className="border-t border-ink/10">
                <td className="px-3 py-3 font-mono text-xs">{item.reference}</td>
                <td className="px-3 py-3">{locale === 'ar' ? item.titleAr : item.titleEn}</td>
                <td className="px-3 py-3">
                  {locale === 'ar' ? item.category.nameAr : item.category.nameEn}
                </td>
                <td className="px-3 py-3">{item.status}</td>
                <td className="px-3 py-3">{item.confidentiality}</td>
                <td className="px-3 py-3">{dateValue(item.expiryDate) || '—'}</td>
                <td className="px-3 py-3">
                  <Link className="text-accent" href={`/${locale}/admin/documents/${item.id}`}>
                    {text.view}
                  </Link>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
