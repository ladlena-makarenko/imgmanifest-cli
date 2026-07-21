import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';

import { main, parseArgs, runCli, summarize } from '../src/cli.ts';

const roots: string[] = [];

function workdir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imgmanifest-cli-'));
  roots.push(dir);
  return dir;
}

after(() => {
  for (const dir of roots) {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseArgs fills defaults', () => {
  const options = parseArgs([]);
  assert.equal(options.dir, '.');
  assert.equal(options.out, 'manifest.json');
  assert.equal(options.hashLength, 16);
  assert.equal(options.check, false);
});

test('parseArgs rejects unknown flags', () => {
  assert.throws(() => parseArgs(['--bogus']), /unknown flag/);
  assert.throws(() => parseArgs(['--out']), /needs a value/);
  assert.throws(() => parseArgs(['a', 'b']), /at most one directory/);
});

test('parseArgs reads extensions and length', () => {
  const options = parseArgs(['public/img', '--ext', 'png, webp', '--length', '8', '--quiet']);
  assert.deepEqual(options.extensions, ['png', 'webp']);
  assert.equal(options.hashLength, 8);
  assert.equal(options.dir, 'public/img');
  assert.equal(options.quiet, true);
});

test('runCli writes a manifest file', () => {
  const dir = workdir();
  writeFileSync(join(dir, 'logo.png'), 'fake-png-bytes');
  const out = join(dir, 'manifest.json');
  const result = runCli([dir, '--out', out]);
  assert.equal(result.code, 0);
  const parsed = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].path, 'logo.png');
});

test('check mode reports drift', () => {
  const dir = workdir();
  writeFileSync(join(dir, 'logo.png'), 'one');
  const out = join(dir, 'manifest.json');
  runCli([dir, '--out', out]);
  writeFileSync(join(dir, 'logo.png'), 'two');
  const result = runCli([dir, '--out', out, '--check']);
  assert.equal(result.code, 1);
  assert.equal(result.diff?.changed.length, 1);
  assert.match(summarize(result.diff!), /1 changed/);
});

test('help text is returned without writing', () => {
  const result = runCli(['--help']);
  assert.equal(result.code, 0);
  assert.match(result.text, /usage: imgmanifest/);
});

test('main maps usage errors to exit code 2', () => {
  assert.equal(main(['--nope']), 2);
});
