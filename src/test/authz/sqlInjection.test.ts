// @vitest-environment node
/**
 * Iniezione SQL / PostgREST.
 *
 * Il database è raggiunto solo con supabase-js (valori sempre parametrizzati).
 * I punti dove l'input può comunque cambiare la forma di una query sono:
 * i pattern LIKE, gli identificatori di tabella e le stringhe di filtro
 * PostgREST (`.or()`, `.filter()`). Qui: payload ostili contro gli handler
 * reali, test dei due helper e guardie sul sorgente.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { emailLikePattern } from "../../../supabase/functions/_shared/likePattern.ts";
import { assertOwnershipTable, isUuid, ownedIds } from "../../../supabase/functions/_shared/ownership.ts";
import { newScenario, rowsOf, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const PAYLOADS = [
  "' OR '1'='1",
  "'; DROP TABLE study_contexts; --",
  "%",
  "_",
  "\\",
  "a,id.neq.0",
  "id.eq.1),user_id.neq.x",
  "00000000-0000-0000-0000-000000000000;",
  "*",
  "null",
];

let s: Scenario;
let A: SeededUser;

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
  seedUser(s, s.bob);
});

describe("emailLikePattern", () => {
  it("rende letterali %, _ e \\", () => {
    expect(emailLikePattern("a_b%c\\d@x.it")).toBe("a\\_b\\%c\\\\d@x.it");
  });
  it("un'email con jolly non combacia con altre", () => {
    const re = (p: string) =>
      new RegExp("^" + p.replace(/\\(.)/g, (_m, c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).replace(/@/g, "@") + "$", "i");
    expect(re(emailLikePattern("a_b@x.it")).test("aXb@x.it")).toBe(false);
    expect(re(emailLikePattern("a_b@x.it")).test("a_b@x.it")).toBe(true);
  });
});

describe("identificatori di tabella: lista chiusa", () => {
  it("ownedIds rifiuta una tabella non in lista, prima di toccare il DB", async () => {
    const db = { from: () => { throw new Error("DB toccato"); } };
    for (const t of ["user_profiles", "study_contexts; DROP TABLE x", "", "auth.users"]) {
      await expect(ownedIds(db, t, [A.contextId], [s.alice.id])).rejects.toThrow(/non ammessa/);
    }
    expect(() => assertOwnershipTable("study_contexts")).not.toThrow();
  });
  it("isUuid scarta i payload", () => {
    for (const p of PAYLOADS) expect(isUuid(p)).toBe(false);
    expect(isUuid(A.contextId)).toBe(true);
  });
});

describe("handler reali: payload ostili come id e testo", () => {
  for (const payload of PAYLOADS) {
    it(`Bob con id/testo ${JSON.stringify(payload)}: nessuna fuga, stato di Alice invariato`, async () => {
      const before = snapshotOf(s, s.alice);
      const calls: [string, Record<string, unknown>][] = [
        ["get-lessons", { action: "get", contextId: payload }],
        ["get-lessons", { action: "getLesson", lessonIndex: 0, contextId: payload }],
        ["delete-context", { action: "delete", contextId: payload }],
        ["delete-context", { action: "delete", contextId: A.contextId + "' OR '1'='1" }],
        ["user-data", { action: "get", key: payload }],
        ["user-profile", { action: "save", first_name: payload, nickname: payload }],
        ["cognitive-profile", { action: "save", nome: payload, istituto: payload, log_score: 50 }],
        ["save-event", { action: "list", contextId: payload }],
      ];
      for (const [fn, body] of calls) {
        const res = await s.call(fn, { as: s.bob, body });
        expect(res.text, `${fn} ${JSON.stringify(body)}`).not.toContain(A.contextId);
        expect(res.status, fn).toBeLessThan(600);
      }
      expect(snapshotOf(s, s.alice)).toBe(before);
      // i dati di Alice esistono ancora
      expect(rowsOf(s, "study_contexts", s.alice).length).toBeGreaterThan(0);
    });
  }

  it("il testo ostile di Bob è salvato come dato letterale, solo nel suo profilo", async () => {
    await s.call("user-profile", { as: s.bob, body: { action: "save", first_name: "'; DROP TABLE user_profiles; --" } });
    expect(rowsOf(s, "user_profiles", s.bob)[0].first_name).toBe("'; DROP TABLE user_profiles; --");
    expect(rowsOf(s, "user_profiles", s.alice).length).toBeGreaterThan(0);
  });
});

describe("guardie sul sorgente", () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") walk(p); }
      else if (/\.(ts|tsx)$/.test(e.name) && !/(_test|\.test)\.tsx?$/.test(e.name)) files.push(p);
    }
  };
  walk(path.join(root, "supabase/functions"));
  walk(path.join(root, "src"));
  const prod = files.filter((f) => !f.includes(`${path.sep}src${path.sep}test${path.sep}`) && !f.endsWith("integrations/supabase/types.ts"));

  const offenders = (re: RegExp) =>
    prod.filter((f) => re.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(root, f));

  it("nessun .or()/.filter() con stringa costruita: i filtri PostgREST usano solo eq/in/ilike con valori", () => {
    expect(offenders(/\.or\(/)).toEqual([]);
    expect(offenders(/\.filter\(\s*[`"'][^`"']*[`"']\s*,\s*[`"'][a-z]+[`"']\s*,\s*`[^`]*\$\{/)).toEqual([]);
  });
  it("nessun identificatore costruito con template string in from/select/order/rpc", () => {
    expect(offenders(/\.(from|rpc|order)\(\s*`[^`]*\$\{/)).toEqual([]);
    expect(offenders(/\.select\(\s*`[^`]*\$\{/)).toEqual([]);
  });
  it("nessun SQL grezzo nelle funzioni (driver postgres, sql.raw, exec_sql)", () => {
    expect(offenders(/sql\.raw\(|npm:pg\b|deno\.land\/x\/postgres|rpc\(\s*["']exec_sql/)).toEqual([]);
  });
  const fnFiles = prod.filter((f) => f.includes(`${path.sep}supabase${path.sep}functions${path.sep}`));
  const fnOffenders = (re: RegExp) =>
    fnFiles.filter((f) => re.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(root, f));

  it("nessuna Edge Function scrive il body (o un suo spread) direttamente in insert/update/upsert", () => {
    expect(fnOffenders(/\.(insert|update|upsert)\(\s*(?:body|payload|input|await\s+req\.json\(\))\s*[,)]/)).toEqual([]);
    expect(fnOffenders(/\.(insert|update|upsert)\(\s*\{\s*\.\.\.\s*(?:body|req|input|payload)\b/)).toEqual([]);
  });

  it("nessuna Edge Function usa .eq/.in con un campo letto direttamente dal body", () => {
    expect(fnOffenders(/\.(eq|neq|in|is|gt|gte|lt|lte|ilike|like)\(\s*["'][a-z_]+["']\s*,\s*body\??\.[A-Za-z_]+/)).toEqual([]);
  });

  it("le funzioni che leggono id/chiavi dal body li filtrano con inputGuards (UUID/scalari)", () => {
    const mustGuard = [
      "get-lessons", "generate-lessons", "generate-exercises", "chat", "interrogazione", "study-tutor",
      "scientific-gym", "extract-pdf", "extract-lesson-figures", "upload-pdf", "save-event", "user-data",
      "user-profile", "push-subscribe",
    ];
    const missing = mustGuard.filter((fn) => {
      const dir = path.join(root, "supabase/functions", fn);
      const text = fs.readdirSync(dir)
        .filter((n) => n.endsWith(".ts"))
        .map((n) => fs.readFileSync(path.join(dir, n), "utf8"))
        .join("\n");
      return !/_shared\/inputGuards\.ts/.test(text) && !/\buuidList\b|\bisUuid\b/.test(text);
    });
    expect(missing).toEqual([]);
  });

  it("extract-pdf: la chiave di servizio si confronta a tempo costante, mai con ===", () => {
    const src = fs.readFileSync(path.join(root, "supabase/functions/extract-pdf/index.ts"), "utf8");
    expect(src).toContain("timingSafeEqualStrings(");
    expect(src).not.toMatch(/===\s*`Bearer \$\{supabaseServiceKey\}`/);
    expect(src).not.toMatch(/`Bearer \$\{supabaseServiceKey\}`\s*===/);
  });

  it("linkLegacyRow accetta solo tabelle in lista chiusa", () => {
    const src = fs.readFileSync(path.join(root, "supabase/functions/cognitive-profile/index.ts"), "utf8");
    expect(src).toMatch(/LEGACY_LINK_TABLES = \["cognitive_profiles", "user_profiles"\] as const/);
    expect(src).toMatch(/table: LegacyLinkTable/);
  });
  it("send-welcome-email usa l'helper condiviso per il pattern LIKE", () => {
    const src = fs.readFileSync(path.join(root, "supabase/functions/send-welcome-email/index.ts"), "utf8");
    expect(src).toContain("emailLikePattern(");
    expect(src).not.toMatch(/replace\(\/\[\\\\%_\]/);
  });
});
