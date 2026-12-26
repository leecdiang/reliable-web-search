/**
 * CLI regression tests — v0.3.0
 *
 * These tests validate the CLI entry point behavior:
 *   help, non-TTY, query shorthand, JSON output, key masking.
 * Uses a fake HOME to avoid touching the real user config.
 *
 * NOTE: These tests require `dist/cli.js` to exist (built by tsup).
 * Search subprocesses use a local response fixture and no provider credentials.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const CLI = join(process.cwd(), 'dist', 'cli.js');

const skipAll = !existsSync(CLI)
  ? 'dist/cli.js not built — run npm run build first'
  : undefined;

let fakeHome: string;

describe('CLI — rws --help', { skip: skipAll }, () => {
  it('prints help and exits 0', () => {
    const r = spawnSync(process.execPath, [CLI, '--help'], {
      env: { ...process.env, HOME: tmpdir() },
      encoding: 'utf-8',
    });
    assert.equal(r.status, 0, `exit code ${r.status}`);
    const output = r.stdout + r.stderr;
    assert.ok(
      output.includes('rws') || output.includes('reliable-web-search') || output.includes('search') || output.includes('Commands'),
    );
  });
});

describe('CLI — rws with no args (non-TTY)', { skip: skipAll }, () => {
  it('does not enter interactive mode when not a TTY', () => {
    const r = spawnSync(process.execPath, [CLI], {
      env: { ...process.env, HOME: tmpdir() },
      encoding: 'utf-8',
    });
    // Non-TTY should show help/usage, not hang waiting for input
    const output = r.stdout + r.stderr;
    assert.ok(
      output.includes('help') || output.includes('Usage') || output.includes('Commands'),
      'should show help text when not a TTY',
    );
  });
});

function runSearch(args: string[], home: string) {
  return spawnSync(process.execPath, ['--import', './tests/fixtures/cli-fetch.mjs', CLI, ...args], {
    env: { HOME: home, PATH: process.env.PATH },
    encoding: 'utf-8',
  });
}

describe('CLI — search', { skip: skipAll }, () => {
  const home = mkdtempSync(join(tmpdir(), 'rws-search-'));
  after(() => rmSync(home, { recursive: true, force: true }));

  it('treats a bare query as a search, without showing help', () => {
    const r = runSearch(['hello world'], home);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Results for: hello world/);
    assert.match(r.stdout, /Fixture for hello world/);
    assert.doesNotMatch(r.stdout, /Usage:/);
  });

  it('returns the requested result as JSON', () => {
    const r = runSearch(['search', 'test', '--json'], home);
    assert.equal(r.status, 0, r.stderr);
    const result = JSON.parse(r.stdout);
    assert.equal(result.results[0].title, 'Fixture for test');
  });

  it('does not mix verbose diagnostics into JSON stdout', () => {
    const r = runSearch(['search', 'test', '--json', '--verbose'], home);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).provider, 'duckduckgo');
    assert.match(r.stderr, /"attempts"/);
  });
});

describe('CLI — API key masking', { skip: skipAll }, () => {
  before(() => {
    fakeHome = mkdtempSync(join(tmpdir(), 'rws-cli-test-'));
    const configDir = join(fakeHome, '.config', 'reliable-web-search');
    mkdirSync(configDir, { recursive: true });
    writeFileSync(
      join(configDir, 'credentials.json'),
      JSON.stringify({ BRAVE_API_KEY: 'BSA1234567890ABCDEF7A9' }),
    );
    chmodSync(join(configDir, 'credentials.json'), 0o600);
  });

  it('config show masks API keys', () => {
    const r = spawnSync(process.execPath, [CLI, 'config'], {
      env: { ...process.env, HOME: fakeHome },
      encoding: 'utf-8',
    });
    // Full key must not appear
    assert.ok(!r.stdout.includes('BSA1234567890ABCDEF7A9'), 'full key must not leak');
    // Masked form should appear (e.g. BSA••••7A9 or similar)
    assert.ok(r.stdout.includes('BSA') || r.stdout.includes('***') || r.stdout.includes('…'), 'masked key should appear');
  });

  it('API key not leaked in error messages', () => {
    const r = runSearch(['search', 'test', '--provider', 'brave'], fakeHome);
    assert.ok(!r.stderr.includes('BSA1234567890ABCDEF7A9'), 'key should not leak in stderr');
  });

  after(() => {
    rmSync(fakeHome, { recursive: true, force: true });
  });
});
