import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { hasAnyPermission, requireAnyPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import { prisma } from '@/lib/db';
import {
  COMMUNICATIONS_ADMIN_PERMISSIONS,
  COMMUNICATIONS_PERMISSIONS,
} from '@/lib/communications/constants';
import {
  createAnnouncement,
  dispatchDueAnnouncements,
  getAnnouncement,
  listAnnouncements,
  linkAnnouncementAttachment,
  transitionAnnouncement,
  updateAnnouncement,
} from '@/lib/communications/announcements';
import {
  createTemplate,
  listTemplates,
  renderTemplate,
  updateTemplate,
} from '@/lib/communications/templates';
import {
  createEvent,
  dispatchEventReminders,
  getEvent,
  listEvents,
  transitionEvent,
  updateEvent,
} from '@/lib/communications/events';
import {
  actOnRequest,
  createRequest,
  getRequest,
  listRequests,
} from '@/lib/communications/requests';
import { getCommunicationDashboard, getCommunicationReport } from '@/lib/communications/reports';
import { sendInternalNotification } from '@/lib/communications/notifications';
import {
  getCommunicationOptions,
  getCommunicationSetting,
  updateCommunicationSetting,
} from '@/lib/communications/settings';
import { downloadCommunicationAttachment } from '@/lib/communications/documents';
import {
  announcementActionSchema,
  announcementQuerySchema,
  createAnnouncementSchema,
  createEventSchema,
  createRequestSchema,
  eventActionSchema,
  eventQuerySchema,
  renderTemplateSchema,
  reportQuerySchema,
  requestActionSchema,
  requestQuerySchema,
  sendNotificationSchema,
  communicationSettingSchema,
  templateSchema,
  updateAnnouncementSchema,
} from '@/lib/communications/schemas';
import { communicationError } from '@/lib/communications/shared';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, COMMUNICATIONS_ADMIN_PERMISSIONS);
}

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function queryObject(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

function query<T extends z.ZodType>(schema: T, request: Request): z.infer<T> {
  return schema.parse(queryObject(request));
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await authContext(request);
    const segments = (await routeContext.params).path ?? [];
    const key = segments.join('/');
    const url = new URL(request.url);
    if (key === 'overview') {
      return ok(
        await getCommunicationDashboard(context, url.searchParams.get('branchId') ?? undefined),
      );
    }
    if (key === 'options') {
      if (
        !hasAnyPermission(context, [
          COMMUNICATIONS_PERMISSIONS.announcementCreate,
          COMMUNICATIONS_PERMISSIONS.eventManage,
          COMMUNICATIONS_PERMISSIONS.notificationSend,
        ])
      ) {
        throw communicationError(403, 'forbidden', 'You cannot load audience options');
      }
      const branchId = url.searchParams.get('branchId');
      if (!branchId) throw communicationError(400, 'branch_required', 'branchId is required');
      return ok(await getCommunicationOptions(context, branchId));
    }
    if (key === 'settings') {
      if (!context.permissions.has(COMMUNICATIONS_PERMISSIONS.settingsManage)) {
        throw communicationError(403, 'forbidden', 'You cannot view communication settings');
      }
      const branchId = url.searchParams.get('branchId');
      if (!branchId) throw communicationError(400, 'branch_required', 'branchId is required');
      return ok(await getCommunicationSetting(context, branchId));
    }
    if (key === 'announcements') {
      return ok(await listAnnouncements(context, query(announcementQuerySchema, request)));
    }
    if (segments[0] === 'announcements' && segments[1]) {
      return ok(await getAnnouncement(context, segments[1]));
    }
    if (key === 'templates') {
      return ok({ templates: await listTemplates(context, true) });
    }
    if (key === 'events') {
      return ok(await listEvents(context, query(eventQuerySchema, request)));
    }
    if (segments[0] === 'events' && segments[1]) {
      return ok(await getEvent(context, segments[1]));
    }
    if (key === 'requests') {
      return ok(await listRequests(context, query(requestQuerySchema, request)));
    }
    if (segments[0] === 'requests' && segments[1]) {
      return ok(await getRequest(context, segments[1]));
    }
    if (key === 'reports') {
      return ok(await getCommunicationReport(context, query(reportQuerySchema, request)));
    }
    if (segments[0] === 'attachments' && segments.length === 4) {
      const kind = segments[1] as 'announcement' | 'event' | 'request';
      const download = await downloadCommunicationAttachment(context, {
        kind,
        entityId: segments[2] ?? '',
        attachmentId: segments[3] ?? '',
      });
      return new Response(new Uint8Array(download.bytes), {
        headers: {
          'Cache-Control': 'no-store',
          'Content-Type': download.view.mimeType,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
            download.view.originalName,
          )}`,
        },
      });
    }
    if (key === 'audit') {
      if (!context.permissions.has(COMMUNICATIONS_PERMISSIONS.auditView)) {
        throw communicationError(403, 'forbidden', 'You cannot view communications audit history');
      }
      const logs = await prisma.auditLog.findMany({
        where: {
          organizationId: context.user.organizationId,
          action: { startsWith: 'communications.' },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return ok({ events: logs });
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
    const segments = (await routeContext.params).path ?? [];
    const key = segments.join('/');
    if (key === 'announcements') {
      const input = createAnnouncementSchema.parse(await readJson(request));
      return ok(await createAnnouncement(context, input), 201);
    }
    if (segments[0] === 'announcements' && segments[1] && segments[2] === 'action') {
      const input = announcementActionSchema.parse(await readJson(request));
      return ok(await transitionAnnouncement(context, segments[1], input));
    }
    if (segments[0] === 'announcements' && segments[1] && segments[2] === 'attachments') {
      const input = z.object({ attachmentId: z.string().uuid() }).parse(await readJson(request));
      return ok(await linkAnnouncementAttachment(context, segments[1], input.attachmentId), 201);
    }
    if (segments[0] === 'announcements' && segments[1]) {
      const input = updateAnnouncementSchema.parse(await readJson(request));
      return ok(await updateAnnouncement(context, segments[1], input));
    }
    if (key === 'templates') {
      const input = templateSchema.parse(await readJson(request));
      return ok(await createTemplate(context, input), 201);
    }
    if (key === 'templates/render') {
      const input = renderTemplateSchema.parse(await readJson(request));
      return ok(await renderTemplate(context, input));
    }
    if (segments[0] === 'templates' && segments[1]) {
      const input = templateSchema.partial().parse(await readJson(request));
      return ok(await updateTemplate(context, segments[1], input));
    }
    if (key === 'events') {
      const input = createEventSchema.parse(await readJson(request));
      return ok(await createEvent(context, input), 201);
    }
    if (key === 'events/dispatch-reminders') {
      return ok(await dispatchEventReminders(context));
    }
    if (segments[0] === 'events' && segments[1] && segments[2] === 'action') {
      const input = eventActionSchema.parse(await readJson(request));
      return ok(await transitionEvent(context, segments[1], input));
    }
    if (segments[0] === 'events' && segments[1]) {
      const input = createEventSchema.partial().parse(await readJson(request));
      return ok(await updateEvent(context, segments[1], input));
    }
    if (key === 'requests') {
      const input = createRequestSchema.parse(await readJson(request));
      return ok(await createRequest(context, input), 201);
    }
    if (segments[0] === 'requests' && segments[1] && segments[2] === 'action') {
      const input = requestActionSchema.parse(await readJson(request));
      return ok(await actOnRequest(context, segments[1], input));
    }
    if (key === 'settings') {
      const input = communicationSettingSchema.parse(await readJson(request));
      return ok(await updateCommunicationSetting(context, input));
    }
    if (key === 'dispatch-due') {
      return ok(await dispatchDueAnnouncements(context));
    }
    if (key === 'notifications/send') {
      const input = sendNotificationSchema.parse(await readJson(request));
      return ok(await sendInternalNotification(context, input), 201);
    }
    return ok({ error: 'not_found', message: 'Route not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
