import type { ReportingCategory } from './constants';

export interface CustomField {
  key: string;
  labelEn: string;
  labelAr: string;
  type: 'text' | 'number' | 'money' | 'date' | 'percent';
}

export interface CustomDataSource {
  key: string;
  labelEn: string;
  labelAr: string;
  category: ReportingCategory;
  permission: string;
  dateField: string | null;
  fields: CustomField[];
}

const f = (
  key: string,
  labelEn: string,
  labelAr: string,
  type: CustomField['type'] = 'text',
): CustomField => ({ key, labelEn, labelAr, type });
const src = (
  key: string,
  labelEn: string,
  labelAr: string,
  category: ReportingCategory,
  permission: string,
  dateField: string | null,
  fields: CustomField[],
): CustomDataSource => ({ key, labelEn, labelAr, category, permission, dateField, fields });

export const CUSTOM_DATA_SOURCES: CustomDataSource[] = [
  src('STUDENTS', 'Students', 'الطلاب', 'ACADEMIC', 'reporting.academic.view', 'createdAt', [
    f('studentNumber', 'Student number', 'رقم الطالب'),
    f('nameEn', 'Name (English)', 'الاسم (إنجليزي)'),
    f('nameAr', 'Name (Arabic)', 'الاسم (عربي)'),
    f('status', 'Status', 'الحالة'),
    f('gender', 'Gender', 'الجنس'),
    f('branchName', 'Branch', 'الفرع'),
    f('gradeName', 'Grade', 'الصف'),
    f('sectionName', 'Section', 'الشعبة'),
    f('phone', 'Phone', 'الهاتف'),
    f('email', 'Email', 'البريد الإلكتروني'),
    f('createdAt', 'Created date', 'تاريخ الإنشاء', 'date'),
  ]),
  src(
    'ENROLLMENTS',
    'Enrollments',
    'التسجيلات',
    'ACADEMIC',
    'reporting.academic.view',
    'enrollmentDate',
    [
      f('studentNumber', 'Student number', 'رقم الطالب'),
      f('nameEn', 'Student name (English)', 'اسم الطالب (إنجليزي)'),
      f('academicYear', 'Academic year', 'السنة الدراسية'),
      f('branchName', 'Branch', 'الفرع'),
      f('stageName', 'Stage', 'المرحلة'),
      f('gradeName', 'Grade', 'الصف'),
      f('sectionName', 'Section', 'الشعبة'),
      f('status', 'Status', 'الحالة'),
      f('enrollmentDate', 'Enrollment date', 'تاريخ التسجيل', 'date'),
    ],
  ),
  src(
    'ATTENDANCE',
    'Daily attendance',
    'الحضور اليومي',
    'ATTENDANCE',
    'reporting.academic.view',
    'attendanceDate',
    [
      f('attendanceDate', 'Date', 'التاريخ', 'date'),
      f('studentNumber', 'Student number', 'رقم الطالب'),
      f('studentName', 'Student name', 'اسم الطالب'),
      f('branchName', 'Branch', 'الفرع'),
      f('gradeName', 'Grade', 'الصف'),
      f('sectionName', 'Section', 'الشعبة'),
      f('status', 'Status', 'الحالة'),
      f('lateMinutes', 'Late minutes', 'دقائق التأخير', 'number'),
      f('earlyLeaveMinutes', 'Early leave minutes', 'دقائق المغادرة المبكرة', 'number'),
    ],
  ),
  src('INVOICES', 'Invoices', 'الفواتير', 'FINANCE', 'reporting.finance.view', 'issueDate', [
    f('invoiceNumber', 'Invoice number', 'رقم الفاتورة'),
    f('studentNumber', 'Student number', 'رقم الطالب'),
    f('studentName', 'Student name', 'اسم الطالب'),
    f('branchName', 'Branch', 'الفرع'),
    f('issueDate', 'Issue date', 'تاريخ الإصدار', 'date'),
    f('dueDate', 'Due date', 'تاريخ الاستحقاق', 'date'),
    f('currencyCode', 'Currency', 'العملة'),
    f('totalMinor', 'Total (minor units)', 'الإجمالي (الوحدات الصغرى)', 'money'),
    f('paidMinor', 'Paid (minor units)', 'المدفوع (الوحدات الصغرى)', 'money'),
    f('balanceMinor', 'Balance (minor units)', 'الرصيد (الوحدات الصغرى)', 'money'),
    f('status', 'Status', 'الحالة'),
  ]),
  src('PAYMENTS', 'Payments', 'المدفوعات', 'FINANCE', 'reporting.finance.view', 'paymentDate', [
    f('receiptNumber', 'Receipt number', 'رقم الإيصال'),
    f('studentNumber', 'Student number', 'رقم الطالب'),
    f('studentName', 'Student name', 'اسم الطالب'),
    f('branchName', 'Branch', 'الفرع'),
    f('paymentDate', 'Payment date', 'تاريخ الدفع', 'date'),
    f('currencyCode', 'Currency', 'العملة'),
    f('amountMinor', 'Amount (minor units)', 'المبلغ (الوحدات الصغرى)', 'money'),
    f('baseAmountMinor', 'Base amount (minor units)', 'المبلغ الأساسي (الوحدات الصغرى)', 'money'),
    f('status', 'Status', 'الحالة'),
  ]),
  src('EMPLOYEES', 'Employees', 'الموظفون', 'HR', 'reporting.hr.view', 'hireDate', [
    f('employeeNumber', 'Employee number', 'رقم الموظف'),
    f('nameEn', 'Name (English)', 'الاسم (إنجليزي)'),
    f('nameAr', 'Name (Arabic)', 'الاسم (عربي)'),
    f('branchName', 'Branch', 'الفرع'),
    f('departmentName', 'Department', 'القسم'),
    f('jobTitleName', 'Job title', 'المسمى الوظيفي'),
    f('employmentType', 'Employment type', 'نوع التوظيف'),
    f('employmentStatus', 'Employment status', 'حالة التوظيف'),
    f('hireDate', 'Hire date', 'تاريخ التعيين', 'date'),
  ]),
  src(
    'PAYROLL_ENTRIES',
    'Payroll entries',
    'بنود الرواتب',
    'PAYROLL',
    'reporting.payroll.view',
    'periodStart',
    [
      f('periodKey', 'Payroll period', 'فترة الرواتب'),
      f('employeeNumber', 'Employee number', 'رقم الموظف'),
      f('employeeName', 'Employee name', 'اسم الموظف'),
      f('branchName', 'Branch', 'الفرع'),
      f('currencyCode', 'Currency', 'العملة'),
      f('grossMinor', 'Gross (minor units)', 'الإجمالي (الوحدات الصغرى)', 'money'),
      f('deductionsMinor', 'Deductions (minor units)', 'الخصومات (الوحدات الصغرى)', 'money'),
      f('netMinor', 'Net (minor units)', 'الصافي (الوحدات الصغرى)', 'money'),
      f('status', 'Status', 'الحالة'),
    ],
  ),
  src(
    'INVENTORY_STOCK',
    'Inventory stock',
    'مخزون المستودع',
    'INVENTORY',
    'reporting.inventory.view',
    'lastMovementAt',
    [
      f('branchName', 'Branch', 'الفرع'),
      f('warehouseName', 'Warehouse', 'المستودع'),
      f('itemCode', 'Item code', 'رمز الصنف'),
      f('itemName', 'Item name', 'اسم الصنف'),
      f('quantityOnHand', 'Quantity on hand', 'الكمية المتاحة', 'number'),
      f('quantityReserved', 'Quantity reserved', 'الكمية المحجوزة', 'number'),
      f('totalValueMinor', 'Value (minor units)', 'القيمة (الوحدات الصغرى)', 'money'),
      f('lastMovementAt', 'Last movement', 'آخر حركة', 'date'),
    ],
  ),
  src(
    'WORK_ORDERS',
    'Work orders',
    'أوامر العمل',
    'MAINTENANCE',
    'reporting.maintenance.view',
    'createdAt',
    [
      f('workOrderNumber', 'Work order number', 'رقم أمر العمل'),
      f('title', 'Title', 'العنوان'),
      f('branchName', 'Branch', 'الفرع'),
      f('facilityName', 'Facility', 'المرفق'),
      f('priority', 'Priority', 'الأولوية'),
      f('status', 'Status', 'الحالة'),
      f('safetyCritical', 'Safety critical', 'حرج للسلامة'),
      f('targetCompletion', 'Target completion', 'الإنجاز المستهدف', 'date'),
      f(
        'actualCostMinor',
        'Actual cost (minor units)',
        'التكلفة الفعلية (الوحدات الصغرى)',
        'money',
      ),
    ],
  ),
  src(
    'LIBRARY_LOANS',
    'Library loans',
    'إعارات المكتبة',
    'LIBRARY',
    'reporting.library.view',
    'borrowedAt',
    [
      f('loanNumber', 'Loan number', 'رقم الإعارة'),
      f('branchName', 'Branch', 'الفرع'),
      f('borrower', 'Borrower', 'المستعير'),
      f('copyCode', 'Copy code', 'رمز النسخة'),
      f('borrowedAt', 'Borrowed at', 'تاريخ الإعارة', 'date'),
      f('dueAt', 'Due at', 'تاريخ الاستحقاق', 'date'),
      f('returnedAt', 'Returned at', 'تاريخ الإرجاع', 'date'),
      f('status', 'Status', 'الحالة'),
    ],
  ),
  src(
    'TRANSPORT_SUBSCRIPTIONS',
    'Transportation subscriptions',
    'اشتراكات النقل',
    'TRANSPORTATION',
    'reporting.transportation.view',
    'startDate',
    [
      f('studentNumber', 'Student number', 'رقم الطالب'),
      f('studentName', 'Student name', 'اسم الطالب'),
      f('branchName', 'Branch', 'الفرع'),
      f('routeName', 'Route', 'المسار'),
      f('servicePeriod', 'Service period', 'فترة الخدمة'),
      f('startDate', 'Start date', 'تاريخ البداية', 'date'),
      f('endDate', 'End date', 'تاريخ النهاية', 'date'),
      f('status', 'Status', 'الحالة'),
    ],
  ),
  src(
    'ANNOUNCEMENTS',
    'Announcements',
    'الإعلانات',
    'COMMUNICATIONS',
    'reporting.communications.view',
    'createdAt',
    [
      f('titleEn', 'Title (English)', 'العنوان (إنجليزي)'),
      f('titleAr', 'Title (Arabic)', 'العنوان (عربي)'),
      f('category', 'Category', 'الفئة'),
      f('status', 'Status', 'الحالة'),
      f('branchName', 'Branch', 'الفرع'),
      f('publishedAt', 'Published at', 'تاريخ النشر', 'date'),
      f('createdAt', 'Created at', 'تاريخ الإنشاء', 'date'),
    ],
  ),
];

export function getCustomDataSource(key: string): CustomDataSource | null {
  return CUSTOM_DATA_SOURCES.find((source) => source.key === key) ?? null;
}
