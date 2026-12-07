import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { getLetter, renderLetterHtml } from '@/lib/hr/requests';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.requestView);
    const { id } = await routeContext.params;
    const letter = await getLetter(context, uuidSchema.parse(id));
    return new Response(renderLetterHtml(letter), {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
