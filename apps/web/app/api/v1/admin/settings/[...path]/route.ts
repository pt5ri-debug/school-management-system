import { NextResponse } from 'next/server';
import { getCurrencySettings, updateCurrencySettings } from '@/lib/configuration/currency';
import { updateCurrencySettingsSchema } from '@/lib/configuration/schemas';
import { jsonError, SecurityError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAuth } from '@/lib/security/authorization';
import { hasPermission } from '@/lib/security/authorization';
import type { AuthContext } from '@/lib/security/session';
import { SETTINGS_PERMISSIONS, MAX_IMPORT_BYTES } from '@/lib/settings/constants';
import {
  getBackupStatus,
  getConfigurationValidation,
  getModulesOverview,
  getSecuritySettings,
  getSettingsCatalog,
  getSettingsDashboard,
  listConfigurationHistory,
  restoreConfigurationChange,
} from '@/lib/settings/configuration';
import {
  applyConfigurationImport,
  exportConfiguration,
  getExportSummary,
  previewConfigurationImport,
} from '@/lib/settings/import-export';
import {
  deleteLocalizationEntry,
  getTranslationCompleteness,
  listLocalizationEntries,
  upsertLocalizationEntry,
} from '@/lib/settings/localization';
import {
  allocateNumber,
  createNumberingScheme,
  listNumberingIssuances,
  listNumberingSchemes,
  updateNumberingScheme,
} from '@/lib/settings/numbering';
import {
  getBranchSettings,
  getLogoFile,
  getOrganizationSettings,
  listBranchSettings,
  removeLogo,
  updateBranchSettings,
  updateBrandingSettings,
  updateLocalizationSettings,
  updateOrganizationProfile,
  updatePrintingSettings,
  updateRegionalSettings,
  uploadLogo,
} from '@/lib/settings/organization';
import { getUserPreferences, updateUserPreferences } from '@/lib/settings/preferences';
import {
  createReferenceCategory,
  createReferenceValue,
  listReferenceData,
  updateReferenceCategory,
  updateReferenceValue,
} from '@/lib/settings/reference-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ path: string[] }> };

function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function numberQuery(value: string | null): number | undefined {
  if (value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function auth(request: Request): Promise<AuthContext> {
  const context = await requireAuth(request);
  if (context.user.mustChangePassword) {
    throw new SecurityError(
      403,
      'password_change_required',
      'A password change is required before this action',
    );
  }
  return context;
}

async function mutationAuth(request: Request): Promise<AuthContext> {
  assertSameOrigin(request);
  const context = await auth(request);
  assertCsrf(request, context);
  return context;
}

async function readLargeJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new SecurityError(415, 'unsupported_media_type', 'Request must be JSON');
  }
  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > MAX_IMPORT_BYTES) {
    throw new SecurityError(413, 'payload_too_large', 'The import file is too large');
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_IMPORT_BYTES) {
    throw new SecurityError(413, 'payload_too_large', 'The import file is too large');
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SecurityError(400, 'invalid_json', 'The import file is not valid JSON');
  }
}

function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const context = await auth(request);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const url = new URL(request.url);

    if (key === 'dashboard') return ok(await getSettingsDashboard(context));
    if (key === 'organization') return ok({ item: await getOrganizationSettings(context) });
    if (key === 'branches') return ok({ items: await listBranchSettings(context) });
    if (segments[0] === 'branches' && segments[1]) {
      return ok({ item: await getBranchSettings(context, segments[1]) });
    }
    if (key === 'localization') {
      return ok({
        organization: await getOrganizationSettings(context),
        translations: hasPermission(context, SETTINGS_PERMISSIONS.translationManage)
          ? await getTranslationCompleteness(context)
          : null,
      });
    }
    if (key === 'translations') {
      return ok({
        items: await listLocalizationEntries(context, {
          namespace: url.searchParams.get('namespace') ?? undefined,
          locale: url.searchParams.get('locale') ?? undefined,
          search: url.searchParams.get('search') ?? undefined,
        }),
      });
    }
    if (key === 'translations/completeness') {
      return ok(await getTranslationCompleteness(context));
    }
    if (key === 'regional' || key === 'printing' || key === 'branding') {
      return ok({ item: await getOrganizationSettings(context) });
    }
    if (key === 'branding/logo') {
      const scope = url.searchParams.get('scope') === 'branch' ? 'branch' : 'organization';
      const branchId = url.searchParams.get('branchId');
      const file = await getLogoFile(context, scope, branchId);
      return new Response(new Uint8Array(file.bytes), {
        headers: {
          'Content-Type': file.mimeType,
          'Content-Length': String(file.sizeBytes),
          'Content-Disposition': `inline; filename="${encodeURIComponent(file.fileName)}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (key === 'numbering') return ok({ items: await listNumberingSchemes(context) });
    if (key === 'numbering/issuances') {
      return ok({
        items: await listNumberingIssuances(context, url.searchParams.get('schemeId') ?? undefined),
      });
    }
    if (key === 'reference-data') return ok({ items: await listReferenceData(context) });
    if (key === 'modules') return ok(getModulesOverview(context));
    if (key === 'security') return ok(getSecuritySettings(context));
    if (key === 'backup') return ok(await getBackupStatus(context));
    if (key === 'history') {
      return ok(
        await listConfigurationHistory(context, {
          scope: url.searchParams.get('scope') ?? undefined,
          key: url.searchParams.get('key') ?? undefined,
          branchId: url.searchParams.get('branchId') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
          page: numberQuery(url.searchParams.get('page')),
          pageSize: numberQuery(url.searchParams.get('pageSize')),
        }),
      );
    }
    if (key === 'preferences') return ok(await getUserPreferences(context));
    if (key === 'catalog') return ok({ items: getSettingsCatalog(context) });
    if (key === 'validation') return ok(await getConfigurationValidation(context));
    if (key === 'currency') {
      if (!hasPermission(context, SETTINGS_PERMISSIONS.currencyManage)) {
        throw new SecurityError(
          403,
          'forbidden',
          'You do not have permission to view currency settings',
        );
      }
      return ok({ settings: await getCurrencySettings(context) });
    }
    if (key === 'export') {
      if (!hasPermission(context, SETTINGS_PERMISSIONS.export)) {
        throw new SecurityError(
          403,
          'forbidden',
          'You do not have permission to export configuration',
        );
      }
      const data = await exportConfiguration(context);
      return new Response(JSON.stringify(data, null, 2), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': contentDisposition('system-configuration.json'),
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (key === 'export/summary') return ok(await getExportSummary(context));
    return jsonError(new SecurityError(404, 'not_found', 'Settings route was not found'));
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    if (key === 'branding/logo') {
      const context = await mutationAuth(request);
      const form = await request.formData();
      const scope = form.get('scope') === 'branch' ? 'branch' : 'organization';
      const branchId =
        typeof form.get('branchId') === 'string' ? String(form.get('branchId')) : null;
      return ok(await uploadLogo(context, form, scope, branchId));
    }
    if (key === 'branding/logo/remove') {
      const context = await mutationAuth(request);
      const input = (await readJson(request)) as { scope?: string; branchId?: string | null };
      const scope = input.scope === 'branch' ? 'branch' : 'organization';
      await removeLogo(context, scope, input.branchId ?? null);
      return ok({ removed: true });
    }
    const context = await mutationAuth(request);
    if (key === 'organization')
      return ok(await updateOrganizationProfile(context, await readJson(request)));
    if (key === 'localization')
      return ok(await updateLocalizationSettings(context, await readJson(request)));
    if (key === 'regional')
      return ok(await updateRegionalSettings(context, await readJson(request)));
    if (key === 'printing')
      return ok(await updatePrintingSettings(context, await readJson(request)));
    if (key === 'branding')
      return ok(await updateBrandingSettings(context, await readJson(request)));
    if (segments[0] === 'branches' && segments[1]) {
      return ok(await updateBranchSettings(context, segments[1], await readJson(request)));
    }
    if (key === 'translations')
      return ok(await upsertLocalizationEntry(context, await readJson(request)));
    if (key === 'numbering')
      return ok(await createNumberingScheme(context, await readJson(request)));
    if (segments[0] === 'numbering' && segments[1] && segments[2] === 'allocate') {
      return ok(await allocateNumber(context, segments[1], await readJson(request)));
    }
    if (key === 'reference-data/categories') {
      return ok(await createReferenceCategory(context, await readJson(request)));
    }
    if (key === 'reference-data/values') {
      return ok(await createReferenceValue(context, await readJson(request)));
    }
    if (key === 'preferences')
      return ok(await updateUserPreferences(context, await readJson(request)));
    if (segments[0] === 'history' && segments[1] && segments[2] === 'restore') {
      const input = (await readJson(request)) as { reason?: string };
      return ok(await restoreConfigurationChange(context, segments[1], String(input.reason ?? '')));
    }
    if (key === 'import/preview')
      return ok(await previewConfigurationImport(context, await readLargeJson(request)));
    if (key === 'import/apply')
      return ok(await applyConfigurationImport(context, await readLargeJson(request)));
    if (key === 'currency') {
      if (!hasPermission(context, SETTINGS_PERMISSIONS.currencyManage)) {
        throw new SecurityError(
          403,
          'forbidden',
          'You do not have permission to update currency settings',
        );
      }
      const input = updateCurrencySettingsSchema.parse(await readJson(request));
      return ok({ settings: await updateCurrencySettings(context, input) });
    }
    return jsonError(new SecurityError(404, 'not_found', 'Settings route was not found'));
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const key = segments.join('/');
    const context = await mutationAuth(request);
    if (segments[0] === 'numbering' && segments[1]) {
      return ok(await updateNumberingScheme(context, segments[1], await readJson(request)));
    }
    if (segments[0] === 'reference-data' && segments[1] === 'categories' && segments[2]) {
      return ok(await updateReferenceCategory(context, segments[2], await readJson(request)));
    }
    if (segments[0] === 'reference-data' && segments[1] === 'values' && segments[2]) {
      return ok(await updateReferenceValue(context, segments[2], await readJson(request)));
    }
    if (key === 'currency') {
      if (!hasPermission(context, SETTINGS_PERMISSIONS.currencyManage)) {
        throw new SecurityError(
          403,
          'forbidden',
          'You do not have permission to update currency settings',
        );
      }
      const input = updateCurrencySettingsSchema.parse(await readJson(request));
      return ok({ settings: await updateCurrencySettings(context, input) });
    }
    return jsonError(new SecurityError(404, 'not_found', 'Settings route was not found'));
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, routeContext: RouteContext): Promise<Response> {
  try {
    const { path } = await routeContext.params;
    const segments = path ?? [];
    const context = await mutationAuth(request);
    if (segments[0] === 'translations' && segments[1]) {
      await deleteLocalizationEntry(context, segments[1]);
      return ok({ deleted: true });
    }
    return jsonError(new SecurityError(404, 'not_found', 'Settings route was not found'));
  } catch (error) {
    return jsonError(error);
  }
}
