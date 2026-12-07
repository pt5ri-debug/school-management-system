import { NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { hasPermission, requireAnyPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import {
  PROCUREMENT_ADMIN_PERMISSIONS,
  PROCUREMENT_PERMISSIONS,
} from '@/lib/procurement/constants';
import { queryObject } from '@/lib/procurement/http';
import {
  createInventoryCategory,
  createInventoryItem,
  createInventoryUnit,
  createWarehouse,
  createWarehouseLocation,
  getProcurementDashboard,
  getProcurementOptions,
  getProcurementSettings,
  listInventoryCategories,
  listInventoryItems,
  listInventoryUnits,
  listWarehouses,
  updateInventoryCategory,
  updateInventoryItem,
  updateInventoryUnit,
  updateProcurementSettings,
  updateWarehouse,
} from '@/lib/procurement/settings';
import {
  createSupplier,
  getSupplier,
  listSuppliers,
  updateSupplier,
} from '@/lib/procurement/suppliers';
import {
  createRequisition,
  getRequisitionDetail,
  listRequisitions,
  transitionRequisition,
} from '@/lib/procurement/requisitions';
import {
  compareQuotations,
  createQuotation,
  listQuotations,
  selectQuotation,
} from '@/lib/procurement/quotations';
import {
  createPurchaseOrder,
  getPurchaseOrder,
  listPurchaseOrders,
  transitionPurchaseOrder,
} from '@/lib/procurement/purchase-orders';
import {
  createGoodsReceipt,
  getGoodsReceipt,
  listGoodsReceipts,
  postGoodsReceipt,
} from '@/lib/procurement/receipts';
import {
  createStockAdjustment,
  createStockIssue,
  createStockTransfer,
  getStockIssue,
  getStockTransfer,
  listMovements,
  listStock,
  listStockAdjustments,
  listStockIssues,
  listStockTransfers,
  transitionStockAdjustment,
  transitionStockIssue,
  transitionStockTransfer,
} from '@/lib/procurement/stock';
import {
  createStockCount,
  listStockCounts,
  recordStockCount,
  transitionStockCount,
} from '@/lib/procurement/stocktaking';
import {
  assignFixedAsset,
  createAssetAudit,
  createAssetCategory,
  createAssetDisposal,
  createAssetMaintenance,
  createFixedAsset,
  getFixedAsset,
  listAssetAudits,
  listAssetCategories,
  listAssetDisposals,
  listAssetMaintenance,
  listFixedAssets,
  recordAssetAudit,
  transitionAssetAudit,
  transitionAssetDisposal,
  updateFixedAsset,
} from '@/lib/procurement/assets';
import {
  fixedAssetAssignmentSchema,
  fixedAssetAuditCreateSchema,
  fixedAssetAuditRecordSchema,
  fixedAssetCategorySchema,
  fixedAssetDisposalActionSchema,
  fixedAssetDisposalSchema,
  fixedAssetMaintenanceSchema,
  fixedAssetSchema,
  inventoryCategorySchema,
  inventoryCategoryUpdateSchema,
  inventoryItemSchema,
  inventoryItemUpdateSchema,
  inventoryUnitSchema,
  inventoryUnitUpdateSchema,
  procurementDocumentSchema,
  procurementListQuerySchema,
  procurementReportQuerySchema,
  procurementSettingsUpdateSchema,
  purchaseOrderActionSchema,
  purchaseOrderCreateSchema,
  quotationCreateSchema,
  quotationSelectSchema,
  receiptCreateSchema,
  requisitionActionSchema,
  requisitionCreateSchema,
  stockAdjustmentActionSchema,
  stockAdjustmentCreateSchema,
  stockCountActionSchema,
  stockCountCreateSchema,
  stockCountRecordSchema,
  stockIssueActionSchema,
  stockIssueCreateSchema,
  stockTransferActionSchema,
  stockTransferCreateSchema,
  supplierSchema,
  supplierUpdateSchema,
  warehouseLocationSchema,
  warehouseSchema,
  warehouseUpdateSchema,
} from '@/lib/procurement/schemas';
import {
  generateProcurementReport,
  recordReportExport,
  reportToCsv,
} from '@/lib/procurement/reports';
import {
  getProcurementDocumentFile,
  linkProcurementDocument,
  listProcurementDocuments,
} from '@/lib/procurement/documents';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

async function authContext(request: Request): Promise<AuthContext> {
  return requireAnyPermission(request, PROCUREMENT_ADMIN_PERMISSIONS);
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
      return ok(await getProcurementDashboard(auth, url.searchParams.get('branchId') ?? undefined));
    if (key === 'options') return ok(await getProcurementOptions(auth));
    if (key === 'settings') {
      const branchId = url.searchParams.get('branchId');
      if (!branchId) return ok({ error: 'branch_required', message: 'branchId is required' }, 400);
      return ok(await getProcurementSettings(auth, branchId));
    }
    if (key === 'suppliers')
      return ok(await listSuppliers(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'suppliers' && segments[1]) return ok(await getSupplier(auth, segments[1]));
    if (key === 'categories') return ok({ categories: await listInventoryCategories(auth) });
    if (key === 'units') return ok({ units: await listInventoryUnits(auth) });
    if (key === 'items')
      return ok(await listInventoryItems(auth, query(procurementListQuerySchema, request)));
    if (key === 'warehouses')
      return ok({
        warehouses: await listWarehouses(auth, query(procurementListQuerySchema, request)),
      });
    if (key === 'requisitions')
      return ok(await listRequisitions(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'requisitions' && segments[1])
      return ok(await getRequisitionDetail(auth, segments[1]));
    if (key === 'quotations')
      return ok(await listQuotations(auth, query(procurementListQuerySchema, request)));
    if (key === 'quotations/compare') {
      const requisitionId = url.searchParams.get('requisitionId');
      if (!requisitionId)
        return ok({ error: 'requisition_required', message: 'requisitionId is required' }, 400);
      return ok(await compareQuotations(auth, requisitionId));
    }
    if (key === 'purchase-orders')
      return ok(await listPurchaseOrders(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'purchase-orders' && segments[1])
      return ok(await getPurchaseOrder(auth, segments[1]));
    if (key === 'receipts')
      return ok(await listGoodsReceipts(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'receipts' && segments[1])
      return ok(await getGoodsReceipt(auth, segments[1]));
    if (key === 'stock')
      return ok(await listStock(auth, query(procurementListQuerySchema, request)));
    if (key === 'movements')
      return ok(await listMovements(auth, query(procurementListQuerySchema, request)));
    if (key === 'issues')
      return ok(await listStockIssues(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'issues' && segments[1]) return ok(await getStockIssue(auth, segments[1]));
    if (key === 'transfers')
      return ok(await listStockTransfers(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'transfers' && segments[1])
      return ok(await getStockTransfer(auth, segments[1]));
    if (key === 'adjustments')
      return ok(await listStockAdjustments(auth, query(procurementListQuerySchema, request)));
    if (key === 'stock-counts')
      return ok(await listStockCounts(auth, query(procurementListQuerySchema, request)));
    if (key === 'asset-categories') return ok({ categories: await listAssetCategories(auth) });
    if (key === 'assets')
      return ok(await listFixedAssets(auth, query(procurementListQuerySchema, request)));
    if (segments[0] === 'assets' && segments[1]) return ok(await getFixedAsset(auth, segments[1]));
    if (key === 'asset-maintenance')
      return ok({
        maintenance: await listAssetMaintenance(auth, url.searchParams.get('assetId') ?? undefined),
      });
    if (key === 'asset-audits') return ok({ audits: await listAssetAudits(auth) });
    if (key === 'asset-disposals') return ok({ disposals: await listAssetDisposals(auth) });
    if (key === 'reports') {
      const reportQuery = query(procurementReportQuerySchema, request);
      const report = await generateProcurementReport(auth, reportQuery);
      if (reportQuery.format === 'csv') {
        const exportPermission = reportQuery.report.startsWith('ASSET_')
          ? PROCUREMENT_PERMISSIONS.assetReportExport
          : PROCUREMENT_PERMISSIONS.reportExport;
        if (!hasPermission(auth, exportPermission)) {
          return ok({ error: 'forbidden', message: 'You cannot export reports' }, 403);
        }
        await recordReportExport(auth, reportQuery.branchId ?? null, reportQuery.report);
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
      return ok({ documents: await listProcurementDocuments(auth, entityType, entityId) });
    }
    if (segments[0] === 'documents' && segments[1] && segments[2] === 'download') {
      const { view, bytes } = await getProcurementDocumentFile(auth, segments[1]);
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
    return ok({ error: 'not_found', message: 'Procurement route was not found' }, 404);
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
      return ok(await updateProcurementSettings(auth, procurementSettingsUpdateSchema.parse(body)));
    if (key === 'suppliers') return ok(await createSupplier(auth, supplierSchema.parse(body)), 201);
    if (segments[0] === 'suppliers' && segments[1] && !segments[2])
      return ok(await updateSupplier(auth, supplierUpdateSchema.parse(withId(segments[1]))));
    if (key === 'categories')
      return ok(await createInventoryCategory(auth, inventoryCategorySchema.parse(body)), 201);
    if (segments[0] === 'categories' && segments[1])
      return ok(
        await updateInventoryCategory(
          auth,
          inventoryCategoryUpdateSchema.parse(withId(segments[1])),
        ),
      );
    if (key === 'units')
      return ok(await createInventoryUnit(auth, inventoryUnitSchema.parse(body)), 201);
    if (segments[0] === 'units' && segments[1])
      return ok(
        await updateInventoryUnit(auth, inventoryUnitUpdateSchema.parse(withId(segments[1]))),
      );
    if (key === 'items')
      return ok(await createInventoryItem(auth, inventoryItemSchema.parse(body)), 201);
    if (segments[0] === 'items' && segments[1])
      return ok(
        await updateInventoryItem(auth, inventoryItemUpdateSchema.parse(withId(segments[1]))),
      );
    if (key === 'warehouses')
      return ok(await createWarehouse(auth, warehouseSchema.parse(body)), 201);
    if (segments[0] === 'warehouses' && segments[1] && segments[2] === 'locations')
      return ok(await createWarehouseLocation(auth, warehouseLocationSchema.parse(body)), 201);
    if (segments[0] === 'warehouses' && segments[1] && !segments[2])
      return ok(await updateWarehouse(auth, warehouseUpdateSchema.parse(withId(segments[1]))));
    if (key === 'requisitions')
      return ok(await createRequisition(auth, requisitionCreateSchema.parse(body)), 201);
    if (segments[0] === 'requisitions' && segments[1] && segments[2] === 'actions')
      return ok(
        await transitionRequisition(auth, segments[1], requisitionActionSchema.parse(body)),
      );
    if (key === 'quotations')
      return ok(await createQuotation(auth, quotationCreateSchema.parse(body)), 201);
    if (segments[0] === 'quotations' && segments[1] && segments[2] === 'select')
      return ok(await selectQuotation(auth, segments[1], quotationSelectSchema.parse(body).reason));
    if (key === 'purchase-orders')
      return ok(await createPurchaseOrder(auth, purchaseOrderCreateSchema.parse(body)), 201);
    if (segments[0] === 'purchase-orders' && segments[1] && segments[2] === 'actions')
      return ok(
        await transitionPurchaseOrder(auth, segments[1], purchaseOrderActionSchema.parse(body)),
      );
    if (key === 'receipts')
      return ok(await createGoodsReceipt(auth, receiptCreateSchema.parse(body)), 201);
    if (segments[0] === 'receipts' && segments[1] && segments[2] === 'post')
      return ok(await postGoodsReceipt(auth, segments[1]));
    if (key === 'issues')
      return ok(await createStockIssue(auth, stockIssueCreateSchema.parse(body)), 201);
    if (segments[0] === 'issues' && segments[1] && segments[2] === 'actions')
      return ok(await transitionStockIssue(auth, segments[1], stockIssueActionSchema.parse(body)));
    if (key === 'transfers')
      return ok(await createStockTransfer(auth, stockTransferCreateSchema.parse(body)), 201);
    if (segments[0] === 'transfers' && segments[1] && segments[2] === 'actions')
      return ok(
        await transitionStockTransfer(auth, segments[1], stockTransferActionSchema.parse(body)),
      );
    if (key === 'adjustments')
      return ok(await createStockAdjustment(auth, stockAdjustmentCreateSchema.parse(body)), 201);
    if (segments[0] === 'adjustments' && segments[1] && segments[2] === 'actions')
      return ok(
        await transitionStockAdjustment(auth, segments[1], stockAdjustmentActionSchema.parse(body)),
      );
    if (key === 'stock-counts')
      return ok(await createStockCount(auth, stockCountCreateSchema.parse(body)), 201);
    if (segments[0] === 'stock-counts' && segments[1] && segments[2] === 'record')
      return ok(await recordStockCount(auth, segments[1], stockCountRecordSchema.parse(body)));
    if (segments[0] === 'stock-counts' && segments[1] && segments[2] === 'actions')
      return ok(await transitionStockCount(auth, segments[1], stockCountActionSchema.parse(body)));
    if (key === 'asset-categories')
      return ok(await createAssetCategory(auth, fixedAssetCategorySchema.parse(body)), 201);
    if (key === 'assets')
      return ok(await createFixedAsset(auth, fixedAssetSchema.parse(body)), 201);
    if (segments[0] === 'assets' && segments[1] && !segments[2])
      return ok(await updateFixedAsset(auth, segments[1], fixedAssetSchema.partial().parse(body)));
    if (segments[0] === 'assets' && segments[1] && segments[2] === 'assign')
      return ok(await assignFixedAsset(auth, segments[1], fixedAssetAssignmentSchema.parse(body)));
    if (segments[0] === 'assets' && segments[1] && segments[2] === 'maintenance')
      return ok(
        await createAssetMaintenance(auth, segments[1], fixedAssetMaintenanceSchema.parse(body)),
        201,
      );
    if (segments[0] === 'assets' && segments[1] && segments[2] === 'disposals')
      return ok(
        await createAssetDisposal(auth, segments[1], fixedAssetDisposalSchema.parse(body)),
        201,
      );
    if (key === 'asset-audits')
      return ok(await createAssetAudit(auth, fixedAssetAuditCreateSchema.parse(body)), 201);
    if (segments[0] === 'asset-audits' && segments[1] && segments[2] === 'record')
      return ok(await recordAssetAudit(auth, segments[1], fixedAssetAuditRecordSchema.parse(body)));
    if (segments[0] === 'asset-audits' && segments[1] && segments[2] === 'actions') {
      const action = z
        .object({ action: z.enum(['APPROVE', 'CANCEL']) })
        .strict()
        .parse(body);
      return ok(await transitionAssetAudit(auth, segments[1], action.action));
    }
    if (segments[0] === 'asset-disposals' && segments[1] && segments[2] === 'actions') {
      const action = fixedAssetDisposalActionSchema.parse(body);
      return ok(await transitionAssetDisposal(auth, segments[1], action.action, action.reason));
    }
    if (key === 'documents')
      return ok(await linkProcurementDocument(auth, procurementDocumentSchema.parse(body)), 201);
    return ok({ error: 'not_found', message: 'Procurement route was not found' }, 404);
  } catch (error) {
    return jsonError(error);
  }
}
