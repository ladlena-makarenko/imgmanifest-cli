import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

export type ManifestEntry = {
  path: string;
  size: number;
  hash: string;
  ext: string;
};

export type Manifest = {
  version: number;
  root: string;
  algorithm: string;
  entries: ManifestEntry[];
};

export type BuildOptions = {
  extensions?: string[];
  hashLength?: number;
  algorithm?: string;
};

export type ManifestDiff = {
  added: string[];
  removed: string[];
  changed: string[];
};

export const MANIFEST_VERSION = 1;

export const DEFAULT_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.avif'];

function normalizeExtensions(extensions?: string[]): string[] {
  if (!extensions || extensions.length === 0) {
    return [...DEFAULT_EXTENSIONS];
  }
  return extensions.map((ext) => (ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`));
}

function toPosix(value: string): string {
  return value.split(sep).join('/');
}

export function hashBuffer(buffer: Buffer, algorithm = 'sha256', length = 16): string {
  if (length < 4 || length > 64) {
    throw new RangeError(`hash length must be between 4 and 64, received ${length}`);
  }
  return createHash(algorithm).update(buffer).digest('hex').slice(0, length);
}

export function collectFiles(root: string, extensions?: string[]): string[] {
  const allowed = new Set(normalizeExtensions(extensions));
  const found: string[] = [];

  const walk = (dir: string): void => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      if (item.name.startsWith('.')) {
        continue;
      }
      const full = join(dir, item.name);
      if (item.isDirectory()) {
        walk(full);
      } else if (item.isFile() && allowed.has(extname(item.name).toLowerCase())) {
        found.push(full);
      }
    }
  };

  walk(root);
  found.sort((a, b) => toPosix(relative(root, a)).localeCompare(toPosix(relative(root, b))));
  return found;
}

export function buildManifest(root: string, options: BuildOptions = {}): Manifest {
  const algorithm = options.algorithm ?? 'sha256';
  const hashLength = options.hashLength ?? 16;
  const entries = collectFiles(root, options.extensions).map((file) => {
    const stats = statSync(file);
    return {
      path: toPosix(relative(root, file)),
      size: stats.size,
      hash: hashBuffer(readFileSync(file), algorithm, hashLength),
      ext: extname(file).toLowerCase(),
    };
  });

  return {
    version: MANIFEST_VERSION,
    root: toPosix(root),
    algorithm,
    entries,
  };
}

export function serializeManifest(manifest: Manifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function parseManifest(text: string): Manifest {
  const parsed = JSON.parse(text) as Partial<Manifest>;
  if (typeof parsed.version !== 'number' || !Array.isArray(parsed.entries)) {
    throw new Error('manifest is missing required fields');
  }
  return parsed as Manifest;
}

export function diffManifests(previous: Manifest, next: Manifest): ManifestDiff {
  const before = new Map(previous.entries.map((entry) => [entry.path, entry.hash]));
  const after = new Map(next.entries.map((entry) => [entry.path, entry.hash]));
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];

  for (const [path, hash] of after) {
    if (!before.has(path)) {
      added.push(path);
    } else if (before.get(path) !== hash) {
      changed.push(path);
    }
  }
  for (const path of before.keys()) {
    if (!after.has(path)) {
      removed.push(path);
    }
  }

  return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
}
