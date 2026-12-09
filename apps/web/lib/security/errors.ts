import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { logUnknownError } from '../monitoring/error-writer';

export class SecurityError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'SecurityError';
  }
}

export function isSecurityError(error: unknown): error is SecurityError {
  return error instanceof SecurityError;
}

export function jsonError(error: unknown): NextResponse {
  if (error instanceof SecurityError) {
    return NextResponse.json(
      {
        error: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
      { status: error.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: 'validation_error',
        message: 'Request validation failed',
        fields: [...new Set(error.issues.map((issue) => issue.path.join('.') || 'body'))],
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  void logUnknownError(error, {
    component: 'http',
    category: 'unhandled_exception',
    statusCode: 500,
  });
  return NextResponse.json(
    { error: 'server_error', message: 'The request could not be completed' },
    { status: 500, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function noStoreHeaders(): HeadersInit {
  return { 'Cache-Control': 'no-store', Pragma: 'no-cache' };
}
