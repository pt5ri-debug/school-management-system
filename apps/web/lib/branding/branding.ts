import 'server-only';
import { cache } from 'react';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { getServerSession } from '../security/server-context';

export interface InstitutionBranding {
  organizationSlug: string | null;
  nameEn: string;
  nameAr: string;
  shortNameEn: string | null;
  shortNameAr: string | null;
  sloganEn: string | null;
  sloganAr: string | null;
  logoUrl: string | null;
  phone: string | null;
  email: string | null;
  addressEn: string | null;
  addressAr: string | null;
}

const EMPTY_BRANDING: InstitutionBranding = {
  organizationSlug: null,
  nameEn: '',
  nameAr: '',
  shortNameEn: null,
  shortNameAr: null,
  sloganEn: null,
  sloganAr: null,
  logoUrl: null,
  phone: null,
  email: null,
  addressEn: null,
  addressAr: null,
};

type OrganizationBrandingRow = {
  slug: string;
  nameEn: string;
  nameAr: string;
  shortNameEn: string | null;
  shortNameAr: string | null;
  sloganEn: string | null;
  sloganAr: string | null;
  phone: string | null;
  email: string | null;
  addressEn: string | null;
  addressAr: string | null;
  updatedAt: Date;
  logoAttachmentId: string | null;
};

function toView(row: OrganizationBrandingRow | null): InstitutionBranding {
  if (!row) return EMPTY_BRANDING;
  const version = row.updatedAt.getTime();
  return {
    organizationSlug: row.slug,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    shortNameEn: row.shortNameEn,
    shortNameAr: row.shortNameAr,
    sloganEn: row.sloganEn,
    sloganAr: row.sloganAr,
    logoUrl: row.logoAttachmentId
      ? `/api/v1/branding/logo?organizationSlug=${encodeURIComponent(row.slug)}&v=${version}`
      : null,
    phone: row.phone,
    email: row.email,
    addressEn: row.addressEn,
    addressAr: row.addressAr,
  };
}

const SELECT = {
  slug: true,
  nameEn: true,
  nameAr: true,
  shortNameEn: true,
  shortNameAr: true,
  sloganEn: true,
  sloganAr: true,
  phone: true,
  email: true,
  addressEn: true,
  addressAr: true,
  updatedAt: true,
  logoAttachmentId: true,
} as const;

export async function getBrandingForOrganization(
  organizationId: string,
): Promise<InstitutionBranding> {
  const row = await withSqliteRetry(() =>
    prisma.organization.findFirst({
      where: { id: organizationId, isActive: true },
      select: SELECT,
    }),
  );
  return toView(row);
}

export async function getPublicBranding(
  organizationSlug?: string | null,
): Promise<InstitutionBranding> {
  const row = await withSqliteRetry(() =>
    prisma.organization.findFirst({
      where: {
        isActive: true,
        ...(organizationSlug ? { slug: organizationSlug } : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: SELECT,
    }),
  );
  return toView(row);
}

export const getRequestBranding = cache(async (): Promise<InstitutionBranding> => {
  try {
    const session = await getServerSession();
    if (session) return await getBrandingForOrganization(session.user.organizationId);
  } catch {
    // Public pages must remain renderable when no session or database is available.
  }
  try {
    return await getPublicBranding();
  } catch {
    return EMPTY_BRANDING;
  }
});
