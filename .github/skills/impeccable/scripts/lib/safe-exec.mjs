/**
 * Process-execution helpers: no shell, structured argv, strict allowlists.
 *
 * Rules enforced here:
 *  - A command string from a config file is parsed into {command, args} and
 *    every token is checked against a tight character allowlist. Shell
 *    metacharacters are rejected, never escaped.
 *  - The executable must be on a short allowlist.
 *  - Children run with `shell: false`, no stdin, a timeout, a bounded output
 *    buffer and an environment reduced to an allowlist (no stray secrets).
 *
 * Dependency-free on purpose; tested by src/test/processExecution.test.ts.
 */

import { spawnSync } from 'node:child_process';

export const ALLOWED_EXECUTABLES = Object.freeze([
  'node', 'bun', 'npm', 'npx', 'pnpm', 'tsc', 'eslint', 'vitest', 'prettier',
]);

const TOKEN_RE = /^[A-Za-z0-9_@%+=:,./-]+$/;
const MAX_TOKENS = 32;
const MAX_LENGTH = 512;

const BASE_ENV_KEYS = Object.freeze([
  'PATH', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL',
  'CI', 'NODE_ENV', 'NO_COLOR', 'FORCE_COLOR', 'SystemRoot',
]);

/**
 * Parse "bun run typecheck" style strings. Single spaces separate tokens; no
 * quoting, globbing, redirection or expansion exists in this grammar.
 * Throws on anything outside it.
 */
export function parseAllowlistedCommand(input, allowed = ALLOWED_EXECUTABLES) {
  if (typeof input !== 'string') throw new Error('command must be a string');
  if (input.length === 0 || input.length > MAX_LENGTH) throw new Error('command length out of range');
  const tokens = input.split(' ');
  if (tokens.length > MAX_TOKENS) throw new Error('too many tokens');
  for (const token of tokens) {
    if (!TOKEN_RE.test(token)) throw new Error('disallowed character in command');
  }
  const [command, ...args] = tokens;
  if (!allowed.includes(command)) throw new Error('executable is not allowlisted');
  return { command, args };
}

/** Keep only allowlisted variables (plus extra exact keys / key prefixes). */
export function scrubEnv(env = process.env, { keys = [], prefixes = [] } = {}) {
  const out = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value !== 'string') continue;
    if (BASE_ENV_KEYS.includes(key) || keys.includes(key) || prefixes.some((p) => key.startsWith(p))) {
      out[key] = value;
    }
  }
  return out;
}

export function validateModelName(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(value)) {
    throw new Error('invalid model name');
  }
  return value;
}

const EFFORTS = Object.freeze(['low', 'medium', 'high']);
export function validateEffort(value, fallback = 'low') {
  if (value === undefined || value === null || value === '') return fallback;
  const v = String(value).toLowerCase(); // no trim: whitespace/newlines must fail
  if (!EFFORTS.includes(v)) throw new Error('invalid effort');
  return v;
}

export function validateLoopbackHttpUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u001f\u007f\s]/.test(value)) {
    throw new Error('invalid url');
  }
  let url;
  try { url = new URL(value); } catch { throw new Error('invalid url'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('invalid url scheme');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('url host is not loopback');
  if (url.username || url.password) throw new Error('credentials in url');
  return url.href;
}

/**
 * spawnSync without a shell. Always argv form; stdin closed; bounded.
 * `env` defaults to the scrubbed environment.
 */
export function runFile(command, args = [], options = {}) {
  if (typeof command !== 'string' || !Array.isArray(args) || args.some((a) => typeof a !== 'string' || a.includes('\0'))) {
    throw new Error('runFile needs a string command and string[] args');
  }
  const { env, stdio, ...rest } = options;
  return spawnSync(command, args, {
    encoding: 'utf-8',
    timeout: 30_000,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    ...rest,
    env: env ?? scrubEnv(process.env),
    stdio: stdio ?? ['ignore', 'pipe', 'pipe'],
    shell: false,
  });
}
