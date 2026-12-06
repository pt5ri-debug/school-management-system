import 'server-only';
import { hash, verify } from '@node-rs/argon2';
import { getEnvironment } from '../env';
import { SecurityError } from './errors';

const ARGON2_OPTIONS = {
  // 2 is Argon2id in @node-rs/argon2's exported Algorithm enum.
  algorithm: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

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
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

export async function equalizeUnknownAccountTiming(password: string): Promise<void> {
  await verifyPassword(DUMMY_PASSWORD_HASH, password);
}
