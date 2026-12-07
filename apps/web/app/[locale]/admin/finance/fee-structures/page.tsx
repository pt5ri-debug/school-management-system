import { listFeeStructures, listStudentFeeAssignments } from '@/lib/finance/fee-structures';
import {
  getFinanceOptions,
  branchOptions,
  yearOptions,
  stageOptions,
  gradeOptions,
  sectionOptions,
  itemOptions,
  currencyOptions,
  studentOptions,
} from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForm } from '@/components/finance/finance-client';
import {
  EmptyState,
  FinanceForbidden,
  FinanceHeader,
  Money,
  StatusBadge,
} from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function FeeStructuresPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const page = await requireFinancePage(params, ['finance.fee_structure.manage']);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [structures, assignments, options] = await Promise.all([
    listFeeStructures(context, { pageSize: 100 }),
    listStudentFeeAssignments(context, { pageSize: 100 }),
    getFinanceOptions(context),
  ]);
  const precision = new Map(
    options.currencies.map((entry) => [
      entry.currency.code,
      entry.precisionOverride ?? entry.currency.minorUnits,
    ]),
  );
  return (
    <div>
      <FinanceHeader
        title={labels.nav.feeStructures}
        subtitle={labels.overview.structuresText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.create}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/fee-structures"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.create}
          fields={[
            {
              name: 'branchId',
              label: labels.fields.branch,
              type: 'select',
              required: true,
              options: branchOptions(options, locale),
            },
            {
              name: 'academicYearId',
              label: labels.fields.academicYear,
              type: 'select',
              required: true,
              options: yearOptions(options),
            },
            {
              name: 'stageId',
              label: labels.fields.stage,
              type: 'select',
              options: stageOptions(options, locale),
            },
            {
              name: 'gradeId',
              label: labels.fields.grade,
              type: 'select',
              options: gradeOptions(options, locale),
            },
            {
              name: 'sectionId',
              label: labels.fields.section,
              type: 'select',
              options: sectionOptions(options, locale),
            },
            { name: 'studentCategory', label: labels.fields.studentCategory },
            {
              name: 'feeItemId',
              label: labels.fields.feeItem,
              type: 'select',
              required: true,
              options: itemOptions(options, locale),
            },
            {
              name: 'currencyCode',
              label: labels.fields.currency,
              type: 'select',
              required: true,
              options: currencyOptions(options),
            },
            {
              name: 'amountMinor',
              label: labels.fields.amountMinor,
              type: 'number',
              required: true,
            },
            {
              name: 'firstDueDate',
              label: labels.fields.firstDueDate,
              type: 'date',
              required: true,
            },
            {
              name: 'installmentCount',
              label: labels.fields.installmentCount,
              type: 'number',
              required: true,
              defaultValue: '1',
            },
            {
              name: 'installmentIntervalDays',
              label: labels.fields.intervalDays,
              type: 'number',
              required: true,
              defaultValue: '30',
            },
            { name: 'notes', label: labels.fields.notes, type: 'textarea' },
          ]}
        />
      </section>
      {structures.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="mb-8 overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.feeItem}</th>
                <th className="px-3 py-2 text-start">{labels.fields.branch}</th>
                <th className="px-3 py-2 text-start">{labels.fields.academicYear}</th>
                <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.installmentCount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.dueDate}</th>
              </tr>
            </thead>
            <tbody>
              {structures.items.map((structure) => (
                <tr key={structure.id} className="border-t border-ink/5">
                  <td className="px-3 py-2">
                    {locale === 'ar' ? structure.feeItemNameAr : structure.feeItemNameEn}
                  </td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? structure.branchNameAr : structure.branchNameEn}
                  </td>
                  <td className="px-3 py-2">{structure.academicYearName}</td>
                  <td className="px-3 py-2">
                    <Money
                      minor={structure.amountMinor}
                      currencyCode={structure.currencyCode}
                      precision={precision.get(structure.currencyCode) ?? 2}
                    />
                  </td>
                  <td className="px-3 py-2">{structure.installmentCount}</td>
                  <td className="px-3 py-2">
                    {new Date(structure.firstDueDate).toISOString().slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.assign}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/student-assignments"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.assign}
          fields={[
            {
              name: 'studentId',
              label: labels.fields.student,
              type: 'select',
              required: true,
              options: studentOptions(options, locale),
            },
            {
              name: 'feeStructureId',
              label: labels.fields.feeItem,
              type: 'select',
              required: true,
              options: structures.items.map((structure) => ({
                value: structure.id,
                label: `${locale === 'ar' ? structure.feeItemNameAr : structure.feeItemNameEn} — ${structure.academicYearName}`,
              })),
            },
            {
              name: 'customAmountMinor',
              label: labels.fields.amountMinor,
              type: 'number',
              required: true,
            },
            { name: 'reason', label: labels.fields.reason, type: 'textarea', required: true },
            { name: 'effectiveFrom', label: labels.fields.from, type: 'date', required: true },
            { name: 'effectiveTo', label: labels.fields.to, type: 'date' },
          ]}
        />
      </section>
      {assignments.items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.student}</th>
                <th className="px-3 py-2 text-start">{labels.fields.feeItem}</th>
                <th className="px-3 py-2 text-start">{labels.fields.amount}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
              </tr>
            </thead>
            <tbody>
              {assignments.items.map((assignment) => (
                <tr key={assignment.id} className="border-t border-ink/5">
                  <td className="px-3 py-2">
                    {locale === 'ar' ? assignment.studentNameAr : assignment.studentNameEn}
                  </td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? assignment.feeItemNameAr : assignment.feeItemNameEn}
                  </td>
                  <td className="px-3 py-2">
                    <Money
                      minor={assignment.customAmountMinor ?? 0}
                      currencyCode="—"
                      precision={2}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge
                      status={assignment.status}
                      label={
                        labels.statuses[assignment.status as keyof typeof labels.statuses] ??
                        assignment.status
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
