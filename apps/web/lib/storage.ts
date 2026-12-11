import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { Readable } from 'node:stream';
import path from 'node:path';
import { getEnvironment } from './env';
import { resolveUploadDir } from './paths';

const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/csv',
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/tiff',
]);

const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;

export class StorageError extends Error {
  constructor(
    readonly code: 'invalid-file' | 'too-large' | 'unsupported-type' | 'not-found',
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface StoredFile {
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  storagePath: string;
}

function segment(value: string, label: string): string {
  if (!SAFE_SEGMENT.test(value)) {
    throw new StorageError('invalid-file', `${label} is not a valid storage segment`);
  }
  return value;
}

const SAFE_EXTENSIONS = new Set([
  '.txt',
  '.csv',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.docx',
  '.xlsx',
  '.pptx',
  '.tif',
  '.tiff',
]);

function extensionFor(originalName: string): string {
  const extension = path.extname(originalName).toLowerCase();
  return SAFE_EXTENSIONS.has(extension) ? extension : '';
}

export async function saveUpload(
  file: File,
  scope: { organizationId: string; branchId?: string },
): Promise<StoredFile> {
  const env = getEnvironment();
  if (!(file instanceof File) || file.size === 0) {
    throw new StorageError('invalid-file', 'A non-empty file is required');
  }
  if (file.size > env.MAX_UPLOAD_BYTES) {
    throw new StorageError('too-large', 'The uploaded file exceeds the configured size limit');
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new StorageError('unsupported-type', 'The uploaded file type is not allowed');
  }

  const originalName = path.basename(file.name).slice(0, 255);
  if (!originalName) {
    throw new StorageError('invalid-file', 'The uploaded file must have a name');
  }

  const organizationId = segment(scope.organizationId, 'organizationId');
  const branchSegment = scope.branchId ? segment(scope.branchId, 'branchId') : 'organization';
  const storedName = `${crypto.randomUUID()}${extensionFor(originalName)}`;
  const relativePath = path.posix.join(organizationId, branchSegment, storedName);
  const uploadDir = resolveUploadDir(env.UPLOAD_DIR);
  const absolutePath = path.join(uploadDir, ...relativePath.split('/'));
  const bytes = Buffer.from(await file.arrayBuffer());

  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, bytes, { flag: 'wx' });

  return {
    originalName,
    storedName,
    mimeType: file.type,
    sizeBytes: bytes.byteLength,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    storagePath: relativePath,
  };
}

export async function readUpload(storagePath: string): Promise<Buffer> {
  const uploadDir = path.resolve(resolveUploadDir());
  const absolutePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!absolutePath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new StorageError('not-found', 'Attachment was not found');
  }

  try {
    return await fs.readFile(absolutePath);
  } catch {
    throw new StorageError('not-found', 'Attachment was not found');
  }
}

export async function deleteUpload(storagePath: string): Promise<void> {
  const uploadDir = path.resolve(resolveUploadDir());
  const absolutePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!absolutePath.startsWith(`${uploadDir}${path.sep}`)) {
    return;
  }
  await fs.rm(absolutePath, { force: true });
}

export async function hashUpload(storagePath: string): Promise<string> {
  const uploadDir = path.resolve(resolveUploadDir());
  const absolutePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!absolutePath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new StorageError('not-found', 'Attachment was not found');
  }
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fsSync.createReadStream(absolutePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', () => reject(new StorageError('not-found', 'Attachment was not found')));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

export async function uploadExists(storagePath: string): Promise<boolean> {
  const uploadDir = path.resolve(resolveUploadDir());
  const absolutePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!absolutePath.startsWith(`${uploadDir}${path.sep}`)) return false;
  try {
    const stat = await fs.stat(absolutePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

export async function openUploadStream(storagePath: string): Promise<ReadableStream<Uint8Array>> {
  const uploadDir = path.resolve(resolveUploadDir());
  const absolutePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!absolutePath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new StorageError('not-found', 'Attachment was not found');
  }
  try {
    await fs.access(absolutePath);
  } catch {
    throw new StorageError('not-found', 'Attachment was not found');
  }
  return Readable.toWeb(fsSync.createReadStream(absolutePath)) as ReadableStream<Uint8Array>;
}

export async function copyUpload(
  storagePath: string,
  scope: { organizationId: string; branchId?: string },
): Promise<StoredFile> {
  const uploadDir = path.resolve(resolveUploadDir());
  const sourcePath = path.resolve(uploadDir, ...storagePath.split('/'));
  if (!sourcePath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new StorageError('not-found', 'Attachment was not found');
  }
  const originalName = path.basename(storagePath);
  const organizationId = segment(scope.organizationId, 'organizationId');
  const branchSegment = scope.branchId ? segment(scope.branchId, 'branchId') : 'organization';
  const storedName = `${crypto.randomUUID()}${path.extname(originalName).toLowerCase()}`;
  const relativePath = path.posix.join(organizationId, branchSegment, storedName);
  const targetPath = path.join(uploadDir, ...relativePath.split('/'));
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.copyFile(sourcePath, targetPath, fsSync.constants.COPYFILE_EXCL);
  const stat = await fs.stat(targetPath);
  const sha256 = await hashUpload(relativePath);
  return {
    originalName,
    storedName,
    mimeType: 'application/octet-stream',
    sizeBytes: stat.size,
    sha256,
    storagePath: relativePath,
  };
}

export async function listUploadFiles(): Promise<
  Array<{ storagePath: string; sizeBytes: number }>
> {
  const uploadDir = path.resolve(resolveUploadDir());
  const files: Array<{ storagePath: string; sizeBytes: number }> = [];
  async function walk(directory: string, prefix: string) {
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(fullPath, relative);
      else if (entry.isFile()) {
        const stat = await fs.stat(fullPath);
        files.push({ storagePath: relative, sizeBytes: stat.size });
      }
    }
  }
  await walk(uploadDir, '');
  return files;
}
