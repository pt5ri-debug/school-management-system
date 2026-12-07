export const INVOICE_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CANCELLED',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_STATUSES = ['CONFIRMED', 'REVERSED'] as const;
export const DISCOUNT_TYPES = ['FIXED', 'PERCENTAGE'] as const;
export const DISCOUNT_STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export const REFUND_STATUSES = [
  'REQUESTED',
  'APPROVED',
  'EXECUTED',
  'REJECTED',
  'CANCELLED',
] as const;
export const ADJUSTMENT_TYPES = ['CREDIT_NOTE', 'DEBIT_NOTE', 'DISCOUNT', 'REFUND'] as const;
export const ADJUSTMENT_STATUSES = [
  'REQUESTED',
  'APPROVED',
  'APPLIED',
  'REJECTED',
  'CANCELLED',
] as const;
export const CASHIER_STATUSES = ['OPEN', 'CLOSED', 'REVIEWED'] as const;
export const PAYMENT_METHOD_KINDS = ['CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER'] as const;
export const FINANCE_DOCUMENT_TYPES = ['INVOICE', 'RECEIPT', 'CREDIT_NOTE', 'REFUND'] as const;
export const FINANCE_REPORT_TYPES = [
  'STUDENT_STATEMENT',
  'OUTSTANDING_FEES',
  'OVERDUE_INVOICES',
  'DAILY_COLLECTION',
  'MONTHLY_COLLECTION',
  'COLLECTION_BY_BRANCH',
  'COLLECTION_BY_CATEGORY',
  'PAYMENTS_BY_METHOD',
  'DISCOUNTS',
  'REFUNDS',
  'ADVANCES',
  'CASHIER_SUMMARY',
  'ACADEMIC_YEAR_SUMMARY',
] as const;
export type FinanceReportType = (typeof FINANCE_REPORT_TYPES)[number];

export const DEFAULT_FEE_CATEGORIES = [
  { code: 'TUITION', nameEn: 'Tuition fees', nameAr: 'الرسوم الدراسية' },
  { code: 'REGISTRATION', nameEn: 'Registration fees', nameAr: 'رسوم التسجيل' },
  { code: 'TRANSPORTATION', nameEn: 'Transportation fees', nameAr: 'رسوم النقل' },
  { code: 'BOOKS', nameEn: 'Books and educational materials', nameAr: 'الكتب والمواد التعليمية' },
  { code: 'ACTIVITIES', nameEn: 'Activities', nameAr: 'الأنشطة' },
  { code: 'EXAMINATION', nameEn: 'Examination fees', nameAr: 'رسوم الاختبارات' },
  { code: 'UNIFORM', nameEn: 'Uniform fees', nameAr: 'رسوم الزي المدرسي' },
  { code: 'OTHER', nameEn: 'Other services', nameAr: 'خدمات أخرى' },
] as const;

export const DEFAULT_PAYMENT_METHODS = [
  { code: 'CASH', nameEn: 'Cash', nameAr: 'نقداً', kind: 'CASH', isCash: true },
  {
    code: 'BANK_TRANSFER',
    nameEn: 'Bank transfer',
    nameAr: 'تحويل بنكي',
    kind: 'BANK_TRANSFER',
    isCash: false,
  },
  { code: 'CARD', nameEn: 'Card', nameAr: 'بطاقة', kind: 'CARD', isCash: false },
  { code: 'CHEQUE', nameEn: 'Cheque', nameAr: 'شيك', kind: 'CHEQUE', isCash: false },
] as const;

export function financeScopeKey(input: {
  stageId?: string | null;
  gradeId?: string | null;
  sectionId?: string | null;
  studentCategory?: string | null;
}): string {
  return [
    input.stageId ?? '*',
    input.gradeId ?? '*',
    input.sectionId ?? '*',
    input.studentCategory?.trim().toLowerCase() || '*',
  ].join(':');
}
