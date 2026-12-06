import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import Database from 'better-sqlite3';

const MAX_RETRIES = 30;
const BUSY_TIMEOUT_MS = 5000;
const BASE_DATE = new Date('2026-09-01T00:00:00.000Z');

const workerIndex = Number(process.env.SMS_LOAD_WORKER ?? '-1');
const iterations = Number(process.env.SMS_LOAD_ITERATIONS ?? '0');
const databasePath = process.env.SMS_LOAD_DB ?? '';
const uploadDir = process.env.SMS_LOAD_UPLOADS ?? '';
const orgA = process.env.SMS_LOAD_ORG_A ?? '';
const orgB = process.env.SMS_LOAD_ORG_B ?? '';
const branchB = process.env.SMS_LOAD_BRANCH_B ?? '';
const invoiceId = process.env.SMS_LOAD_INVOICE ?? '';

if (!Number.isInteger(workerIndex) || workerIndex < 0 || !Number.isInteger(iterations)) {
  throw new Error('Worker index and iterations must be integers');
}
if (!databasePath || !uploadDir || !orgA || !orgB || !branchB || !invoiceId) {
  throw new Error('Worker configuration is incomplete');
}

const stats = {
  worker: workerIndex,
  sessionId: `synthetic-session-${workerIndex}`,
  operations: 0,
  errors: [],
  retries: 0,
  busyErrors: 0,
  optimisticConflicts: 0,
  scopeChecks: 0,
  scopeViolations: 0,
  studentUpdateCounts: {},
  attendanceKeys: [],
  invoiceSuccess: 0,
  invoiceDuplicates: 0,
  paymentSuccess: 0,
  paymentDuplicates: 0,
  uploads: 0,
  latencies: [],
  startedAt: new Date().toISOString(),
  finishedAt: null,
};

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isBusyError(error) {
  const text = `${error?.code ?? ''} ${error?.message ?? ''}`;
  return /SQLITE_(BUSY|LOCKED)/i.test(text);
}

function formatError(error) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function now() {
  return new Date().toISOString();
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy.toISOString().slice(0, 10);
}

async function withRetry(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isBusyError(error) || attempt >= MAX_RETRIES) {
        throw error;
      }
      stats.retries += 1;
      stats.busyErrors += 1;
      await sleep(Math.min(25 * 2 ** attempt, 400) + Math.floor(Math.random() * 25));
    }
  }
}

async function timed(operation) {
  const started = performance.now();
  try {
    return await operation();
  } finally {
    stats.latencies.push(performance.now() - started);
  }
}

const db = new Database(databasePath, { timeout: BUSY_TIMEOUT_MS });
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 10000');
db.pragma('foreign_keys = ON');
db.pragma('synchronous = NORMAL');

const statements = {
  searchStudents: db.prepare(
    'SELECT id, full_name FROM students WHERE organization_id = ? AND full_name LIKE ? LIMIT 10',
  ),
  getStudent: db.prepare(
    'SELECT id, score, version FROM students WHERE organization_id = ? AND id = ?',
  ),
  updateStudent: db.prepare(
    'UPDATE students SET score = ?, version = version + 1, updated_at = ? WHERE organization_id = ? AND id = ? AND version = ?',
  ),
  crossOrgStudent: db.prepare('SELECT id FROM students WHERE organization_id = ? AND id = ?'),
  crossBranchStudent: db.prepare(
    'SELECT id FROM students WHERE organization_id = ? AND branch_id = ? AND id = ?',
  ),
  crossOrgUpdate: db.prepare(
    'UPDATE students SET score = score + 1, version = version + 1 WHERE organization_id = ? AND id = ?',
  ),
  upsertAttendance: db.prepare(
    `INSERT INTO attendance
       (organization_id, branch_id, student_id, attendance_date, period, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (organization_id, branch_id, student_id, attendance_date, period)
     DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
  ),
  insertInvoice: db.prepare(
    `INSERT INTO invoices
       (id, organization_id, branch_id, student_id, invoice_number, amount_minor,
        currency_code, status, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (organization_id, idempotency_key) DO NOTHING`,
  ),
  insertPayment: db.prepare(
    `INSERT INTO payments
       (id, organization_id, branch_id, student_id, invoice_id, amount_minor,
        currency_code, status, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (organization_id, idempotency_key) DO NOTHING`,
  ),
  reportInvoices: db.prepare(
    `SELECT COUNT(*) AS count, COALESCE(SUM(amount_minor), 0) AS total
     FROM invoices WHERE organization_id = ? AND status = 'issued'`,
  ),
  reportPayments: db.prepare(
    `SELECT COUNT(*) AS count, COALESCE(SUM(amount_minor), 0) AS total
     FROM payments WHERE organization_id = ? AND status = 'posted'`,
  ),
  insertDocument: db.prepare(
    `INSERT INTO documents
       (id, organization_id, branch_id, student_id, storage_path, sha256, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ),
  insertAudit: db.prepare(
    `INSERT INTO audit_logs
       (id, organization_id, branch_id, actor_type, actor_id, action, entity_type, entity_id, created_at)
     VALUES (?, ?, ?, 'synthetic-user', ?, ?, ?, ?, ?)`,
  ),
};

function transaction(operation, immediate = false) {
  const wrapped = db.transaction(operation);
  return immediate ? wrapped.immediate() : wrapped();
}

function audit(action, entityType, entityId, branchId = null) {
  statements.insertAudit.run(
    crypto.randomUUID(),
    orgA,
    branchId,
    stats.sessionId,
    action,
    entityType,
    entityId,
    now(),
  );
}

const students = db
  .prepare('SELECT id, branch_id FROM students WHERE organization_id = ? ORDER BY id')
  .all(orgA);
if (students.length === 0) {
  throw new Error('No synthetic students were seeded');
}

const crossStudentId = students[0].id;

async function searchStudent(index) {
  const term = index % 2 === 0 ? 'Student' : String((index * 7) % students.length).padStart(4, '0');
  const rows = statements.searchStudents.all(orgA, `%${term}%`);
  if (rows.length === 0) {
    throw new Error('Synthetic student search returned no rows');
  }
}

async function updateStudent(index) {
  const student = students[(workerIndex * 7 + index) % students.length];
  await withRetry(async () => {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const updated = transaction(() => {
        const row = statements.getStudent.get(orgA, student.id);
        if (!row) {
          throw new Error('Synthetic student disappeared');
        }
        const result = statements.updateStudent.run(
          row.score + 1,
          now(),
          orgA,
          student.id,
          row.version,
        );
        if (result.changes === 1) {
          audit('student.updated', 'student', student.id, student.branch_id);
          return true;
        }
        return false;
      }, true);
      if (updated) {
        stats.studentUpdateCounts[student.id] = (stats.studentUpdateCounts[student.id] ?? 0) + 1;
        return;
      }
      stats.optimisticConflicts += 1;
      await sleep(Math.min(10 * 2 ** attempt, 250) + Math.floor(Math.random() * 25));
    }
    throw new Error('Optimistic student update exhausted retries');
  });
}

async function registerAttendance(index) {
  const student = students[(workerIndex + index) % students.length];
  const keyIndex = index % 10 === 0 ? 0 : index % 120;
  const attendanceDate = addDays(BASE_DATE, keyIndex);
  const period = `P${(index % 4) + 1}`;
  const status = index % 7 === 0 ? 'absent' : index % 5 === 0 ? 'late' : 'present';
  const key = `${student.id}|${attendanceDate}|${period}`;

  await withRetry(async () => {
    transaction(() => {
      statements.upsertAttendance.run(
        orgA,
        student.branch_id,
        student.id,
        attendanceDate,
        period,
        status,
        now(),
      );
      audit('attendance.upserted', 'attendance', key, student.branch_id);
    }, true);
  });
  stats.attendanceKeys.push(key);
}

async function createInvoice(index) {
  const student = students[(workerIndex + index) % students.length];
  const duplicate = index > 0 && index % 17 === 0;
  const keyIndex = duplicate ? index - 1 : index;
  const id = `invoice-${workerIndex}-${keyIndex}`;
  const key = `invoice-idempotency-${workerIndex}-${keyIndex}`;
  const invoiceNumber = `INV-${workerIndex}-${keyIndex}`;

  await withRetry(async () => {
    transaction(() => {
      const result = statements.insertInvoice.run(
        id,
        orgA,
        student.branch_id,
        student.id,
        invoiceNumber,
        1000 + keyIndex,
        'USD',
        'issued',
        key,
        now(),
      );
      if (result.changes === 1) {
        stats.invoiceSuccess += 1;
        audit('invoice.created', 'invoice', id, student.branch_id);
      } else {
        stats.invoiceDuplicates += 1;
      }
    }, true);
  });
}

async function recordPayment(index) {
  const student = students[(workerIndex + index) % students.length];
  const duplicate = index > 0 && index % 19 === 0;
  const keyIndex = duplicate ? index - 1 : index;
  const id = `payment-${workerIndex}-${keyIndex}`;
  const key = `payment-idempotency-${workerIndex}-${keyIndex}`;

  await withRetry(async () => {
    transaction(() => {
      const result = statements.insertPayment.run(
        id,
        orgA,
        student.branch_id,
        student.id,
        invoiceId,
        100 + keyIndex,
        'USD',
        'posted',
        key,
        now(),
      );
      if (result.changes === 1) {
        stats.paymentSuccess += 1;
        audit('payment.recorded', 'payment', id, student.branch_id);
      } else {
        stats.paymentDuplicates += 1;
      }
    }, true);
  });
}

async function financialReport() {
  const invoices = statements.reportInvoices.get(orgA);
  const payments = statements.reportPayments.get(orgA);
  if (invoices.count < 0 || payments.count < 0) {
    throw new Error('Synthetic financial report returned an invalid count');
  }
}

async function uploadDocument(index) {
  const student = students[(workerIndex + index) % students.length];
  const fileName = `${workerIndex}-${index}-${crypto.randomUUID()}.txt`;
  const relativePath = `org-a/${fileName}`;
  const absolutePath = path.join(uploadDir, ...relativePath.split('/'));
  const bytes = Buffer.from(`synthetic document ${workerIndex}-${index}`);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const id = `document-${workerIndex}-${index}`;

  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, bytes, { flag: 'wx' });
  try {
    await withRetry(async () => {
      transaction(() => {
        statements.insertDocument.run(
          id,
          orgA,
          student.branch_id,
          student.id,
          relativePath,
          sha256,
          bytes.byteLength,
          now(),
        );
        audit('document.created', 'document', id, student.branch_id);
      }, true);
    });
  } catch (error) {
    await fs.rm(absolutePath, { force: true });
    throw error;
  }
  stats.uploads += 1;
}

async function checkScope() {
  await withRetry(async () => {
    const crossOrg = statements.crossOrgStudent.get(orgB, crossStudentId);
    const crossBranch = statements.crossBranchStudent.get(orgA, branchB, crossStudentId);
    const crossUpdate = transaction(
      () => statements.crossOrgUpdate.run(orgB, crossStudentId),
      true,
    );
    stats.scopeChecks += 3;
    if (crossOrg || crossBranch || crossUpdate.changes > 0) {
      stats.scopeViolations += 1;
    }
  });
}

async function run() {
  try {
    for (let index = 0; index < iterations; index += 1) {
      const operation = (index * 37 + workerIndex * 13) % 100;
      if (index % 10 === 0) {
        await checkScope();
      }

      await timed(async () => {
        if (operation < 25) {
          await searchStudent(index);
        } else if (operation < 40) {
          await updateStudent(index);
        } else if (operation < 55) {
          await registerAttendance(index);
        } else if (operation < 70) {
          await createInvoice(index);
        } else if (operation < 85) {
          await recordPayment(index);
        } else if (operation < 95) {
          await financialReport();
        } else {
          await uploadDocument(index);
        }
      });
      stats.operations += 1;
    }
  } catch (error) {
    stats.errors.push(formatError(error));
    process.exitCode = 1;
  } finally {
    stats.finishedAt = new Date().toISOString();
    db.close();
    console.log(JSON.stringify(stats));
  }
}

await run();
