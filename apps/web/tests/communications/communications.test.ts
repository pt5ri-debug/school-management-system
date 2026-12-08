// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { COMMUNICATIONS_PERMISSIONS } from '@/lib/communications/constants';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let adminContext: AuthContext;
let branchBContext: AuthContext;
let limitedContext: AuthContext;
let adminUserId: string;
let branchBUserId: string;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

beforeAll(async () => {
  database = await createTestDatabase('communications');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'communications', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'SECOND', nameEn: 'Second branch', nameAr: 'الفرع الثاني' },
  });
  branchBId = branchB.id;
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const limitedRole = await createRole(prisma, organizationId, 'communications-limited', [
    COMMUNICATIONS_PERMISSIONS.announcementView,
    COMMUNICATIONS_PERMISSIONS.requestView,
    COMMUNICATIONS_PERMISSIONS.requestCreate,
    COMMUNICATIONS_PERMISSIONS.attachmentView,
    COMMUNICATIONS_PERMISSIONS.reportView,
  ]);
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'communications-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminUserId = admin.id;
  const branchBUser = await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'communications-branch-b@example.test',
    roleId: adminRole.id,
  });
  branchBUserId = branchBUser.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'communications-limited@example.test',
    roleId: limitedRole.id,
  });
  adminContext = await contextFor('communications-admin@example.test');
  branchBContext = await contextFor('communications-branch-b@example.test');
  limitedContext = await contextFor('communications-limited@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('communications configuration', () => {
  it('creates branch settings with conservative defaults', async () => {
    const { getCommunicationSetting, updateCommunicationSetting } =
      await import('@/lib/communications/settings');
    const setting = await getCommunicationSetting(adminContext, branchAId);
    expect(setting.requireAnnouncementApproval).toBe(true);
    expect(setting.externalDeliveryEnabled).toBe(false);
    const updated = await updateCommunicationSetting(adminContext, {
      branchId: branchAId,
      requireAnnouncementApproval: true,
      allowParentRequests: true,
      maxAttachmentMb: 8,
      retentionDays: 400,
      defaultCategory: 'ACADEMIC',
      announcementPrefix: 'SCH',
      requestPrefix: 'REQ',
    });
    expect(updated.maxAttachmentMb).toBe(8);
    expect(updated.announcementPrefix).toBe('SCH');
  });

  it('rejects cross-branch settings access', async () => {
    const { getCommunicationSetting } = await import('@/lib/communications/settings');
    await expect(getCommunicationSetting(branchBContext, branchAId)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('announcements', () => {
  let announcementId = '';

  it('creates a draft with a unique reference and audience', async () => {
    const { createAnnouncement } = await import('@/lib/communications/announcements');
    const announcement = await createAnnouncement(adminContext, {
      branchId: branchAId,
      titleEn: 'Science fair',
      titleAr: 'معرض العلوم',
      contentEn: 'The science fair starts next week.',
      contentAr: 'يبدأ معرض العلوم الأسبوع القادم.',
      category: 'ACADEMIC',
      priority: 'NORMAL',
      audiences: [{ targetType: 'ALL_ORGANIZATION' }],
    });
    announcementId = announcement.id;
    expect(announcement.status).toBe('DRAFT');
    expect(announcement.reference).toMatch(/^SCH-/);
    const audiences = await prisma.announcementAudience.findMany({
      where: { announcementId: announcement.id },
    });
    expect(audiences).toHaveLength(1);
  });

  it('does not allow a limited user to create an announcement', async () => {
    const { createAnnouncement } = await import('@/lib/communications/announcements');
    await expect(
      createAnnouncement(limitedContext, {
        branchId: branchAId,
        titleEn: 'Forbidden',
        titleAr: 'ممنوع',
        contentEn: 'No',
        contentAr: 'لا',
        audiences: [{ targetType: 'ALL_ORGANIZATION' }],
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('requires approval and publishes with idempotent notifications', async () => {
    const { transitionAnnouncement } = await import('@/lib/communications/announcements');
    const submitted = await transitionAnnouncement(adminContext, announcementId, {
      action: 'submit',
    });
    expect(submitted.status).toBe('SUBMITTED');
    const approved = await transitionAnnouncement(adminContext, announcementId, {
      action: 'approve',
    });
    expect(approved.status).toBe('APPROVED');
    const published = await transitionAnnouncement(adminContext, announcementId, {
      action: 'publish',
    });
    expect(published.status).toBe('PUBLISHED');
    const recipients = await prisma.announcementRecipient.count({
      where: { announcementId },
    });
    expect(recipients).toBeGreaterThan(0);
    const notifications = await prisma.attendanceNotification.count({
      where: { entityType: 'Announcement', entityId: announcementId },
    });
    expect(notifications).toBe(recipients);
    const branchBNotifications = await prisma.attendanceNotification.count({
      where: { entityType: 'Announcement', entityId: announcementId, userId: branchBUserId },
    });
    expect(branchBNotifications).toBe(0);
    await expect(
      transitionAnnouncement(adminContext, announcementId, { action: 'publish' }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('allows only one concurrent publication and never duplicates notifications', async () => {
    const { createAnnouncement, transitionAnnouncement } =
      await import('@/lib/communications/announcements');
    const announcement = await createAnnouncement(adminContext, {
      branchId: branchAId,
      titleEn: 'Concurrent notice',
      titleAr: 'إشعار متزامن',
      contentEn: 'One publication only.',
      contentAr: 'نشر واحد فقط.',
      audiences: [{ targetType: 'ALL_ORGANIZATION' }],
    });
    await transitionAnnouncement(adminContext, announcement.id, { action: 'submit' });
    await transitionAnnouncement(adminContext, announcement.id, { action: 'approve' });
    const results = await Promise.allSettled([
      transitionAnnouncement(adminContext, announcement.id, { action: 'publish' }),
      transitionAnnouncement(adminContext, announcement.id, { action: 'publish' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    const recipients = await prisma.announcementRecipient.count({
      where: { announcementId: announcement.id },
    });
    const notifications = await prisma.attendanceNotification.count({
      where: { entityType: 'Announcement', entityId: announcement.id },
    });
    expect(notifications).toBe(recipients);
    const history = await prisma.announcementStatusHistory.count({
      where: { announcementId: announcement.id, toStatus: 'PUBLISHED' },
    });
    expect(history).toBe(1);
  });

  it('prevents editing or deleting a published announcement', async () => {
    const { updateAnnouncement } = await import('@/lib/communications/announcements');
    await expect(
      updateAnnouncement(adminContext, announcementId, { titleEn: 'Changed' }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      prisma.announcement.delete({ where: { id: announcementId } }),
    ).rejects.toBeTruthy();
  });

  it('enforces branch isolation', async () => {
    const { getAnnouncement } = await import('@/lib/communications/announcements');
    await expect(getAnnouncement(branchBContext, announcementId)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('cancels with a reason and expires notifications', async () => {
    const { transitionAnnouncement } = await import('@/lib/communications/announcements');
    await expect(
      transitionAnnouncement(adminContext, announcementId, {
        action: 'cancel',
        reason: 'Superseded by a corrected notice',
      }),
    ).resolves.toMatchObject({ status: 'CANCELLED' });
    const unread = await prisma.attendanceNotification.count({
      where: { entityType: 'Announcement', entityId: announcementId, status: 'UNREAD' },
    });
    expect(unread).toBe(0);
  });
});

describe('templates and events', () => {
  it('validates template variables and renders approved placeholders', async () => {
    const { createTemplate, renderTemplate } = await import('@/lib/communications/templates');
    await expect(
      createTemplate(adminContext, {
        code: 'BAD',
        nameEn: 'Bad',
        nameAr: 'سيئ',
        category: 'GENERAL',
        subjectEn: 'Hello {{secret}}',
        subjectAr: 'مرحبا {{secret}}',
        bodyEn: 'Body',
        bodyAr: 'نص',
        variables: ['secret'],
      }),
    ).rejects.toMatchObject({ status: 400 });
    const template = await createTemplate(adminContext, {
      code: 'MEETING',
      nameEn: 'Meeting',
      nameAr: 'اجتماع',
      category: 'GENERAL',
      subjectEn: 'Meeting for {{student_name}}',
      subjectAr: 'اجتماع لـ {{student_name}}',
      bodyEn: 'At {{branch_name}}',
      bodyAr: 'في {{branch_name}}',
      variables: ['student_name', 'branch_name'],
    });
    const rendered = await renderTemplate(adminContext, {
      templateId: template.id,
      values: { student_name: 'Sara', branch_name: 'Main' },
    });
    expect(rendered.subjectEn).toBe('Meeting for Sara');
    expect(rendered.bodyEn).toBe('At Main');
  });

  it('creates and publishes an event with reminders disabled until due', async () => {
    const { createEvent, transitionEvent, dispatchEventReminders } =
      await import('@/lib/communications/events');
    const startsAt = new Date(Date.now() + 86_400_000).toISOString();
    const endsAt = new Date(Date.now() + 90_000_000).toISOString();
    const event = await createEvent(adminContext, {
      branchId: branchAId,
      titleEn: 'Parent meeting',
      titleAr: 'اجتماع أولياء الأمور',
      descriptionEn: 'Term meeting',
      descriptionAr: 'اجتماع الفصل',
      startsAt,
      endsAt,
      reminderAt: new Date(Date.now() - 1000).toISOString(),
      audiences: [{ targetType: 'ALL_ORGANIZATION' }],
    });
    expect(event.publicationStatus).toBe('DRAFT');
    const published = await transitionEvent(adminContext, event.id, { action: 'publish' });
    expect(published.publicationStatus).toBe('PUBLISHED');
    const reminders = await dispatchEventReminders(adminContext);
    expect(reminders.remindersSent).toBeGreaterThanOrEqual(1);
    const reminderCount = await prisma.attendanceNotification.count({
      where: {
        entityType: 'CommunicationEvent',
        entityId: event.id,
        dedupeKey: { contains: ':reminder' },
      },
    });
    expect(reminderCount).toBeGreaterThan(0);
  });
});

describe('communication requests', () => {
  let requestId = '';

  it('creates a request and records the initial message and history', async () => {
    const { createRequest } = await import('@/lib/communications/requests');
    const request = await createRequest(adminContext, {
      branchId: branchAId,
      subject: 'Fee receipt copy',
      description: 'Please provide a copy of the latest receipt.',
      category: 'DOCUMENT',
      priority: 'NORMAL',
    });
    requestId = request.id;
    expect(request.status).toBe('SUBMITTED');
    expect(request.requestNumber).toMatch(/^REQ-/);
    const messages = await prisma.communicationRequestMessage.count({ where: { requestId } });
    expect(messages).toBe(1);
  });

  it('rejects an unauthorized status transition', async () => {
    const { actOnRequest } = await import('@/lib/communications/requests');
    await expect(
      actOnRequest(limitedContext, requestId, { action: 'resolve', resolutionNotes: 'No' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('assigns, responds, resolves, and closes with history', async () => {
    const { actOnRequest } = await import('@/lib/communications/requests');
    await actOnRequest(adminContext, requestId, {
      action: 'assign',
      assignedUserId: adminUserId,
    });
    await actOnRequest(adminContext, requestId, {
      action: 'respond',
      message: 'The receipt is attached.',
    });
    const resolved = await actOnRequest(adminContext, requestId, {
      action: 'resolve',
      resolutionNotes: 'Receipt delivered.',
    });
    expect(resolved.status).toBe('RESOLVED');
    const closed = await actOnRequest(adminContext, requestId, { action: 'close' });
    expect(closed.status).toBe('CLOSED');
    const history = await prisma.communicationRequestStatusHistory.count({ where: { requestId } });
    expect(history).toBeGreaterThanOrEqual(5);
  });

  it('prevents other branches from reading the request', async () => {
    const { getRequest } = await import('@/lib/communications/requests');
    await expect(getRequest(branchBContext, requestId)).rejects.toMatchObject({ status: 403 });
  });
});

describe('security and route guards', () => {
  it('rejects state-changing routes without CSRF', async () => {
    const route = await import('@/app/api/v1/admin/communications/[...path]/route');
    const request = new Request(`${TEST_ORIGIN}/api/v1/admin/communications/announcements`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: TEST_ORIGIN,
      },
      body: JSON.stringify({}),
    });
    const response = await route.POST(request, {
      params: Promise.resolve({ path: ['announcements'] }),
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect([401, 403]).toContain(response.status);
  });

  it('never exposes another employee notification in the personal list', async () => {
    const { listMyNotifications, markAllNotificationsRead } =
      await import('@/lib/communications/notifications');
    const adminList = await listMyNotifications(adminContext, { pageSize: 100 });
    expect(adminList.items.length).toBeGreaterThan(0);
    await markAllNotificationsRead(adminContext);
    const branchBList = await listMyNotifications(branchBContext, { pageSize: 100 });
    expect(branchBList.items.every((item) => item.userId === branchBContext.user.id)).toBe(true);
  });

  it('blocks unauthorized attachment downloads across branches', async () => {
    const { createAnnouncement } = await import('@/lib/communications/announcements');
    const { downloadCommunicationAttachment } = await import('@/lib/communications/documents');
    const announcement = await createAnnouncement(adminContext, {
      branchId: branchAId,
      titleEn: 'Attachment notice',
      titleAr: 'إشعار مرفق',
      contentEn: 'See attachment',
      contentAr: 'انظر المرفق',
      audiences: [{ targetType: 'ALL_ORGANIZATION' }],
    });
    const attachment = await prisma.attachment.create({
      data: {
        organizationId,
        branchId: branchAId,
        originalName: 'notice.pdf',
        storedName: `notice-${Date.now()}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: 10,
        sha256: 'a'.repeat(64),
        storagePath: `communications/${Date.now()}.pdf`,
      },
    });
    await prisma.announcementAttachment.create({
      data: { organizationId, announcementId: announcement.id, attachmentId: attachment.id },
    });
    await expect(
      downloadCommunicationAttachment(branchBContext, {
        kind: 'announcement',
        entityId: announcement.id,
        attachmentId: attachment.id,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('does not allow mandatory notification categories to be disabled', async () => {
    const { updateNotificationPreferences } = await import('@/lib/communications/notifications');
    await expect(
      updateNotificationPreferences(adminContext, [{ category: 'SECURITY', enabled: false }]),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('exports reports only with the export permission', async () => {
    const { getCommunicationReport } = await import('@/lib/communications/reports');
    await expect(
      getCommunicationReport(limitedContext, {
        report: 'ANNOUNCEMENTS_BY_BRANCH',
        format: 'csv',
      }),
    ).rejects.toMatchObject({ status: 403 });
    const report = await getCommunicationReport(adminContext, {
      report: 'ANNOUNCEMENTS_BY_BRANCH',
      format: 'csv',
    });
    expect(report.format).toBe('csv');
    expect(report.csv).toContain('branch');
  });
});
