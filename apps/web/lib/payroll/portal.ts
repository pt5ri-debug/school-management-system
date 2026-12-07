import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { assertPermission, getEmployeeForUser } from './shared';
import { getMyPayslips, getMySalary } from './payslips';
import { PAYROLL_PERMISSIONS } from './constants';

export async function getMyPayroll(context: AuthContext) {
  assertPermission(context, PAYROLL_PERMISSIONS.selfView);
  const employee = await getEmployeeForUser(context);
  const [{ salary }, { payslips }] = await Promise.all([
    getMySalary(context),
    getMyPayslips(context),
  ]);
  const [payments, currencies] = await Promise.all([
    withSqliteRetry(() =>
      prisma.payrollPayment.findMany({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
        },
        include: { batch: { include: { period: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: true },
      }),
    ),
  ]);
  const currencyPrecisions = Object.fromEntries(
    currencies.map((currency) => [
      currency.currencyCode,
      currency.precisionOverride ?? currency.currency.minorUnits,
    ]),
  );
  return { employee, salary, payslips, payments, currencyPrecisions };
}
