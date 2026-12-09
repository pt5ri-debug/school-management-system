'use client';

import type { ReactNode } from 'react';
import type { Dictionary } from '@sms/i18n';

export type Labels = Dictionary['admin']['communications'];
export type Option = { id: string; nameEn: string; nameAr: string };
export type Options = {
  branches: Option[];
  stages: Option[];
  grades: Array<Option & { stageId: string }>;
  sections: Array<Option & { gradeId: string }>;
  departments: Option[];
  users: Array<Option & { category: string }>;
};
export type Audience = { targetType: string; targetId: string };
export type Branch = { id: string; nameEn: string; nameAr: string };

export const announcementCategories = [
  'GENERAL',
  'ACADEMIC',
  'EXAMINATION',
  'ATTENDANCE',
  'ADMINISTRATIVE',
  'FINANCIAL',
  'TRANSPORTATION',
  'LIBRARY',
  'SAFETY',
  'MAINTENANCE',
  'EVENT',
  'EMERGENCY',
];
export const priorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
export const audienceTypes = [
  'ALL_ORGANIZATION',
  'BRANCH',
  'STAGE',
  'GRADE',
  'SECTION',
  'DEPARTMENT',
  'TEACHERS',
  'EMPLOYEES',
  'STUDENTS',
  'GUARDIANS',
  'USER',
];

export function label(map: Record<string, string>, value: string | undefined | null): string {
  if (!value) return '—';
  return map[value] ?? value.replaceAll('_', ' ');
}

export function dateValue(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function toIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function emptyAudience(): Audience {
  return { targetType: 'ALL_ORGANIZATION', targetId: '' };
}

export function Field({ label: fieldLabel, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs uppercase tracking-wide text-ink/45">{fieldLabel}</span>
      {children}
    </label>
  );
}

export function ActionButton({
  label: buttonLabel,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold text-ink/65 hover:border-brand/40 disabled:opacity-50"
    >
      {buttonLabel}
    </button>
  );
}

export function AudienceEditor({
  audiences,
  setAudiences,
  options,
  labels,
  locale,
}: {
  audiences: Audience[];
  setAudiences: (value: Audience[]) => void;
  options: Options;
  labels: Labels;
  locale: 'ar' | 'en';
}) {
  const targets = (type: string): Option[] => {
    if (type === 'BRANCH') return options.branches;
    if (type === 'STAGE') return options.stages;
    if (type === 'GRADE') return options.grades;
    if (type === 'SECTION') return options.sections;
    if (type === 'DEPARTMENT') return options.departments;
    if (type === 'USER') return options.users;
    return [];
  };
  const audienceLabel = (type: string): string => {
    if (type === 'ALL_ORGANIZATION') return labels.announcements.allOrganization;
    const map: Record<string, string> = {
      BRANCH: labels.announcements.branch,
      STAGE: labels.announcements.stage,
      GRADE: labels.announcements.grade,
      SECTION: labels.announcements.section,
      DEPARTMENT: labels.announcements.department,
      TEACHERS: labels.announcements.teachers,
      EMPLOYEES: labels.announcements.employees,
      STUDENTS: labels.announcements.students,
      GUARDIANS: labels.announcements.guardians,
      USER: labels.announcements.user,
    };
    return map[type] ?? type;
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink/50">{labels.announcements.audienceHelp}</p>
      {audiences.map((audience, index) => (
        <div key={`${audience.targetType}-${index}`} className="flex flex-wrap items-center gap-2">
          <select
            value={audience.targetType}
            onChange={(event) => {
              const next = [...audiences];
              next[index] = { targetType: event.target.value, targetId: '' };
              setAudiences(next);
            }}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            {audienceTypes.map((type) => (
              <option key={type} value={type}>
                {audienceLabel(type)}
              </option>
            ))}
          </select>
          {targets(audience.targetType).length > 0 ? (
            <select
              value={audience.targetId}
              onChange={(event) => {
                const next = [...audiences];
                next[index] = { ...audience, targetId: event.target.value };
                setAudiences(next);
              }}
              className="min-w-48 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              <option value="">{labels.common.select}</option>
              {targets(audience.targetType).map((target) => (
                <option key={target.id} value={target.id}>
                  {locale === 'ar' ? target.nameAr : target.nameEn}
                </option>
              ))}
            </select>
          ) : null}
          {audiences.length > 1 ? (
            <button
              type="button"
              onClick={() => setAudiences(audiences.filter((_, itemIndex) => itemIndex !== index))}
              className="text-xs text-rose-600"
            >
              {labels.announcements.removeAudience}
            </button>
          ) : null}
        </div>
      ))}
      <button
        type="button"
        onClick={() => setAudiences([...audiences, emptyAudience()])}
        className="text-xs font-semibold text-brand"
      >
        + {labels.announcements.addAudience}
      </button>
    </div>
  );
}
