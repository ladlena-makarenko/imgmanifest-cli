import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildManifest,
  diffManifests,
  hashBuffer,
  parseManifest,
  serializeManifest,
} from '../src/manifest.ts';

const roots: string[] = [];

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'imgmanifest-'));
  roots.push(root);
  for (const [name, body] of Object.entries(files)) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, body);
  }
  return root;
}

after(() => {
  for (const root of roots) {
    rmSync(root, { recursive: true, force: true });
  }
});

test('hashBuffer is stable and truncates', () => {
  const first = hashBuffer(Buffer.from('asset'), 'sha256', 12);
  const second = hashBuffer(Buffer.from('asset'), 'sha256', 12);
  assert.equal(first, second);
  assert.equal(first.length, 12);
  assert.notEqual(first, hashBuffer(Buffer.from('asset'), 'sha256', 16));
});

test('hashBuffer rejects out of range lengths', () => {
  assert.throws(() => hashBuffer(Buffer.from('x'), 'sha256', 2), RangeError);
  assert.throws(() => hashBuffer(Buffer.from('x'), 'sha256', 80), RangeError);
});

test('buildManifest keeps images and skips noise', () => {
  const root = fixture({
    'logo.png': 'png-bytes',
    'icons/arrow.svg': '<svg/>',
    'notes.txt': 'ignore me',
    '.hidden.png': 'dot-file',
    '.cache/deep.png': 'dot-dir',
  });
  const manifest = buildManifest(root);
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['icons/arrow.svg', 'logo.png']);
  assert.equal(manifest.algorithm, 'sha256');
  assert.equal(manifest.entries[1].size, 9);
});

test('buildManifest honours custom extensions', () => {
  const root = fixture({ 'logo.png': 'a', 'photo.bmp': 'b' });
  const manifest = buildManifest(root, { extensions: ['bmp'], hashLength: 8 });
  assert.deepEqual(manifest.entries.map((entry) => entry.path), ['photo.bmp']);
  assert.equal(manifest.entries[0].hash.length, 8);
});

test('manifest round trips through text', () => {
  const root = fixture({ 'logo.png': 'abc' });
  const manifest = buildManifest(root);
  const parsed = parseManifest(serializeManifest(manifest));
  assert.deepEqual(parsed, manifest);
  assert.throws(() => parseManifest('{"entries": []}'), /required fields/);
});

test('diffManifests classifies changes', () => {
  const root = fixture({ 'logo.png': 'one', 'old.png': 'old' });
  const before = buildManifest(root);
  writeFileSync(join(root, 'logo.png'), 'two');
  rmSync(join(root, 'old.png'));
  writeFileSync(join(root, 'new.png'), 'new');
  const afterManifest = buildManifest(root);
  const diff = diffManifests(before, afterManifest);
  assert.deepEqual(diff.changed, ['logo.png']);
  assert.deepEqual(diff.removed, ['old.png']);
  assert.deepEqual(diff.added, ['new.png']);
});
