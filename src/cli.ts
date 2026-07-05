import { readFileSync, writeFileSync } from 'node:fs';
import {
  buildManifest,
  diffManifests,
  parseManifest,
  serializeManifest,
  type Manifest,
  type ManifestDiff,
} from './manifest.ts';

export type CliOptions = {
  dir: string;
  out: string;
  hashLength: number;
  extensions?: string[];
  check: boolean;
  quiet: boolean;
  help: boolean;
};

export type CliResult = {
  code: number;
  options: CliOptions;
  manifest: Manifest;
  diff?: ManifestDiff;
  text: string;
};

export const USAGE = `usage: imgmanifest <dir> [options]

  --out, -o <file>   manifest path (default manifest.json)
  --length, -l <n>   hex characters kept from each digest (default 16)
  --ext <list>       comma separated extensions (default image formats)
  --check            compare with the existing manifest, exit 1 on drift
  --quiet, -q        suppress the summary line
  --help, -h         show this message`;

function requireValue(flag: string, value: string | undefined): string {
  if (value === undefined || value.startsWith('-')) {
    throw new Error(`${flag} needs a value`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    dir: '.',
    out: 'manifest.json',
    hashLength: 16,
    check: false,
    quiet: false,
    help: false,
  };
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' || arg === '-o') {
      i += 1;
      options.out = requireValue(arg, argv[i]);
    } else if (arg === '--length' || arg === '-l') {
      i += 1;
      const raw = requireValue(arg, argv[i]);
      const parsed = Number.parseInt(raw, 10);
      if (Number.isNaN(parsed)) {
        throw new Error(`--length expects an integer, got ${raw}`);
      }
      options.hashLength = parsed;
    } else if (arg === '--ext') {
      i += 1;
      options.extensions = requireValue(arg, argv[i])
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length > 0);
    } else if (arg === '--check') {
      options.check = true;
    } else if (arg === '--quiet' || arg === '-q') {
      options.quiet = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length > 1) {
    throw new Error(`expected at most one directory, got ${positional.length}`);
  }
  if (positional.length === 1) {
    options.dir = positional[0];
  }
  return options;
}

export function runCli(argv: string[]): CliResult {
  const options = parseArgs(argv);
  if (options.help) {
    const empty: Manifest = { version: 1, root: '', algorithm: 'sha256', entries: [] };
    return { code: 0, options, manifest: empty, text: `${USAGE}\n` };
  }

  const manifest = buildManifest(options.dir, {
    extensions: options.extensions,
    hashLength: options.hashLength,
  });
  const text = serializeManifest(manifest);

  if (!options.check) {
    writeFileSync(options.out, text);
    return { code: 0, options, manifest, text };
  }

  try {
    const previous = parseManifest(readFileSync(options.out, 'utf8'));
    const diff = diffManifests(previous, manifest);
    const drift = diff.added.length + diff.removed.length + diff.changed.length;
    return { code: drift === 0 ? 0 : 1, options, manifest, diff, text };
  } catch {
    return { code: 1, options, manifest, text };
  }
}

export function summarize(diff: ManifestDiff): string {
  return `${diff.changed.length} changed, ${diff.added.length} added, ${diff.removed.length} removed`;
}

export function main(argv: string[]): number {
  try {
    const result = runCli(argv);
    if (result.options.help) {
      process.stdout.write(result.text);
      return 0;
    }
    if (!result.options.quiet) {
      const total = result.manifest.entries.length;
      const suffix = result.diff ? ` (${summarize(result.diff)})` : '';
      process.stdout.write(`${total} assets -> ${result.options.out}${suffix}\n`);
    }
    return result.code;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`imgmanifest: ${message}\n`);
    return 2;
  }
}

if (process.argv[1] && process.argv[1].endsWith('cli.ts')) {
  process.exitCode = main(process.argv.slice(2));
}
