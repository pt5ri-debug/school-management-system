# Salary Assignments and Payroll Calculation

## Salary assignment

An employee salary is a versioned assignment, not a mutable field on the employee record. Each
assignment stores:

- employee, branch, currency, and optional salary structure;
- basic salary in integer minor units;
- effective start and optional end date;
- status: `ACTIVE`, `SUSPENDED`, or `ENDED`;
- reason, approver, creator, and append-only event history;
- a component snapshot so later structure changes do not rewrite history.

Assigning a revision with `closePrevious` closes the previous open assignment on the day before the
new effective date. An overlapping assignment is rejected unless the caller explicitly permits an
overlap. Ending an assignment records the effective date and preserves the row.

## Calculation inputs

A payroll period calculation reads:

- the effective salary assignment for each eligible employee;
- the salary component snapshot attached to that assignment;
- approved staff attendance rows inside the period;
- approved leave requests inside the period;
- approved payroll adjustments for the period and employee;
- the branch payroll policy.

Missing attendance is not treated as absence. Only an explicit `ABSENT` attendance row creates an
absence deduction. Approved leave suppresses attendance deductions for the same date.

## Formulas

All amounts are integer minor units. `dailyRate = round(basic / workingDaysPerMonth)`.

| Line                | Formula                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| Fixed component     | configured amount                                                                                      |
| Percent of basic    | `round(basic × rateBasisPoints / 10000)`                                                               |
| Per-day component   | `amount × workingDaysPerMonth`                                                                         |
| Per-hour component  | `amount × workingDaysPerMonth × workingHoursPerDay`                                                    |
| Overtime            | `round(basic × overtimeMinutes × overtimeRateBasisPoints / (workingDays × workingHours × 60 × 10000))` |
| Absence             | `round(dailyRate × absenceDays × absenceDeductionBasisPoints / 10000)`                                 |
| Unpaid leave        | `round(dailyRate × unpaidDays × unpaidLeaveDeductionBasisPoints / 10000)`                              |
| Late arrival        | `lateMinutes × lateDeductionPerMinuteMinor`                                                            |
| Early departure     | `earlyMinutes × earlyDeductionPerMinuteMinor`                                                          |
| Approved adjustment | adjustment amount, classified as earning or deduction                                                  |

Gross = basic + allowances + overtime + bonus + additions.

Deductions = unpaid leave + absence + late + early + other deductions.

Net = max(0, gross − deductions).

## Rounding

`roundingMode` is `half_up`, `half_even`, `down`, or `up`. The same mode applies to every rounded
division in a period. The calculation snapshot stores the policy, attendance totals, leave totals,
salary component identifiers, adjustment identifiers, and generation timestamp.

## Adjustments

Adjustments have a type, amount, reason, idempotency key, status, and approval metadata. Only
`APPROVED` adjustments are applied. Applying an adjustment sets `APPLIED` and links it to the
payroll entry. Rejected, cancelled, and applied adjustments cannot be edited through ordinary
workflow.

## Currency

The period uses the branch payroll currency. If it differs from the organization base currency, the
service creates an exchange-rate snapshot and stores both transaction and base amounts on the entry
and period. The snapshot is immutable for that calculation version.
