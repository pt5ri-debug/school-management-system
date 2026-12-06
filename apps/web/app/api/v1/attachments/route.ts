import { NextResponse } from 'next/server';
import { uuidSchema } from '@sms/validation';
import { AttachmentError, createAttachment } from '@/lib/attachments';
import { getEnvironment } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function badRequest(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: 'invalid_request', message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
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

  const organizationId = String(form.get('organizationId') ?? '').trim();
  const branchIdRaw = String(form.get('branchId') ?? '').trim();
  const branchId = branchIdRaw || undefined;
  const file = form.get('file');

  if (!uuidSchema.safeParse(organizationId).success) {
    return badRequest('organizationId must be a UUID');
  }
  if (branchId && !uuidSchema.safeParse(branchId).success) {
    return badRequest('branchId must be a UUID');
  }
  if (!(file instanceof File)) {
    return badRequest('A file field is required');
  }

  try {
    const attachment = await createAttachment({ organizationId, branchId, file });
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
}
