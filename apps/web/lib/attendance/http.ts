import 'server-only';
import {
  excuseListQuerySchema,
  notificationQuerySchema,
  registerListQuerySchema,
  reportQuerySchema,
} from './schemas';

export function registerListQueryFrom(request: Request) {
  const params = new URL(request.url).searchParams;
  return registerListQuerySchema.parse({
    branchId: params.get('branchId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    gradeId: params.get('gradeId') ?? undefined,
    sectionId: params.get('sectionId') ?? undefined,
    status: params.get('status') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
  });
}

export function excuseListQueryFrom(request: Request) {
  const params = new URL(request.url).searchParams;
  return excuseListQuerySchema.parse({
    branchId: params.get('branchId') ?? undefined,
    studentId: params.get('studentId') ?? undefined,
    status: params.get('status') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
  });
}

export function reportQueryFrom(request: Request) {
  const params = new URL(request.url).searchParams;
  return reportQuerySchema.parse({
    type: params.get('type') ?? undefined,
    branchId: params.get('branchId') ?? undefined,
    academicYearId: params.get('academicYearId') ?? undefined,
    gradeId: params.get('gradeId') ?? undefined,
    sectionId: params.get('sectionId') ?? undefined,
    studentId: params.get('studentId') ?? undefined,
    registerId: params.get('registerId') ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    termId: params.get('termId') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
  });
}

export function notificationQueryFrom(request: Request) {
  const params = new URL(request.url).searchParams;
  return notificationQuerySchema.parse({
    status: params.get('status') ?? undefined,
    page: params.get('page') ?? undefined,
    pageSize: params.get('pageSize') ?? undefined,
  });
}
