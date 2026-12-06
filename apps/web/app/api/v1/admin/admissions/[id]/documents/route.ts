import { NextResponse } from 'next/server';
import { uuidSchema } from '@sms/validation';
import { getApplication } from '@/lib/admissions/applications';
import { uploadApplicationDocument } from '@/lib/admissions/documents';
import { getEnvironment } from '@/lib/env';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student.document.view');
    const { id } = await route.params;
    const application = await getApplication(context, id);
    return NextResponse.json(
      { documents: application.documents },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student.document.upload');
    assertCsrf(request, context);
    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (
      Number.isFinite(contentLength) &&
      contentLength > getEnvironment().MAX_UPLOAD_BYTES + 1024 * 1024
    ) {
      return NextResponse.json(
        { error: 'too-large', message: 'The uploaded file exceeds the configured size limit' },
        { status: 413 },
      );
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: 'invalid_request', message: 'Request body must be multipart form data' },
        { status: 400 },
      );
    }
    const categoryId = String(form.get('categoryId') ?? '').trim();
    const file = form.get('file');
    if (!uuidSchema.safeParse(categoryId).success) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'categoryId must be a UUID' },
        { status: 400 },
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'invalid_request', message: 'A file field is required' },
        { status: 400 },
      );
    }
    const { id } = await route.params;
    return NextResponse.json(
      { document: await uploadApplicationDocument(context, id, { categoryId, file }) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
