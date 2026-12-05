import { parseCorsOrigins, validateEnvironment } from './env.js';

describe('validateEnvironment', () => {
  const validEnvironment = {
    DATABASE_URL: 'postgresql://user:local-password@localhost:5432/school_management',
  };

  it('applies safe defaults', () => {
    const environment = validateEnvironment(validEnvironment);
    expect(environment.NODE_ENV).toBe('development');
    expect(environment.API_PORT).toBe(3001);
    expect(environment.CORS_ORIGINS).toBe('http://localhost:3000');
  });

  it('coerces the API port', () => {
    const environment = validateEnvironment({ ...validEnvironment, API_PORT: '4100' });
    expect(environment.API_PORT).toBe(4100);
  });

  it('rejects missing database configuration', () => {
    expect(() => validateEnvironment({})).toThrow(/DATABASE_URL/);
  });

  it('does not echo connection strings or passwords in errors', () => {
    try {
      validateEnvironment({ DATABASE_URL: 'mysql://user:secret-password@localhost/db' });
      throw new Error('Expected validation to fail');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      expect(message).not.toContain('secret-password');
      expect(message).not.toContain('mysql://');
    }
  });
});

describe('parseCorsOrigins', () => {
  it('splits and trims the allowlist', () => {
    expect(
      parseCorsOrigins('http://localhost:3000, https://sms.example.org', 'production'),
    ).toEqual(['http://localhost:3000', 'https://sms.example.org']);
  });

  it('allows a wildcard only outside production', () => {
    expect(parseCorsOrigins('*', 'development')).toEqual(['*']);
    expect(() => parseCorsOrigins('*', 'production')).toThrow(/wildcard/);
  });

  it('rejects non-http origins', () => {
    expect(() => parseCorsOrigins('ftp://example.org', 'development')).toThrow(/http/);
  });
});
