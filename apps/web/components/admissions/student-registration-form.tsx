'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import type { StudentDetail } from '@/lib/admissions/people';
import {
  ADDITIONAL_REGISTRATION_FIELDS,
  ENROLLMENT_TYPE_OPTIONS,
  GENDER_OPTIONS,
  REGISTRATION_FIELDS,
  REGISTRATION_SECTIONS,
  REGISTRATION_UI,
  registrationFieldLabel,
  registrationSectionLabel,
  type RegistrationField,
} from '@/lib/admissions/registration-fields';
import {
  normalizeIdentifier,
  resolveRegistrationDateOfBirth,
  validateRegistrationInput,
  type RegistrationValidationError,
} from '@/lib/admissions/registration-validation';

export interface StudentRegistrationSectionOption {
  id: string;
  gradeId: string;
  gradeLabel: string;
  sectionLabel: string;
  branchLabel: string;
  academicYearLabel: string;
  capacity: number;
  enrolledCount: number;
}

export interface StudentRegistrationFormProps {
  locale: string;
  mode: 'create' | 'edit';
  endpoint: string;
  csrfToken: string | null;
  sections: StudentRegistrationSectionOption[];
  initial?: StudentDetail | null;
}

type Values = Record<string, string>;

function relationshipKey(value: string | null | undefined): string {
  const normalized = (value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (['الأب', 'الاب', 'FATHER'].includes(normalized)) return 'FATHER';
  if (['الأم', 'الام', 'MOTHER'].includes(normalized)) return 'MOTHER';
  if (['ولي الأمر', 'ولي الامر', 'LEGAL_GUARDIAN', 'GUARDIAN'].includes(normalized)) {
    return 'LEGAL_GUARDIAN';
  }
  return normalized;
}

function initialGuardian(
  student: StudentDetail | null | undefined,
  relationship: 'FATHER' | 'MOTHER' | 'LEGAL_GUARDIAN',
) {
  if (!student) return undefined;
  if (relationship === 'LEGAL_GUARDIAN') {
    return (
      student.guardians.find((guardian) => guardian.isPrimary) ??
      student.guardians.find(
        (guardian) => relationshipKey(guardian.relationship) === 'LEGAL_GUARDIAN',
      )
    );
  }
  return student.guardians.find(
    (guardian) => relationshipKey(guardian.relationship) === relationship,
  );
}

function buildInitialValues(student: StudentDetail | null | undefined, locale: string): Values {
  const values: Values = {};
  for (const field of [...REGISTRATION_FIELDS, ...ADDITIONAL_REGISTRATION_FIELDS]) {
    values[field.key] = '';
  }
  if (!student) {
    values.enrollmentDate = new Date().toISOString().slice(0, 10);
    values.enrollmentType = 'NEW';
    values.guardianRelationship = locale === 'ar' ? 'ولي الأمر' : 'Legal guardian';
    return values;
  }
  const enrollment = student.currentEnrollment;
  values.nameAr = student.nameAr ?? '';
  values.nameEn = student.nameEn ?? '';
  values.gradeId = enrollment?.gradeId ?? '';
  values.sectionId = enrollment?.sectionId ?? '';
  values.enrollmentDate = enrollment?.enrollmentDate?.slice(0, 10) ?? '';
  values.enrollmentType = enrollment?.enrollmentType ?? 'NEW';
  values.schoolStudentCode = student.schoolStudentCode ?? '';
  values.nationalId = student.nationalId ?? '';
  values.studentCode = student.studentCode ?? '';
  values.registrationNumber = student.registrationNumber ?? '';
  values.nonEgyptianBirthDate = student.nonEgyptianBirthDate
    ? student.nonEgyptianBirthDate.slice(0, 10)
    : student.nationalId
      ? ''
      : student.dateOfBirth.slice(0, 10);
  values.placeOfBirth = student.placeOfBirth ?? '';
  values.originalNationality = student.originalNationality ?? student.nationality ?? '';
  values.countryComingFrom = student.countryComingFrom ?? '';
  values.otherNationality = student.otherNationality ?? '';
  values.religion = student.religion ?? '';
  values.gender = student.gender ?? '';
  values.registrationType = student.registrationType ?? '';
  values.inclusionStatus = student.inclusionStatus ?? '';
  values.educationalGovernorate = student.educationalGovernorate ?? '';
  values.guardianshipReason = student.guardianshipReason ?? '';
  values.chronicDiseases = student.chronicDiseases ?? '';
  values.enrollmentRegistrationType = enrollment?.enrollmentRegistrationType ?? '';
  values.enrollmentNote = enrollment?.enrollmentNote ?? '';
  values.foreignLanguage = enrollment?.foreignLanguage ?? '';
  values.secondLanguage = enrollment?.secondLanguage ?? '';
  values.exemptions = enrollment?.exemptions ?? '';
  values.specialization = enrollment?.specialization ?? '';
  values.phone = student.phone ?? '';
  values.email = student.email ?? '';
  values.address = student.address ?? '';
  values.previousSchool = student.previousSchool ?? '';

  const father = initialGuardian(student, 'FATHER');
  const mother = initialGuardian(student, 'MOTHER');
  const guardian = initialGuardian(student, 'LEGAL_GUARDIAN');
  if (father) {
    values.fatherNameAr = father.nameAr ?? '';
    values.fatherNameEn = father.nameEn ?? '';
    values.fatherNationalId = father.nationalId ?? '';
    values.fatherQualification = father.qualification ?? '';
    values.fatherOccupation = father.occupation ?? '';
    values.fatherPhone = father.phone ?? '';
    values.fatherAddress = father.address ?? '';
  }
  if (mother) {
    values.motherNameAr = mother.nameAr ?? '';
    values.motherNameEn = mother.nameEn ?? '';
    values.motherNationalId = mother.nationalId ?? '';
    values.motherQualification = mother.qualification ?? '';
    values.motherOccupation = mother.occupation ?? '';
    values.motherPhone = mother.phone ?? '';
    values.motherAddress = mother.address ?? '';
  }
  if (guardian) {
    values.guardianNameAr = guardian.nameAr ?? '';
    values.guardianNameEn = guardian.nameEn ?? '';
    values.guardianRelationship = guardian.relationship ?? '';
    values.guardianNationalId = guardian.nationalId ?? '';
    values.guardianQualification = guardian.qualification ?? '';
    values.guardianOccupation = guardian.occupation ?? '';
    values.guardianPhone = guardian.phone ?? '';
    values.guardianAddress = guardian.address ?? '';
  }
  if (!values.guardianRelationship) {
    values.guardianRelationship = locale === 'ar' ? 'ولي الأمر' : 'Legal guardian';
  }
  return values;
}

function errorMessage(error: RegistrationValidationError, locale: string): string {
  return locale === 'ar' ? error.messageAr : error.messageEn;
}

function nullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function StudentRegistrationForm({
  locale,
  mode,
  endpoint,
  csrfToken,
  sections,
  initial,
}: StudentRegistrationFormProps) {
  const router = useRouter();
  const [values, setValues] = useState<Values>(() => buildInitialValues(initial, locale));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const v = (key: string): string => values[key] ?? '';

  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const section of sections) map.set(section.gradeId, section.gradeLabel);
    if (initial?.currentEnrollment) {
      map.set(
        initial.currentEnrollment.gradeId,
        locale === 'ar'
          ? initial.currentEnrollment.gradeNameAr
          : initial.currentEnrollment.gradeNameEn,
      );
    }
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [sections, initial, locale]);

  const selectedGradeId = values.gradeId ?? '';
  const filteredSections = useMemo(
    () => sections.filter((section) => !selectedGradeId || section.gradeId === selectedGradeId),
    [sections, selectedGradeId],
  );

  function setValue(key: string, value: string): void {
    setValues((current) => {
      if (key === 'gradeId') {
        const selectedSection = sections.find((section) => section.id === current.sectionId);
        return {
          ...current,
          gradeId: value,
          sectionId: selectedSection?.gradeId === value ? (current.sectionId ?? '') : '',
        };
      }
      return { ...current, [key]: value };
    });
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function clientErrors(): RegistrationValidationError[] {
    const dateOfBirth = resolveRegistrationDateOfBirth(v('nationalId'), v('nonEgyptianBirthDate'));
    const result = validateRegistrationInput({
      nameAr: v('nameAr'),
      nameEn: v('nameEn'),
      gender: v('gender'),
      nationalId: v('nationalId'),
      nonEgyptianBirthDate: v('nonEgyptianBirthDate'),
      guardianNameAr: v('guardianNameAr'),
      guardianNameEn: v('guardianNameEn'),
      guardianPhone: v('guardianPhone'),
      guardianRelationship: v('guardianRelationship'),
      fatherNameAr: v('fatherNameAr'),
      fatherNameEn: v('fatherNameEn'),
      fatherPhone: v('fatherPhone'),
      motherNameAr: v('motherNameAr'),
      motherNameEn: v('motherNameEn'),
      motherPhone: v('motherPhone'),
      sectionId: v('sectionId'),
      gradeId: v('gradeId'),
      enrollmentDate: v('enrollmentDate'),
    });
    if (!dateOfBirth) {
      result.push({
        field: 'nonEgyptianBirthDate',
        code: 'BIRTH_DATA_REQUIRED',
        messageAr: REGISTRATION_UI.validationBirthDataAr,
        messageEn: REGISTRATION_UI.validationBirthDataEn,
      });
    }
    if (v('email').trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v('email').trim())) {
      result.push({
        field: 'email',
        code: 'INVALID_EMAIL',
        messageAr: 'البريد الإلكتروني غير صالح.',
        messageEn: 'The email address is invalid.',
      });
    }
    return result;
  }

  function buildPayload(): Record<string, unknown> {
    const nameAr = v('nameAr').trim() || v('nameEn').trim();
    const nameEn = v('nameEn').trim() || v('nameAr').trim();
    const fatherAr = v('fatherNameAr').trim() || v('fatherNameEn').trim();
    const fatherEn = v('fatherNameEn').trim() || v('fatherNameAr').trim();
    const motherAr = v('motherNameAr').trim() || v('motherNameEn').trim();
    const motherEn = v('motherNameEn').trim() || v('motherNameAr').trim();
    const guardianAr = v('guardianNameAr').trim() || v('guardianNameEn').trim();
    const guardianEn = v('guardianNameEn').trim() || v('guardianNameAr').trim();
    const dateOfBirth = resolveRegistrationDateOfBirth(v('nationalId'), v('nonEgyptianBirthDate'));
    return {
      sectionId: v('sectionId'),
      gradeId: v('gradeId'),
      enrollmentDate: v('enrollmentDate'),
      enrollmentType: v('enrollmentType') || 'NEW',
      nameAr,
      nameEn,
      dateOfBirth: dateOfBirth?.toISOString(),
      placeOfBirth: nullable(v('placeOfBirth')),
      gender: v('gender'),
      nationality: nullable(v('originalNationality')),
      address: nullable(v('address')),
      phone: nullable(v('phone')),
      email: nullable(v('email')),
      previousSchool: nullable(v('previousSchool')),
      schoolStudentCode: nullable(v('schoolStudentCode')),
      nationalId: normalizeIdentifier(v('nationalId')),
      studentCode: nullable(v('studentCode')),
      registrationNumber: nullable(v('registrationNumber')),
      nonEgyptianBirthDate: nullable(v('nonEgyptianBirthDate')),
      originalNationality: nullable(v('originalNationality')),
      countryComingFrom: nullable(v('countryComingFrom')),
      otherNationality: nullable(v('otherNationality')),
      religion: nullable(v('religion')),
      registrationType: nullable(v('registrationType')),
      inclusionStatus: nullable(v('inclusionStatus')),
      educationalGovernorate: nullable(v('educationalGovernorate')),
      guardianshipReason: nullable(v('guardianshipReason')),
      chronicDiseases: nullable(v('chronicDiseases')),
      fatherNameEn: nullable(fatherEn),
      fatherNameAr: nullable(fatherAr),
      fatherNationalId: nullable(v('fatherNationalId')),
      fatherQualification: nullable(v('fatherQualification')),
      fatherOccupation: nullable(v('fatherOccupation')),
      fatherPhone: nullable(v('fatherPhone')),
      fatherAddress: nullable(v('fatherAddress')),
      motherNameEn: nullable(motherEn),
      motherNameAr: nullable(motherAr),
      motherNationalId: nullable(v('motherNationalId')),
      motherQualification: nullable(v('motherQualification')),
      motherOccupation: nullable(v('motherOccupation')),
      motherPhone: nullable(v('motherPhone')),
      motherAddress: nullable(v('motherAddress')),
      guardianNameEn: guardianEn,
      guardianNameAr: nullable(guardianAr),
      guardianPhone: v('guardianPhone').trim(),
      guardianRelationship: v('guardianRelationship').trim(),
      guardianNationalId: nullable(v('guardianNationalId')),
      guardianQualification: nullable(v('guardianQualification')),
      guardianOccupation: nullable(v('guardianOccupation')),
      guardianAddress: nullable(v('guardianAddress')),
      enrollmentRegistrationType: nullable(v('enrollmentRegistrationType')),
      enrollmentNote: nullable(v('enrollmentNote')),
      foreignLanguage: nullable(v('foreignLanguage')),
      secondLanguage: nullable(v('secondLanguage')),
      exemptions: nullable(v('exemptions')),
      specialization: nullable(v('specialization')),
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    setMessage(null);
    const validationErrors = clientErrors();
    if (validationErrors.length > 0) {
      const next: Record<string, string> = {};
      for (const error of validationErrors) {
        if (!next[error.field]) next[error.field] = errorMessage(error, locale);
      }
      setErrors(next);
      const first = validationErrors[0];
      if (first) document.getElementById(`registration-${first.field}`)?.focus();
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const payload = buildPayload();
      const response = await fetch(endpoint, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken ?? '',
        },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string;
        student?: { id: string };
        fields?: string[];
      } | null;
      if (!response.ok) {
        throw new Error(
          body?.message ?? (locale === 'ar' ? REGISTRATION_UI.failedAr : REGISTRATION_UI.failedEn),
        );
      }
      setMessage(locale === 'ar' ? REGISTRATION_UI.savedAr : REGISTRATION_UI.savedEn);
      if (mode === 'create' && body?.student?.id) {
        router.push(`/${locale}/admin/students/${body.student.id}`);
      } else {
        router.refresh();
      }
    } catch (submitError) {
      setFormError(
        submitError instanceof Error
          ? submitError.message
          : locale === 'ar'
            ? REGISTRATION_UI.failedAr
            : REGISTRATION_UI.failedEn,
      );
    } finally {
      setSaving(false);
    }
  }

  function renderField(field: RegistrationField) {
    const label = registrationFieldLabel(field, locale);
    const error = errors[field.key];
    const required = field.required;
    const commonClass =
      'w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';
    const errorClass = error ? ' border-red-400 focus:border-red-500' : '';
    if (field.bilingualName) {
      const arKey = field.apiNameAr ?? `${field.key}Ar`;
      const enKey = field.apiNameEn ?? `${field.key}En`;
      return (
        <fieldset key={field.key} className="space-y-2 md:col-span-2" aria-invalid={Boolean(error)}>
          <legend className="text-sm font-medium text-ink">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className="space-y-1 text-xs text-ink/65"
              htmlFor={`registration-${field.key}-ar`}
            >
              <span>
                {locale === 'ar' ? REGISTRATION_UI.nameArLabelAr : REGISTRATION_UI.nameArLabelEn}
              </span>
              <input
                id={`registration-${field.key}-ar`}
                className={`${commonClass}${errorClass}`}
                value={values[arKey] ?? ''}
                onChange={(event) => setValue(arKey, event.target.value)}
                required={required && !values[enKey]?.trim()}
                dir="rtl"
              />
            </label>
            <label
              className="space-y-1 text-xs text-ink/65"
              htmlFor={`registration-${field.key}-en`}
            >
              <span>
                {locale === 'ar' ? REGISTRATION_UI.nameEnLabelAr : REGISTRATION_UI.nameEnLabelEn}
              </span>
              <input
                id={`registration-${field.key}-en`}
                className={`${commonClass}${errorClass}`}
                value={values[enKey] ?? ''}
                onChange={(event) => setValue(enKey, event.target.value)}
                required={required && !values[arKey]?.trim()}
                dir="ltr"
              />
            </label>
          </div>
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </fieldset>
      );
    }

    const value = values[field.key] ?? '';
    if (field.key === 'gradeId') {
      return (
        <label
          key={field.key}
          htmlFor={`registration-${field.key}`}
          className="space-y-1 text-sm text-ink"
        >
          <span className="block font-medium">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </span>
          <select
            id={`registration-${field.key}`}
            className={`${commonClass}${errorClass}`}
            value={value}
            onChange={(event) => setValue(field.key, event.target.value)}
            required={required}
            aria-invalid={Boolean(error)}
          >
            <option value="">
              {locale === 'ar'
                ? REGISTRATION_UI.gradePlaceholderAr
                : REGISTRATION_UI.gradePlaceholderEn}
            </option>
            {gradeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </label>
      );
    }
    if (field.key === 'sectionId') {
      return (
        <label
          key={field.key}
          htmlFor={`registration-${field.key}`}
          className="space-y-1 text-sm text-ink"
        >
          <span className="block font-medium">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </span>
          <select
            id={`registration-${field.key}`}
            className={`${commonClass}${errorClass}`}
            value={value}
            onChange={(event) => setValue(field.key, event.target.value)}
            required={required}
            aria-invalid={Boolean(error)}
            disabled={!v('gradeId')}
          >
            <option value="">
              {locale === 'ar'
                ? REGISTRATION_UI.sectionPlaceholderAr
                : REGISTRATION_UI.sectionPlaceholderEn}
            </option>
            {filteredSections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.sectionLabel} · {section.branchLabel} · {section.academicYearLabel} (
                {section.enrolledCount}/{section.capacity})
              </option>
            ))}
          </select>
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </label>
      );
    }
    if (field.key === 'gender') {
      return (
        <label
          key={field.key}
          htmlFor={`registration-${field.key}`}
          className="space-y-1 text-sm text-ink"
        >
          <span className="block font-medium">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </span>
          <select
            id={`registration-${field.key}`}
            className={`${commonClass}${errorClass}`}
            value={value}
            onChange={(event) => setValue(field.key, event.target.value)}
            required={required}
            aria-invalid={Boolean(error)}
          >
            <option value="">
              {locale === 'ar'
                ? REGISTRATION_UI.selectPlaceholderAr
                : REGISTRATION_UI.selectPlaceholderEn}
            </option>
            {GENDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {locale === 'ar' ? option.labelAr : option.labelEn}
              </option>
            ))}
          </select>
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </label>
      );
    }
    if (field.type === 'select') {
      const options = field.key === 'enrollmentType' ? ENROLLMENT_TYPE_OPTIONS : [];
      return (
        <label
          key={field.key}
          htmlFor={`registration-${field.key}`}
          className="space-y-1 text-sm text-ink"
        >
          <span className="block font-medium">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </span>
          <select
            id={`registration-${field.key}`}
            className={`${commonClass}${errorClass}`}
            value={value}
            onChange={(event) => setValue(field.key, event.target.value)}
            required={required}
            aria-invalid={Boolean(error)}
          >
            <option value="">
              {locale === 'ar'
                ? REGISTRATION_UI.selectPlaceholderAr
                : REGISTRATION_UI.selectPlaceholderEn}
            </option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {locale === 'ar' ? option.labelAr : option.labelEn}
              </option>
            ))}
          </select>
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </label>
      );
    }
    const inputType = field.type === 'date' ? 'date' : field.type === 'tel' ? 'tel' : 'text';
    if (field.type === 'textarea') {
      return (
        <label
          key={field.key}
          htmlFor={`registration-${field.key}`}
          className="space-y-1 text-sm text-ink md:col-span-2"
        >
          <span className="block font-medium">
            {field.order}. {label}
            {required ? <span className="ms-1 text-red-600">*</span> : null}
          </span>
          <textarea
            id={`registration-${field.key}`}
            className={`${commonClass}${errorClass} min-h-20`}
            value={value}
            onChange={(event) => setValue(field.key, event.target.value)}
            required={required}
            aria-invalid={Boolean(error)}
          />
          {field.hintAr || field.hintEn ? (
            <span className="block text-xs text-ink/55">
              {locale === 'ar' ? field.hintAr : field.hintEn}
            </span>
          ) : null}
          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
        </label>
      );
    }
    return (
      <label
        key={field.key}
        htmlFor={`registration-${field.key}`}
        className="space-y-1 text-sm text-ink"
      >
        <span className="block font-medium">
          {field.order}. {label}
          {required ? <span className="ms-1 text-red-600">*</span> : null}
        </span>
        <input
          id={`registration-${field.key}`}
          type={inputType}
          className={`${commonClass}${errorClass}`}
          value={value}
          onChange={(event) => setValue(field.key, event.target.value)}
          required={required}
          aria-invalid={Boolean(error)}
          dir={field.key === 'nationalId' || field.type === 'tel' ? 'ltr' : undefined}
        />
        {field.hintAr || field.hintEn ? (
          <span className="block text-xs text-ink/55">
            {locale === 'ar' ? field.hintAr : field.hintEn}
          </span>
        ) : null}
        {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}
      </label>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-8" noValidate>
      <header>
        <h2 className="text-2xl font-semibold text-ink">
          {locale === 'ar' ? REGISTRATION_UI.formTitleAr : REGISTRATION_UI.formTitleEn}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">
          {locale === 'ar' ? REGISTRATION_UI.formSubtitleAr : REGISTRATION_UI.formSubtitleEn}
        </p>
      </header>

      {REGISTRATION_SECTIONS.map((section) => {
        const fields = REGISTRATION_FIELDS.filter((field) => field.section === section.key);
        return (
          <section
            key={section.key}
            className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
          >
            <h3 className="mb-4 text-lg font-semibold text-ink">
              {registrationSectionLabel(section, locale)}
            </h3>
            <div className="grid gap-4 md:grid-cols-2">{fields.map(renderField)}</div>
          </section>
        );
      })}

      <section className="rounded-2xl border border-dashed border-ink/20 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">
          {locale === 'ar' ? REGISTRATION_UI.additionalTitleAr : REGISTRATION_UI.additionalTitleEn}
        </h3>
        <p className="mt-1 text-sm text-ink/60">
          {locale === 'ar' ? REGISTRATION_UI.additionalHintAr : REGISTRATION_UI.additionalHintEn}
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ADDITIONAL_REGISTRATION_FIELDS.filter(
            (field) => field.key !== 'enrollmentType' || mode === 'create',
          ).map(renderField)}
        </div>
      </section>

      {formError ? (
        <p className="rounded-lg bg-red-50 p-4 text-sm font-medium text-red-800" role="alert">
          {formError}
        </p>
      ) : null}
      {message ? (
        <p
          className="rounded-lg bg-emerald-50 p-4 text-sm font-medium text-emerald-800"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving
            ? locale === 'ar'
              ? REGISTRATION_UI.savingAr
              : REGISTRATION_UI.savingEn
            : locale === 'ar'
              ? REGISTRATION_UI.saveAr
              : REGISTRATION_UI.saveEn}
        </button>
        <p className="text-xs text-ink/55">
          {locale === 'ar'
            ? 'تُحفظ البيانات مرة واحدة بعد التحقق من الخادم.'
            : 'Data is saved once, after server validation.'}
        </p>
      </div>
    </form>
  );
}
