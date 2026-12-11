export interface RegistrationValidationError {
  field: string;
  code: string;
  messageAr: string;
  messageEn: string;
}

export interface RegistrationValidationInput {
  nameAr?: string | null;
  nameEn?: string | null;
  gender?: string | null;
  nationalId?: string | null;
  nonEgyptianBirthDate?: string | Date | null;
  guardianNameAr?: string | null;
  guardianNameEn?: string | null;
  guardianPhone?: string | null;
  guardianRelationship?: string | null;
  fatherNameAr?: string | null;
  fatherNameEn?: string | null;
  fatherPhone?: string | null;
  motherNameAr?: string | null;
  motherNameEn?: string | null;
  motherPhone?: string | null;
  sectionId?: string | null;
  gradeId?: string | null;
  enrollmentDate?: string | Date | null;
}

function present(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

export function normalizeIdentifier(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function normalizeGender(value: string | null | undefined): string | null {
  const normalized = (value ?? '').trim().toUpperCase();
  if (!normalized) return null;
  if (['MALE', 'M', 'BOY', 'ذكر', 'ولد', '1'].includes(normalized)) return 'MALE';
  if (['FEMALE', 'F', 'GIRL', 'أنثى', 'انثى', 'بنت', '0', '2'].includes(normalized)) {
    return 'FEMALE';
  }
  if (['UNSPECIFIED', 'غير محدد'].includes(normalized)) return 'UNSPECIFIED';
  return null;
}

export function deriveDateOfBirthFromNationalId(
  nationalId: string | null | undefined,
): Date | null {
  const value = normalizeIdentifier(nationalId);
  if (!value || !/^\d{14}$/.test(value)) return null;
  const century = value[0];
  const year = Number(value.slice(1, 3));
  const month = Number(value.slice(3, 5));
  const day = Number(value.slice(5, 7));
  if (!['2', '3'].includes(century ?? '')) return null;
  const fullYear = (century === '2' ? 1900 : 2000) + year;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  if (
    date.getUTCFullYear() !== fullYear ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function parseRegistrationDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T00:00:00.000Z`)
    : new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveRegistrationDateOfBirth(
  nationalId: string | null | undefined,
  nonEgyptianBirthDate: string | Date | null | undefined,
): Date | null {
  return deriveDateOfBirthFromNationalId(nationalId) ?? parseRegistrationDate(nonEgyptianBirthDate);
}

export function validateRegistrationInput(
  input: RegistrationValidationInput,
): RegistrationValidationError[] {
  const errors: RegistrationValidationError[] = [];
  const add = (field: string, code: string, messageAr: string, messageEn: string): void => {
    errors.push({ field, code, messageAr, messageEn });
  };

  if (!present(input.nameAr) && !present(input.nameEn)) {
    add('studentName', 'REQUIRED', 'اسم الطالب مطلوب.', 'Student name is required.');
  }
  if (!normalizeGender(input.gender)) {
    add('gender', 'REQUIRED', 'اختر النوع.', 'Select a gender.');
  }
  const nationalId = normalizeIdentifier(input.nationalId);
  if (nationalId && !/^\d{14}$/.test(nationalId)) {
    add(
      'nationalId',
      'INVALID_NATIONAL_ID',
      'الرقم القومي يجب أن يكون 14 رقمًا.',
      'National ID must be 14 digits.',
    );
  }
  if (!resolveRegistrationDateOfBirth(nationalId, input.nonEgyptianBirthDate)) {
    add(
      'nonEgyptianBirthDate',
      'BIRTH_DATA_REQUIRED',
      'أدخل رقمًا قوميًا صحيحًا أو تاريخ الميلاد لغير المصريين.',
      'Enter a valid national ID or a date of birth for non-Egyptians.',
    );
  }
  if (!present(input.guardianNameAr) && !present(input.guardianNameEn)) {
    add('guardianName', 'REQUIRED', 'اسم ولي الأمر مطلوب.', 'Guardian name is required.');
  }
  if (!present(input.guardianPhone)) {
    add('guardianPhone', 'REQUIRED', 'رقم هاتف ولي الأمر مطلوب.', 'Guardian phone is required.');
  }
  if (!present(input.guardianRelationship)) {
    add(
      'guardianRelationship',
      'REQUIRED',
      'صفة ولي الأمر مطلوبة.',
      'Guardian relationship is required.',
    );
  }
  if (!input.sectionId) {
    add('sectionId', 'REQUIRED', 'اختر الشعبة.', 'Select a section.');
  }
  if (!input.gradeId) {
    add('gradeId', 'REQUIRED', 'اختر الصف الدراسي.', 'Select a grade.');
  }
  if (!parseRegistrationDate(input.enrollmentDate)) {
    add('enrollmentDate', 'REQUIRED', 'تاريخ الالتحاق مطلوب.', 'Enrollment date is required.');
  }

  const fatherHasData = [input.fatherNameAr, input.fatherNameEn, input.fatherPhone].some(present);
  if (fatherHasData && !present(input.fatherNameAr) && !present(input.fatherNameEn)) {
    add('fatherName', 'REQUIRED', 'اسم الأب مطلوب.', 'Father name is required.');
  }
  const motherHasData = [input.motherNameAr, input.motherNameEn, input.motherPhone].some(present);
  if (motherHasData && !present(input.motherNameAr) && !present(input.motherNameEn)) {
    add('motherName', 'REQUIRED', 'اسم الأم مطلوب.', 'Mother name is required.');
  }
  return errors;
}
