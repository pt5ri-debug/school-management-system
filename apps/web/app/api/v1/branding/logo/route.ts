import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { readUpload } from '@/lib/storage';
import { withSqliteRetry } from '@/lib/sqlite-retry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_LOGO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export async function GET(request: Request): Promise<Response> {
  try {
    const slug = new URL(request.url).searchParams.get('organizationSlug');
    const organization = await withSqliteRetry(() =>
      prisma.organization.findFirst({
        where: { isActive: true, ...(slug ? { slug } : {}) },
        orderBy: { createdAt: 'asc' },
        select: { logoAttachmentId: true },
      }),
    );
    if (!organization?.logoAttachmentId) {
      return new NextResponse(null, {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: { id: organization.logoAttachmentId ?? '' },
        select: { storagePath: true, mimeType: true },
      }),
    );
    if (!attachment || !PUBLIC_LOGO_TYPES.has(attachment.mimeType)) {
      return new NextResponse(null, {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    const bytes = await readUpload(attachment.storagePath);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': attachment.mimeType,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse(null, {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
