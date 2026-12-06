import { NextResponse } from 'next/server';
import { uuidSchema } from '@sms/validation';
import { AttachmentError, getAttachment } from '@/lib/attachments';
import { assertBranchAccess, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ id: string }>;
};

function badRequest(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: 'invalid_request', message }, { status });
}

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  try {
    const auth = await requirePermission(request, 'attachment.view');
    const { id } = await context.params;
    const url = new URL(request.url);
    const branchId = url.searchParams.get('branchId') ?? undefined;

    if (!uuidSchema.safeParse(id).success) {
      return badRequest('Attachment id must be a UUID');
    }
    if (branchId && !uuidSchema.safeParse(branchId).success) {
      return badRequest('branchId must be a UUID');
    }
    await assertBranchAccess(auth, branchId);

    const { view, bytes } = await getAttachment(id, {
      organizationId: auth.user.organizationId,
      branchId,
    });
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
    return jsonError(error);
  }
}
