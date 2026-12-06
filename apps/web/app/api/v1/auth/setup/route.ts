import { NextResponse } from 'next/server';
import { getEnvironment } from '@/lib/env';
import { bootstrapFirstAdministrator } from '@/lib/security/bootstrap';
import { BOOTSTRAP_HEADER } from '@/lib/security/constants';
import { SecurityError, jsonError } from '@/lib/security/errors';
import { assertSameOrigin, readJson } from '@/lib/security/http';
import { setupSchema } from '@/lib/security/schemas';
import { safeEqual } from '@/lib/security/tokens';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const configuredToken = getEnvironment().BOOTSTRAP_TOKEN;
    if (!configuredToken) {
      throw new SecurityError(503, 'setup_disabled', 'Initial setup is not configured');
    }
    const suppliedToken = request.headers.get(BOOTSTRAP_HEADER) ?? '';
    if (!suppliedToken || !safeEqual(suppliedToken, configuredToken)) {
      throw new SecurityError(401, 'invalid_bootstrap_token', 'Setup token is invalid');
    }
    const input = setupSchema.parse(await readJson(request));
    const result = await bootstrapFirstAdministrator(input);
    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
