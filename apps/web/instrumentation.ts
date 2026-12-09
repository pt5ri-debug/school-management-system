import type { Instrumentation } from 'next';
import { logUnknownError } from '@/lib/monitoring/error-writer';
import { correlationIdFromRequest } from '@/lib/monitoring/shared';
import { getSessionFromRequest } from '@/lib/security/session';

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  let organizationId: string | null = null;
  let branchId: string | null = null;
  let actorId: string | null = null;
  try {
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (Array.isArray(value)) headers.set(key, value.join(', '));
      else if (value) headers.set(key, value);
    }
    const session = await getSessionFromRequest(
      new Request(`http://localhost${request.path}`, { headers }),
    );
    organizationId = session?.user.organizationId ?? null;
    branchId = session?.user.defaultBranchId ?? null;
    actorId = session?.user.id ?? null;
  } catch {
    // Session context is optional for an error record.
  }
  const requestForCorrelation = new Request('http://localhost', {
    headers: request.headers as HeadersInit,
  });
  await logUnknownError(error, {
    organizationId,
    branchId,
    actorId,
    component: 'next-server',
    category: context.routeType,
    correlationId: correlationIdFromRequest(requestForCorrelation),
    requestPath: request.path,
    requestMethod: request.method,
    statusCode: 500,
  });
};
