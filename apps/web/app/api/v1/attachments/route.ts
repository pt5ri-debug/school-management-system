import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { uuidSchema } from '@sms/validation';
import { AttachmentError, createAttachment } from '@/lib/attachments';
import { getEnvironment } from '@/lib/env';
import { assertBranchAccess, requirePermission } from '@/lib/security/authorization';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function badRequest(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: 'invalid_request', message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attachment.create');
    assertCsrf(request, context);

    const contentLength = Number(request.headers.get('content-length') ?? '0');
    if (
      Number.isFinite(contentLength) &&
      contentLength > getEnvironment().MAX_UPLOAD_BYTES + 1024 * 1024
    ) {
      return badRequest('The uploaded file exceeds the configured size limit', 413);
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return badRequest('Request body must be multipart form data');
    }

    const branchIdRaw = String(form.get('branchId') ?? '').trim();
    const branchId = branchIdRaw || undefined;
    const file = form.get('file');

    if (branchId && !uuidSchema.safeParse(branchId).success) {
      return badRequest('branchId must be a UUID');
    }
    if (!(file instanceof File)) {
      return badRequest('A file field is required');
    }
    await assertBranchAccess(context, branchId);

    try {
      const attachment = await createAttachment({
        organizationId: context.user.organizationId,
        branchId,
        file,
      });
      return NextResponse.json(attachment, { status: 201 });
    } catch (error) {
      if (error instanceof AttachmentError) {
        return NextResponse.json(
          { error: error.code, message: error.message },
          { status: error.status },
        );
      }
      return NextResponse.json(
        { error: 'attachment_failed', message: 'Attachment could not be stored' },
        { status: 500 },
      );
    }
  } catch (error) {
    return jsonError(error);
  }
}
