import 'server-only';
import ExcelJS from 'exceljs';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { requirePermissionForService } from './shared';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { ALL_REGISTRATION_FIELD_BY_ORDER, GENDER_OPTIONS } from './registration-fields';

export const IMPORT_TEMPLATE_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 1000;

export interface ImportTemplateOptions {
  branchId?: string;
  academicYearId?: string;
}

interface TemplateReferenceData {
  grades: Array<{ id: string; label: string }>;
  sections: Array<{ id: string; label: string }>;
}

function styleHeader(row: ExcelJS.Row): void {
  row.height = 32;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFB4C6E7' } },
      left: { style: 'thin', color: { argb: 'FFB4C6E7' } },
      bottom: { style: 'thin', color: { argb: 'FFB4C6E7' } },
      right: { style: 'thin', color: { argb: 'FFB4C6E7' } },
    };
  });
}

async function loadReferenceData(
  context: AuthContext,
  options: ImportTemplateOptions,
): Promise<TemplateReferenceData> {
  if (!options.branchId || !options.academicYearId) return { grades: [], sections: [] };
  await assertBranchAccess(context, options.branchId);
  const sections = await withSqliteRetry(() =>
    prisma.section.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: options.branchId,
        academicYearId: options.academicYearId,
        status: 'ACTIVE',
      },
      include: { grade: true },
      orderBy: [{ grade: { code: 'asc' } }, { code: 'asc' }],
    }),
  );
  const grades = new Map<string, string>();
  for (const section of sections) {
    grades.set(section.gradeId, `${section.grade.nameAr} (${section.grade.code})`);
  }
  return {
    grades: [...grades.entries()].map(([id, label]) => ({ id, label })),
    sections: sections.map((section) => ({
      id: section.id,
      label: `${section.nameAr} (${section.code}) - ${section.grade.nameAr}`,
    })),
  };
}

function addValidation(worksheet: ExcelJS.Worksheet, column: number, formula: string): void {
  const validations = worksheet as unknown as {
    dataValidations: { add(range: string, validation: Record<string, unknown>): void };
  };
  validations.dataValidations.add(
    `${worksheet.getColumn(column).letter}2:${worksheet.getColumn(column).letter}${IMPORT_MAX_ROWS + 1}`,
    {
      type: 'list',
      allowBlank: true,
      formulae: [formula],
      showErrorMessage: true,
      errorTitle: 'قيمة غير صالحة',
      error: 'اختر قيمة من القائمة.',
    },
  );
}

export async function buildStudentRegistrationTemplate(
  context: AuthContext,
  options: ImportTemplateOptions = {},
): Promise<Buffer> {
  requirePermissionForService(context, 'student.profile.create');
  requirePermissionForService(context, 'enrollment.create');
  const references = await loadReferenceData(context, options);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'School Management System';
  workbook.created = new Date();

  const students = workbook.addWorksheet('Students', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
  });
  const headers = ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => field.labelAr);
  students.addRow(headers);
  styleHeader(students.getRow(1));
  for (const field of ALL_REGISTRATION_FIELD_BY_ORDER) {
    const column = students.getColumn(field.order);
    column.width = field.key === 'studentName' ? 28 : field.type === 'textarea' ? 34 : 20;
    column.alignment = { vertical: 'top', wrapText: true };
    if (field.type === 'date') column.numFmt = 'yyyy-mm-dd';
    if (
      ['nationalId', 'schoolStudentCode', 'studentCode', 'registrationNumber'].includes(field.key)
    ) {
      column.numFmt = '@';
    }
  }

  const lists = workbook.addWorksheet('Lists');
  lists.addRow(['Gender']);
  for (const option of GENDER_OPTIONS) lists.addRow([option.value]);
  lists.getColumn(1).width = 24;
  addValidation(students, 13, `'Lists'!$A$2:$A$${GENDER_OPTIONS.length + 1}`);

  if (references.grades.length > 0) {
    lists.addRow([]);
    const gradeHeaderRow = lists.rowCount + 1;
    lists.getCell(gradeHeaderRow, 3).value = 'Grade';
    references.grades.forEach((grade, index) => {
      lists.getCell(gradeHeaderRow + index + 1, 3).value = grade.label;
    });
    lists.getColumn(3).width = 36;
    addValidation(
      students,
      2,
      `'Lists'!$C$${gradeHeaderRow + 1}:$C$${gradeHeaderRow + references.grades.length}`,
    );
  }
  if (references.sections.length > 0) {
    lists.addRow([]);
    const sectionHeaderRow = lists.rowCount + 1;
    lists.getCell(sectionHeaderRow, 5).value = 'Section';
    references.sections.forEach((section, index) => {
      lists.getCell(sectionHeaderRow + index + 1, 5).value = section.label;
    });
    lists.getColumn(5).width = 48;
    addValidation(
      students,
      43,
      `'Lists'!$E$${sectionHeaderRow + 1}:$E$${sectionHeaderRow + references.sections.length}`,
    );
  }

  const instructions = workbook.addWorksheet('Instructions', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
  });
  instructions.addRow(['#', 'الحقل بالعربية', 'Field in English', 'مطلوب', 'Required', 'ملاحظات']);
  styleHeader(instructions.getRow(1));
  for (const field of ALL_REGISTRATION_FIELD_BY_ORDER) {
    instructions.addRow([
      field.order,
      field.labelAr,
      field.labelEn,
      field.required ? 'نعم' : 'لا',
      field.required ? 'Yes' : 'No',
      [field.hintAr, field.hintEn].filter(Boolean).join(' | '),
    ]);
  }
  instructions.addRow([]);
  instructions.addRow([
    'ملاحظة',
    'يوجد عمودان باسم «نوع القيد». العمود رقم 14 هو نوع القيد العام، والعمود رقم 39 هو نوع القيد داخل بيانات القيد والالتحاق. لا تحذف الأعمدة ولا تغيّر ترتيبها.',
    'There are two columns labelled "Registration type". Column 14 is the general registration type; column 39 is the enrollment registration type. Do not delete or reorder columns.',
  ]);
  instructions.addRow([
    'Dates',
    'استخدم التاريخ الميلادي بصيغة YYYY-MM-DD.',
    'Use Gregorian dates in YYYY-MM-DD format.',
  ]);
  instructions.addRow([
    'Duplicates',
    'تتم مطابقة الطلاب بالرقم القومي أو كود المدرسة أو كود الطالب أو رقم القيد. الصفوف المكررة لا تُستورد تلقائيًا.',
    'Students are matched by national ID, school student code, student code, or registration number. Duplicate rows are not imported automatically.',
  ]);
  instructions.getColumn(1).width = 10;
  instructions.getColumn(2).width = 42;
  instructions.getColumn(3).width = 38;
  instructions.getColumn(4).width = 12;
  instructions.getColumn(5).width = 12;
  instructions.getColumn(6).width = 60;

  const sample = workbook.addWorksheet('Sample', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
  });
  sample.addRow(headers);
  styleHeader(sample.getRow(1));
  const sampleValues = new Map<string, string>([
    ['schoolStudentCode', 'SCH-000001'],
    ['gradeId', references.grades[0]?.label ?? 'الصف الأول'],
    ['studentName', 'طالب تجريبي'],
    ['nationalId', ''],
    ['studentCode', 'STD-000001'],
    ['registrationNumber', 'REG-000001'],
    ['nonEgyptianBirthDate', '2015-01-01'],
    ['placeOfBirth', 'القاهرة'],
    ['originalNationality', 'مصري'],
    ['countryComingFrom', 'مصر'],
    ['otherNationality', ''],
    ['religion', ''],
    ['gender', 'MALE'],
    ['registrationType', 'جديد'],
    ['inclusionStatus', 'غير مدمج'],
    ['educationalGovernorate', 'القاهرة'],
    ['guardianshipReason', ''],
    ['fatherName', 'أحمد محمد'],
    ['fatherNationalId', ''],
    ['fatherQualification', 'بكالوريوس'],
    ['fatherOccupation', 'موظف'],
    ['fatherPhone', '01000000000'],
    ['fatherAddress', 'القاهرة'],
    ['motherName', 'منى أحمد'],
    ['motherNationalId', ''],
    ['motherQualification', 'بكالوريوس'],
    ['motherOccupation', 'ربة منزل'],
    ['motherPhone', '01000000001'],
    ['motherAddress', 'القاهرة'],
    ['guardianName', 'أحمد محمد'],
    ['guardianRelationship', 'الأب'],
    ['guardianNationalId', ''],
    ['guardianQualification', 'بكالوريوس'],
    ['guardianOccupation', 'موظف'],
    ['guardianPhone', '01000000000'],
    ['guardianAddress', 'القاهرة'],
    ['chronicDiseases', 'لا يوجد'],
    ['enrollmentDate', '2026-09-01'],
    ['enrollmentRegistrationType', 'جديد'],
    ['enrollmentNote', ''],
    ['foreignLanguage', 'الإنجليزية'],
    ['secondLanguage', 'الفرنسية'],
    ['sectionId', references.sections[0]?.label ?? 'شعبة أ'],
    ['exemptions', ''],
    ['specialization', ''],
    ['phone', '01000000000'],
    ['email', 'student@example.com'],
    ['address', 'القاهرة'],
    ['previousSchool', 'مدرسة سابقة'],
    ['enrollmentType', 'NEW'],
    ['guardianEmail', 'guardian@example.com'],
    ['notes', ''],
  ]);
  sample.addRow(ALL_REGISTRATION_FIELD_BY_ORDER.map((field) => sampleValues.get(field.key) ?? ''));
  sample.eachRow((row, rowNumber) => {
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'top', wrapText: true };
      if (rowNumber === 1) return;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
    });
  });
  for (const field of ALL_REGISTRATION_FIELD_BY_ORDER) {
    sample.getColumn(field.order).width = students.getColumn(field.order).width;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
