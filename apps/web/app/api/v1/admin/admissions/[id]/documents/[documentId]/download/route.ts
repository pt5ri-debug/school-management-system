import { NextResponse } from 'next/server';
import { downloadApplicationDocument } from '@/lib/admissions/documents';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string; documentId: string }> };

export async function GET(request: Request, route: RouteContext): Promise<Response> {
  try {
    const context = await requirePermission(request, 'student.document.view');
    const { id, documentId } = await route.params;
    const { view, bytes } = await downloadApplicationDocument(context, id, documentId);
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
    return jsonError(error) as NextResponse;
  }
}
