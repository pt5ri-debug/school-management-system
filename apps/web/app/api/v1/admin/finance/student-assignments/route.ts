import { NextResponse } from 'next/server';
import {
  listStudentFeeAssignments,
  requestStudentFeeAssignment,
} from '@/lib/finance/fee-structures';
import {
  studentAssignmentListQuerySchema,
  studentFeeAssignmentSchema,
} from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'finance.student_assignment.manage');
    return NextResponse.json(
      await listStudentFeeAssignments(
        context,
        parseQuery(studentAssignmentListQuerySchema, request),
      ),
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.student_assignment.manage');
    assertCsrf(request, context);
    const input = studentFeeAssignmentSchema.parse(await readJson(request));
    return NextResponse.json(
      { assignment: await requestStudentFeeAssignment(context, input) },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
