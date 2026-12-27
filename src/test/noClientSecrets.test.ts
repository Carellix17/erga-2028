// @vitest-environment node
/**
 * Nessun segreto privato nel codice consegnato al browser.
 * Il client usa solo identificatori pubblici (chiave publishable Supabase, URL, token client Paddle).
 * Le chiavi private vivono solo nei Secrets delle Edge Function (Deno.env.get).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error modulo .mjs senza tipi, condiviso con lo script di controllo della build
import { ALLOWED_VITE_VARS, findSecrets } from "../../scripts/secret-patterns.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const clientFiles = [
  ...walk(path.join(root, "src")).filter(
    (f) => /\.(ts|tsx|js|jsx|css|json)$/.test(f) && !f.includes(`${path.sep}test${path.sep}`),
  ),
  ...walk(path.join(root, "public")).filter((f) => /\.(js|json|txt|html|svg|webmanifest)$/.test(f)),
  path.join(root, "index.html"),
];
const envFiles = fs.readdirSync(root).filter((f) => f.startsWith(".env")).map((f) => path.join(root, f));

describe("nessun segreto privato lato client", () => {
  it("il codice client non contiene segreti riconoscibili", () => {
    const found = clientFiles.flatMap((f) => findSecrets(fs.readFileSync(f, "utf8")).map((h) => `${path.relative(root, f)}: ${h}`));
    expect(found).toEqual([]);
  });

  it("i file .env non contengono segreti privati", () => {
    const found = envFiles.flatMap((f) => findSecrets(fs.readFileSync(f, "utf8")).map((h) => `${path.relative(root, f)}: ${h}`));
    expect(found).toEqual([]);
  });

  it("il client legge solo variabili VITE_ in allowlist", () => {
    const used = new Set<string>();
    for (const f of clientFiles.filter((x) => /\.(ts|tsx)$/.test(x))) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]+)/g)) used.add(m[1]);
    }
    expect([...used].filter((v) => !ALLOWED_VITE_VARS.includes(v))).toEqual([]);
  });

  it("i file .env definiscono solo variabili VITE_ in allowlist", () => {
    const names = new Set<string>();
    for (const f of envFiles) {
      for (const m of fs.readFileSync(f, "utf8").matchAll(/^\s*#?\s*([A-Z][A-Z0-9_]*)\s*=/gm)) names.add(m[1]);
    }
    expect([...names].filter((v) => !ALLOWED_VITE_VARS.includes(v))).toEqual([]);
  });

  it("il rilevatore riconosce davvero i segreti (test negativo)", () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const svc = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: "service_role", ref: "x" })}.abcdefghijklmnop`;
    const anon = `eyJhbGciOiJIUzI1NiJ9.${b64({ role: "anon", ref: "x" })}.abcdefghijklmnop`;
    expect(findSecrets(svc)).toContain('JWT with role "service_role"');
    expect(findSecrets(anon)).toEqual([]);
    expect(findSecrets("sb_secret_" + "a".repeat(24))).toContain("Supabase secret key");
    expect(findSecrets("postgresql://user:hunter2@db.example.com/x")).toContain("DB URL with password");
    expect(findSecrets("sb_publishable_995x1v-25u1pIWNKfKRkFg_uTtAsNiK")).toEqual([]);
  });
});
