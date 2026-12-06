import { loggerLevelsFor, parseCorsOrigins, validateEnvironment } from './env.js';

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

describe('loggerLevelsFor', () => {
  it('maps configured levels to Nest logger allowlists', () => {
    expect(loggerLevelsFor('error')).toEqual(['error', 'fatal']);
    expect(loggerLevelsFor('warn')).toEqual(['error', 'warn', 'fatal']);
    expect(loggerLevelsFor('log')).toEqual(['error', 'warn', 'log', 'fatal']);
    expect(loggerLevelsFor('debug')).toContain('debug');
    expect(loggerLevelsFor('verbose')).toContain('verbose');
  });

  it('returns a fresh array so callers cannot mutate the shared policy', () => {
    const levels = loggerLevelsFor('debug');
    levels.push('verbose');

    expect(loggerLevelsFor('debug')).not.toContain('verbose');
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

  it('normalizes trailing slashes and default ports', () => {
    expect(
      parseCorsOrigins('http://localhost:3000/, https://sms.example.org:443', 'production'),
    ).toEqual(['http://localhost:3000', 'https://sms.example.org']);
  });

  it('rejects paths, queries, fragments, and embedded credentials', () => {
    expect(() => parseCorsOrigins('https://sms.example.org/app', 'production')).toThrow(/paths/);
    expect(() => parseCorsOrigins('https://sms.example.org?x=1', 'production')).toThrow(/paths/);
    expect(() => parseCorsOrigins('https://user:pass@sms.example.org', 'production')).toThrow(
      /credentials/,
    );
  });
});
