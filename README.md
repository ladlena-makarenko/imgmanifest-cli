# imgmanifest-cli

Hashes every image under a directory and writes a JSON manifest so templates can
point at content-addressed filenames.

## Quick start

```sh
node --experimental-strip-types src/cli.ts public/img --out manifest.json
```

```json
{
  "version": 1,
  "root": "public/img",
  "algorithm": "sha256",
  "entries": [
    { "path": "logo.png", "size": 4123, "hash": "9f2c1d0a7b3e5f42", "ext": ".png" }
  ]
}
```

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `<dir>` | `.` | directory to scan |
| `--out`, `-o` | `manifest.json` | manifest path |
| `--length`, `-l` | `16` | hex chars kept from each digest |
| `--ext` | image set | comma list such as `png,webp` |
| `--check` | off | diff against the existing manifest, exit 1 on drift |
| `--quiet`, `-q` | off | drop the summary line |
| `--help`, `-h` | | print usage |

Default extensions: png, jpg, jpeg, gif, webp, svg, avif. Dotfiles and dot
directories are skipped, and entries are sorted by path.

## Exit codes

- `0` manifest written, or `--check` found no drift
- `1` `--check` found added, removed, or changed assets
- `2` bad flags, unreadable directory, or a malformed manifest

## Checking drift

```sh
node --experimental-strip-types src/cli.ts public/img --check
# 1 changed, 0 added, 0 removed
```

## Tests

```sh
npm test
```

The suite uses the node:test runner and writes only to the system temp
directory.
