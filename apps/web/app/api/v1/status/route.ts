import { NextResponse } from 'next/server';
import { systemStatus } from '@/lib/status';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(): NextResponse {
  return NextResponse.json(systemStatus());
}
