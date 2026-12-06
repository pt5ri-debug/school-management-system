import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  environmentInfo,
  formatError,
  parseArgs,
  printSummary,
  runChild,
  sleep,
} from './support.mjs';
import { seedDatabase } from './seed.mjs';
import { verifyBackup, verifyScenario } from './verify.mjs';

const appRoot = fs.existsSync(path.join(process.cwd(), 'scripts', 'backup.mjs'))
  ? process.cwd()
  : path.join(process.cwd(), 'apps', 'web');
const schemaPath = path.join(appRoot, 'load-test', 'schema.sql');
const workerPath = path.join(appRoot, 'load-test', 'worker.mjs');
const backupScript = path.join(appRoot, 'scripts', 'backup.mjs');

async function runWorker(workerIndex, options, paths, seed) {
  const env = {
    ...process.env,
    SMS_LOAD_WORKER: String(workerIndex),
    SMS_LOAD_ITERATIONS: String(options.iterations),
    SMS_LOAD_DB: paths.databasePath,
    SMS_LOAD_UPLOADS: paths.uploadsDir,
    SMS_LOAD_ORG_A: 'org-a',
    SMS_LOAD_ORG_B: 'org-b',
    SMS_LOAD_BRANCH_B: 'branch-b1',
    SMS_LOAD_INVOICE: seed.invoiceId,
  };
  const result = await runChild(process.execPath, [workerPath], { cwd: appRoot, env });
  const line = result.stdout.trim().split('\n').filter(Boolean).at(-1);
  let parsed;
  try {
    parsed = JSON.parse(line);
  } catch {
    throw new Error(
      `Worker ${workerIndex} did not return JSON (exit ${result.code}): ${result.stderr || result.stdout}`,
    );
  }
  return {
    ...parsed,
    exitCode: result.code,
    stderr: result.stderr.trim(),
  };
}

async function createBackup(paths) {
  await sleep(100);
  const env = {
    ...process.env,
    DATABASE_URL: `file:${paths.databasePath}`,
    UPLOAD_DIR: paths.uploadsDir,
    BACKUP_DIR: paths.backupDir,
    BACKUP_RETENTION_DAYS: '1',
  };
  const result = await runChild(process.execPath, [backupScript], { cwd: appRoot, env });
  return {
    exitCode: result.code,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim(),
  };
}

async function runScenario(users, options) {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), `sms-load-${users}-`));
  const databasePath = path.join(tempDir, 'school.db');
  const uploadsDir = path.join(tempDir, 'uploads');
  const backupDir = path.join(tempDir, 'backups');
  await fsp.mkdir(uploadsDir, { recursive: true });
  await fsp.mkdir(backupDir, { recursive: true });
  const paths = { databasePath, uploadsDir, backupDir, tempDir };
  const seed = await seedDatabase(schemaPath, databasePath);
  const startedAt = new Date().toISOString();
  const started = Date.now();

  const workers = Array.from({ length: users }, (_, index) =>
    runWorker(index, options, paths, seed),
  );
  const backupPromise = createBackup(paths);
  const workerResults = await Promise.all(workers);
  const workerDurationMs = Date.now() - started;
  const backupRun = await backupPromise;
  const backupResult = await verifyBackup(paths, backupScript, appRoot);
  backupResult.createExitCode = backupRun.exitCode;
  backupResult.createStderr = backupRun.stderr;
  const verification = await verifyScenario(paths, seed, workerResults, backupResult);
  const finishedAt = new Date().toISOString();
  const durationMs = Date.now() - started;
  const expectedOperations = users * options.iterations;
  if (verification.operations !== expectedOperations) {
    verification.failureReasons.push(
      `operations ${verification.operations} do not match expected ${expectedOperations}`,
    );
    verification.passed = false;
  }

  const result = {
    users,
    iterations: options.iterations,
    startedAt,
    finishedAt,
    durationMs,
    workerDurationMs,
    expectedOperations,
    throughputOpsPerSecond: Number(
      (verification.operations / Math.max(durationMs, 1)) * 1000,
    ).toFixed(2),
    ...verification,
    tempDirectory: options.keep ? tempDir : null,
  };

  if (!options.keep) {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
  return result;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      'Usage: node load-test/runner.mjs [--users 10,15,20] [--iterations 120] [--report file] [--keep] [--json]',
    );
    return;
  }

  const report = {
    environment: environmentInfo(),
    workload: {
      operationsPerSession: options.iterations,
      operationMix: {
        studentSearch: '25%',
        studentUpdate: '15%',
        attendanceUpsert: '15%',
        invoiceCreate: '15%',
        paymentRecord: '15%',
        financialReport: '10%',
        documentUpload: '5%',
      },
      writeShare: '65%',
      backupDuringLoad: true,
    },
    scenarios: [],
    allPassed: true,
  };
  for (const users of options.users) {
    const scenario = await runScenario(users, options);
    report.scenarios.push(scenario);
    report.allPassed = report.allPassed && scenario.passed;
  }

  if (options.report) {
    await fsp.mkdir(path.dirname(path.resolve(options.report)), { recursive: true });
    await fsp.writeFile(options.report, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printSummary(report);
    if (options.report) console.log(`\nJSON report: ${options.report}`);
  }
  if (!report.allPassed) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(`Load test failed: ${formatError(error)}`);
  process.exitCode = 1;
});
