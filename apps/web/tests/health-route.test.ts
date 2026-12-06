// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { GET } from '../app/api/health/route';

describe('web health route', () => {
  it('returns a healthy payload', async () => {
    const response = await GET();
    const body = (await response.json()) as { status: string; service: string; version: string };

    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('school-management-system');
    expect(body.version).toBe('0.1.0');
  });
});
