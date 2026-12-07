'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Dictionary, Locale } from '@sms/i18n';
import { PROFILE_TYPES } from '@sms/shared';
import { adminApi, value } from './api';

type ProfileView = {
  id: string;
  profileType: string;
  referenceCode: string;
  nameEn: string;
  nameAr: string | null;
  isActive: boolean;
  linkedUserId: string | null;
  guardianStudentLinks: Array<{
    studentProfileId: string;
    studentNameEn: string;
    relationship: string | null;
  }>;
};

type BranchOption = { code: string; nameEn: string; nameAr: string };

export function ProfileAdmin({
  locale,
  profiles,
  branches,
  csrfToken,
  labels,
  canCreateUser,
}: {
  locale: Locale;
  profiles: ProfileView[];
  branches: BranchOption[];
  csrfToken: string | null;
  labels: Dictionary['admin']['userAdmin'];
  canCreateUser: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const studentProfiles = profiles.filter((profile) => profile.profileType === 'STUDENT');

  async function run(action: () => Promise<void>) {
    setMessage(null);
    setError(null);
    try {
      await action();
      setMessage(labels.saved);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.actionFailed);
    }
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await adminApi('/api/v1/admin/profiles', 'POST', csrfToken, {
        profileType: value(form, 'profileType'),
        referenceCode: value(form, 'referenceCode'),
        nameEn: value(form, 'nameEn'),
        nameAr: value(form, 'nameAr') || undefined,
        branchCode: value(form, 'branchCode') || undefined,
      });
      formElement.reset();
    });
  }

  async function link(event: React.FormEvent<HTMLFormElement>, guardianProfileId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    await run(async () => {
      await adminApi(
        `/api/v1/admin/profiles/${encodeURIComponent(guardianProfileId)}/students`,
        'POST',
        csrfToken,
        {
          studentProfileId: value(form, 'studentProfileId'),
          relationship: value(form, 'relationship') || undefined,
        },
      );
      formElement.reset();
    });
  }

  async function unlink(guardianProfileId: string, studentProfileId: string) {
    if (!window.confirm(labels.unlink)) return;
    await run(async () => {
      await adminApi(
        `/api/v1/admin/profiles/${encodeURIComponent(guardianProfileId)}/students`,
        'DELETE',
        csrfToken,
        { studentProfileId },
      );
    });
  }

  return (
    <div className="space-y-6">
      {message ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      ) : null}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <form
        onSubmit={create}
        className="grid gap-3 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm md:grid-cols-2"
      >
        <h2 className="text-lg font-semibold text-ink md:col-span-2">{labels.createProfile}</h2>
        <label className="block text-sm font-medium text-ink">
          {labels.profileType}
          <select
            name="profileType"
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            {PROFILE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-ink">
          {labels.referenceCode}
          <input
            name="referenceCode"
            required
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          {labels.nameEn}
          <input
            name="nameEn"
            required
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          {labels.nameAr}
          <input
            name="nameAr"
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          {labels.branches}
          <select
            name="branchCode"
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            <option value="">{labels.none}</option>
            {branches.map((branch) => (
              <option key={branch.code} value={branch.code}>
                {branch.code}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white md:col-span-2"
        >
          {labels.createProfileButton}
        </button>
      </form>

      {profiles.length === 0 ? <p className="text-sm text-ink/60">{labels.noProfiles}</p> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {profiles.map((profile) => (
          <section
            key={profile.id}
            className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {profile.nameEn} {profile.nameAr ? `· ${profile.nameAr}` : ''}
                </p>
                <p className="text-xs text-ink/55">
                  {profile.profileType} · {profile.referenceCode}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="text-xs text-ink/50">
                  {profile.linkedUserId ? labels.profileLinked : labels.profileUnlinked}
                </span>
                {!profile.linkedUserId && canCreateUser ? (
                  <Link
                    href={`/${locale}/admin/users/new?profileId=${profile.id}`}
                    className="text-xs font-semibold text-brand underline"
                  >
                    {labels.createUser}
                  </Link>
                ) : null}
              </div>
            </div>
            {profile.profileType === 'GUARDIAN' ? (
              <div className="mt-4 space-y-3 border-t border-ink/10 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  {labels.guardianLinks}
                </p>
                {profile.guardianStudentLinks.map((link) => (
                  <div
                    key={link.studentProfileId}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span>
                      {link.studentNameEn}
                      {link.relationship ? ` · ${link.relationship}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => unlink(profile.id, link.studentProfileId)}
                      className="text-red-700 underline"
                    >
                      {labels.unlink}
                    </button>
                  </div>
                ))}
                <form
                  onSubmit={(event) => link(event, profile.id)}
                  className="flex flex-wrap gap-2"
                >
                  <select
                    name="studentProfileId"
                    required
                    className="min-w-40 flex-1 rounded border border-ink/15 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">{labels.studentProfileId}</option>
                    {studentProfiles.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.referenceCode} · {student.nameEn}
                      </option>
                    ))}
                  </select>
                  <input
                    name="relationship"
                    placeholder={labels.relationship}
                    className="w-28 rounded border border-ink/15 bg-white px-2 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded border border-ink/15 px-2 py-1.5 text-xs"
                  >
                    {labels.link}
                  </button>
                </form>
              </div>
            ) : null}
          </section>
        ))}
      </div>
    </div>
  );
}
