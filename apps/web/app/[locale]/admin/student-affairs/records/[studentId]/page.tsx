import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listSections } from '@/lib/academic/service';
import { listDocumentTemplates } from '@/lib/student-affairs/documents';
import {
  ADMINISTRATIVE_NOTE_CATEGORIES,
  ADMINISTRATIVE_NOTE_CONFIDENTIALITY,
  CLEARANCE_ITEM_STATUSES,
  STUDENT_AFFAIRS_PRIORITIES,
  STUDENT_AFFAIRS_REQUEST_TRANSITIONS,
  STUDENT_RE_ADMISSION_TRANSITIONS,
  STUDENT_TRANSFER_TRANSITIONS,
  STUDENT_TRANSFER_TYPES,
  STUDENT_WITHDRAWAL_TRANSITIONS,
} from '@/lib/student-affairs/constants';
import { getStudentAffairsRecord } from '@/lib/student-affairs/records';
import { listRequestTypes } from '@/lib/student-affairs/requests';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string; studentId: string }> };

function date(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '—';
}

export default async function StudentAffairsRecordPage({ params }: PageProps) {
  const { locale, studentId } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.record.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const record = await getStudentAffairsRecord(context, studentId);
  const csrfToken = await getServerCsrfToken();
  const [requestTypes, templates, sections] = await Promise.all([
    hasPermission(context, 'student-affairs.request.view')
      ? listRequestTypes(context)
      : Promise.resolve([]),
    hasPermission(context, 'student-affairs.document.issue')
      ? listDocumentTemplates(context)
      : Promise.resolve([]),
    hasPermission(context, 'academic.section.view')
      ? listSections(context, { pageSize: 100, status: 'ACTIVE' })
      : Promise.resolve({ items: [] }),
  ]);
  const canReviewRequests = hasPermission(context, 'student-affairs.request.review');
  const canApproveRequests = hasPermission(context, 'student-affairs.request.approve');
  const canRejectRequests = hasPermission(context, 'student-affairs.request.reject');
  const canRevokeDocuments = hasPermission(context, 'student-affairs.document.revoke');
  const sectionOptions = sections.items.map((section) => ({
    value: section.id,
    label: `${locale === 'ar' ? section.branchNameAr : section.branchNameEn} · ${section.code} · ${locale === 'ar' ? section.gradeNameAr : section.gradeNameEn} · ${section.nameEn} (${section.enrolledCount}/${section.capacity})`,
  }));
  const requestTypeOptions = requestTypes.map((type) => ({
    value: type.id,
    label: locale === 'ar' ? type.nameAr : type.nameEn,
  }));
  const completedWithdrawals = record.withdrawals.filter((entry) => entry.status === 'COMPLETED');
  const field = (label: string, value: string | null | undefined) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink/45">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value || '—'}</dd>
    </div>
  );
  const statusLabel = (value: string) =>
    labels.statuses[value as keyof typeof labels.statuses] ?? value;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/${locale}/admin/student-affairs/records`}
            className="text-xs font-semibold text-brand"
          >
            ← {labels.recordsTitle}
          </Link>
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {labels.detailTitle}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-ink">
            {locale === 'ar'
              ? record.student.nameAr || record.student.nameEn
              : record.student.nameEn}
          </h2>
          <p className="mt-1 text-sm text-ink/60">
            {record.student.studentNumber} ·{' '}
            {locale === 'ar' ? record.student.branchNameAr : record.student.branchNameEn}
          </p>
        </div>
        <span className="rounded-full bg-brand/10 px-3 py-1.5 text-sm font-semibold text-brand">
          {statusLabel(record.student.status)}
        </span>
      </header>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.fields.student}</h3>
        <dl className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {field(labels.fields.studentNumber, record.student.studentNumber)}
          {field(labels.fields.status, statusLabel(record.student.status))}
          {field(
            labels.fields.branch,
            locale === 'ar' ? record.student.branchNameAr : record.student.branchNameEn,
          )}
          {field(dictionary.admin.admissions.fields.dateOfBirth, date(record.student.dateOfBirth))}
          {field(dictionary.admin.admissions.fields.gender, record.student.gender)}
          {field(dictionary.admin.admissions.fields.nationality, record.student.nationality)}
          {field(dictionary.admin.admissions.fields.phone, record.student.phone)}
          {field(dictionary.admin.admissions.fields.email, record.student.email)}
          {field(dictionary.admin.admissions.fields.address, record.student.address)}
          {field(dictionary.admin.admissions.fields.previousSchool, record.student.previousSchool)}
          {field(
            dictionary.admin.admissions.fields.currentEnrollment,
            record.currentEnrollment
              ? `${record.currentEnrollment.gradeNameEn} · ${record.currentEnrollment.sectionNameEn}`
              : null,
          )}
          {field(dictionary.admin.admissions.fields.createdAt, date(record.student.createdAt))}
        </dl>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">
            {dictionary.admin.admissions.fields.currentEnrollment}
          </h3>
          <div className="mt-3 space-y-2 text-sm">
            {record.enrollments.map((enrollment) => (
              <div key={enrollment.id} className="rounded-lg bg-white p-3">
                <p className="font-semibold text-ink">
                  {enrollment.academicYearName} ·{' '}
                  {locale === 'ar' ? enrollment.gradeNameAr : enrollment.gradeNameEn} ·{' '}
                  {locale === 'ar' ? enrollment.sectionNameAr : enrollment.sectionNameEn}
                </p>
                <p className="text-xs text-ink/55">
                  {date(enrollment.enrollmentDate)} · {enrollment.enrollmentType} ·{' '}
                  {statusLabel(enrollment.status)}
                </p>
              </div>
            ))}
            {record.enrollments.length === 0 ? (
              <p className="text-ink/55">{labels.fields.noData}</p>
            ) : null}
          </div>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">
            {dictionary.admin.admissions.fields.guardian}
          </h3>
          <div className="mt-3 space-y-2 text-sm">
            {record.guardians.map((guardian) => (
              <div key={guardian.guardianId} className="rounded-lg bg-white p-3">
                <p className="font-semibold text-ink">
                  {locale === 'ar' ? guardian.nameAr || guardian.nameEn : guardian.nameEn}
                </p>
                <p className="text-xs text-ink/55">
                  {guardian.relationship ?? '—'} · {guardian.phone ?? '—'} · {guardian.email ?? '—'}
                </p>
              </div>
            ))}
            {record.guardians.length === 0 ? (
              <p className="text-ink/55">{labels.fields.noData}</p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.requestsTitle}</h3>
        <div className="mt-3 space-y-3">
          {record.requests.map((request) => {
            const allowed =
              STUDENT_AFFAIRS_REQUEST_TRANSITIONS[
                request.status as keyof typeof STUDENT_AFFAIRS_REQUEST_TRANSITIONS
              ] ?? [];
            return (
              <div key={request.id} className="rounded-xl border border-ink/10 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink">
                      {request.requestNumber} ·{' '}
                      {locale === 'ar' ? request.typeNameAr : request.typeNameEn}
                    </p>
                    <p className="text-xs text-ink/55">
                      {statusLabel(request.status)} · {request.priority} · {date(request.createdAt)}
                    </p>
                  </div>
                  <Link
                    href={`/${locale}/admin/student-affairs/requests/${request.id}`}
                    className="text-xs font-semibold text-brand"
                  >
                    {labels.actions.viewRecord}
                  </Link>
                </div>
                {allowed.length > 0 &&
                (canReviewRequests ||
                  canApproveRequests ||
                  canRejectRequests ||
                  record.permissions.canManageRequests) ? (
                  <div className="mt-3">
                    <AffairsForm
                      compact
                      endpoint={`/api/v1/admin/student-affairs/requests/${request.id}/transition`}
                      csrfToken={csrfToken}
                      submitLabel={labels.actions.save}
                      successMessage={labels.messages.saved}
                      fields={[
                        {
                          name: 'status',
                          label: labels.fields.status,
                          type: 'select',
                          required: true,
                          options: allowed.map((status) => ({
                            value: status,
                            label: statusLabel(status),
                          })),
                        },
                        { name: 'comment', label: labels.fields.comment, type: 'textarea' },
                        { name: 'rejectionReason', label: labels.fields.reason, type: 'text' },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
          {record.requests.length === 0 ? (
            <p className="text-sm text-ink/55">{labels.fields.noData}</p>
          ) : null}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.transfersTitle}</h3>
          <div className="mt-3 space-y-3 text-sm">
            {record.transfers.map((transfer) => {
              const allowed =
                STUDENT_TRANSFER_TRANSITIONS[
                  transfer.status as keyof typeof STUDENT_TRANSFER_TRANSITIONS
                ] ?? [];
              return (
                <div key={transfer.id} className="rounded-xl border border-ink/10 bg-white p-3">
                  <p className="font-semibold text-ink">
                    {transfer.transferType} · {statusLabel(transfer.status)}
                  </p>
                  <p className="text-xs text-ink/55">
                    {date(transfer.effectiveDate)} · {transfer.reason}
                  </p>
                  {record.permissions.canManageTransfers && allowed.length > 0 ? (
                    <div className="mt-2">
                      <AffairsForm
                        compact
                        endpoint={`/api/v1/admin/student-affairs/transfers/${transfer.id}/action`}
                        csrfToken={csrfToken}
                        submitLabel={labels.actions.save}
                        successMessage={labels.messages.saved}
                        fields={[
                          {
                            name: 'action',
                            label: labels.fields.actions,
                            type: 'select',
                            required: true,
                            options: allowed.map((status) => ({
                              value:
                                status === 'SUBMITTED'
                                  ? 'SUBMIT'
                                  : status === 'APPROVED'
                                    ? 'APPROVE'
                                    : status === 'REJECTED'
                                      ? 'REJECT'
                                      : status === 'COMPLETED'
                                        ? 'COMPLETE'
                                        : 'CANCEL',
                              label: statusLabel(status),
                            })),
                          },
                          { name: 'comment', label: labels.fields.comment, type: 'textarea' },
                        ]}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
            {record.transfers.length === 0 ? (
              <p className="text-ink/55">{labels.fields.noData}</p>
            ) : null}
          </div>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.withdrawalsTitle}</h3>
          <div className="mt-3 space-y-3 text-sm">
            {record.withdrawals.map((withdrawal) => {
              const allowed =
                STUDENT_WITHDRAWAL_TRANSITIONS[
                  withdrawal.status as keyof typeof STUDENT_WITHDRAWAL_TRANSITIONS
                ] ?? [];
              return (
                <div key={withdrawal.id} className="rounded-xl border border-ink/10 bg-white p-3">
                  <p className="font-semibold text-ink">
                    {statusLabel(withdrawal.status)} · {date(withdrawal.requestedEffectiveDate)}
                  </p>
                  <p className="text-xs text-ink/55">{withdrawal.reason}</p>
                  {withdrawal.clearance ? (
                    <div className="mt-2 space-y-2 rounded-lg bg-ink/5 p-2">
                      <p className="text-xs font-semibold text-ink/60">
                        {labels.fields.clearance}: {statusLabel(withdrawal.clearance.status)}
                      </p>
                      {withdrawal.clearance.items.map((item) => (
                        <div key={item.id} className="rounded-md bg-white p-2">
                          <p className="text-xs font-medium text-ink">
                            {locale === 'ar' ? item.nameAr : item.nameEn} ·{' '}
                            {statusLabel(item.status)}
                          </p>
                          {record.permissions.canManageWithdrawals &&
                          ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(withdrawal.status) ? (
                            <AffairsForm
                              compact
                              method="PATCH"
                              endpoint={`/api/v1/admin/student-affairs/withdrawals/${withdrawal.id}/clearance`}
                              csrfToken={csrfToken}
                              submitLabel={labels.actions.save}
                              successMessage={labels.messages.saved}
                              fields={[
                                {
                                  name: 'itemId',
                                  type: 'hidden',
                                  label: '',
                                  defaultValue: item.id,
                                },
                                {
                                  name: 'status',
                                  label: labels.fields.status,
                                  type: 'select',
                                  required: true,
                                  defaultValue: item.status,
                                  options: CLEARANCE_ITEM_STATUSES.map((value) => ({
                                    value,
                                    label: statusLabel(value),
                                  })),
                                },
                                { name: 'notes', label: labels.fields.comment, type: 'text' },
                              ]}
                            />
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {record.permissions.canManageWithdrawals && allowed.length > 0 ? (
                    <div className="mt-2">
                      <AffairsForm
                        compact
                        endpoint={`/api/v1/admin/student-affairs/withdrawals/${withdrawal.id}/action`}
                        csrfToken={csrfToken}
                        submitLabel={labels.actions.save}
                        successMessage={labels.messages.saved}
                        fields={[
                          {
                            name: 'action',
                            label: labels.fields.actions,
                            type: 'select',
                            required: true,
                            options: allowed.map((status) => ({
                              value:
                                status === 'SUBMITTED'
                                  ? 'SUBMIT'
                                  : status === 'APPROVED'
                                    ? 'APPROVE'
                                    : status === 'REJECTED'
                                      ? 'REJECT'
                                      : status === 'COMPLETED'
                                        ? 'COMPLETE'
                                        : 'CANCEL',
                              label: statusLabel(status),
                            })),
                          },
                          { name: 'comment', label: labels.fields.comment, type: 'textarea' },
                        ]}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
            {record.withdrawals.length === 0 ? (
              <p className="text-ink/55">{labels.fields.noData}</p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.readmissionsTitle}</h3>
        <div className="mt-3 space-y-3 text-sm">
          {record.reAdmissions.map((reAdmission) => {
            const allowed =
              STUDENT_RE_ADMISSION_TRANSITIONS[
                reAdmission.status as keyof typeof STUDENT_RE_ADMISSION_TRANSITIONS
              ] ?? [];
            return (
              <div key={reAdmission.id} className="rounded-xl border border-ink/10 bg-white p-3">
                <p className="font-semibold text-ink">
                  {statusLabel(reAdmission.status)} · {date(reAdmission.effectiveDate)}
                </p>
                <p className="text-xs text-ink/55">{reAdmission.reason}</p>
                {record.permissions.canApproveReadmissions && allowed.length > 0 ? (
                  <div className="mt-2">
                    <AffairsForm
                      compact
                      endpoint={`/api/v1/admin/student-affairs/readmissions/${reAdmission.id}/action`}
                      csrfToken={csrfToken}
                      submitLabel={labels.actions.save}
                      successMessage={labels.messages.saved}
                      fields={[
                        {
                          name: 'action',
                          label: labels.fields.actions,
                          type: 'select',
                          required: true,
                          options: allowed.map((status) => ({
                            value:
                              status === 'SUBMITTED'
                                ? 'SUBMIT'
                                : status === 'APPROVED'
                                  ? 'APPROVE'
                                  : status === 'REJECTED'
                                    ? 'REJECT'
                                    : status === 'COMPLETED'
                                      ? 'COMPLETE'
                                      : 'CANCEL',
                            label: statusLabel(status),
                          })),
                        },
                        { name: 'comment', label: labels.fields.comment, type: 'textarea' },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
          {record.reAdmissions.length === 0 ? (
            <p className="text-ink/55">{labels.fields.noData}</p>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.certificatesTitle}</h3>
        <div className="mt-3 space-y-2 text-sm">
          {record.officialDocuments.map((document) => (
            <div
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white p-3"
            >
              <div>
                <p className="font-semibold text-ink">
                  {document.documentNumber} · {document.documentType}
                </p>
                <p className="text-xs text-ink/55">
                  {statusLabel(document.status)} · {date(document.issueDate)} ·{' '}
                  {document.verificationCode}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/v1/admin/student-affairs/certificates/${document.id}/pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink/75"
                >
                  {labels.actions.downloadPdf}
                </a>
                {canRevokeDocuments && document.status === 'ISSUED' ? (
                  <AffairsForm
                    compact
                    endpoint={`/api/v1/admin/student-affairs/certificates/${document.id}/revoke`}
                    csrfToken={csrfToken}
                    submitLabel={labels.actions.revoke}
                    successMessage={labels.messages.saved}
                    fields={[
                      { name: 'reason', label: labels.fields.reason, type: 'text', required: true },
                    ]}
                  />
                ) : null}
              </div>
            </div>
          ))}
          {record.officialDocuments.length === 0 ? (
            <p className="text-ink/55">{labels.fields.noData}</p>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-ink/10 bg-card p-5">
        <h3 className="text-lg font-semibold text-ink">{labels.notesTitle}</h3>
        <div className="mt-3 space-y-2 text-sm">
          {record.notes.map((note) => (
            <div key={note.id} className="rounded-xl border border-ink/10 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">{note.title}</p>
                <span className="rounded-full bg-ink/5 px-2 py-1 text-xs font-semibold text-ink/60">
                  {note.confidentiality}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-ink/75">{note.content}</p>
              <p className="mt-1 text-xs text-ink/45">
                {date(note.createdAt)} · {note.category}
              </p>
            </div>
          ))}
          {record.notes.length === 0 ? <p className="text-ink/55">{labels.fields.noData}</p> : null}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        {record.permissions.canManageRequests && requestTypeOptions.length > 0 ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.createRequest}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/requests"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createRequest}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'requestTypeId',
                  label: labels.fields.requestType,
                  type: 'select',
                  required: true,
                  options: requestTypeOptions,
                },
                {
                  name: 'priority',
                  label: labels.fields.priority,
                  type: 'select',
                  options: STUDENT_AFFAIRS_PRIORITIES.map((value) => ({ value, label: value })),
                },
                { name: 'dueDate', label: labels.fields.dueDate, type: 'date' },
                {
                  name: 'description',
                  label: labels.fields.description,
                  type: 'textarea',
                  required: true,
                },
              ]}
            />
          </div>
        ) : null}
        {record.permissions.canManageTransfers && sectionOptions.length > 0 ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.createTransfer}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/transfers"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createTransfer}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'transferType',
                  label: labels.fields.transferType,
                  type: 'select',
                  required: true,
                  options: STUDENT_TRANSFER_TYPES.filter((value) => value !== 'EXTERNAL').map(
                    (value) => ({ value, label: value }),
                  ),
                },
                {
                  name: 'toSectionId',
                  label: dictionary.admin.admissions.fields.section,
                  type: 'select',
                  required: true,
                  options: sectionOptions,
                },
                {
                  name: 'effectiveDate',
                  label: labels.fields.effectiveDate,
                  type: 'date',
                  required: true,
                },
                { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
              ]}
            />
          </div>
        ) : null}
        {record.permissions.canManageWithdrawals ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.createWithdrawal}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/withdrawals"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createWithdrawal}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'requestedEffectiveDate',
                  label: labels.fields.effectiveDate,
                  type: 'date',
                  required: true,
                },
                { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
              ]}
            />
          </div>
        ) : null}
        {record.permissions.canApproveReadmissions &&
        completedWithdrawals.length > 0 &&
        sectionOptions.length > 0 ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.createReAdmission}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/readmissions"
              csrfToken={csrfToken}
              submitLabel={labels.actions.createReAdmission}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'withdrawalId',
                  label: labels.withdrawalsTitle,
                  type: 'select',
                  required: true,
                  options: completedWithdrawals.map((entry) => ({
                    value: entry.id,
                    label: `${date(entry.requestedEffectiveDate)} · ${entry.reason.slice(0, 40)}`,
                  })),
                },
                {
                  name: 'sectionId',
                  label: dictionary.admin.admissions.fields.section,
                  type: 'select',
                  required: true,
                  options: sectionOptions,
                },
                {
                  name: 'effectiveDate',
                  label: labels.fields.effectiveDate,
                  type: 'date',
                  required: true,
                },
                { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
              ]}
            />
          </div>
        ) : null}
        {record.permissions.canIssueDocuments && templates.length > 0 ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.issueDocument}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/certificates"
              csrfToken={csrfToken}
              submitLabel={labels.actions.issueDocument}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'templateId',
                  label: labels.fields.documentType,
                  type: 'select',
                  required: true,
                  options: templates.map((template) => ({
                    value: template.id,
                    label: locale === 'ar' ? template.nameAr : template.nameEn,
                  })),
                },
                { name: 'recipient', label: labels.fields.recipient, type: 'text' },
                { name: 'destination', label: labels.fields.destination, type: 'text' },
              ]}
            />
          </div>
        ) : null}
        {record.permissions.canManageNotes ? (
          <div className="rounded-2xl border border-ink/10 bg-card p-5">
            <h3 className="text-lg font-semibold text-ink">{labels.actions.addNote}</h3>
            <AffairsForm
              compact
              endpoint="/api/v1/admin/student-affairs/notes"
              csrfToken={csrfToken}
              submitLabel={labels.actions.addNote}
              successMessage={labels.messages.saved}
              fields={[
                { name: 'studentId', type: 'hidden', label: '', defaultValue: record.student.id },
                {
                  name: 'category',
                  label: labels.fields.category,
                  type: 'select',
                  required: true,
                  options: ADMINISTRATIVE_NOTE_CATEGORIES.map((value) => ({ value, label: value })),
                },
                {
                  name: 'confidentiality',
                  label: labels.fields.confidentiality,
                  type: 'select',
                  options: ADMINISTRATIVE_NOTE_CONFIDENTIALITY.map((value) => ({
                    value,
                    label: value,
                  })),
                },
                { name: 'title', label: labels.fields.noteTitle, type: 'text', required: true },
                { name: 'content', label: labels.fields.content, type: 'textarea', required: true },
              ]}
            />
          </div>
        ) : null}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">
            {dictionary.admin.admissions.fields.status}
          </h3>
          <ul className="mt-3 space-y-2 text-sm">
            {record.statusHistory.map((entry) => (
              <li key={entry.id} className="rounded-lg bg-white p-3">
                <p className="font-medium text-ink">
                  {entry.fromStatus ?? '—'} → {entry.toStatus}
                </p>
                <p className="text-xs text-ink/55">
                  {date(entry.effectiveDate ?? entry.createdAt)} · {entry.reason ?? '—'}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{dictionary.admin.audit}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            {record.activity.map((entry) => (
              <li key={entry.id} className="rounded-lg bg-white p-3">
                <p className="font-medium text-ink">{entry.action}</p>
                <p className="text-xs text-ink/55">
                  {entry.entityType} · {date(entry.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
