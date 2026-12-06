import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const betterSqliteVersion = require('better-sqlite3/package.json').version;
export const DEFAULT_USERS = [10, 15, 20];
export const DEFAULT_ITERATIONS = 120;
export const LATENCY_P95_LIMIT_MS = 250;
export const LATENCY_P99_LIMIT_MS = 1000;

export function parseArgs(argv) {
  const options = {
    users: DEFAULT_USERS,
    iterations: DEFAULT_ITERATIONS,
    report: null,
    keep: false,
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--users') {
      const value = argv[index + 1];
      if (!value) throw new Error('--users requires a comma-separated list');
      options.users = value
        .split(',')
        .map((item) => Number(item.trim()))
        .filter((item) => Number.isInteger(item) && item > 0);
      index += 1;
    } else if (argument === '--iterations') {
      const value = Number(argv[index + 1]);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error('--iterations requires a positive integer');
      }
      options.iterations = value;
      index += 1;
    } else if (argument === '--report') {
      options.report = argv[index + 1];
      if (!options.report) throw new Error('--report requires a file path');
      index += 1;
    } else if (argument === '--keep') {
      options.keep = true;
    } else if (argument === '--json') {
      options.json = true;
    } else if (argument === '--help') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  if (options.users.length === 0) throw new Error('At least one user count is required');
  return options;
}

export function environmentInfo() {
  const cpus = os.cpus();
  return {
    generatedAt: new Date().toISOString(),
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    cpuModel: cpus[0]?.model ?? 'unknown',
    cpuCount: cpus.length,
    totalMemoryBytes: os.totalmem(),
    nodeVersion: process.version,
    betterSqliteVersion,
    targetDeployment: 'Windows 11 laptop; measurements below are from the execution host',
    authentication: 'Synthetic session IDs only; production authentication is not implemented',
  };
}

export function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export function formatError(error) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

export function runChild(command, args, options) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      resolve({ code: -1, stdout, stderr: `${stderr}\n${formatError(error)}` });
    });
    child.on('close', (code) => {
      resolve({ code, stdout, stderr });
    });
  });
}

export async function countFiles(directory) {
  let files = 0;
  let bytes = 0;
  if (!fs.existsSync(directory)) return { files, bytes };
  for (const entry of await fsp.readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      const nested = await countFiles(fullPath);
      files += nested.files;
      bytes += nested.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += (await fsp.stat(fullPath)).size;
    }
  }
  return { files, bytes };
}

function percentile(sorted, value) {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((value / 100) * sorted.length) - 1),
  );
  return sorted[index];
}

export function aggregateLatency(results) {
  const latencies = results.flatMap((result) => result.latencies ?? []).sort((a, b) => a - b);
  const total = latencies.reduce((sum, value) => sum + value, 0);
  return {
    samples: latencies.length,
    minMs: Number((latencies[0] ?? 0).toFixed(2)),
    meanMs: Number((latencies.length ? total / latencies.length : 0).toFixed(2)),
    p50Ms: Number(percentile(latencies, 50).toFixed(2)),
    p95Ms: Number(percentile(latencies, 95).toFixed(2)),
    p99Ms: Number(percentile(latencies, 99).toFixed(2)),
    maxMs: Number((latencies.at(-1) ?? 0).toFixed(2)),
  };
}

export function printSummary(report) {
  console.log('Synthetic SQLite mixed-workload concurrency benchmark');
  console.log(
    `Host: ${report.environment.cpuModel}, ${report.environment.cpuCount} CPUs, ${(
      report.environment.totalMemoryBytes /
      1024 /
      1024 /
      1024
    ).toFixed(1)} GiB RAM, Node ${report.environment.nodeVersion}`,
  );
  console.log('');
  console.log(
    [
      'Users',
      'Ops',
      'Duration',
      'Errors',
      'p50',
      'p95',
      'p99',
      'Retries',
      'Busy',
      'Lost',
      'DupInv',
      'DupPay',
      'Scope',
      'Backup',
      'Result',
    ].join('\t'),
  );
  for (const scenario of report.scenarios) {
    console.log(
      [
        scenario.users,
        scenario.operations,
        `${scenario.durationMs}ms`,
        scenario.workerErrors,
        `${scenario.latency.p50Ms}ms`,
        `${scenario.latency.p95Ms}ms`,
        `${scenario.latency.p99Ms}ms`,
        scenario.retries,
        scenario.busyErrors,
        scenario.lostUpdates,
        scenario.invoiceDuplicates,
        scenario.paymentDuplicates,
        scenario.scopeViolations,
        scenario.backup.ok ? 'ok' : 'FAILED',
        scenario.passed ? 'PASS' : 'FAIL',
      ].join('\t'),
    );
  }
  console.log('');
  console.log(`Overall: ${report.allPassed ? 'PASS' : 'FAIL'}`);
  for (const scenario of report.scenarios) {
    if (scenario.failureReasons.length > 0) {
      console.log(`  ${scenario.users} users: ${scenario.failureReasons.join('; ')}`);
    }
  }
}
