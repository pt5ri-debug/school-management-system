import 'server-only';
import fs from 'node:fs/promises';
import os from 'node:os';
import { resolveAppRoot } from '../paths';

export interface HostMetrics {
  source: string;
  platform: string;
  hostname: string;
  cpuCores: number;
  cpuUtilizationPercent: number | null;
  loadAverage: number[] | null;
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  usedMemoryPercent: number;
  processMemoryBytes: number;
  processCpuPercent: number | null;
  processUptimeSeconds: number;
  diskTotalBytes: number | null;
  diskFreeBytes: number | null;
  diskFreePercent: number | null;
  collectedAt: string;
}

interface CpuTimes {
  idle: number;
  total: number;
}

interface CpuSnapshot extends CpuTimes {
  at: number;
}

function readCpuTimes(): CpuTimes {
  return os.cpus().reduce<CpuTimes>(
    (total, cpu) => {
      const times = cpu.times;
      return {
        idle: total.idle + times.idle,
        total: total.total + times.user + times.nice + times.sys + times.idle + times.irq,
      };
    },
    { idle: 0, total: 0 },
  );
}

let lastCpu: CpuSnapshot | null = null;
let lastProcessCpu = process.cpuUsage();
let lastProcessAt = Date.now();
let lastCpuPercent: number | null = null;
let lastProcessCpuPercent: number | null = null;

function cpuPercent(now: number, current: CpuTimes): number | null {
  if (!lastCpu) {
    lastCpu = { ...current, at: now };
    return null;
  }
  const elapsed = now - lastCpu.at;
  if (elapsed < 1000) return lastCpuPercent;
  const totalDelta = current.total - lastCpu.total;
  const idleDelta = current.idle - lastCpu.idle;
  lastCpu = { ...current, at: now };
  if (totalDelta <= 0) return lastCpuPercent;
  lastCpuPercent = Math.min(100, Math.max(0, (1 - idleDelta / totalDelta) * 100));
  return lastCpuPercent;
}

function processCpuPercent(now: number): number | null {
  const elapsed = now - lastProcessAt;
  if (elapsed < 1000) return lastProcessCpuPercent;
  const usage = process.cpuUsage(lastProcessCpu);
  lastProcessCpu = process.cpuUsage();
  lastProcessAt = now;
  const cores = Math.max(1, os.cpus().length);
  lastProcessCpuPercent = Math.min(
    100,
    ((usage.user + usage.system) / 1000 / elapsed / cores) * 100,
  );
  return lastProcessCpuPercent;
}

async function readDisk(): Promise<{
  total: number | null;
  free: number | null;
  freePercent: number | null;
}> {
  try {
    const stats = await fs.statfs(resolveAppRoot());
    const total = Number(stats.blocks) * Number(stats.bsize);
    const free = Number(stats.bavail) * Number(stats.bsize);
    return {
      total,
      free,
      freePercent: total > 0 ? (free / total) * 100 : null,
    };
  } catch {
    return { total: null, free: null, freePercent: null };
  }
}

export async function readHostMetrics(): Promise<HostMetrics> {
  const now = Date.now();
  const cpu = cpuPercent(now, readCpuTimes());
  const disk = await readDisk();
  const totalMemory = os.totalmem();
  const freeMemory = os.freemem();
  return {
    source: 'node-os',
    platform: process.platform,
    hostname: os.hostname(),
    cpuCores: os.cpus().length,
    cpuUtilizationPercent: cpu === null ? null : Number(cpu.toFixed(2)),
    loadAverage:
      process.platform === 'win32' ? null : os.loadavg().map((value) => Number(value.toFixed(2))),
    totalMemoryBytes: totalMemory,
    freeMemoryBytes: freeMemory,
    usedMemoryPercent:
      totalMemory > 0 ? Number((((totalMemory - freeMemory) / totalMemory) * 100).toFixed(2)) : 0,
    processMemoryBytes: process.memoryUsage().rss,
    processCpuPercent: processCpuPercent(now),
    processUptimeSeconds: Math.floor(process.uptime()),
    diskTotalBytes: disk.total,
    diskFreeBytes: disk.free,
    diskFreePercent: disk.freePercent === null ? null : Number(disk.freePercent.toFixed(2)),
    collectedAt: new Date(now).toISOString(),
  };
}

export function hostMetricsAvailable(): boolean {
  return process.platform !== 'win32' || typeof fs.statfs === 'function';
}
