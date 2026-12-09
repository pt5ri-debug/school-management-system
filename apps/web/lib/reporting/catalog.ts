import type { ReportingCategory } from './constants';

export type ModuleKey =
  | 'attendance'
  | 'finance'
  | 'hr'
  | 'payroll'
  | 'procurement'
  | 'facilities'
  | 'transportation'
  | 'library'
  | 'communications';

export type ReportRunner =
  | { kind: 'module'; module: ModuleKey; report: string }
  | { kind: 'student-affairs' }
  | { kind: 'custom'; report: string };

export interface ReportDefinition {
  key: string;
  category: ReportingCategory;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
  runner: ReportRunner;
}

const r = (
  key: string,
  category: ReportingCategory,
  titleEn: string,
  titleAr: string,
  runner: ReportRunner,
): ReportDefinition => ({
  key,
  category,
  titleEn,
  titleAr,
  descriptionEn: `${titleEn} report generated from approved module records.`,
  descriptionAr: `تقرير ${titleAr} من السجلات المعتمدة في النظام.`,
  runner,
});

export const REPORT_CATALOG: ReportDefinition[] = [
  r('ACADEMIC_ENROLLMENT', 'ACADEMIC', 'Enrollment summary', 'ملخص التسجيل', {
    kind: 'custom',
    report: 'academic-enrollment',
  }),
  r('ACADEMIC_DISTRIBUTION', 'ACADEMIC', 'Student distribution', 'توزيع الطلاب', {
    kind: 'custom',
    report: 'student-distribution',
  }),
  r('ADMISSION_STATISTICS', 'ACADEMIC', 'Admission statistics', 'إحصاءات القبول', {
    kind: 'custom',
    report: 'admissions',
  }),
  r('STUDENT_STATUS', 'ACADEMIC', 'Student status', 'حالة الطلاب', {
    kind: 'custom',
    report: 'student-status',
  }),
  r('STUDENT_TRANSFERS', 'ACADEMIC', 'Student transfers', 'انتقالات الطلاب', {
    kind: 'custom',
    report: 'transfers',
  }),
  r('STUDENT_WITHDRAWALS', 'ACADEMIC', 'Student withdrawals', 'انسحاب الطلاب', {
    kind: 'custom',
    report: 'withdrawals',
  }),
  r('ATTENDANCE_BY_BRANCH', 'ATTENDANCE', 'Attendance by branch', 'الحضور حسب الفرع', {
    kind: 'module',
    module: 'attendance',
    report: 'BY_BRANCH',
  }),
  r('ATTENDANCE_BY_GRADE', 'ATTENDANCE', 'Attendance by grade', 'الحضور حسب الصف', {
    kind: 'module',
    module: 'attendance',
    report: 'BY_GRADE',
  }),
  r('ATTENDANCE_BY_SECTION', 'ATTENDANCE', 'Attendance by section', 'الحضور حسب الشعبة', {
    kind: 'module',
    module: 'attendance',
    report: 'BY_SECTION',
  }),
  r('ATTENDANCE_MONTHLY', 'ATTENDANCE', 'Monthly attendance', 'الحضور الشهري', {
    kind: 'module',
    module: 'attendance',
    report: 'MONTHLY',
  }),
  r('ATTENDANCE_STUDENT_HISTORY', 'ATTENDANCE', 'Student attendance history', 'سجل حضور الطالب', {
    kind: 'module',
    module: 'attendance',
    report: 'STUDENT_HISTORY',
  }),
  r('EXAM_RESULTS', 'EXAMS', 'Examination results', 'نتائج الاختبارات', {
    kind: 'custom',
    report: 'exam-results',
  }),
  r('SUBJECT_PERFORMANCE', 'EXAMS', 'Subject performance', 'أداء المواد', {
    kind: 'custom',
    report: 'subject-performance',
  }),
  r('GRADE_DISTRIBUTION', 'EXAMS', 'Grade distribution', 'توزيع الدرجات', {
    kind: 'custom',
    report: 'grade-distribution',
  }),
  r('PASS_FAIL', 'EXAMS', 'Pass and fail statistics', 'إحصاءات النجاح والرسوب', {
    kind: 'custom',
    report: 'pass-fail',
  }),
  r('AFFAIRS_OVERVIEW', 'STUDENT_AFFAIRS', 'Student affairs overview', 'ملخص شؤون الطلاب', {
    kind: 'student-affairs',
  }),
  r('FINANCE_OUTSTANDING', 'FINANCE', 'Outstanding fees', 'الرسوم المستحقة', {
    kind: 'module',
    module: 'finance',
    report: 'OUTSTANDING_FEES',
  }),
  r('FINANCE_COLLECTIONS', 'FINANCE', 'Collections by branch', 'التحصيل حسب الفرع', {
    kind: 'module',
    module: 'finance',
    report: 'COLLECTION_BY_BRANCH',
  }),
  r('FINANCE_BY_CATEGORY', 'FINANCE', 'Collections by category', 'التحصيل حسب الفئة', {
    kind: 'module',
    module: 'finance',
    report: 'COLLECTION_BY_CATEGORY',
  }),
  r('FINANCE_REFUNDS', 'FINANCE', 'Refunds', 'المبالغ المستردة', {
    kind: 'module',
    module: 'finance',
    report: 'REFUNDS',
  }),
  r('FINANCE_DISCOUNTS', 'FINANCE', 'Discounts', 'الخصومات', {
    kind: 'module',
    module: 'finance',
    report: 'DISCOUNTS',
  }),
  r('FINANCE_CASHIER', 'FINANCE', 'Cashier summary', 'ملخص الصندوق', {
    kind: 'module',
    module: 'finance',
    report: 'CASHIER_SUMMARY',
  }),
  r('HR_HEADCOUNT', 'HR', 'Employee headcount', 'عدد الموظفين', {
    kind: 'module',
    module: 'hr',
    report: 'HEADCOUNT_BY_BRANCH',
  }),
  r('HR_STATUS', 'HR', 'Employment status', 'حالة التوظيف', {
    kind: 'module',
    module: 'hr',
    report: 'EMPLOYMENT_STATUS',
  }),
  r('HR_CONTRACTS', 'HR', 'Contract expiry', 'انتهاء العقود', {
    kind: 'module',
    module: 'hr',
    report: 'CONTRACT_EXPIRY',
  }),
  r('HR_LEAVE', 'HR', 'Leave requests', 'طلبات الإجازة', {
    kind: 'module',
    module: 'hr',
    report: 'LEAVE_REQUESTS',
  }),
  r('HR_ATTENDANCE', 'HR', 'Staff attendance', 'حضور الموظفين', {
    kind: 'module',
    module: 'hr',
    report: 'ATTENDANCE_SUMMARY',
  }),
  r('HR_TRAINING', 'HR', 'Training participation', 'المشاركة في التدريب', {
    kind: 'module',
    module: 'hr',
    report: 'TRAINING_PARTICIPATION',
  }),
  r('HR_EVALUATIONS', 'HR', 'Evaluation status', 'حالة التقييم', {
    kind: 'module',
    module: 'hr',
    report: 'EVALUATION_STATUS',
  }),
  r('PAYROLL_SUMMARY', 'PAYROLL', 'Payroll summary', 'ملخص الرواتب', {
    kind: 'module',
    module: 'payroll',
    report: 'PAYROLL_SUMMARY',
  }),
  r('PAYROLL_BY_BRANCH', 'PAYROLL', 'Payroll by branch', 'الرواتب حسب الفرع', {
    kind: 'module',
    module: 'payroll',
    report: 'PAYROLL_BY_BRANCH',
  }),
  r('PAYROLL_PAYMENTS', 'PAYROLL', 'Payroll payment status', 'حالة دفع الرواتب', {
    kind: 'module',
    module: 'payroll',
    report: 'PAYMENT_STATUS',
  }),
  r('PROCUREMENT_STATUS', 'PROCUREMENT', 'Purchase order status', 'حالة أوامر الشراء', {
    kind: 'module',
    module: 'procurement',
    report: 'PURCHASE_ORDER_STATUS',
  }),
  r('PROCUREMENT_SUPPLIERS', 'PROCUREMENT', 'Supplier performance', 'أداء الموردين', {
    kind: 'module',
    module: 'procurement',
    report: 'SUPPLIER_PERFORMANCE',
  }),
  r('STOCK_BALANCE', 'INVENTORY', 'Stock balances', 'أرصدة المخزون', {
    kind: 'module',
    module: 'procurement',
    report: 'STOCK_BALANCE',
  }),
  r('LOW_STOCK', 'INVENTORY', 'Low stock', 'المخزون المنخفض', {
    kind: 'module',
    module: 'procurement',
    report: 'LOW_STOCK',
  }),
  r('STOCK_VALUATION', 'INVENTORY', 'Inventory valuation', 'تقييم المخزون', {
    kind: 'module',
    module: 'procurement',
    report: 'STOCK_VALUATION',
  }),
  r('ASSET_REGISTER', 'ASSETS', 'Asset register', 'سجل الأصول', {
    kind: 'module',
    module: 'procurement',
    report: 'ASSET_REGISTER',
  }),
  r('ASSET_DISPOSALS', 'ASSETS', 'Asset disposals', 'التخلص من الأصول', {
    kind: 'module',
    module: 'procurement',
    report: 'ASSET_DISPOSALS',
  }),
  r('MAINTENANCE_WORK_ORDERS', 'MAINTENANCE', 'Work orders', 'أوامر العمل', {
    kind: 'module',
    module: 'facilities',
    report: 'WORK_ORDERS',
  }),
  r('MAINTENANCE_OVERDUE', 'MAINTENANCE', 'Overdue maintenance', 'الصيانة المتأخرة', {
    kind: 'module',
    module: 'facilities',
    report: 'OVERDUE_MAINTENANCE',
  }),
  r(
    'MAINTENANCE_PREVENTIVE',
    'MAINTENANCE',
    'Preventive compliance',
    'الالتزام بالصيانة الوقائية',
    { kind: 'module', module: 'facilities', report: 'PREVENTIVE_COMPLIANCE' },
  ),
  r('MAINTENANCE_COSTS', 'MAINTENANCE', 'Maintenance costs', 'تكاليف الصيانة', {
    kind: 'module',
    module: 'facilities',
    report: 'COSTS',
  }),
  r('MAINTENANCE_CONTRACTORS', 'MAINTENANCE', 'Contractor performance', 'أداء المقاولين', {
    kind: 'module',
    module: 'facilities',
    report: 'CONTRACTOR_PERFORMANCE',
  }),
  r('MAINTENANCE_DOWNTIME', 'MAINTENANCE', 'Facility downtime', 'توقف المرافق', {
    kind: 'module',
    module: 'facilities',
    report: 'DOWNTIME',
  }),
  r('TRANSPORT_SUBSCRIPTIONS', 'TRANSPORTATION', 'Transportation subscriptions', 'اشتراكات النقل', {
    kind: 'module',
    module: 'transportation',
    report: 'SUBSCRIPTIONS',
  }),
  r('TRANSPORT_ROUTES', 'TRANSPORTATION', 'Routes and passengers', 'المسارات والركاب', {
    kind: 'module',
    module: 'transportation',
    report: 'PASSENGER_ALLOCATION',
  }),
  r('TRANSPORT_TRIPS', 'TRANSPORTATION', 'Trip outcomes', 'نتائج الرحلات', {
    kind: 'module',
    module: 'transportation',
    report: 'TRIP_OUTCOMES',
  }),
  r('TRANSPORT_INCIDENTS', 'TRANSPORTATION', 'Transportation incidents', 'حوادث النقل', {
    kind: 'module',
    module: 'transportation',
    report: 'INCIDENTS',
  }),
  r('TRANSPORT_MAINTENANCE', 'TRANSPORTATION', 'Vehicle maintenance', 'صيانة المركبات', {
    kind: 'module',
    module: 'transportation',
    report: 'MAINTENANCE',
  }),
  r('LIBRARY_CATALOG', 'LIBRARY', 'Library catalog', 'فهرس المكتبة', {
    kind: 'module',
    module: 'library',
    report: 'CATALOG',
  }),
  r('LIBRARY_OVERDUE', 'LIBRARY', 'Overdue loans', 'الإعارات المتأخرة', {
    kind: 'module',
    module: 'library',
    report: 'OVERDUE',
  }),
  r('LIBRARY_CIRCULATION', 'LIBRARY', 'Circulation activity', 'حركة الإعارة', {
    kind: 'module',
    module: 'library',
    report: 'ACTIVITY',
  }),
  r('LIBRARY_RESERVATIONS', 'LIBRARY', 'Reservations', 'الحجوزات', {
    kind: 'module',
    module: 'library',
    report: 'RESERVATIONS',
  }),
  r('LIBRARY_INCIDENTS', 'LIBRARY', 'Lost and damaged items', 'المواد المفقودة والتالفة', {
    kind: 'module',
    module: 'library',
    report: 'LOST',
  }),
  r('COMM_ANNOUNCEMENTS', 'COMMUNICATIONS', 'Announcements by branch', 'الإعلانات حسب الفرع', {
    kind: 'module',
    module: 'communications',
    report: 'ANNOUNCEMENTS_BY_BRANCH',
  }),
  r('COMM_NOTIFICATIONS', 'COMMUNICATIONS', 'Notification delivery', 'تسليم الإشعارات', {
    kind: 'module',
    module: 'communications',
    report: 'READ_UNREAD',
  }),
  r('COMM_REQUESTS', 'COMMUNICATIONS', 'Communication requests', 'طلبات التواصل', {
    kind: 'module',
    module: 'communications',
    report: 'REQUESTS_BY_STATUS',
  }),
  r('COMM_RESPONSE_TIME', 'COMMUNICATIONS', 'Response time', 'زمن الاستجابة', {
    kind: 'module',
    module: 'communications',
    report: 'RESPONSE_TIME',
  }),
];

export function getReportDefinition(key: string): ReportDefinition | null {
  return REPORT_CATALOG.find((item) => item.key === key) ?? null;
}
