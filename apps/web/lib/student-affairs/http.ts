import 'server-only';
import { affairsListQuerySchema, reportQuerySchema } from './schemas';
import type { AffairsListQuery } from './shared';

export function affairsListQueryFrom(request: Request): AffairsListQuery {
  const params = new URL(request.url).searchParams;
  const parsed = affairsListQuerySchema.parse({
    search: params.get('search') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
    branchId: params.get('branchId') ?? undefined,
    studentId: params.get('studentId') ?? undefined,
    status: params.get('status') ?? undefined,
    requestTypeId: params.get('requestTypeId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  });
  return parsed;
}

export function reportQueryFrom(request: Request) {
  const params = new URL(request.url).searchParams;
  return reportQuerySchema.parse({
    branchId: params.get('branchId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  });
}
