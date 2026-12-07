export function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toISOString().slice(0, 10);
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toISOString().slice(0, 16).replace('T', ' ');
}

export function statusTone(status: string): string {
  if (
    ['AVAILABLE', 'RETURNED', 'ACTIVE', 'RESOLVED', 'APPROVED', 'INVOICED', 'FULFILLED'].includes(
      status,
    )
  ) {
    return 'green';
  }
  if (
    ['ON_LOAN', 'READY', 'WAITING', 'INVESTIGATING', 'PENDING_APPROVAL', 'DEFERRED'].includes(
      status,
    )
  ) {
    return 'amber';
  }
  if (['LOST', 'DAMAGED', 'OVERDUE', 'REJECTED', 'SUSPENDED', 'EXPIRED'].includes(status)) {
    return 'red';
  }
  if (['RESERVED', 'WITHDRAWN', 'CANCELLED', 'INACTIVE', 'CLOSED', 'WAIVED'].includes(status)) {
    return 'slate';
  }
  return 'slate';
}

export function displayBorrower(
  borrower: {
    student?: {
      studentNumber: string;
      personProfile: { nameEn: string; nameAr: string | null };
    } | null;
    userId?: string | null;
    id?: string;
  } | null,
  locale: 'en' | 'ar',
): string {
  if (!borrower) return '—';
  if (borrower.student) {
    return `${borrower.student.studentNumber} — ${
      locale === 'ar'
        ? (borrower.student.personProfile.nameAr ?? borrower.student.personProfile.nameEn)
        : borrower.student.personProfile.nameEn
    }`;
  }
  return borrower.userId ?? borrower.id ?? '—';
}

export function displayTitle(
  title: { titleEn: string; titleAr: string; isbn?: string | null } | null | undefined,
  locale: 'en' | 'ar',
): string {
  if (!title) return '—';
  return `${locale === 'ar' ? title.titleAr : title.titleEn}${title.isbn ? ` · ${title.isbn}` : ''}`;
}
