import fs from 'node:fs';
import path from 'node:path';
import type { StorageAdapter } from '../types.ts';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document';
}

export function createLocalStorageAdapter(baseDir: string): StorageAdapter {
  const resolvedBase = path.resolve(baseDir);
  fs.mkdirSync(resolvedBase, { recursive: true });

  function resolveSafePath(key: string): string {
    const cleanKey = key.replace(/[^a-zA-Z0-9._-]/g, '_');
    const resolved = path.resolve(resolvedBase, cleanKey);
    if (!resolved.startsWith(resolvedBase + path.sep)) {
      throw new Error('Invalid storage path');
    }
    return resolved;
  }

  return {
    async put(key, data) {
      const target = resolveSafePath(key);
      fs.writeFileSync(target, data);
    },
    async get(key) {
      const target = resolveSafePath(key);
      if (!fs.existsSync(target)) return null;
      const buf = fs.readFileSync(target);
      return { data: new Uint8Array(buf) };
    },
    async delete(key) {
      const target = resolveSafePath(key);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    },
  };
}

export function createR2StorageAdapter(bucket: R2Bucket): StorageAdapter {
  return {
    async put(key, data, contentType) {
      await bucket.put(key, data, { httpMetadata: { contentType } });
    },
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      const ab = await obj.arrayBuffer();
      return {
        data: new Uint8Array(ab),
        contentType: obj.httpMetadata?.contentType,
      };
    },
    async delete(key) {
      await bucket.delete(key);
    },
  };
}
