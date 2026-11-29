import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Synchronously ensure a directory exists (mkdir -p).
 *
 * @param {string} dir
 * @returns {string}
 */
export function ensureDirSync(dir) {
  const resolved = path.resolve(dir);
  fs.mkdirSync(resolved, { recursive: true });
  return resolved;
}

/**
 * Verify that targetPath resolves inside (or equal to) rootDir.
 * Blocks path traversal such as `../` or prefix tricks like `/root-other`.
 *
 * @param {string} rootDir
 * @param {string} targetPath
 * @returns {string} The resolved targetPath
 */
export function assertPathInside(rootDir, targetPath) {
  if (typeof rootDir !== 'string' || !rootDir || typeof targetPath !== 'string' || !targetPath) {
    throw new Error('assertPathInside requires non-empty rootDir and targetPath');
  }
  if (targetPath.includes('\0')) {
    throw new Error('Path contains null byte');
  }
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    const err = new Error(`Path escapes root directory: ${resolvedTarget} is outside ${resolvedRoot}`);
    err.code = 'EACCES';
    throw err;
  }
  return resolvedTarget;
}

/**
 * Atomically write a file by writing to a unique same-directory temp file
 * and renaming it into place. Cleans up the temp file on failure.
 *
 * @param {string} filePath
 * @param {string | Buffer | Uint8Array} content
 */
export function atomicWriteFileSync(filePath, content) {
  const target = path.resolve(filePath);
  const dir = path.dirname(target);
  ensureDirSync(dir);

  const unique = `${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(dir, `.${path.basename(target)}.${unique}.tmp`);

  try {
    if (typeof content === 'string') {
      fs.writeFileSync(tmpPath, content, 'utf8');
    } else {
      fs.writeFileSync(tmpPath, content);
    }
    fs.renameSync(tmpPath, target);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup errors so the original error propagates cleanly.
    }
    throw err;
  }
}

/**
 * Atomically serialize and write a JSON file with trailing newline.
 *
 * @param {string} filePath
 * @param {unknown} obj
 */
export function atomicWriteJsonSync(filePath, obj) {
  const content = `${JSON.stringify(obj, null, 2)}\n`;
  atomicWriteFileSync(filePath, content);
}

/**
 * Fail-open UTF-8 file read. Returns fallback on ENOENT or any read error.
 *
 * @template T
 * @param {string} filePath
 * @param {T} [fallback=null]
 * @returns {string | T}
 */
export function safeReadTextSync(filePath, fallback = null) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return fallback;
  }
}

/**
 * Fail-open JSON file read. Returns fallback on ENOENT, empty file, or malformed JSON.
 *
 * @template T
 * @param {string} filePath
 * @param {T} [fallback=null]
 * @returns {any | T}
 */
export function safeReadJsonSync(filePath, fallback = null) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw || !raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
