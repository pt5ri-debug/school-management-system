import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { hasPermission, requireAnyPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import { FACILITIES_ADMIN_PERMISSIONS, MAINTENANCE_PERMISSIONS } from '@/lib/facilities/constants';
import { queryObject } from '@/lib/facilities/http';
import {
  addMaintenanceTeamMember,
  createFacilityType,
  createMaintenanceCategory,
  createMaintenancePriority,
  createMaintenanceTeam,
  getFacilityOptions,
  getFacilitySettings,
  listFacilityTypes,
  listMaintenanceTeams,
  updateFacilitySettings,
  updateFacilityType,
} from '@/lib/facilities/settings';
import {
  clearFacilityRestriction,
  closeFacilityDowntime,
  createFacility,
  createFacilityComponent,
  getFacility,
  listFacilities,
  listFacilityAvailability,
  recordFacilityDowntime,
  recordFacilityRestriction,
  updateFacility,
  updateFacilityAvailability,
} from '@/lib/facilities/facilities';
import {
  createMaintenanceRequest,
  getMaintenanceRequest,
  listMaintenanceRequests,
  transitionMaintenanceRequest,
  updateMaintenanceRequest,
} from '@/lib/facilities/requests';
import {
  acceptContractorService,
  createContractorService,
  createMaintenanceContract,
  createWorkOrderFromRequest,
  getWorkOrder,
  getWorkOrderCosts,
  listMaintenanceContracts,
  listWorkOrders,
  recordMaintenanceCost,
  requestWorkOrderMaterials,
  syncWorkOrderMaterials,
  transitionWorkOrder,
} from '@/lib/facilities/work-orders';
import {
  completeInspection,
  createChecklistTemplate,
  createInspection,
  createPreventivePlan,
  generateDuePreventiveWorkOrders,
  listChecklistTemplates,
  listInspections,
  listPreventivePlans,
  updatePreventivePlan,
} from '@/lib/facilities/preventive';
import {
  generateMaintenanceReport,
  getMaintenanceDashboard,
  recordMaintenanceReportExport,
  reportToCsv,
} from '@/lib/facilities/reports';
import {
  getMaintenanceDocumentFile,
  linkMaintenanceDocument,
  listMaintenanceDocuments,
} from '@/lib/facilities/documents';
import {
  checklistTemplateSchema,
  contractorServiceReviewSchema,
  contractorServiceSchema,
  facilityAvailabilitySchema,
  facilityComponentSchema,
  facilityDowntimeSchema,
  facilityRestrictionClearSchema,
  facilityRestrictionSchema,
  facilitySchema,
  facilitySettingsUpdateSchema,
  facilityTypeSchema,
  facilityTypeUpdateSchema,
  facilityUpdateSchema,
  inspectionCompleteSchema,
  inspectionCreateSchema,
  maintenanceCategorySchema,
  maintenanceContractSchema,
  maintenanceCostSchema,
  maintenanceDocumentSchema,
  maintenanceListQuerySchema,
  maintenancePrioritySchema,
  maintenanceReportQuerySchema,
  maintenanceRequestActionSchema,
  maintenanceRequestSchema,
  maintenanceRequestUpdateSchema,
  maintenanceTeamMemberSchema,
  maintenanceTeamSchema,
  preventivePlanSchema,
  preventivePlanUpdateSchema,
  workOrderActionSchema,
  workOrderCreateSchema,
  workOrderMaterialSchema,
} from '@/lib/facilities/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, FACILITIES_ADMIN_PERMISSIONS);
}

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function query<T extends z.ZodType>(schema: T, request: Request): z.infer<T> {
  return schema.parse(queryObject(request));
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const auth = await authContext(request);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const url = new URL(request.url);
    if (key === 'overview')
      return ok(await getMaintenanceDashboard(auth, url.searchParams.get('branchId') ?? undefined));
    if (key === 'options') return ok(await getFacilityOptions(auth));
    if (key === 'settings') {
      const branchId = url.searchParams.get('branchId');
      if (!branchId) return ok({ error: 'branch_required', message: 'branchId is required' }, 400);
      return ok(await getFacilitySettings(auth, branchId));
    }
    if (key === 'facility-types') return ok({ types: await listFacilityTypes(auth) });
    if (key === 'facilities')
      return ok(await listFacilities(auth, query(maintenanceListQuerySchema, request)));
    if (segments[0] === 'facilities' && segments[1])
      return ok(await getFacility(auth, segments[1]));
    if (key === 'availability')
      return ok(
        await listFacilityAvailability(auth, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
        }),
      );
    if (key === 'teams')
      return ok({
        teams: await listMaintenanceTeams(auth, url.searchParams.get('branchId') ?? undefined),
      });
    if (key === 'requests')
      return ok(await listMaintenanceRequests(auth, query(maintenanceListQuerySchema, request)));
    if (segments[0] === 'requests' && segments[1])
      return ok(await getMaintenanceRequest(auth, segments[1]));
    if (key === 'work-orders')
      return ok(await listWorkOrders(auth, query(maintenanceListQuerySchema, request)));
    if (segments[0] === 'work-orders' && segments[1] && segments[2] === 'costs')
      return ok({ costs: await getWorkOrderCosts(auth, segments[1]) });
    if (segments[0] === 'work-orders' && segments[1])
      return ok(await getWorkOrder(auth, segments[1]));
    if (key === 'preventive-plans')
      return ok({
        plans: await listPreventivePlans(auth, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          search: url.searchParams.get('search') ?? undefined,
          active:
            url.searchParams.get('active') === undefined
              ? undefined
              : url.searchParams.get('active') === 'true',
        }),
      });
    if (key === 'checklist-templates')
      return ok({
        templates: await listChecklistTemplates(
          auth,
          url.searchParams.get('branchId') ?? undefined,
        ),
      });
    if (key === 'inspections')
      return ok({
        inspections: await listInspections(auth, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          workOrderId: url.searchParams.get('workOrderId') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
        }),
      });
    if (key === 'contracts')
      return ok({
        contracts: await listMaintenanceContracts(auth, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          expiringDays: url.searchParams.has('expiringDays')
            ? Number(url.searchParams.get('expiringDays'))
            : undefined,
        }),
      });
    if (key === 'reports') {
      const reportQuery = query(maintenanceReportQuerySchema, request);
      const report = await generateMaintenanceReport(auth, reportQuery);
      if (reportQuery.format === 'csv') {
        if (!hasPermission(auth, MAINTENANCE_PERMISSIONS.reportExport)) {
          return ok({ error: 'forbidden', message: 'You cannot export reports' }, 403);
        }
        await recordMaintenanceReportExport(auth, reportQuery.branchId ?? null, reportQuery.report);
        return new Response(reportToCsv(report), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${reportQuery.report.toLowerCase()}.csv"`,
            'Cache-Control': 'private, no-store',
          },
        });
      }
      return ok(report);
    }
    if (key === 'documents') {
      const entityType = url.searchParams.get('entityType') ?? '';
      const entityId = url.searchParams.get('entityId') ?? '';
      if (!entityType || !entityId)
        return ok(
          { error: 'entity_required', message: 'entityType and entityId are required' },
          400,
        );
      return ok({ documents: await listMaintenanceDocuments(auth, entityType, entityId) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'download') {
      const { view, bytes } = await getMaintenanceDocumentFile(auth, segments[1]);
      const fallbackName = view.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      return new Response(new Uint8Array(bytes), {
        headers: {
          'Content-Type': view.mimeType,
          'Content-Length': String(bytes.byteLength),
          'Content-Disposition': `attachment; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(view.originalName)}`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    return ok({ error: 'not_found', message: 'Facilities route was not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    assertSameOrigin(request);
    const auth = await authContext(request);
    assertCsrf(request, auth);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const body = await readJson(request);
    const withId = (id: string) => ({ ...(body as Record<string, unknown>), id });

    if (key === 'settings')
      return ok(await updateFacilitySettings(auth, facilitySettingsUpdateSchema.parse(body)));
    if (key === 'facility-types')
      return ok(await createFacilityType(auth, facilityTypeSchema.parse(body)), 201);
    if (segments[0] === 'facility-types' && segments[1])
      return ok(
        await updateFacilityType(auth, facilityTypeUpdateSchema.parse(withId(segments[1]))),
      );
    if (key === 'categories')
      return ok(await createMaintenanceCategory(auth, maintenanceCategorySchema.parse(body)), 201);
    if (key === 'priorities')
      return ok(await createMaintenancePriority(auth, maintenancePrioritySchema.parse(body)), 201);
    if (key === 'facilities')
      return ok(await createFacility(auth, facilitySchema.parse(body)), 201);
    if (segments[0] === 'facilities' && segments[1] && segments[2] === 'components')
      return ok(await createFacilityComponent(auth, facilityComponentSchema.parse(body)), 201);
    if (segments[0] === 'facilities' && segments[1] && segments[2] === 'restrictions')
      return ok(await recordFacilityRestriction(auth, facilityRestrictionSchema.parse(body)), 201);
    if (segments[0] === 'facilities' && segments[1] && segments[2] === 'downtime')
      return ok(await recordFacilityDowntime(auth, facilityDowntimeSchema.parse(body)), 201);
    if (segments[0] === 'facilities' && segments[1] && !segments[2])
      return ok(
        await updateFacility(auth, segments[1], facilityUpdateSchema.parse(withId(segments[1]))),
      );
    if (segments[0] === 'restrictions' && segments[1] && segments[2] === 'clear') {
      const input = facilityRestrictionClearSchema.parse(body);
      return ok(await clearFacilityRestriction(auth, segments[1], input.reason));
    }
    if (segments[0] === 'downtime' && segments[1] && segments[2] === 'close')
      return ok(await closeFacilityDowntime(auth, segments[1]));
    if (key === 'availability') {
      const input = facilityAvailabilitySchema.parse(body);
      return ok(
        await updateFacilityAvailability(auth, input.facilityId, input.status, input.reason),
      );
    }
    if (key === 'teams')
      return ok(await createMaintenanceTeam(auth, maintenanceTeamSchema.parse(body)), 201);
    if (segments[0] === 'teams' && segments[1] && segments[2] === 'members')
      return ok(await addMaintenanceTeamMember(auth, maintenanceTeamMemberSchema.parse(body)), 201);
    if (key === 'requests')
      return ok(await createMaintenanceRequest(auth, maintenanceRequestSchema.parse(body)), 201);
    if (segments[0] === 'requests' && segments[1] && segments[2] === 'actions')
      return ok(
        await transitionMaintenanceRequest(
          auth,
          segments[1],
          maintenanceRequestActionSchema.parse(body),
        ),
      );
    if (segments[0] === 'requests' && segments[1] && segments[2] === 'work-order')
      return ok(
        await createWorkOrderFromRequest(auth, segments[1], workOrderCreateSchema.parse(body)),
        201,
      );
    if (segments[0] === 'requests' && segments[1] && !segments[2])
      return ok(
        await updateMaintenanceRequest(
          auth,
          segments[1],
          maintenanceRequestUpdateSchema.parse(withId(segments[1])),
        ),
      );
    if (segments[0] === 'work-orders' && segments[1] && segments[2] === 'actions')
      return ok(await transitionWorkOrder(auth, segments[1], workOrderActionSchema.parse(body)));
    if (
      segments[0] === 'work-orders' &&
      segments[1] &&
      segments[2] === 'materials' &&
      segments[3] === 'sync'
    )
      return ok(await syncWorkOrderMaterials(auth, segments[1]));
    if (segments[0] === 'work-orders' && segments[1] && segments[2] === 'materials')
      return ok(
        await requestWorkOrderMaterials(auth, segments[1], workOrderMaterialSchema.parse(body)),
        201,
      );
    if (segments[0] === 'work-orders' && segments[1] && segments[2] === 'costs')
      return ok(
        await recordMaintenanceCost(auth, segments[1], maintenanceCostSchema.parse(body)),
        201,
      );
    if (segments[0] === 'work-orders' && segments[1] && segments[2] === 'contractor-services')
      return ok(
        await createContractorService(auth, segments[1], contractorServiceSchema.parse(body)),
        201,
      );
    if (segments[0] === 'contractor-services' && segments[1] && segments[2] === 'review')
      return ok(
        await acceptContractorService(auth, segments[1], contractorServiceReviewSchema.parse(body)),
      );
    if (key === 'contracts')
      return ok(await createMaintenanceContract(auth, maintenanceContractSchema.parse(body)), 201);
    if (key === 'preventive-plans')
      return ok(await createPreventivePlan(auth, preventivePlanSchema.parse(body)), 201);
    if (key === 'preventive-plans/generate')
      return ok(
        await generateDuePreventiveWorkOrders(auth, (body as { branchId?: string }).branchId),
      );
    if (segments[0] === 'preventive-plans' && segments[1] && !segments[2])
      return ok(
        await updatePreventivePlan(auth, segments[1], preventivePlanUpdateSchema.parse(body)),
      );
    if (key === 'checklist-templates')
      return ok(await createChecklistTemplate(auth, checklistTemplateSchema.parse(body)), 201);
    if (key === 'inspections')
      return ok(await createInspection(auth, inspectionCreateSchema.parse(body)), 201);
    if (segments[0] === 'inspections' && segments[1] && segments[2] === 'complete')
      return ok(await completeInspection(auth, segments[1], inspectionCompleteSchema.parse(body)));
    if (key === 'documents')
      return ok(await linkMaintenanceDocument(auth, maintenanceDocumentSchema.parse(body)), 201);
    return ok({ error: 'not_found', message: 'Facilities route was not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
