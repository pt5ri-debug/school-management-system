import 'server-only';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import { assertBranchAccess } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  badRequest,
  conflict,
  ensureAdmissionSettings,
  formatNumber,
  nextSequence,
  notFound,
  requirePermissionForService,
} from './shared';
import { IMPORT_MAX_FILE_BYTES, IMPORT_MAX_ROWS } from './import-template';
import {
  REGISTRATION_FIELDS,
  REGISTRATION_FIELD_BY_ORDER,
  matchRegistrationHeader,
  normalizeRegistrationHeader,
  type RegistrationField,
} from './registration-fields';
import {
  normalizeGender,
  normalizeIdentifier,
  parseRegistrationDate,
  resolveRegistrationDateOfBirth,
  validateRegistrationInput,
  type RegistrationValidationError,
} from './registration-validation';
import { registerStudentInTransaction, type RegisterStudentInput } from './registration';
import { createStudentRecordInTransaction } from './people';

export type StudentImportRowStatus =
  'VALID' | 'INVALID' | 'DUPLICATE' | 'IMPORTED' | 'IMPORTED_WITH_ERRORS' | 'SKIPPED' | 'FAILED';

export interface StudentImportRowView {
  id: string;
  rowNumber: number;
  status: StudentImportRowStatus;
  studentId: string | null;
  duplicateStudentId: string | null;
  duplicateReason: string | null;
  errors: RegistrationValidationError[];
  name: string | null;
  nationalId: string | null;
  grade: string | null;
  section: string | null;
}

export interface StudentImportBatchView {
  id: string;
  fileName: string;
  status: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  academicYearId: string;
  academicYearName: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  forcedRows: number;
  skippedRows: number;
  failedRows: number;
  uploadedByName: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface StudentImportPreview {
  batch: StudentImportBatchView;
  rows: StudentImportRowView[];
  headerWarnings: string[];
}

export interface StudentImportConfirmResult {
  batch: StudentImportBatchView;
  rows: StudentImportRowView[];
}

interface ImportContext {
  branchId: string;
  academicYearId: string;
  sections: Array<{
    id: string;
    code: string;
    nameAr: string;
    nameEn: string;
    gradeId: string;
    gradeCode: string;
    gradeNameAr: string;
    gradeNameEn: string;
  }>;
  grades: Array<{ id: string; code: string; nameAr: string; nameEn: string }>;
}

interface ParsedRow {
  rowNumber: number;
  raw: Record<string, string>;
  normalized: RegisterStudentInput | null;
  errors: RegistrationValidationError[];
  name: string | null;
  nationalId: string | null;
  grade: string | null;
  section: string | null;
  duplicateStudentId?: string | null;
  duplicateReason?: string | null;
}

function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value && value.result !== undefined) return text(value.result);
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part: { text?: string }) => part.text ?? '')
        .join('')
        .trim();
    }
    if ('hyperlink' in value && 'text' in value) return text(value.text);
  }
  return String(value).trim();
}

function excelSerialToDate(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial <= 0) return null;
  const epoch = Date.UTC(1899, 11, 30);
  const date = new Date(epoch + serial * 86_400_000);
  return Number.isNaN(date.getTime()) ? null : date;
}

function cellValue(
  worksheet: ExcelJS.Worksheet,
  rowNumber: number,
  columnNumber: number,
  field: RegistrationField,
): string {
  const cell = worksheet.getRow(rowNumber).getCell(columnNumber);
  const value = cell.value;
  if (field.type === 'date' && typeof value === 'number') {
    const date = excelSerialToDate(value);
    return date ? date.toISOString().slice(0, 10) : '';
  }
  return text(value);
}

function normalizeLookup(value: string): string {
  return normalizeRegistrationHeader(value);
}

function matchLookup<T extends { id: string; code: string; nameAr: string; nameEn: string }>(
  items: T[],
  value: string,
): T | undefined {
  const wanted = normalizeLookup(value);
  if (!wanted) return undefined;
  return items.find((item) => {
    if (item.id === value) return true;
    return [item.code, item.nameAr, item.nameEn].some(
      (candidate) => normalizeLookup(candidate) === wanted,
    );
  });
}

async function loadImportContext(
  context: AuthContext,
  branchId: string,
  academicYearId: string,
): Promise<ImportContext> {
  await assertBranchAccess(context, branchId);
  const academicYear = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!academicYear) throw notFound('Academic year was not found');
  if (!academicYear.isActive) throw conflict('The academic year is not active');
  const sections = await withSqliteRetry(() =>
    prisma.section.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId,
        academicYearId,
        status: 'ACTIVE',
      },
      include: { grade: true },
      orderBy: [{ grade: { code: 'asc' } }, { code: 'asc' }],
    }),
  );
  return {
    branchId,
    academicYearId,
    sections: sections.map((section) => ({
      id: section.id,
      code: section.code,
      nameAr: section.nameAr,
      nameEn: section.nameEn,
      gradeId: section.gradeId,
      gradeCode: section.grade.code,
      gradeNameAr: section.grade.nameAr,
      gradeNameEn: section.grade.nameEn,
    })),
    grades: [
      ...new Map(
        sections.map((section) => [
          section.gradeId,
          {
            id: section.gradeId,
            code: section.grade.code,
            nameAr: section.grade.nameAr,
            nameEn: section.grade.nameEn,
          },
        ]),
      ).values(),
    ],
  };
}

function resolveHeaderMap(worksheet: ExcelJS.Worksheet): {
  columns: Map<string, number>;
  warnings: string[];
} {
  const columns = new Map<string, number>();
  const warnings: string[] = [];
  const columnCount = Math.max(worksheet.columnCount, REGISTRATION_FIELDS.length);
  for (let column = 1; column <= columnCount; column += 1) {
    const header = text(worksheet.getRow(1).getCell(column).value);
    if (!header) continue;
    const candidates = matchRegistrationHeader(header).sort((left, right) => {
      const leftField = REGISTRATION_FIELD_BY_ORDER.find((field) => field.key === left);
      const rightField = REGISTRATION_FIELD_BY_ORDER.find((field) => field.key === right);
      return (leftField?.order ?? 0) - (rightField?.order ?? 0);
    });
    const available = candidates.find((key) => !columns.has(key));
    if (available) {
      columns.set(available, column);
    } else if (candidates.length > 0) {
      warnings.push(header);
    }
  }
  if (warnings.length > 0) {
    throw new SecurityError(
      400,
      'ambiguous_import_headers',
      `Ambiguous or duplicate import headers: ${warnings.join(', ')}`,
      { ambiguousHeaders: warnings },
    );
  }
  const missingRequired = REGISTRATION_FIELDS.filter(
    (field) => field.required && !columns.has(field.key),
  ).map((field) => `${field.labelAr} / ${field.labelEn}`);
  if (missingRequired.length > 0) {
    throw new SecurityError(
      400,
      'invalid_import_headers',
      `Required import headers are missing: ${missingRequired.join(', ')}`,
      { missingRequired },
    );
  }
  return { columns, warnings };
}

function buildRowPayload(
  raw: Record<string, string>,
  importContext: ImportContext,
): {
  normalized: RegisterStudentInput | null;
  errors: RegistrationValidationError[];
  grade: string | null;
  section: string | null;
} {
  const errors: RegistrationValidationError[] = [];
  const add = (field: string, code: string, messageAr: string, messageEn: string): void => {
    errors.push({ field, code, messageAr, messageEn });
  };
  const studentName = raw.studentName?.trim() ?? '';
  const gender = normalizeGender(raw.gender);
  const nationalId = normalizeIdentifier(raw.nationalId);
  const birthDate = resolveRegistrationDateOfBirth(nationalId, raw.nonEgyptianBirthDate);
  const sectionText = raw.sectionId?.trim() ?? '';
  const gradeText = raw.gradeId?.trim() ?? '';
  const section = sectionText
    ? (matchLookup(importContext.sections, sectionText) ??
      importContext.sections.find((candidate) => candidate.id === sectionText))
    : undefined;
  let grade = gradeText
    ? (matchLookup(importContext.grades, gradeText) ??
      importContext.grades.find((candidate) => candidate.id === gradeText))
    : undefined;

  if (section && grade && section.gradeId !== grade.id) {
    add(
      'gradeId',
      'GRADE_SECTION_MISMATCH',
      'الصف الدراسي لا يطابق الشعبة المختارة.',
      'The grade does not match the selected section.',
    );
  }
  if (!section && sectionText) {
    add(
      'sectionId',
      'SECTION_NOT_FOUND',
      'الشعبة غير موجودة في الفرع والسنة الدراسية المحددين.',
      'The section was not found in the selected branch and academic year.',
    );
  }
  if (!section && !sectionText) {
    add('sectionId', 'REQUIRED', 'الشعبة مطلوبة.', 'Section is required.');
  }
  if (!grade && !gradeText && section) {
    grade = importContext.grades.find((candidate) => candidate.id === section?.gradeId);
  }
  if (!grade && gradeText) {
    add(
      'gradeId',
      'GRADE_NOT_FOUND',
      'الصف الدراسي غير موجود في الفرع والسنة الدراسية المحددين.',
      'The grade was not found in the selected branch and academic year.',
    );
  }
  if (!grade && !gradeText) {
    add('gradeId', 'REQUIRED', 'الصف الدراسي مطلوب.', 'Grade is required.');
  }

  const enrollmentDate = parseRegistrationDate(raw.enrollmentDate);
  const validation = validateRegistrationInput({
    nameAr: studentName,
    nameEn: studentName,
    gender,
    nationalId,
    nonEgyptianBirthDate: raw.nonEgyptianBirthDate,
    guardianNameAr: raw.guardianName,
    guardianNameEn: raw.guardianName,
    guardianPhone: raw.guardianPhone,
    guardianRelationship: raw.guardianRelationship,
    fatherNameAr: raw.fatherName,
    fatherNameEn: raw.fatherName,
    fatherPhone: raw.fatherPhone,
    motherNameAr: raw.motherName,
    motherNameEn: raw.motherName,
    motherPhone: raw.motherPhone,
    sectionId: section?.id ?? null,
    gradeId: grade?.id ?? null,
    enrollmentDate,
  });
  errors.push(...validation);
  if (errors.length > 0 || !section || !grade || !gender || !birthDate || !enrollmentDate) {
    return {
      normalized: null,
      errors,
      grade: grade ? grade.nameAr || grade.nameEn : gradeText || null,
      section: section ? section.nameAr || section.nameEn : sectionText || null,
    };
  }

  const normalized: RegisterStudentInput = {
    sectionId: section.id,
    gradeId: grade.id,
    enrollmentDate,
    enrollmentType: 'NEW',
    nameAr: studentName,
    nameEn: studentName,
    dateOfBirth: birthDate,
    placeOfBirth: normalizeIdentifier(raw.placeOfBirth),
    gender: gender as RegisterStudentInput['gender'],
    nationality: normalizeIdentifier(raw.originalNationality),
    address: null,
    phone: null,
    email: null,
    previousSchool: null,
    guardianNameEn: (raw.guardianName ?? '').trim(),
    guardianNameAr: (raw.guardianName ?? '').trim() || null,
    guardianPhone: (raw.guardianPhone ?? '').trim(),
    guardianEmail: null,
    guardianRelationship: (raw.guardianRelationship ?? '').trim() || null,
    notes: null,
    schoolStudentCode: normalizeIdentifier(raw.schoolStudentCode),
    nationalId,
    studentCode: normalizeIdentifier(raw.studentCode),
    registrationNumber: normalizeIdentifier(raw.registrationNumber),
    nonEgyptianBirthDate: parseRegistrationDate(raw.nonEgyptianBirthDate),
    originalNationality: normalizeIdentifier(raw.originalNationality),
    countryComingFrom: normalizeIdentifier(raw.countryComingFrom),
    otherNationality: normalizeIdentifier(raw.otherNationality),
    religion: normalizeIdentifier(raw.religion),
    registrationType: normalizeIdentifier(raw.registrationType),
    inclusionStatus: normalizeIdentifier(raw.inclusionStatus),
    educationalGovernorate: normalizeIdentifier(raw.educationalGovernorate),
    guardianshipReason: normalizeIdentifier(raw.guardianshipReason),
    chronicDiseases: normalizeIdentifier(raw.chronicDiseases),
    fatherNameEn: normalizeIdentifier(raw.fatherName),
    fatherNameAr: normalizeIdentifier(raw.fatherName),
    fatherNationalId: normalizeIdentifier(raw.fatherNationalId),
    fatherQualification: normalizeIdentifier(raw.fatherQualification),
    fatherOccupation: normalizeIdentifier(raw.fatherOccupation),
    fatherPhone: normalizeIdentifier(raw.fatherPhone),
    fatherAddress: normalizeIdentifier(raw.fatherAddress),
    motherNameEn: normalizeIdentifier(raw.motherName),
    motherNameAr: normalizeIdentifier(raw.motherName),
    motherNationalId: normalizeIdentifier(raw.motherNationalId),
    motherQualification: normalizeIdentifier(raw.motherQualification),
    motherOccupation: normalizeIdentifier(raw.motherOccupation),
    motherPhone: normalizeIdentifier(raw.motherPhone),
    motherAddress: normalizeIdentifier(raw.motherAddress),
    guardianNationalId: normalizeIdentifier(raw.guardianNationalId),
    guardianQualification: normalizeIdentifier(raw.guardianQualification),
    guardianOccupation: normalizeIdentifier(raw.guardianOccupation),
    guardianAddress: normalizeIdentifier(raw.guardianAddress),
    enrollmentRegistrationType: normalizeIdentifier(raw.enrollmentRegistrationType),
    enrollmentNote: normalizeIdentifier(raw.enrollmentNote),
    foreignLanguage: normalizeIdentifier(raw.foreignLanguage),
    secondLanguage: normalizeIdentifier(raw.secondLanguage),
    exemptions: normalizeIdentifier(raw.exemptions),
    specialization: normalizeIdentifier(raw.specialization),
  };
  return {
    normalized,
    errors: [],
    grade: grade.nameAr || grade.nameEn,
    section: section.nameAr || section.nameEn,
  };
}

function duplicateKey(row: RegisterStudentInput): string | null {
  return (
    row.nationalId || row.schoolStudentCode || row.studentCode || row.registrationNumber || null
  );
}

async function findExistingDuplicates(
  context: AuthContext,
  branchId: string,
  rows: ParsedRow[],
): Promise<Map<string, { id: string; reason: string }>> {
  const wanted = rows
    .map((row) => row.normalized)
    .filter((row): row is RegisterStudentInput => Boolean(row));
  const values = new Set<string>();
  for (const row of wanted) {
    for (const value of [
      row.nationalId,
      row.schoolStudentCode,
      row.studentCode,
      row.registrationNumber,
    ]) {
      if (value) values.add(value);
    }
  }
  if (values.size === 0) return new Map();
  const list = [...values];
  const found = new Map<string, { id: string; reason: string }>();
  for (let index = 0; index < list.length; index += 200) {
    const chunk = list.slice(index, index + 200);
    const students = await withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId,
          OR: [
            { nationalId: { in: chunk } },
            { schoolStudentCode: { in: chunk } },
            { studentCode: { in: chunk } },
            { registrationNumber: { in: chunk } },
          ],
        },
        select: {
          id: true,
          nationalId: true,
          schoolStudentCode: true,
          studentCode: true,
          registrationNumber: true,
        },
      }),
    );
    for (const student of students) {
      for (const [value, reason] of [
        [student.nationalId, 'nationalId'],
        [student.schoolStudentCode, 'schoolStudentCode'],
        [student.studentCode, 'studentCode'],
        [student.registrationNumber, 'registrationNumber'],
      ] as const) {
        if (value && chunk.includes(value)) found.set(value, { id: student.id, reason });
      }
    }
  }
  return found;
}

function rowView(row: {
  id: string;
  rowNumber: number;
  status: string;
  studentId: string | null;
  duplicateStudentId: string | null;
  duplicateReason: string | null;
  errorsJson: string | null;
  rawData: string;
}): StudentImportRowView {
  let raw: Record<string, string> = {};
  try {
    raw = JSON.parse(row.rawData) as Record<string, string>;
  } catch {
    raw = {};
  }
  let errors: RegistrationValidationError[] = [];
  try {
    errors = row.errorsJson ? (JSON.parse(row.errorsJson) as RegistrationValidationError[]) : [];
  } catch {
    errors = [];
  }
  return {
    id: row.id,
    rowNumber: row.rowNumber,
    status: row.status as StudentImportRowStatus,
    studentId: row.studentId,
    duplicateStudentId: row.duplicateStudentId,
    duplicateReason: row.duplicateReason,
    errors,
    name: raw.studentName || null,
    nationalId: raw.nationalId || null,
    grade: raw.gradeId || null,
    section: raw.sectionId || null,
  };
}

function batchView(batch: {
  id: string;
  fileName: string;
  status: string;
  branchId: string;
  branch: { nameEn: string; nameAr: string };
  academicYearId: string;
  academicYear: { name: string };
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  importedRows: number;
  forcedRows: number;
  skippedRows: number;
  failedRows: number;
  uploadedByUser?: { nameEn: string; nameAr: string | null } | null;
  createdAt: Date;
  completedAt: Date | null;
}): StudentImportBatchView {
  return {
    id: batch.id,
    fileName: batch.fileName,
    status: batch.status,
    branchId: batch.branchId,
    branchNameEn: batch.branch.nameEn,
    branchNameAr: batch.branch.nameAr,
    academicYearId: batch.academicYearId,
    academicYearName: batch.academicYear.name,
    totalRows: batch.totalRows,
    validRows: batch.validRows,
    invalidRows: batch.invalidRows,
    duplicateRows: batch.duplicateRows,
    importedRows: batch.importedRows,
    forcedRows: batch.forcedRows,
    skippedRows: batch.skippedRows,
    failedRows: batch.failedRows,
    uploadedByName: batch.uploadedByUser?.nameEn ?? batch.uploadedByUser?.nameAr ?? null,
    createdAt: batch.createdAt.toISOString(),
    completedAt: batch.completedAt?.toISOString() ?? null,
  };
}

const FORCE_IMPORT_PLACEHOLDER_DOB = new Date(Date.UTC(1900, 0, 1));

function parseRawData(value: string): Record<string, string> {
  try {
    return JSON.parse(value) as Record<string, string>;
  } catch {
    return {};
  }
}

function parseRowErrors(value: string | null): RegistrationValidationError[] {
  try {
    return value ? (JSON.parse(value) as RegistrationValidationError[]) : [];
  } catch {
    return [];
  }
}

async function forceImportStudentRow(
  context: AuthContext,
  batch: {
    id: string;
    branchId: string;
    academicYearId: string;
    academicYear: { startsOn: Date };
  },
  row: {
    id: string;
    rowNumber: number;
    rawData: string;
    errorsJson: string | null;
    duplicateStudentId: string | null;
    duplicateReason: string | null;
  },
): Promise<{ studentId: string; placeholders: string[] }> {
  const raw = parseRawData(row.rawData);
  const errors = parseRowErrors(row.errorsJson);
  const rawName = (raw.studentName ?? '').trim();
  if (!rawName) {
    throw badRequest(
      'Student name is required for force import',
      'force_import_student_name_required',
    );
  }
  const normalizedGender = normalizeGender(raw.gender);
  const nationalIdRaw = normalizeIdentifier(raw.nationalId);
  const validNationalId = nationalIdRaw && /^\d{14}$/.test(nationalIdRaw) ? nationalIdRaw : null;
  const birthDate = resolveRegistrationDateOfBirth(nationalIdRaw, raw.nonEgyptianBirthDate);
  const schoolStudentCode = normalizeIdentifier(raw.schoolStudentCode);
  const studentCode = normalizeIdentifier(raw.studentCode);
  const registrationNumber = normalizeIdentifier(raw.registrationNumber);

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const placeholders: string[] = [];
      if (!normalizedGender) placeholders.push('gender');
      if (!birthDate) placeholders.push('dateOfBirth');
      if (!validNationalId) placeholders.push('nationalId');

      const identifiers = [
        ...(validNationalId ? [{ nationalId: validNationalId }] : []),
        ...(schoolStudentCode ? [{ schoolStudentCode }] : []),
        ...(studentCode ? [{ studentCode }] : []),
        ...(registrationNumber ? [{ registrationNumber }] : []),
      ];
      const duplicate =
        identifiers.length > 0
          ? await tx.student.findFirst({
              where: {
                organizationId: context.user.organizationId,
                OR: identifiers,
              },
              select: { id: true },
            })
          : null;
      if (duplicate) placeholders.push('duplicateIdentifiers');
      const keepIdentifiers = duplicate === null;

      const settings = await ensureAdmissionSettings(tx, context.user.organizationId);
      const studentNumber = formatNumber(
        settings.studentPrefix,
        await nextSequence(tx, context.user.organizationId, 'STUDENT'),
        batch.academicYear.startsOn.getUTCFullYear(),
      );
      const created = await createStudentRecordInTransaction(tx, context, {
        branchId: batch.branchId,
        studentNumber,
        nameEn: rawName,
        nameAr: rawName,
        dateOfBirth: birthDate ?? FORCE_IMPORT_PLACEHOLDER_DOB,
        placeOfBirth: normalizeIdentifier(raw.placeOfBirth),
        gender: normalizedGender ?? 'UNSPECIFIED',
        nationality: normalizeIdentifier(raw.originalNationality),
        address: null,
        phone: null,
        email: null,
        previousSchool: null,
        schoolStudentCode: keepIdentifiers ? schoolStudentCode : null,
        nationalId: keepIdentifiers ? validNationalId : null,
        studentCode: keepIdentifiers ? studentCode : null,
        registrationNumber: keepIdentifiers ? registrationNumber : null,
        nonEgyptianBirthDate: parseRegistrationDate(raw.nonEgyptianBirthDate),
        originalNationality: normalizeIdentifier(raw.originalNationality),
        countryComingFrom: normalizeIdentifier(raw.countryComingFrom),
        otherNationality: normalizeIdentifier(raw.otherNationality),
        religion: normalizeIdentifier(raw.religion),
        registrationType: normalizeIdentifier(raw.registrationType),
        inclusionStatus: normalizeIdentifier(raw.inclusionStatus),
        educationalGovernorate: normalizeIdentifier(raw.educationalGovernorate),
        guardianshipReason: normalizeIdentifier(raw.guardianshipReason),
        chronicDiseases: normalizeIdentifier(raw.chronicDiseases),
        source: 'EXCEL_IMPORT',
        status: 'INACTIVE',
        statusReason:
          'Force-imported from Excel with validation errors; enrollment and guardian data pending correction.',
      });
      await tx.studentAdministrativeNote.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: batch.branchId,
          studentId: created.id,
          category: 'GENERAL',
          title: 'بيانات استيراد قسري / Forced import data',
          content: JSON.stringify({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            placeholders,
            errors,
            raw,
            duplicateStudentId: duplicate?.id ?? row.duplicateStudentId,
            duplicateReason: row.duplicateReason,
          }),
          confidentiality: 'NORMAL',
          authorId: context.user.id,
        },
      });
      await tx.auditLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: batch.branchId,
          actorType: 'USER',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.studentImportForced,
          entityType: 'Student',
          entityId: created.id,
          details: JSON.stringify({
            batchId: batch.id,
            rowNumber: row.rowNumber,
            placeholders,
            duplicateStudentId: duplicate?.id ?? null,
          }),
        },
      });
      return { studentId: created.id, placeholders };
    }),
  );
}

export async function previewStudentImport(
  context: AuthContext,
  input: { file: File; branchId: string; academicYearId: string },
): Promise<StudentImportPreview> {
  requirePermissionForService(context, 'student.profile.create');
  requirePermissionForService(context, 'student.profile.view');
  requirePermissionForService(context, 'guardian.manage');
  requirePermissionForService(context, 'enrollment.create');
  if (!input.file.name.toLowerCase().endsWith('.xlsx')) {
    throw badRequest('Only .xlsx Excel workbooks are supported', 'invalid_file_type');
  }
  if (input.file.size <= 0 || input.file.size > IMPORT_MAX_FILE_BYTES) {
    throw badRequest('The workbook must be between 1 byte and 5 MB', 'invalid_file_size');
  }
  const importContext = await loadImportContext(context, input.branchId, input.academicYearId);
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await input.file.arrayBuffer());
  } catch {
    throw badRequest('The Excel workbook could not be read', 'invalid_workbook');
  }
  const worksheet = workbook.getWorksheet('Students') ?? workbook.worksheets[0];
  if (!worksheet) throw badRequest('The workbook has no worksheet', 'invalid_workbook');
  const { columns, warnings } = resolveHeaderMap(worksheet);

  const parsed: ParsedRow[] = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const raw: Record<string, string> = {};
    for (const field of REGISTRATION_FIELD_BY_ORDER) {
      const column = columns.get(field.key);
      raw[field.key] = column ? cellValue(worksheet, rowNumber, column, field) : '';
    }
    if (!Object.values(raw).some((value) => value.trim().length > 0)) continue;
    if (parsed.length >= IMPORT_MAX_ROWS) {
      throw badRequest(
        `The workbook exceeds the ${IMPORT_MAX_ROWS}-row import limit`,
        'too_many_rows',
      );
    }
    const built = buildRowPayload(raw, importContext);
    parsed.push({
      rowNumber,
      raw,
      normalized: built.normalized,
      errors: built.errors,
      name: raw.studentName?.trim() || null,
      nationalId: raw.nationalId?.trim() || null,
      grade: built.grade,
      section: built.section,
    });
  }
  if (parsed.length === 0) {
    throw badRequest('The workbook contains no student rows', 'empty_workbook');
  }

  const existing = await findExistingDuplicates(context, input.branchId, parsed);
  const seen = new Map<string, number>();
  for (const row of parsed) {
    if (!row.normalized) continue;
    const key = duplicateKey(row.normalized);
    if (key) {
      const existingMatch = existing.get(key);
      if (existingMatch) {
        row.duplicateStudentId = existingMatch.id;
        row.duplicateReason = existingMatch.reason;
        continue;
      }
      const firstRow = seen.get(key);
      if (firstRow) {
        row.duplicateReason = `DUPLICATE_IN_FILE:${firstRow}`;
        continue;
      }
      seen.set(key, row.rowNumber);
    }
  }

  const validRows = parsed.filter((row) => row.normalized && !row.duplicateReason).length;
  const invalidRows = parsed.filter((row) => !row.normalized).length;
  const duplicateRows = parsed.filter((row) => row.normalized && row.duplicateReason).length;
  const fileName = path
    .basename(input.file.name)
    .replace(/[\u0000-\u001F]/g, '')
    .slice(0, 200);

  const batch = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.studentImportBatch.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId,
          fileName,
          status: 'PREVIEWED',
          totalRows: parsed.length,
          validRows,
          invalidRows,
          duplicateRows,
          uploadedBy: context.user.id,
        },
      });
      for (const row of parsed) {
        await tx.studentImportRow.create({
          data: {
            organizationId: context.user.organizationId,
            batchId: created.id,
            rowNumber: row.rowNumber,
            status: !row.normalized ? 'INVALID' : row.duplicateReason ? 'DUPLICATE' : 'VALID',
            duplicateStudentId: row.duplicateStudentId ?? null,
            duplicateReason: row.duplicateReason ?? null,
            errorsJson: row.errors.length > 0 ? JSON.stringify(row.errors) : null,
            rawData: JSON.stringify(row.raw),
            normalizedData: row.normalized ? JSON.stringify(row.normalized) : null,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          actorType: 'USER',
          actorId: context.user.id,
          action: 'student.import.previewed',
          entityType: 'StudentImportBatch',
          entityId: created.id,
          details: JSON.stringify({
            fileName,
            totalRows: parsed.length,
            validRows,
            invalidRows,
            duplicateRows,
          }),
        },
      });
      return tx.studentImportBatch.findUniqueOrThrow({
        where: { id: created.id },
        include: { branch: true, academicYear: true, uploadedByUser: true },
      });
    }),
  );
  const rows = await withSqliteRetry(() =>
    prisma.studentImportRow.findMany({
      where: { organizationId: context.user.organizationId, batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    }),
  );
  return {
    batch: batchView(batch),
    rows: rows.map(rowView),
    headerWarnings: warnings,
  };
}

export async function confirmStudentImport(
  context: AuthContext,
  input: { batchId: string; duplicateStrategy?: 'SKIP' | 'FAIL'; forceImport?: boolean },
): Promise<StudentImportConfirmResult> {
  requirePermissionForService(context, 'student.profile.create');
  requirePermissionForService(context, 'student.profile.view');
  requirePermissionForService(context, 'guardian.manage');
  requirePermissionForService(context, 'enrollment.create');
  const forceImport = input.forceImport === true;
  if (forceImport) requirePermissionForService(context, 'student.import.force');
  const batch = await withSqliteRetry(() =>
    prisma.studentImportBatch.findFirst({
      where: { id: input.batchId, organizationId: context.user.organizationId },
      include: { branch: true, academicYear: true, uploadedByUser: true },
    }),
  );
  if (!batch) throw notFound('Import batch was not found');
  await assertBranchAccess(context, batch.branchId);
  if (batch.status !== 'PREVIEWED') throw conflict('This import batch was already processed');
  const strategy = input.duplicateStrategy ?? 'SKIP';
  const rows = await withSqliteRetry(() =>
    prisma.studentImportRow.findMany({
      where: { organizationId: context.user.organizationId, batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    }),
  );
  const claimed = await withSqliteRetry(() =>
    prisma.studentImportBatch.updateMany({
      where: {
        id: batch.id,
        organizationId: context.user.organizationId,
        status: 'PREVIEWED',
      },
      data: { status: 'PROCESSING' },
    }),
  );
  if (claimed.count === 0) throw conflict('This import batch was already processed');
  let imported = 0;
  let forced = 0;
  let skipped = 0;
  let failed = 0;

  async function failRow(rowId: string, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : 'Import failed';
    await withSqliteRetry(() =>
      prisma.studentImportRow.update({
        where: { id: rowId },
        data: {
          status: 'FAILED',
          errorsJson: JSON.stringify([
            {
              field: 'row',
              code: 'IMPORT_FAILED',
              messageAr: 'تعذر استيراد الصف.',
              messageEn: message.slice(0, 300),
            },
          ]),
        },
      }),
    );
  }

  for (const row of rows) {
    if (row.status === 'DUPLICATE') {
      if (strategy === 'SKIP') {
        await withSqliteRetry(() =>
          prisma.studentImportRow.update({ where: { id: row.id }, data: { status: 'SKIPPED' } }),
        );
        skipped += 1;
      } else {
        await withSqliteRetry(() =>
          prisma.studentImportRow.update({ where: { id: row.id }, data: { status: 'FAILED' } }),
        );
        failed += 1;
      }
      continue;
    }
    if (forceImport && (row.status === 'INVALID' || !row.normalizedData)) {
      const raw = parseRawData(row.rawData);
      if (!(raw.studentName ?? '').trim()) {
        await withSqliteRetry(() =>
          prisma.studentImportRow.update({
            where: { id: row.id },
            data: {
              status: 'FAILED',
              errorsJson: JSON.stringify([
                {
                  field: 'studentName',
                  code: 'FORCE_IMPORT_NAME_REQUIRED',
                  messageAr: 'اسم الطالب مطلوب للاستيراد القسري.',
                  messageEn: 'Student name is required for force import.',
                },
              ]),
            },
          }),
        );
        failed += 1;
        continue;
      }
      try {
        const created = await forceImportStudentRow(context, batch, row);
        await withSqliteRetry(() =>
          prisma.studentImportRow.update({
            where: { id: row.id },
            data: { status: 'IMPORTED_WITH_ERRORS', studentId: created.studentId },
          }),
        );
        imported += 1;
        forced += 1;
      } catch (error) {
        await failRow(row.id, error);
        failed += 1;
      }
      continue;
    }
    if (row.status === 'INVALID') {
      failed += 1;
      continue;
    }
    if (!row.normalizedData) {
      await withSqliteRetry(() =>
        prisma.studentImportRow.update({
          where: { id: row.id },
          data: {
            status: 'FAILED',
            errorsJson: JSON.stringify([
              {
                field: 'row',
                code: 'MISSING_NORMALIZED_DATA',
                messageAr: 'لا توجد بيانات صالحة للاستيراد.',
                messageEn: 'No validated data is available for import.',
              },
            ]),
          },
        }),
      );
      failed += 1;
      continue;
    }
    try {
      const normalized = JSON.parse(row.normalizedData) as Record<string, unknown>;
      const payload = {
        ...normalized,
        dateOfBirth: new Date(String(normalized.dateOfBirth)),
        enrollmentDate: new Date(String(normalized.enrollmentDate)),
        nonEgyptianBirthDate: normalized.nonEgyptianBirthDate
          ? new Date(String(normalized.nonEgyptianBirthDate))
          : null,
      } as RegisterStudentInput;
      const created = await withSqliteRetry(() =>
        prisma.$transaction((tx) => registerStudentInTransaction(tx, context, payload)),
      );
      await withSqliteRetry(() =>
        prisma.studentImportRow.update({
          where: { id: row.id },
          data: { status: 'IMPORTED', studentId: created.id },
        }),
      );
      imported += 1;
    } catch (error) {
      if (forceImport) {
        try {
          const created = await forceImportStudentRow(context, batch, row);
          await withSqliteRetry(() =>
            prisma.studentImportRow.update({
              where: { id: row.id },
              data: { status: 'IMPORTED_WITH_ERRORS', studentId: created.studentId },
            }),
          );
          imported += 1;
          forced += 1;
          continue;
        } catch (forceError) {
          await failRow(row.id, forceError);
          failed += 1;
          continue;
        }
      }
      await failRow(row.id, error);
      failed += 1;
    }
  }
  const finalStatus =
    imported === 0 && failed > 0
      ? 'FAILED'
      : failed > 0 || skipped > 0 || forced > 0
        ? 'PARTIAL'
        : 'COMPLETED';
  const updated = await withSqliteRetry(() =>
    prisma.studentImportBatch.update({
      where: { id: batch.id },
      data: {
        status: finalStatus,
        importedRows: imported,
        forcedRows: forced,
        skippedRows: skipped,
        failedRows: failed,
        completedAt: new Date(),
      },
      include: { branch: true, academicYear: true, uploadedByUser: true },
    }),
  );
  await withSqliteRetry(() =>
    prisma.auditLog.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: batch.branchId,
        actorType: 'USER',
        actorId: context.user.id,
        action: 'student.import.confirmed',
        entityType: 'StudentImportBatch',
        entityId: batch.id,
        details: JSON.stringify({
          imported,
          forced,
          skipped,
          failed,
          forceImport,
          status: finalStatus,
        }),
      },
    }),
  );
  const finalRows = await withSqliteRetry(() =>
    prisma.studentImportRow.findMany({
      where: { organizationId: context.user.organizationId, batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    }),
  );
  return { batch: batchView(updated), rows: finalRows.map(rowView) };
}

export async function listStudentImportBatches(
  context: AuthContext,
  options: { page?: number; pageSize?: number } = {},
): Promise<{ items: StudentImportBatchView[]; total: number; page: number; pageSize: number }> {
  requirePermissionForService(context, 'student.profile.view');
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 10));
  const where = {
    organizationId: context.user.organizationId,
    ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
  };
  const [total, batches] = await Promise.all([
    withSqliteRetry(() => prisma.studentImportBatch.count({ where })),
    withSqliteRetry(() =>
      prisma.studentImportBatch.findMany({
        where,
        include: { branch: true, academicYear: true, uploadedByUser: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
  ]);
  return { items: batches.map(batchView), total, page, pageSize };
}

export async function getStudentImportBatch(
  context: AuthContext,
  batchId: string,
): Promise<StudentImportConfirmResult> {
  requirePermissionForService(context, 'student.profile.view');
  const batch = await withSqliteRetry(() =>
    prisma.studentImportBatch.findFirst({
      where: { id: batchId, organizationId: context.user.organizationId },
      include: { branch: true, academicYear: true, uploadedByUser: true },
    }),
  );
  if (!batch) throw notFound('Import batch was not found');
  await assertBranchAccess(context, batch.branchId);
  const rows = await withSqliteRetry(() =>
    prisma.studentImportRow.findMany({
      where: { organizationId: context.user.organizationId, batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    }),
  );
  return { batch: batchView(batch), rows: rows.map(rowView) };
}

export async function buildStudentImportResults(
  context: AuthContext,
  batchId: string,
): Promise<{ buffer: Buffer; fileName: string }> {
  const result = await getStudentImportBatch(context, batchId);
  const workbook = new ExcelJS.Workbook();
  const summary = workbook.addWorksheet('Summary', { views: [{ rightToLeft: true }] });
  summary.addRow(['Batch', result.batch.fileName]);
  summary.addRow(['Status', result.batch.status]);
  summary.addRow(['Branch', result.batch.branchNameAr || result.batch.branchNameEn]);
  summary.addRow(['Academic year', result.batch.academicYearName]);
  summary.addRow(['Total', result.batch.totalRows]);
  summary.addRow(['Valid', result.batch.validRows]);
  summary.addRow(['Invalid', result.batch.invalidRows]);
  summary.addRow(['Duplicate', result.batch.duplicateRows]);
  summary.addRow(['Imported', result.batch.importedRows]);
  summary.addRow(['Forced import', result.batch.forcedRows]);
  summary.addRow(['Skipped', result.batch.skippedRows]);
  summary.addRow(['Failed', result.batch.failedRows]);
  summary.getColumn(1).width = 24;
  summary.getColumn(2).width = 48;

  const rows = workbook.addWorksheet('Rows', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
  });
  rows.addRow([
    'Row',
    'Status',
    'Student name',
    'National ID',
    'Grade',
    'Section',
    'Errors',
    'Duplicate reason',
  ]);
  for (const row of result.rows) {
    rows.addRow([
      row.rowNumber,
      row.status,
      row.name ?? '',
      row.nationalId ?? '',
      row.grade ?? '',
      row.section ?? '',
      row.errors.map((error) => `${error.field}: ${error.messageAr}`).join(' | '),
      row.duplicateReason ?? '',
    ]);
  }
  rows.getRow(1).font = { bold: true };
  for (let column = 1; column <= 8; column += 1) {
    rows.getColumn(column).width = column === 7 ? 60 : 22;
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer as ArrayBuffer),
    fileName: `student-import-results-${batchId}.xlsx`,
  };
}
