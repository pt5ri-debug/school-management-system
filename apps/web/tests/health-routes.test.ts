// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GET as live } from '../app/api/health/live/route';
import { GET as status } from '../app/api/v1/status/route';

describe('local-first status routes', () => {
  it('reports liveness without a database query', async () => {
    const response = await live();
    const body = (await response.json()) as { status: string; service: string };
    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('school-management-system');
  });

  it('reports the local-lan deployment profile', async () => {
    const response = await status();
    const body = (await response.json()) as {
      phase: string;
      deploymentProfile: string;
      locales: string[];
      capabilities: string[];
    };
    expect(response.status).toBe(200);
    expect(body.phase).toBe('phase-0-local-first-auth');
    expect(body.deploymentProfile).toBe('local-lan');
    expect(body.locales).toEqual(['ar', 'en']);
    expect(body.capabilities).toContain('sqlite-local-storage');
    expect(body.capabilities).toContain('authentication');
    expect(body.capabilities).toContain('rbac-authorization');
  });
});
