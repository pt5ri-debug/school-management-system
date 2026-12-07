import 'server-only';
import { randomBytes } from 'node:crypto';
import { argon2id, argon2Verify } from 'hash-wasm';
import { getEnvironment } from '../env';
import { SecurityError } from './errors';

const ARGON2_PARAMS = {
  iterations: 2,
  memorySize: 19_456,
  parallelism: 1,
  hashLength: 32,
} as const;
const ARGON2_MAX_MEMORY_KIB = 262_144;
const ARGON2_MAX_TIME_COST = 10;
const ARGON2_MAX_PARALLELISM = 4;
const ARGON2_MAX_OUTPUT_BYTES = 64;
const PHC_PATTERN =
  /^\$argon2id\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

// A valid hash for a random value. It equalizes unknown-account login timing.
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$cYGbPvapTnEy6AAg2JMU0w$j/JcpK5e4RHbwa85/No2wOwi6Z7WBahi//bmab8dR8c';

const WEAK_PASSWORDS = new Set([
  '123456789012',
  'password1234',
  'password123!',
  'qwertyuiop12',
  'qwerty123456',
  'letmein12345',
  'administrator',
  'schooladmin',
  'welcome12345',
  'changeme1234',
  'iloveyou1234',
  'adminadmin12',
]);

export interface PasswordPolicyContext {
  email?: string;
}

export function passwordPolicySummary(): string {
  const env = getEnvironment();
  const requirements = ['uppercase', 'lowercase', 'number', 'symbol'].filter((requirement) => {
    if (requirement === 'uppercase') return env.PASSWORD_REQUIRE_UPPER;
    if (requirement === 'lowercase') return env.PASSWORD_REQUIRE_LOWER;
    if (requirement === 'number') return env.PASSWORD_REQUIRE_NUMBER;
    return env.PASSWORD_REQUIRE_SYMBOL;
  });
  return `${env.PASSWORD_MIN_LENGTH}-${env.PASSWORD_MAX_LENGTH} characters; required: ${requirements.join(', ')}`;
}

export function validatePassword(password: string, context: PasswordPolicyContext = {}): string[] {
  const env = getEnvironment();
  const errors: string[] = [];

  if (password.length < env.PASSWORD_MIN_LENGTH) {
    errors.push(`Password must be at least ${env.PASSWORD_MIN_LENGTH} characters`);
  }
  if (password.length > env.PASSWORD_MAX_LENGTH) {
    errors.push(`Password must be at most ${env.PASSWORD_MAX_LENGTH} characters`);
  }
  if (env.PASSWORD_REQUIRE_UPPER && !/[A-Z]/.test(password)) {
    errors.push('Password must contain an uppercase letter');
  }
  if (env.PASSWORD_REQUIRE_LOWER && !/[a-z]/.test(password)) {
    errors.push('Password must contain a lowercase letter');
  }
  if (env.PASSWORD_REQUIRE_NUMBER && !/\d/.test(password)) {
    errors.push('Password must contain a number');
  }
  if (env.PASSWORD_REQUIRE_SYMBOL && !/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must contain a symbol');
  }
  if (/[\u0000-\u001f\u007f]/.test(password)) {
    errors.push('Password must not contain control characters');
  }
  if (WEAK_PASSWORDS.has(password.toLowerCase())) {
    errors.push('Password is too common');
  }

  const emailLocalPart = context.email?.split('@')[0]?.toLowerCase();
  if (
    emailLocalPart &&
    emailLocalPart.length >= 4 &&
    password.toLowerCase().includes(emailLocalPart)
  ) {
    errors.push('Password must not contain the email local part');
  }

  return errors;
}

export function assertPasswordPolicy(password: string, context: PasswordPolicyContext = {}): void {
  const errors = validatePassword(password, context);
  if (errors.length > 0) {
    throw new SecurityError(400, 'password_policy', errors.join('; '));
  }
}

export async function hashPassword(password: string): Promise<string> {
  return argon2id({
    password,
    salt: randomBytes(16),
    ...ARGON2_PARAMS,
    outputType: 'encoded',
  });
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    const match = PHC_PATTERN.exec(passwordHash);
    if (!match) return false;
    const [, version, memory, time, parallelism, saltText, hashText] = match;
    const m = Number(memory);
    const t = Number(time);
    const p = Number(parallelism);
    if (
      Number(version) !== 0x13 ||
      !Number.isSafeInteger(m) ||
      !Number.isSafeInteger(t) ||
      !Number.isSafeInteger(p) ||
      m < 8 ||
      m > ARGON2_MAX_MEMORY_KIB ||
      t < 1 ||
      t > ARGON2_MAX_TIME_COST ||
      p < 1 ||
      p > ARGON2_MAX_PARALLELISM
    ) {
      return false;
    }
    const salt = Buffer.from(saltText!, 'base64');
    const expected = Buffer.from(hashText!, 'base64');
    if (salt.length < 8 || expected.length < 16 || expected.length > ARGON2_MAX_OUTPUT_BYTES) {
      return false;
    }
    return await argon2Verify({ password, hash: passwordHash });
  } catch {
    return false;
  }
}

export async function equalizeUnknownAccountTiming(password: string): Promise<void> {
  await verifyPassword(DUMMY_PASSWORD_HASH, password);
}
