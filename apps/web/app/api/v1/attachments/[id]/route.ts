import { NextResponse } from 'next/server';
import { uuidSchema } from '@sms/validation';
import { AttachmentError, getAttachment } from '@/lib/attachments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ id: string }>;
};

function badRequest(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: 'invalid_request', message }, { status });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  const url = new URL(request.url);
  const organizationId = url.searchParams.get('organizationId') ?? '';
  const branchId = url.searchParams.get('branchId') ?? undefined;

  if (!uuidSchema.safeParse(id).success) {
    return badRequest('Attachment id must be a UUID');
  }
  if (!uuidSchema.safeParse(organizationId).success) {
    return badRequest('organizationId must be a UUID');
  }
  if (branchId && !uuidSchema.safeParse(branchId).success) {
    return badRequest('branchId must be a UUID');
  }

  try {
    const { view, bytes } = await getAttachment(id, { organizationId, branchId });
    const fallbackName = view.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': view.mimeType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(view.originalName)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof AttachmentError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: 'attachment_failed', message: 'Attachment could not be read' },
      { status: 500 },
    );
  }
}
