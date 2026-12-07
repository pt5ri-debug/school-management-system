import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { hasPermission, requireAnyPermission } from '@/lib/security/authorization';
import { PAYROLL_ADMIN_PERMISSIONS, PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import {
  payrollAdjustmentActionSchema,
  payrollAdjustmentCreateSchema,
  payrollComponentSchema,
  payrollComponentUpdateSchema,
  payrollListQuerySchema,
  payrollPaymentBatchActionSchema,
  payrollPaymentBatchSchema,
  payrollPeriodActionSchema,
  payrollPeriodCreateSchema,
  payrollReportQuerySchema,
  payrollSettingsUpdateSchema,
  employeeSalaryActionSchema,
  employeeSalarySchema,
  payslipActionSchema,
  salaryStructureSchema,
  salaryStructureUpdateSchema,
} from '@/lib/payroll/schemas';
import {
  createPayrollComponent,
  createSalaryStructure,
  getPayrollDashboard,
  getPayrollSettings,
  listPayrollComponents,
  listSalaryStructures,
  updatePayrollComponent,
  updatePayrollSettings,
  updateSalaryStructure,
} from '@/lib/payroll/settings';
import {
  assignEmployeeSalary,
  employeeSalaryAction,
  getEmployeeSalary,
  listEmployeeSalaries,
} from '@/lib/payroll/salaries';
import {
  createPayrollPeriod,
  getPayrollPeriodDetail,
  listPayrollPeriods,
  transitionPayrollPeriod,
} from '@/lib/payroll/periods';
import {
  createPayrollAdjustment,
  listPayrollAdjustments,
  transitionPayrollAdjustment,
} from '@/lib/payroll/adjustments';
import {
  getPayslip,
  listPayslips,
  payslipAction,
} from '@/lib/payroll/payslips';
import {
  cancelPayrollPaymentBatch,
  initiatePayrollPaymentBatch,
  listPayrollPaymentBatches,
} from '@/lib/payroll/payments';
import { generatePayrollReport, payrollReportToCsv } from '@/lib/payroll/reports';
import { csvResponse, parseQuery, queryObject } from '@/lib/payroll/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ path: string[] }> };

async function context(request: Request) {
  return requireAnyPermission(request, PAYROLL_ADMIN_PERMISSIONS);
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const auth = await context(request);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    if (key === 'overview') {
      return NextResponse.json(await getPayrollDashboard(auth, queryObject(request)['branchId']), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (key === 'settings') {
      return NextResponse.json(
        await getPayrollSettings(auth, queryObject(request)['branchId']),
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'components') {
      return NextResponse.json(
        { components: await listPayrollComponents(auth) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'structures') {
      return NextResponse.json(
        { structures: await listSalaryStructures(auth) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'salaries') {
      const query = parseQuery(payrollListQuerySchema, request);
      return NextResponse.json(await listEmployeeSalaries(auth, query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (segments[0] === 'salaries' && segments[1]) {
      return NextResponse.json(
        { salary: await getEmployeeSalary(auth, segments[1]) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'periods') {
      const query = parseQuery(payrollListQuerySchema, request);
      return NextResponse.json(await listPayrollPeriods(auth, query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (segments[0] === 'periods' && segments[1] && segments.length === 2) {
      return NextResponse.json(await getPayrollPeriodDetail(auth, segments[1]), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (key === 'adjustments') {
      const query = parseQuery(payrollListQuerySchema, request);
      return NextResponse.json(await listPayrollAdjustments(auth, query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (key === 'payslips') {
      const query = parseQuery(payrollListQuerySchema, request);
      return NextResponse.json(await listPayslips(auth, query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (segments[0] === 'payslips' && segments[1]) {
      return NextResponse.json(
        { payslip: await getPayslip(auth, segments[1]) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'payments') {
      const query = parseQuery(payrollListQuerySchema, request);
      return NextResponse.json(await listPayrollPaymentBatches(auth, query), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (key === 'reports') {
      const query = parseQuery(payrollReportQuerySchema, request);
      const report = await generatePayrollReport(auth, query);
      if (query.format === 'csv') {
        if (!hasPermission(auth, PAYROLL_PERMISSIONS.reportExport)) {
          return NextResponse.json(
            { error: 'forbidden', message: 'You cannot export payroll reports' },
            { status: 403, headers: { 'Cache-Control': 'no-store' } },
          );
        }
        return csvResponse(payrollReportToCsv(report), `payroll-${query.report.toLowerCase()}.csv`);
      }
      return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json(
      { error: 'not_found', message: 'Payroll route was not found' },
      { status: 404 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const auth = await context(request);
    assertCsrf(request, auth);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    if (key === 'components') {
      const input = payrollComponentSchema.parse(await readJson(request));
      return NextResponse.json(
        { component: await createPayrollComponent(auth, input) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'structures') {
      const input = salaryStructureSchema.parse(await readJson(request));
      return NextResponse.json(
        { structure: await createSalaryStructure(auth, input) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'salaries') {
      const input = employeeSalarySchema.parse(await readJson(request));
      return NextResponse.json(
        { salary: await assignEmployeeSalary(auth, input) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'salaries' && segments[1]) {
      const input = employeeSalaryActionSchema.parse(await readJson(request));
      return NextResponse.json(
        { salary: await employeeSalaryAction(auth, segments[1], input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'periods') {
      const input = payrollPeriodCreateSchema.parse(await readJson(request));
      return NextResponse.json(
        { period: await createPayrollPeriod(auth, input) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'periods' && segments[1] && segments[2] === 'actions') {
      const input = payrollPeriodActionSchema.parse(await readJson(request));
      return NextResponse.json(
        { result: await transitionPayrollPeriod(auth, segments[1], input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'adjustments') {
      const input = payrollAdjustmentCreateSchema.parse(await readJson(request));
      return NextResponse.json(await createPayrollAdjustment(auth, input), {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (segments[0] === 'adjustments' && segments[1] && segments[2] === 'actions') {
      const input = payrollAdjustmentActionSchema.parse(await readJson(request));
      return NextResponse.json(
        { adjustment: await transitionPayrollAdjustment(auth, segments[1], input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'payslips' && segments[1] && segments[2] === 'actions') {
      const input = payslipActionSchema.parse(await readJson(request));
      return NextResponse.json(
        { payslip: await payslipAction(auth, segments[1], input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (key === 'payments') {
      const input = payrollPaymentBatchSchema.parse(await readJson(request));
      return NextResponse.json(await initiatePayrollPaymentBatch(auth, input), {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (segments[0] === 'payments' && segments[1] && segments[2] === 'actions') {
      const input = payrollPaymentBatchActionSchema.parse(await readJson(request));
      return NextResponse.json(
        { batch: await cancelPayrollPaymentBatch(auth, segments[1], input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { error: 'not_found', message: 'Payroll route was not found' },
      { status: 404 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const auth = await context(request);
    assertCsrf(request, auth);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    if (key === 'settings') {
      const input = payrollSettingsUpdateSchema.parse(await readJson(request));
      return NextResponse.json(
        { setting: await updatePayrollSettings(auth, input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'components' && segments[1]) {
      const body = (await readJson(request)) as Record<string, unknown>;
      const input = payrollComponentUpdateSchema.parse({ ...body, id: segments[1] });
      return NextResponse.json(
        { component: await updatePayrollComponent(auth, input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'structures' && segments[1]) {
      const body = (await readJson(request)) as Record<string, unknown>;
      const input = salaryStructureUpdateSchema.parse({ ...body, id: segments[1] });
      return NextResponse.json(
        { structure: await updateSalaryStructure(auth, input) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      { error: 'not_found', message: 'Payroll route was not found' },
      { status: 404 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
