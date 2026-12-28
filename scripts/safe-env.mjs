// Environment for child processes started by repo scripts: an allowlist, so
// service keys or tokens in the caller's shell never reach a dev server.
const ALLOWED = new Set([
  "PATH", "HOME", "USERPROFILE", "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL",
  "CI", "NO_COLOR", "FORCE_COLOR", "SystemRoot",
]);

export function buildChildEnv(env = process.env, overrides = {}) {
  const out = {};
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string" && (ALLOWED.has(key) || key.startsWith("VISUAL_"))) out[key] = value;
  }
  return { ...out, ...overrides };
}
