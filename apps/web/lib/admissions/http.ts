import 'server-only';
import type { AdmissionListQuery } from './shared';

function optionalNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function admissionListQueryFrom(request: Request): AdmissionListQuery {
  const params = new URL(request.url).searchParams;
  return {
    search: params.get('search') ?? undefined,
    page: optionalNumber(params.get('page')),
    pageSize: optionalNumber(params.get('pageSize')),
    branchId: params.get('branchId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    gradeId: params.get('gradeId') ?? undefined,
    sectionId: params.get('sectionId') ?? undefined,
    status: params.get('status') ?? undefined,
    studentId: params.get('studentId') ?? undefined,
  };
}
