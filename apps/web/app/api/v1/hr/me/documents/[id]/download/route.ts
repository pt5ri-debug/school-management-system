import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { prepareMyDocumentDownload, recordMyDocumentAccess } from '@/lib/hr/portal';
import { getAttachment } from '@/lib/attachments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.selfView);
    const { id } = await routeContext.params;
    const document = await prepareMyDocumentDownload(context, uuidSchema.parse(id));
    const { view, bytes } = await getAttachment(document.attachmentId, {
      organizationId: context.user.organizationId,
      branchId: document.branchId,
    });
    await recordMyDocumentAccess(context, document.id);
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
    return jsonError(error);
  }
}
