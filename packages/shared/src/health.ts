export type HealthState = 'ok' | 'error';

export interface LivenessResponse {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
}

export interface ReadinessCheck {
  name: string;
  status: 'up' | 'down';
  message?: string;
}

export interface ReadinessResponse {
  status: HealthState;
  checks: ReadinessCheck[];
  timestamp: string;
}

export interface SystemStatusResponse {
  service: string;
  version: string;
  phase: string;
  deploymentProfile: 'local-lan';
  locales: readonly string[];
  capabilities: readonly string[];
  timestamp: string;
}
