import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@/src/generated/prisma/client';
import { resolveDatabasePath } from './paths';
import { withSqliteRetry } from './sqlite-retry';

const databasePath = resolveDatabasePath();

if (databasePath !== ':memory:') {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const setup = new Database(databasePath);
  setup.pragma('journal_mode = WAL');
  setup.pragma('busy_timeout = 5000');
  setup.pragma('foreign_keys = ON');
  setup.close();
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaBetterSqlite3({
      url: databasePath === ':memory:' ? ':memory:' : `file:${databasePath}`,
      timeout: 5000,
    }),
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export async function pingDatabase(): Promise<void> {
  const tables = await withSqliteRetry(
    () =>
      prisma.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'organizations'
    `,
  );
  if (tables.length === 0) {
    throw new Error('Database schema is not migrated');
  }
}
