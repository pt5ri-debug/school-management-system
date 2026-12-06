import { NextResponse } from 'next/server';
import { resetPassword } from '@/lib/security/auth';
import { jsonError } from '@/lib/security/errors';
import { assertSameOrigin, readJson } from '@/lib/security/http';
import { resetPasswordSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const input = resetPasswordSchema.parse(await readJson(request));
    await resetPassword(input.token, input.newPassword);
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
