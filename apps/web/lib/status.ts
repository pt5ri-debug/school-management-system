import type { LivenessResponse, SystemStatusResponse } from '@sms/shared';

export const SERVICE_NAME = 'school-management-system';
export const APP_VERSION = '0.1.0';
export const PHASE = 'phase-0-local-first-auth';

export function liveness(): LivenessResponse {
  return {
    status: 'ok',
    service: SERVICE_NAME,
    version: APP_VERSION,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  };
}

export function systemStatus(): SystemStatusResponse {
  return {
    service: SERVICE_NAME,
    version: APP_VERSION,
    phase: PHASE,
    deploymentProfile: 'local-lan',
    locales: ['ar', 'en'],
    capabilities: [
      'organization-scoping',
      'branch-scoping',
      'bilingual-dictionaries',
      'authentication',
      'rbac-authorization',
      'server-side-sessions',
      'csrf-protection',
      'iso-4217-currency-configuration',
      'sqlite-local-storage',
      'local-attachments',
      'audit-logging',
      'local-only-default',
      'lan-opt-in',
    ],
    timestamp: new Date().toISOString(),
  };
}
