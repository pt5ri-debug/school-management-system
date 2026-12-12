import 'server-only';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { Prisma } from '@/src/generated/prisma/client';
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
  type TransactionClient,
} from './shared';
import { IMPORT_MAX_FILE_BYTES, IMPORT_MAX_ROWS } from './import-template';
import {
  ALL_REGISTRATION_FIELDS,
  ALL_REGISTRATION_FIELD_BY_ORDER,
  REGISTRATION_FIELDS,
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
import {
  createStudentRecordInTransaction,
  findOrCreateGuardianInTransaction,
  linkGuardianInTransaction,
} from './people';
import { createEnrollmentInTransaction } from './enrollments';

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

function matchLookup<
  T extends {
    id: string;
    code: string;
    nameAr: string;
    nameEn: string;
    gradeNameAr?: string;
    gradeNameEn?: string;
  },
>(items: T[], value: string): T | undefined {
  const wanted = normalizeLookup(value);
  if (!wanted) return undefined;
  return items.find((item) => {
    const candidates = [
      item.id,
      item.code,
      item.nameAr,
      item.nameEn,
      `${item.nameAr} (${item.code})`,
      `${item.nameEn} (${item.code})`,
      ...(item.gradeNameAr ? [`${item.nameAr} (${item.code}) - ${item.gradeNameAr}`] : []),
      ...(item.gradeNameEn ? [`${item.nameEn} (${item.code}) - ${item.gradeNameEn}`] : []),
    ];
    return candidates.some((candidate) => normalizeLookup(candidate) === wanted);
  });
}

function normalizeEnrollmentType(value: string | null | undefined): 'NEW' | 'TRANSFER' {
  const normalized = (value ?? '').trim().toUpperCase();
  return ['TRANSFER', 'تحويل', 'نقل'].includes(normalized) ? 'TRANSFER' : 'NEW';
}

function guardianDisplayName(value: string | null | undefined): string | null {
  return normalizeIdentifier(value);
}

function hasAnyValue(values: Array<string | null | undefined>): boolean {
  return values.some((value) => Boolean(value?.trim()));
}

function resolveSectionAndGrade(
  raw: Record<string, string>,
  importContext: ImportContext,
): {
  section: ImportContext['sections'][number] | undefined;
  grade: ImportContext['grades'][number] | undefined;
  sectionText: string;
  gradeText: string;
} {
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
  if (!grade && gradeText) {
    const sectionMatch = matchLookup(importContext.sections, gradeText);
    if (sectionMatch) {
      grade = importContext.grades.find((candidate) => candidate.id === sectionMatch.gradeId);
    }
  }
  if (!grade && section) {
    grade = importContext.grades.find((candidate) => candidate.id === section.gradeId);
  }
  return { section, grade, sectionText, gradeText };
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
  const ambiguous: string[] = [];
  const ignored: string[] = [];
  const columnCount = Math.max(worksheet.columnCount, ALL_REGISTRATION_FIELDS.length);
  for (let column = 1; column <= columnCount; column += 1) {
    const header = text(worksheet.getRow(1).getCell(column).value);
    if (!header) continue;
    const candidates = matchRegistrationHeader(header).sort((left, right) => {
      const leftField = ALL_REGISTRATION_FIELD_BY_ORDER.find((field) => field.key === left);
      const rightField = ALL_REGISTRATION_FIELD_BY_ORDER.find((field) => field.key === right);
      return (leftField?.order ?? 0) - (rightField?.order ?? 0);
    });
    const available = candidates.find((key) => !columns.has(key));
    if (available) {
      columns.set(available, column);
    } else if (candidates.length > 0) {
      ambiguous.push(header);
    } else {
      ignored.push(header);
    }
  }
  if (ambiguous.length > 0) {
    throw new SecurityError(
      400,
      'ambiguous_import_headers',
      `Ambiguous or duplicate import headers: ${ambiguous.join(', ')}`,
      { ambiguousHeaders: ambiguous },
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
  return { columns, warnings: ignored };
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
  const { section, grade, sectionText, gradeText } = resolveSectionAndGrade(raw, importContext);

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
    enrollmentType: normalizeEnrollmentType(raw.enrollmentType),
    nameAr: studentName,
    nameEn: studentName,
    dateOfBirth: birthDate,
    placeOfBirth: normalizeIdentifier(raw.placeOfBirth),
    gender: gender as RegisterStudentInput['gender'],
    nationality: normalizeIdentifier(raw.originalNationality),
    address: normalizeIdentifier(raw.address),
    phone: normalizeIdentifier(raw.phone),
    email: normalizeIdentifier(raw.email)?.toLowerCase() ?? null,
    previousSchool: normalizeIdentifier(raw.previousSchool),
    guardianNameEn: (raw.guardianName ?? '').trim(),
    guardianNameAr: (raw.guardianName ?? '').trim() || null,
    guardianPhone: (raw.guardianPhone ?? '').trim(),
    guardianEmail: normalizeIdentifier(raw.guardianEmail)?.toLowerCase() ?? null,
    guardianRelationship: (raw.guardianRelationship ?? '').trim() || null,
    notes: normalizeIdentifier(raw.notes),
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

type ExistingStudentRecord = Prisma.StudentGetPayload<{ include: { personProfile: true } }>;

function addPlaceholder(placeholders: string[], value: string): void {
  if (!placeholders.includes(value)) placeholders.push(value);
}

async function linkImportedGuardians(
  tx: TransactionClient,
  context: AuthContext,
  student: { id: string; branchId: string; personProfileId: string },
  raw: Record<string, string>,
  branchId: string,
  placeholders: string[],
): Promise<string[]> {
  const fatherName = guardianDisplayName(raw.fatherName);
  const motherName = guardianDisplayName(raw.motherName);
  const legalGuardianName = guardianDisplayName(raw.guardianName);
  const hasFatherData = hasAnyValue([
    raw.fatherName,
    raw.fatherNationalId,
    raw.fatherQualification,
    raw.fatherOccupation,
    raw.fatherPhone,
    raw.fatherAddress,
  ]);
  const hasMotherData = hasAnyValue([
    raw.motherName,
    raw.motherNationalId,
    raw.motherQualification,
    raw.motherOccupation,
    raw.motherPhone,
    raw.motherAddress,
  ]);
  const hasGuardianData = hasAnyValue([
    raw.guardianName,
    raw.guardianRelationship,
    raw.guardianNationalId,
    raw.guardianQualification,
    raw.guardianOccupation,
    raw.guardianPhone,
    raw.guardianEmail,
    raw.guardianAddress,
  ]);
  if (hasFatherData && !fatherName) addPlaceholder(placeholders, 'fatherName');
  if (hasMotherData && !motherName) addPlaceholder(placeholders, 'motherName');
  if (hasGuardianData && !legalGuardianName) addPlaceholder(placeholders, 'guardianName');

  const linkedGuardians: string[] = [];
  if (fatherName) {
    const father = await findOrCreateGuardianInTransaction(tx, context, {
      branchId,
      nameEn: fatherName,
      nameAr: fatherName,
      nationalId: normalizeIdentifier(raw.fatherNationalId),
      qualification: normalizeIdentifier(raw.fatherQualification),
      occupation: normalizeIdentifier(raw.fatherOccupation),
      phone: normalizeIdentifier(raw.fatherPhone),
      address: normalizeIdentifier(raw.fatherAddress),
      relationship: 'FATHER',
    });
    await linkGuardianInTransaction(tx, context, student, father, {
      relationship: 'FATHER',
      isPrimary: !legalGuardianName,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
    linkedGuardians.push('father');
  }

  if (motherName) {
    const mother = await findOrCreateGuardianInTransaction(tx, context, {
      branchId,
      nameEn: motherName,
      nameAr: motherName,
      nationalId: normalizeIdentifier(raw.motherNationalId),
      qualification: normalizeIdentifier(raw.motherQualification),
      occupation: normalizeIdentifier(raw.motherOccupation),
      phone: normalizeIdentifier(raw.motherPhone),
      address: normalizeIdentifier(raw.motherAddress),
      relationship: 'MOTHER',
    });
    await linkGuardianInTransaction(tx, context, student, mother, {
      relationship: 'MOTHER',
      isPrimary: !legalGuardianName && !fatherName,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
    linkedGuardians.push('mother');
  }

  if (legalGuardianName) {
    const guardian = await findOrCreateGuardianInTransaction(tx, context, {
      branchId,
      nameEn: legalGuardianName,
      nameAr: legalGuardianName,
      nationalId: normalizeIdentifier(raw.guardianNationalId),
      qualification: normalizeIdentifier(raw.guardianQualification),
      occupation: normalizeIdentifier(raw.guardianOccupation),
      phone: normalizeIdentifier(raw.guardianPhone),
      email: normalizeIdentifier(raw.guardianEmail)?.toLowerCase() ?? null,
      address: normalizeIdentifier(raw.guardianAddress),
      relationship: normalizeIdentifier(raw.guardianRelationship),
    });
    await linkGuardianInTransaction(tx, context, student, guardian, {
      relationship: normalizeIdentifier(raw.guardianRelationship) || 'LEGAL_GUARDIAN',
      isPrimary: true,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
    linkedGuardians.push('guardian');
  }
  if (linkedGuardians.length === 0) addPlaceholder(placeholders, 'guardian');
  return linkedGuardians;
}

async function enrichExistingStudentFromImport(
  tx: TransactionClient,
  existing: ExistingStudentRecord,
  raw: Record<string, string>,
  normalizedGender: string | null,
  birthDate: Date | null,
  rawName: string,
): Promise<string[]> {
  const updatedFields: string[] = [];
  const data: Prisma.StudentUncheckedUpdateInput = {};
  const set = (field: string, current: unknown, value: string | Date | null): void => {
    if (!current && value) {
      (data as Record<string, unknown>)[field] = value;
      updatedFields.push(field);
    }
  };

  set('schoolStudentCode', existing.schoolStudentCode, normalizeIdentifier(raw.schoolStudentCode));
  set('nationalId', existing.nationalId, normalizeIdentifier(raw.nationalId));
  set('studentCode', existing.studentCode, normalizeIdentifier(raw.studentCode));
  set(
    'registrationNumber',
    existing.registrationNumber,
    normalizeIdentifier(raw.registrationNumber),
  );
  set('placeOfBirth', existing.placeOfBirth, normalizeIdentifier(raw.placeOfBirth));
  set('nationality', existing.nationality, normalizeIdentifier(raw.originalNationality));
  set('address', existing.address, normalizeIdentifier(raw.address));
  set('phone', existing.phone, normalizeIdentifier(raw.phone));
  set('email', existing.email, normalizeIdentifier(raw.email)?.toLowerCase() ?? null);
  set('previousSchool', existing.previousSchool, normalizeIdentifier(raw.previousSchool));
  set(
    'nonEgyptianBirthDate',
    existing.nonEgyptianBirthDate,
    parseRegistrationDate(raw.nonEgyptianBirthDate),
  );
  set(
    'originalNationality',
    existing.originalNationality,
    normalizeIdentifier(raw.originalNationality),
  );
  set('countryComingFrom', existing.countryComingFrom, normalizeIdentifier(raw.countryComingFrom));
  set('otherNationality', existing.otherNationality, normalizeIdentifier(raw.otherNationality));
  set('religion', existing.religion, normalizeIdentifier(raw.religion));
  set('registrationType', existing.registrationType, normalizeIdentifier(raw.registrationType));
  set('inclusionStatus', existing.inclusionStatus, normalizeIdentifier(raw.inclusionStatus));
  set(
    'educationalGovernorate',
    existing.educationalGovernorate,
    normalizeIdentifier(raw.educationalGovernorate),
  );
  set(
    'guardianshipReason',
    existing.guardianshipReason,
    normalizeIdentifier(raw.guardianshipReason),
  );
  set('chronicDiseases', existing.chronicDiseases, normalizeIdentifier(raw.chronicDiseases));
  if (birthDate && existing.dateOfBirth.getTime() === FORCE_IMPORT_PLACEHOLDER_DOB.getTime()) {
    data.dateOfBirth = birthDate;
    updatedFields.push('dateOfBirth');
  }
  if (normalizedGender && existing.gender === 'UNSPECIFIED') {
    data.gender = normalizedGender;
    updatedFields.push('gender');
  }
  if (Object.keys(data).length > 0) {
    await tx.student.update({ where: { id: existing.id }, data });
  }
  if (!existing.personProfile.nameAr?.trim() && rawName) {
    await tx.personProfile.update({
      where: { id: existing.personProfileId },
      data: { nameAr: rawName },
    });
    updatedFields.push('nameAr');
  }
  return updatedFields;
}

async function recordForcedImport(
  tx: TransactionClient,
  context: AuthContext,
  input: {
    batchId: string;
    branchId: string;
    studentId: string;
    rowNumber: number;
    placeholders: string[];
    errors: RegistrationValidationError[];
    raw: Record<string, string>;
    duplicateStudentId: string | null;
    duplicateReason: string | null;
    linkedGuardians: string[];
    matchedExistingStudentId: string | null;
    updatedFields: string[];
    enrollment: {
      sectionId: string;
      sectionName: string;
      gradeId: string;
      enrollmentDate: string;
      enrollmentType: string;
    } | null;
  },
): Promise<void> {
  await tx.studentAdministrativeNote.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      studentId: input.studentId,
      category: 'GENERAL',
      title: 'بيانات استيراد قسري / Forced import data',
      content: JSON.stringify({
        batchId: input.batchId,
        rowNumber: input.rowNumber,
        placeholders: input.placeholders,
        errors: input.errors,
        raw: input.raw,
        duplicateStudentId: input.duplicateStudentId,
        duplicateReason: input.duplicateReason,
        linkedGuardians: input.linkedGuardians,
        matchedExistingStudentId: input.matchedExistingStudentId,
        updatedFields: input.updatedFields,
        enrollment: input.enrollment,
      }),
      confidentiality: 'NORMAL',
      authorId: context.user.id,
    },
  });
  await tx.auditLog.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      actorType: 'USER',
      actorId: context.user.id,
      action: SECURITY_AUDIT_ACTIONS.studentImportForced,
      entityType: 'Student',
      entityId: input.studentId,
      details: JSON.stringify({
        batchId: input.batchId,
        rowNumber: input.rowNumber,
        placeholders: input.placeholders,
        duplicateStudentId: input.duplicateStudentId,
        linkedGuardians: input.linkedGuardians,
        matchedExistingStudentId: input.matchedExistingStudentId,
        updatedFields: input.updatedFields,
        enrollmentPending: input.enrollment !== null,
      }),
    },
  });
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
  importContext: ImportContext,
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
  const { section, grade } = resolveSectionAndGrade(raw, importContext);
  const enrollmentDate = parseRegistrationDate(raw.enrollmentDate);
  const enrollmentType = normalizeEnrollmentType(raw.enrollmentType);
  const canEnroll = Boolean(section && grade && enrollmentDate);

  const base = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const placeholders: string[] = [];
      if (!normalizedGender) placeholders.push('gender');
      if (!birthDate) placeholders.push('dateOfBirth');
      if (!validNationalId) placeholders.push('nationalId');
      if (!canEnroll) placeholders.push('enrollment');

      const identifiers = [
        ...(validNationalId ? [{ nationalId: validNationalId }] : []),
        ...(schoolStudentCode ? [{ schoolStudentCode }] : []),
        ...(studentCode ? [{ studentCode }] : []),
        ...(registrationNumber ? [{ registrationNumber }] : []),
      ];
      const matches =
        identifiers.length > 0
          ? await tx.student.findMany({
              where: {
                organizationId: context.user.organizationId,
                OR: identifiers,
              },
              include: { personProfile: true },
              take: 20,
            })
          : [];
      if (matches.length > 1) {
        throw conflict(
          'The imported identifiers match more than one student; correct the file',
          'ambiguous_import_identifiers',
        );
      }
      const existing = matches[0] ?? null;
      if (existing && existing.branchId !== batch.branchId) {
        throw conflict(
          'The matching student belongs to another branch; import in that branch',
          'existing_student_other_branch',
        );
      }

      let target: ExistingStudentRecord;
      let updatedFields: string[] = [];
      let matchedExistingStudentId: string | null = null;
      if (existing) {
        target = existing;
        matchedExistingStudentId = existing.id;
        updatedFields = await enrichExistingStudentFromImport(
          tx,
          existing,
          raw,
          normalizedGender,
          birthDate,
          rawName,
        );
      } else {
        const settings = await ensureAdmissionSettings(tx, context.user.organizationId);
        const studentNumber = formatNumber(
          settings.studentPrefix,
          await nextSequence(tx, context.user.organizationId, 'STUDENT'),
          batch.academicYear.startsOn.getUTCFullYear(),
        );
        target = await createStudentRecordInTransaction(tx, context, {
          branchId: batch.branchId,
          studentNumber,
          nameEn: rawName,
          nameAr: rawName,
          dateOfBirth: birthDate ?? FORCE_IMPORT_PLACEHOLDER_DOB,
          placeOfBirth: normalizeIdentifier(raw.placeOfBirth),
          gender: normalizedGender ?? 'UNSPECIFIED',
          nationality: normalizeIdentifier(raw.originalNationality),
          address: normalizeIdentifier(raw.address),
          phone: normalizeIdentifier(raw.phone),
          email: normalizeIdentifier(raw.email)?.toLowerCase() ?? null,
          previousSchool: normalizeIdentifier(raw.previousSchool),
          schoolStudentCode,
          nationalId: validNationalId,
          studentCode,
          registrationNumber,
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
            'Force-imported from Excel with validation errors; review and complete data.',
        });
      }

      const linkedGuardians = await linkImportedGuardians(
        tx,
        context,
        target,
        raw,
        batch.branchId,
        placeholders,
      );
      await recordForcedImport(tx, context, {
        batchId: batch.id,
        branchId: batch.branchId,
        studentId: target.id,
        rowNumber: row.rowNumber,
        placeholders,
        errors,
        raw,
        duplicateStudentId: existing?.id ?? row.duplicateStudentId,
        duplicateReason: row.duplicateReason,
        linkedGuardians,
        matchedExistingStudentId,
        updatedFields,
        enrollment:
          section && grade && enrollmentDate
            ? {
                sectionId: section.id,
                sectionName: section.nameAr || section.nameEn,
                gradeId: grade.id,
                enrollmentDate: enrollmentDate.toISOString(),
                enrollmentType,
              }
            : null,
      });
      return { studentId: target.id, placeholders };
    }),
  );

  if (!canEnroll || !section || !enrollmentDate) return base;

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await tx.student.findFirstOrThrow({
          where: { id: base.studentId, organizationId: context.user.organizationId },
          select: { status: true },
        });
        const activeEnrollment = await tx.studentEnrollment.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentId: base.studentId,
            status: 'ACTIVE',
          },
          select: {
            id: true,
            academicYearId: true,
            enrollmentRegistrationType: true,
            enrollmentNote: true,
            foreignLanguage: true,
            secondLanguage: true,
            exemptions: true,
            specialization: true,
            notes: true,
          },
        });
        if (activeEnrollment) {
          if (activeEnrollment.academicYearId !== importContext.academicYearId) {
            throw conflict(
              'The student already has an active enrollment in another academic year',
              'active_enrollment_other_year',
            );
          }
          const enrollmentData: Prisma.StudentEnrollmentUncheckedUpdateInput = {};
          if (
            !activeEnrollment.enrollmentRegistrationType &&
            normalizeIdentifier(raw.enrollmentRegistrationType)
          ) {
            enrollmentData.enrollmentRegistrationType = normalizeIdentifier(
              raw.enrollmentRegistrationType,
            );
          }
          if (!activeEnrollment.enrollmentNote && normalizeIdentifier(raw.enrollmentNote)) {
            enrollmentData.enrollmentNote = normalizeIdentifier(raw.enrollmentNote);
          }
          if (!activeEnrollment.foreignLanguage && normalizeIdentifier(raw.foreignLanguage)) {
            enrollmentData.foreignLanguage = normalizeIdentifier(raw.foreignLanguage);
          }
          if (!activeEnrollment.secondLanguage && normalizeIdentifier(raw.secondLanguage)) {
            enrollmentData.secondLanguage = normalizeIdentifier(raw.secondLanguage);
          }
          if (!activeEnrollment.exemptions && normalizeIdentifier(raw.exemptions)) {
            enrollmentData.exemptions = normalizeIdentifier(raw.exemptions);
          }
          if (!activeEnrollment.specialization && normalizeIdentifier(raw.specialization)) {
            enrollmentData.specialization = normalizeIdentifier(raw.specialization);
          }
          if (!activeEnrollment.notes && normalizeIdentifier(raw.notes)) {
            enrollmentData.notes = normalizeIdentifier(raw.notes);
          }
          if (Object.keys(enrollmentData).length > 0) {
            await tx.studentEnrollment.update({
              where: { id: activeEnrollment.id },
              data: enrollmentData,
            });
          }
          return;
        }
        if (!['ACTIVE', 'INACTIVE'].includes(student.status)) {
          throw conflict(
            'The student status does not allow force enrollment',
            'force_enrollment_status',
          );
        }
        if (student.status !== 'ACTIVE') {
          await tx.student.update({
            where: { id: base.studentId },
            data: { status: 'ACTIVE' },
          });
          await tx.studentStatusHistory.create({
            data: {
              organizationId: context.user.organizationId,
              studentId: base.studentId,
              fromStatus: student.status,
              toStatus: 'ACTIVE',
              reason: 'Force import enrollment',
              changedBy: context.user.id,
            },
          });
        }
        await createEnrollmentInTransaction(
          tx,
          context,
          {
            studentId: base.studentId,
            sectionId: section.id,
            enrollmentDate,
            enrollmentType,
            notes: normalizeIdentifier(raw.notes),
            enrollmentRegistrationType: normalizeIdentifier(raw.enrollmentRegistrationType),
            enrollmentNote: normalizeIdentifier(raw.enrollmentNote),
            foreignLanguage: normalizeIdentifier(raw.foreignLanguage),
            secondLanguage: normalizeIdentifier(raw.secondLanguage),
            exemptions: normalizeIdentifier(raw.exemptions),
            specialization: normalizeIdentifier(raw.specialization),
          },
          { skipPermission: true },
        );
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Enrollment failed';
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.studentAdministrativeNote.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: batch.branchId,
            studentId: base.studentId,
            category: 'GENERAL',
            title: 'تعذر قيد الطالب / Enrollment failed',
            content: JSON.stringify({
              batchId: batch.id,
              rowNumber: row.rowNumber,
              enrollmentError: message,
              enrollment: {
                sectionId: section.id,
                sectionName: section.nameAr || section.nameEn,
                gradeId: grade?.id ?? null,
                enrollmentDate: enrollmentDate.toISOString(),
                enrollmentType,
                enrollmentRegistrationType: normalizeIdentifier(raw.enrollmentRegistrationType),
                enrollmentNote: normalizeIdentifier(raw.enrollmentNote),
                foreignLanguage: normalizeIdentifier(raw.foreignLanguage),
                secondLanguage: normalizeIdentifier(raw.secondLanguage),
                exemptions: normalizeIdentifier(raw.exemptions),
                specialization: normalizeIdentifier(raw.specialization),
              },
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
            entityId: base.studentId,
            details: JSON.stringify({
              batchId: batch.id,
              rowNumber: row.rowNumber,
              enrollmentFailed: true,
              enrollmentError: message.slice(0, 300),
            }),
          },
        });
      }),
    );
    return { studentId: base.studentId, placeholders: [...base.placeholders, 'enrollment'] };
  }

  return base;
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
    for (const field of ALL_REGISTRATION_FIELD_BY_ORDER) {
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
  const importContext = await loadImportContext(context, batch.branchId, batch.academicYearId);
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
    if (
      forceImport &&
      (row.status === 'DUPLICATE' || row.status === 'INVALID' || !row.normalizedData)
    ) {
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
        const created = await forceImportStudentRow(context, batch, row, importContext);
        await withSqliteRetry(() =>
          prisma.studentImportRow.update({
            where: { id: row.id },
            data: {
              status: row.errorsJson ? 'IMPORTED_WITH_ERRORS' : 'IMPORTED',
              studentId: created.studentId,
            },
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
          const created = await forceImportStudentRow(context, batch, row, importContext);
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
