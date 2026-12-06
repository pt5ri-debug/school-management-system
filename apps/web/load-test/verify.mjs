import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import {
  aggregateLatency,
  countFiles,
  formatError,
  LATENCY_P95_LIMIT_MS,
  LATENCY_P99_LIMIT_MS,
  runChild,
} from './support.mjs';

export async function verifyBackup(paths, backupScript, appRoot) {
  const entries = (await fsp.readdir(paths.backupDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const latest = entries.at(-1);
  if (!latest) {
    return { ok: false, error: 'No backup directory was created' };
  }

  const backupPath = path.join(paths.backupDir, latest);
  const env = {
    ...process.env,
    DATABASE_URL: `file:${paths.databasePath}`,
    UPLOAD_DIR: paths.uploadsDir,
    BACKUP_DIR: paths.backupDir,
    BACKUP_RETENTION_DAYS: '1',
  };
  const result = await runChild(process.execPath, [backupScript, '--verify', backupPath], {
    cwd: appRoot,
    env,
  });
  const databasePath = path.join(backupPath, 'school.db');
  try {
    const manifest = JSON.parse(await fsp.readFile(path.join(backupPath, 'manifest.json'), 'utf8'));
    const filesForBackup = manifest.uploadFiles ?? 0;
    const db = new Database(databasePath, { readonly: true });
    const integrity = db.pragma('integrity_check', { simple: true });
    const foreignKeys = db.pragma('foreign_key_check');
    const students = db.prepare('SELECT COUNT(*) AS count FROM students').get().count;
    const invoices = db.prepare('SELECT COUNT(*) AS count FROM invoices').get().count;
    const payments = db.prepare('SELECT COUNT(*) AS count FROM payments').get().count;
    db.close();
    const stats = await fsp.stat(databasePath);
    const restoreDir = path.join(paths.tempDir, 'restore');
    await fsp.mkdir(restoreDir, { recursive: true });
    const restoredDatabasePath = path.join(restoreDir, 'school.db');
    await fsp.copyFile(databasePath, restoredDatabasePath);
    const backupUploads = path.join(backupPath, 'uploads');
    if (fs.existsSync(backupUploads)) {
      await fsp.cp(backupUploads, path.join(restoreDir, 'uploads'), { recursive: true });
    }
    const restored = new Database(restoredDatabasePath, { readonly: true });
    const restoredIntegrity = restored.pragma('integrity_check', { simple: true });
    const restoredForeignKeys = restored.pragma('foreign_key_check');
    const restoredStudents = restored.prepare('SELECT COUNT(*) AS count FROM students').get().count;
    restored.close();
    const restoredFiles = await countFiles(path.join(restoreDir, 'uploads'));
    const restore = {
      ok:
        result.code === 0 &&
        integrity === 'ok' &&
        foreignKeys.length === 0 &&
        restoredIntegrity === 'ok' &&
        restoredForeignKeys.length === 0 &&
        restoredStudents === students &&
        restoredFiles.files === filesForBackup,
      integrity: restoredIntegrity,
      foreignKeyViolations: restoredForeignKeys.length,
      students: restoredStudents,
      files: restoredFiles.files,
    };
    return {
      ok: result.code === 0 && integrity === 'ok' && foreignKeys.length === 0,
      directory: backupPath,
      exitCode: result.code,
      sizeBytes: stats.size,
      integrity,
      foreignKeyViolations: foreignKeys.length,
      students,
      invoices,
      payments,
      restore,
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim(),
    };
  } catch (error) {
    return {
      ok: false,
      directory: backupPath,
      exitCode: result.code,
      error: formatError(error),
      stdout: result.stdout.trim(),
      stderr: result.stderr.trim(),
    };
  }
}

export async function verifyScenario(paths, seed, workerResults, backupResult) {
  const db = new Database(paths.databasePath, { readonly: true });
  const integrity = db.pragma('integrity_check', { simple: true });
  const foreignKeyViolations = db.pragma('foreign_key_check');
  const journalMode = db.pragma('journal_mode', { simple: true });

  const aggregateUpdates = {};
  const attendanceKeys = new Set();
  let workerErrors = 0;
  let workerExitFailures = 0;
  const workerErrorMessages = [];
  let retries = 0;
  let busyErrors = 0;
  let optimisticConflicts = 0;
  let scopeChecks = 0;
  let scopeViolations = 0;
  let invoiceSuccess = 0;
  let invoiceDuplicates = 0;
  let paymentSuccess = 0;
  let paymentDuplicates = 0;
  let uploads = 0;
  let operations = 0;

  for (const result of workerResults) {
    workerErrors += result.errors?.length ?? 0;
    workerExitFailures += result.exitCode === 0 ? 0 : 1;
    workerErrorMessages.push(...(result.errors ?? []));
    retries += result.retries ?? 0;
    busyErrors += result.busyErrors ?? 0;
    optimisticConflicts += result.optimisticConflicts ?? 0;
    scopeChecks += result.scopeChecks ?? 0;
    scopeViolations += result.scopeViolations ?? 0;
    invoiceSuccess += result.invoiceSuccess ?? 0;
    invoiceDuplicates += result.invoiceDuplicates ?? 0;
    paymentSuccess += result.paymentSuccess ?? 0;
    paymentDuplicates += result.paymentDuplicates ?? 0;
    uploads += result.uploads ?? 0;
    operations += result.operations ?? 0;
    for (const [studentId, count] of Object.entries(result.studentUpdateCounts ?? {})) {
      aggregateUpdates[studentId] = (aggregateUpdates[studentId] ?? 0) + count;
    }
    for (const key of result.attendanceKeys ?? []) {
      attendanceKeys.add(key);
    }
  }

  const studentRows = db
    .prepare('SELECT id, score, version FROM students WHERE organization_id = ?')
    .all('org-a');
  let lostUpdates = 0;
  for (const student of studentRows) {
    const expected = aggregateUpdates[student.id] ?? 0;
    if (student.score !== expected || student.version !== expected) {
      lostUpdates += 1;
    }
  }

  const attendanceCount = db
    .prepare('SELECT COUNT(*) AS count FROM attendance WHERE organization_id = ?')
    .get('org-a').count;
  const invoiceCount = db
    .prepare('SELECT COUNT(*) AS count FROM invoices WHERE organization_id = ?')
    .get('org-a').count;
  const invoiceDistinctKeys = db
    .prepare(
      'SELECT COUNT(DISTINCT idempotency_key) AS count FROM invoices WHERE organization_id = ?',
    )
    .get('org-a').count;
  const paymentCount = db
    .prepare('SELECT COUNT(*) AS count FROM payments WHERE organization_id = ?')
    .get('org-a').count;
  const paymentDistinctKeys = db
    .prepare(
      'SELECT COUNT(DISTINCT idempotency_key) AS count FROM payments WHERE organization_id = ?',
    )
    .get('org-a').count;
  const documentCount = db
    .prepare('SELECT COUNT(*) AS count FROM documents WHERE organization_id = ?')
    .get('org-a').count;
  const auditCount = db
    .prepare('SELECT COUNT(*) AS count FROM audit_logs WHERE organization_id = ?')
    .get('org-a').count;
  db.close();

  const files = await countFiles(paths.uploadsDir);
  const expectedInvoices = seed.seedInvoiceCountA + invoiceSuccess;
  const expectedPayments = paymentSuccess;
  const expectedDocuments = uploads;
  const latency = aggregateLatency(workerResults);
  const failureReasons = [];

  if (workerErrors > 0) failureReasons.push(`${workerErrors} worker error(s)`);
  if (workerExitFailures > 0) failureReasons.push(`${workerExitFailures} worker exit failure(s)`);
  if (lostUpdates > 0) failureReasons.push(`${lostUpdates} lost student update(s)`);
  if (attendanceCount !== attendanceKeys.size) {
    failureReasons.push(
      `attendance count ${attendanceCount} does not match ${attendanceKeys.size} unique keys`,
    );
  }
  if (invoiceCount !== expectedInvoices || invoiceDistinctKeys !== expectedInvoices) {
    failureReasons.push(
      `invoice count ${invoiceCount}/${invoiceDistinctKeys} does not match expected ${expectedInvoices}`,
    );
  }
  if (paymentCount !== expectedPayments || paymentDistinctKeys !== expectedPayments) {
    failureReasons.push(
      `payment count ${paymentCount}/${paymentDistinctKeys} does not match expected ${expectedPayments}`,
    );
  }
  if (documentCount !== expectedDocuments || files.files !== expectedDocuments) {
    failureReasons.push(
      `document count ${documentCount}/${files.files} does not match expected ${expectedDocuments}`,
    );
  }
  if (scopeViolations > 0) failureReasons.push(`${scopeViolations} scope violation(s)`);
  if (foreignKeyViolations.length > 0) {
    failureReasons.push(`${foreignKeyViolations.length} foreign-key violation(s)`);
  }
  if (integrity !== 'ok') failureReasons.push(`integrity_check returned ${String(integrity)}`);
  if (!backupResult.ok) failureReasons.push('backup or backup verification failed');
  if (!backupResult.restore?.ok) failureReasons.push('backup restore verification failed');
  if (latency.p95Ms > LATENCY_P95_LIMIT_MS) {
    failureReasons.push(`p95 ${latency.p95Ms}ms exceeds ${LATENCY_P95_LIMIT_MS}ms`);
  }
  if (latency.p99Ms > LATENCY_P99_LIMIT_MS) {
    failureReasons.push(`p99 ${latency.p99Ms}ms exceeds ${LATENCY_P99_LIMIT_MS}ms`);
  }

  const databaseStats = await fsp.stat(paths.databasePath);
  return {
    integrity,
    journalMode,
    foreignKeyViolations: foreignKeyViolations.length,
    studentRows: studentRows.length,
    lostUpdates,
    attendanceCount,
    uniqueAttendanceKeys: attendanceKeys.size,
    invoiceCount,
    invoiceDistinctKeys,
    expectedInvoices,
    paymentCount,
    paymentDistinctKeys,
    expectedPayments,
    documentCount,
    files: files.files,
    uploadBytes: files.bytes,
    expectedDocuments,
    auditCount,
    workerErrors,
    workerExitFailures,
    workerErrorMessages,
    retries,
    busyErrors,
    optimisticConflicts,
    scopeChecks,
    scopeViolations,
    invoiceDuplicates,
    paymentDuplicates,
    operations,
    latency,
    databaseBytes: databaseStats.size,
    backup: backupResult,
    failureReasons,
    passed: failureReasons.length === 0,
  };
}
