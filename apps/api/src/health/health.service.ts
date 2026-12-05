import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LivenessResponse, ReadinessCheck, ReadinessResponse } from '@sms/shared';
import { PrismaService } from '../prisma/prisma.service.js';

const SERVICE_NAME = 'school-management-api';
const API_VERSION = '0.1.0';
const PHASE = 'phase-0';

export interface SystemStatusResponse {
  service: string;
  version: string;
  phase: string;
  environment: string;
  locales: readonly string[];
  capabilities: readonly string[];
  timestamp: string;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startedAt = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  getLiveness(): LivenessResponse {
    return {
      status: 'ok',
      service: SERVICE_NAME,
      version: API_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
    };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const checks: ReadinessCheck[] = [];

    try {
      await this.prisma.ping();
      checks.push({ name: 'database', status: 'up' });
    } catch {
      this.logger.warn('Database readiness check failed');
      checks.push({
        name: 'database',
        status: 'down',
        message: 'Database connection failed',
      });
    }

    return {
      status: checks.every((check) => check.status === 'up') ? 'ok' : 'error',
      checks,
      timestamp: new Date().toISOString(),
    };
  }

  getSystemStatus(): SystemStatusResponse {
    return {
      service: SERVICE_NAME,
      version: API_VERSION,
      phase: PHASE,
      environment: this.config.get<string>('NODE_ENV') ?? 'unknown',
      locales: ['ar', 'en'],
      capabilities: [
        'organization-scoping',
        'branch-scoping',
        'bilingual-dictionaries',
        'iso-4217-currency-configuration',
      ],
      timestamp: new Date().toISOString(),
    };
  }
}
