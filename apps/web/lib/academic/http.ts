import 'server-only';
import type { ListQuery } from './service';

function optionalNumber(value: string | null): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function listQueryFrom(request: Request): ListQuery {
  const params = new URL(request.url).searchParams;
  return {
    search: params.get('search') ?? undefined,
    page: optionalNumber(params.get('page')),
    pageSize: optionalNumber(params.get('pageSize')),
    branchId: params.get('branchId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    stageId: params.get('stageId') ?? undefined,
    gradeId: params.get('gradeId') ?? undefined,
    status: params.get('status') ?? undefined,
  };
}
