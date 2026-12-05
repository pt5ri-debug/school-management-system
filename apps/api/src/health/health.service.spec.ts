import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthService } from './health.service.js';

function createHealthService(ping: () => Promise<void>): HealthService {
  const prisma = { ping } as unknown as PrismaService;
  const config = { get: () => 'test' } as unknown as ConfigService;
  return new HealthService(prisma, config);
}

describe('HealthService', () => {
  it('reports liveness without touching the database', () => {
    const service = createHealthService(async () => undefined);
    const liveness = service.getLiveness();

    expect(liveness.status).toBe('ok');
    expect(liveness.service).toBe('school-management-api');
    expect(liveness.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(new Date(liveness.timestamp).toString()).not.toBe('Invalid Date');
  });

  it('reports readiness when the database responds', async () => {
    const service = createHealthService(async () => undefined);
    const readiness = await service.getReadiness();

    expect(readiness.status).toBe('ok');
    expect(readiness.checks).toEqual([{ name: 'database', status: 'up' }]);
  });

  it('reports a generic failure without leaking connection details', async () => {
    const service = createHealthService(async () => {
      throw new Error('connection failed for postgresql://user:secret-password@db:5432/sms');
    });
    const readiness = await service.getReadiness();
    const serialized = JSON.stringify(readiness);

    expect(readiness.status).toBe('error');
    expect(readiness.checks[0]).toMatchObject({ name: 'database', status: 'down' });
    expect(serialized).not.toContain('secret-password');
    expect(serialized).not.toContain('postgresql://');
  });

  it('describes Phase 0 capabilities without exposing configuration', () => {
    const service = createHealthService(async () => undefined);
    const status = service.getSystemStatus();
    const serialized = JSON.stringify(status);

    expect(status.phase).toBe('phase-0');
    expect(status.locales).toEqual(['ar', 'en']);
    expect(serialized).not.toContain('DATABASE_URL');
    expect(serialized).not.toContain('postgresql://');
  });
});
