import { NextResponse } from 'next/server';
import { confirmStudentImport } from '@/lib/admissions/import';
import { confirmStudentImportSchema } from '@/lib/admissions/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.profile.create');
    assertCsrf(request, context);
    const input = confirmStudentImportSchema.parse(await readJson(request));
    const result = await confirmStudentImport(context, input);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
