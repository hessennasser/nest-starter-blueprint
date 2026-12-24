#!/usr/bin/env node
// Cross-platform wrapper around the TypeORM CLI for the commands that take a
// name. npm-style `%npm_config_name%` only expands in Windows cmd, and pnpm
// forwards `--name` to TypeORM, which rejects it.
//
//   pnpm migration:generate add_comments   (or --name=add_comments)
//   pnpm migration:create add_comments
//   pnpm migration:check                   exits 1 if entities and DB differ
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'node_modules/typeorm/cli-ts-node-commonjs.js');
const DATA_SOURCE = ['-d', 'src/database/data-source.ts'];
const MIGRATIONS_DIR = 'src/database/migrations';

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readName(args) {
  const words = args.filter((arg) => arg !== '--');
  const name =
    words[0] === '--name' ? words[1] : words[0]?.replace(/^--name=/, '');
  const expected = words[0] === '--name' ? 2 : 1;
  if (!name || words.length !== expected || !/^[a-z][a-z0-9_-]*$/i.test(name)) {
    fail(
      `Usage: pnpm migration:${command} <name>\n` +
        'The name takes letters, digits, "_" and "-", e.g. add_comments.',
    );
  }
  return name;
}

const [command, ...rest] = process.argv.slice(2);
const target = () => `${MIGRATIONS_DIR}/${readName(rest)}`;

let args;
if (command === 'generate') {
  args = ['migration:generate', target(), ...DATA_SOURCE];
} else if (command === 'create') {
  args = ['migration:create', target()];
} else if (command === 'check') {
  args = [
    'migration:generate',
    `${MIGRATIONS_DIR}/check`,
    '--check',
    '--dryrun',
    ...DATA_SOURCE,
  ];
} else {
  fail('Usage: node scripts/migration.mjs <generate|create|check> [name]');
}

const result = spawnSync(process.execPath, [cli, ...args], {
  cwd: root,
  stdio: 'inherit',
});
if (result.error) fail(result.error.message);
process.exit(result.status ?? 1);
