import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('health endpoints (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns liveness without requiring a database query', async () => {
    const response = await request(app.getHttpServer()).get('/health/live').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'school-management-api',
      version: '0.1.0',
    });
    expect(typeof response.body.uptimeSeconds).toBe('number');
  });

  it('returns readiness only when PostgreSQL is reachable', async () => {
    const response = await request(app.getHttpServer()).get('/health/ready').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.body.checks).toEqual([{ name: 'database', status: 'up' }]);
  });

  it('returns Phase 0 status without leaking connection details', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/status').expect(200);

    expect(response.body).toMatchObject({
      service: 'school-management-api',
      phase: 'phase-0',
      locales: ['ar', 'en'],
    });
    expect(JSON.stringify(response.body)).not.toMatch(/postgres(?:ql)?:\/\//);
  });
});
