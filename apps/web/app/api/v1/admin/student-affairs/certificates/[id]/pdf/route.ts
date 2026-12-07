import { getDocumentPdf } from '@/lib/student-affairs/documents';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

function pdfResponse(bytes: Buffer, filename: string): Response {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(bytes.byteLength),
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(request: Request, route: RouteContext): Promise<Response> {
  try {
    const context = await requirePermission(request, 'student-affairs.document.issue');
    const { id } = await route.params;
    const { bytes, filename } = await getDocumentPdf(context, id, false);
    return pdfResponse(bytes, filename);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, route: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.document.issue');
    assertCsrf(request, context);
    const { id } = await route.params;
    const { bytes, filename } = await getDocumentPdf(context, id, true);
    return pdfResponse(bytes, filename);
  } catch (error) {
    return jsonError(error);
  }
}
