import { NextResponse } from 'next/server';
import { WEB_VERSION } from '../../../lib/config';

export const dynamic = 'force-dynamic';

export function GET(): NextResponse {
  return NextResponse.json({
    status: 'ok',
    service: 'school-management-web',
    version: WEB_VERSION,
    timestamp: new Date().toISOString(),
  });
}
