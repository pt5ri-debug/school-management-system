import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import { getClientAddress, getUserAgent, type AuthContext } from '@/lib/security/session';
import { DOCUMENT_ADMIN_PERMISSIONS } from '@/lib/documents/constants';
import {
  activateDocument,
  addDocumentVersion,
  approveDisposal,
  archiveDocument,
  assignRetention,
  bulkCreateDocuments,
  createDocument,
  disposeDocument,
  exportDocumentRegisterCsv,
  getDocument,
  getDocumentDashboard,
  getDocumentFile,
  getDocumentVersions,
  listDocuments,
  restoreArchivedDocument,
  restoreDocumentVersion,
  reviewDocument,
  scanDocumentIntegrity,
  submitDocument,
  updateDocument,
} from '@/lib/documents/documents';
import { addDocumentAssociation, removeDocumentAssociation } from '@/lib/documents/associations';
import {
  createDocumentCategory,
  getCategory,
  listDocumentCategories,
  updateDocumentCategory,
} from '@/lib/documents/categories';
import {
  getDocumentSettings,
  listDocumentBranches,
  saveDocumentSettings,
} from '@/lib/documents/settings';
import {
  createRetentionPolicy,
  listDocumentAudit,
  listRetentionEvents,
  listRetentionPolicies,
  updateRetentionPolicy,
} from '@/lib/documents/retention';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, DOCUMENT_ADMIN_PERMISSIONS);
}

function numberQuery(value: string | null): number | undefined {
  if (value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function booleanQuery(value: string | null): boolean | undefined {
  if (value === null || value === '') return undefined;
  return value === 'true';
}

function listQuery(request: Request) {
  const url = new URL(request.url);
  return {
    page: numberQuery(url.searchParams.get('page')),
    pageSize: numberQuery(url.searchParams.get('pageSize')),
    search: url.searchParams.get('search') ?? undefined,
    categoryId: url.searchParams.get('categoryId') ?? undefined,
    status: url.searchParams.get('status') ?? undefined,
    confidentiality: url.searchParams.get('confidentiality') ?? undefined,
    branchId: url.searchParams.get('branchId') ?? undefined,
    tag: url.searchParams.get('tag') ?? undefined,
    archived: booleanQuery(url.searchParams.get('archived')),
    from: url.searchParams.get('from') ?? undefined,
    to: url.searchParams.get('to') ?? undefined,
    expiringDays: numberQuery(url.searchParams.get('expiringDays')),
    sort: (url.searchParams.get('sort') ?? undefined) as
      'newest' | 'oldest' | 'title' | 'reference' | undefined,
  };
}

function contentDisposition(fileName: string, mode: 'inline' | 'attachment'): string {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `${mode}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await authContext(request);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const url = new URL(request.url);
    if (key === 'dashboard') return ok(await getDocumentDashboard(context));
    if (key === 'branches') return ok({ items: await listDocumentBranches(context) });
    if (key === 'categories') {
      return ok({
        items: await listDocumentCategories(
          context,
          booleanQuery(url.searchParams.get('includeInactive')),
        ),
      });
    }
    if (segments[0] === 'categories' && segments[1]) {
      return ok({ item: await getCategory(context, segments[1]) });
    }
    if (key === 'settings') {
      return ok(await getDocumentSettings(context, url.searchParams.get('branchId') ?? null));
    }
    if (key === 'retention-policies') {
      return ok({ items: await listRetentionPolicies(context) });
    }
    if (key === 'retention-events') {
      return ok({
        items: await listRetentionEvents(context, url.searchParams.get('documentId') ?? undefined),
      });
    }
    if (key === 'audit') return ok(await listDocumentAudit(context));
    if (key === 'integrity') return ok(await scanDocumentIntegrity(context));
    if (key === 'export') {
      const csv = await exportDocumentRegisterCsv(context);
      return new Response(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': contentDisposition('document-register.csv', 'attachment'),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (key === 'documents') return ok(await listDocuments(context, listQuery(request)));
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'versions') {
      return ok({ items: await getDocumentVersions(context, segments[1]) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'file') {
      const file = await getDocumentFile(context, segments[1], {
        versionId: url.searchParams.get('versionId'),
        action: url.searchParams.get('mode') === 'preview' ? 'preview' : 'download',
        ipAddress: getClientAddress(request),
        userAgent: getUserAgent(request),
      });
      return new Response(file.stream, {
        headers: {
          'Content-Type': file.mimeType,
          'Content-Length': String(file.sizeBytes),
          'Content-Disposition': contentDisposition(
            file.fileName,
            url.searchParams.get('mode') === 'preview' ? 'inline' : 'attachment',
          ),
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    }
    if (segments[0] === 'documents' && segments[1]) {
      return ok({ item: await getDocument(context, segments[1]) });
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await authContext(request);
    assertCsrf(request, context);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    if (key === 'documents') {
      return ok({ item: await createDocument(context, await request.formData()) }, 201);
    }
    if (key === 'documents/bulk') {
      return ok(await bulkCreateDocuments(context, await request.formData()), 201);
    }
    if (key === 'categories') {
      return ok({ item: await createDocumentCategory(context, await readJson(request)) }, 201);
    }
    if (key === 'settings') {
      const body = (await readJson(request)) as Record<string, unknown>;
      return ok(await saveDocumentSettings(context, body as never));
    }
    if (key === 'retention-policies') {
      return ok({ item: await createRetentionPolicy(context, await readJson(request)) }, 201);
    }
    if (
      segments[0] === 'documents' &&
      segments[1] &&
      segments[2] === 'versions' &&
      segments[4] === 'restore'
    ) {
      return ok({ item: await restoreDocumentVersion(context, segments[1], segments[3] ?? '') });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'versions') {
      return ok(
        { item: await addDocumentVersion(context, segments[1], await request.formData()) },
        201,
      );
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'submit') {
      return ok({ item: await submitDocument(context, segments[1]) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'review') {
      const body = (await readJson(request)) as { decision?: string; comments?: string };
      if (body.decision !== 'APPROVE' && body.decision !== 'REJECT' && body.decision !== 'RETURN') {
        return ok({ error: 'invalid_decision', message: 'Decision is invalid' }, 400);
      }
      return ok({
        item: await reviewDocument(context, segments[1], {
          decision: body.decision,
          comments: body.comments ?? null,
        }),
      });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'activate') {
      return ok({ item: await activateDocument(context, segments[1]) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'archive') {
      return ok({ item: await archiveDocument(context, segments[1]) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'restore') {
      return ok({ item: await restoreArchivedDocument(context, segments[1]) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'retention') {
      return ok({
        item: await assignRetention(context, segments[1], (await readJson(request)) as never),
      });
    }
    if (
      segments[0] === 'documents' &&
      segments[1] &&
      segments[2] === 'disposal' &&
      segments[3] === 'approve'
    ) {
      const body = (await readJson(request)) as { reason?: string };
      return ok({ item: await approveDisposal(context, segments[1], body.reason ?? '') });
    }
    if (
      segments[0] === 'documents' &&
      segments[1] &&
      segments[2] === 'disposal' &&
      segments[3] === 'execute'
    ) {
      const body = (await readJson(request)) as { reason?: string };
      return ok({ item: await disposeDocument(context, segments[1], body.reason ?? '') });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'associations') {
      await addDocumentAssociation(context, segments[1], await readJson(request));
      return ok({ item: await getDocument(context, segments[1]) });
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await authContext(request);
    assertCsrf(request, context);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    if (segments[0] === 'documents' && segments[1]) {
      return ok({ item: await updateDocument(context, segments[1], await readJson(request)) });
    }
    if (segments[0] === 'categories' && segments[1]) {
      return ok({
        item: await updateDocumentCategory(context, segments[1], await readJson(request)),
      });
    }
    if (segments[0] === 'retention-policies' && segments[1]) {
      return ok({
        item: await updateRetentionPolicy(context, segments[1], await readJson(request)),
      });
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const context = await authContext(request);
    assertCsrf(request, context);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    if (
      segments[0] === 'documents' &&
      segments[1] &&
      segments[2] === 'associations' &&
      segments[3]
    ) {
      await removeDocumentAssociation(context, segments[1], segments[3]);
      return ok({ item: await getDocument(context, segments[1]) });
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
