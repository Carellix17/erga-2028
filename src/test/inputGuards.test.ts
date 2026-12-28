// @vitest-environment node
/**
 * Guardie sulla FORMA dell'input (supabase/functions/_shared/inputGuards.ts):
 * ciò che arriva dal body deve diventare uno scalare del tipo atteso, oppure
 * essere rifiutato prima di toccare il database.
 */
import { describe, expect, it } from "vitest";
import {
  boundedString,
  finiteInt,
  jsonWithinSize,
  optionalUuid,
  plainRecord,
  userDataKey,
  uuidList,
  uuidOrNull,
} from "../../supabase/functions/_shared/inputGuards.ts";

const ID = "3f2b8c1e-5a4d-4e6f-9a0b-1c2d3e4f5a6b";

/** Operatori in stile Mongo e stringhe-filtro PostgREST: nessuno deve passare come scalare. */
const HOSTILE: unknown[] = [
  { $ne: null },
  { $gt: "" },
  { $regex: ".*" },
  { eq: ID },
  [ID],
  [ID, ID],
  [],
  {},
  123,
  0,
  true,
  false,
  "x,id.neq.0",
  "id.eq.1),user_id.neq.x",
  `${ID},${ID}`,
  `${ID}' OR '1'='1`,
  "%",
  "*",
  "null",
  "",
  " ",
];

describe("uuidOrNull", () => {
  it("accetta un UUID e lo normalizza", () => {
    expect(uuidOrNull(ID)).toBe(ID);
    expect(uuidOrNull(`  ${ID.toUpperCase()}  `)).toBe(ID);
  });
  it("rifiuta qualsiasi altra forma", () => {
    for (const v of [...HOSTILE, undefined, null]) expect(uuidOrNull(v), JSON.stringify(v)).toBeNull();
  });
});

describe("optionalUuid", () => {
  it("assente / null / stringa vuota = nessun id, non è un errore", () => {
    for (const v of [undefined, null, ""]) expect(optionalUuid(v)).toEqual({ ok: true, value: null });
  });
  it("UUID valido passa normalizzato", () => {
    expect(optionalUuid(ID.toUpperCase())).toEqual({ ok: true, value: ID });
  });
  it("tutto il resto è un errore, mai un valore", () => {
    for (const v of HOSTILE.filter((x) => x !== "")) {
      expect(optionalUuid(v), JSON.stringify(v)).toEqual({ ok: false });
    }
  });
});

describe("uuidList", () => {
  it("accetta un array di UUID e toglie i duplicati", () => {
    expect(uuidList([ID, ID.toUpperCase()], 5)).toEqual([ID]);
    expect(uuidList([], 5)).toEqual([]);
  });
  it("rifiuta non-array, elementi non UUID e liste troppo lunghe", () => {
    for (const v of [ID, { $in: [ID] }, "a,b", 1, null, undefined, true]) expect(uuidList(v, 5)).toBeNull();
    expect(uuidList([ID, "x"], 5)).toBeNull();
    expect(uuidList([ID, { $ne: null }], 5)).toBeNull();
    expect(uuidList([ID, [ID]], 5)).toBeNull();
    const many = Array.from({ length: 6 }, (_, i) => `00000000-0000-4000-8000-00000000000${i}`);
    expect(uuidList(many, 5)).toBeNull();
    expect(uuidList(many, 6)).toHaveLength(6);
  });
});

describe("boundedString / finiteInt", () => {
  it("boundedString: solo stringhe non vuote entro il limite, nessuna coercizione", () => {
    expect(boundedString("  ciao ", 10)).toBe("ciao");
    for (const v of [{}, [], 1, true, null, undefined, "", "   ", "x".repeat(11)]) expect(boundedString(v, 10)).toBeNull();
  });
  it("finiteInt: solo interi veri nell'intervallo; le stringhe numeriche no", () => {
    expect(finiteInt(0, 0, 10)).toBe(0);
    expect(finiteInt(10, 0, 10)).toBe(10);
    for (const v of ["1", 1.5, NaN, Infinity, -1, 11, null, undefined, [1], { $gt: 0 }, true]) {
      expect(finiteInt(v, 0, 10), String(v)).toBeNull();
    }
  });
});

describe("plainRecord", () => {
  const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= 10;
  const opts = { maxKeys: 3, isValue: isInt };

  it("copia un oggetto piatto valido, senza prototipo", () => {
    const out = plainRecord({ Fisica: 7, Latino: 5 }, opts);
    expect(out).toEqual({ Fisica: 7, Latino: 5 });
    expect(Object.getPrototypeOf(out)).toBeNull();
  });
  it("rifiuta array, null, scalari e istanze di classi", () => {
    for (const v of [[], [7], null, undefined, "x", 1, new Date(), new Map()]) expect(plainRecord(v, opts)).toBeNull();
  });
  it("rifiuta chiavi-operatore e chiavi che inquinano il prototipo", () => {
    expect(plainRecord({ $ne: 5 }, opts)).toBeNull();
    expect(plainRecord({ $where: 5 }, opts)).toBeNull();
    expect(plainRecord(JSON.parse('{"__proto__": 5}'), opts)).toBeNull();
    expect(plainRecord({ constructor: 5 }, opts)).toBeNull();
    expect(plainRecord({ prototype: 5 }, opts)).toBeNull();
  });
  it("rifiuta valori non validi, troppe chiavi e chiavi troppo lunghe", () => {
    expect(plainRecord({ a: "7" }, opts)).toBeNull();
    expect(plainRecord({ a: { $gt: 1 } }, opts)).toBeNull();
    expect(plainRecord({ a: 11 }, opts)).toBeNull();
    expect(plainRecord({ a: 2, b: 2, c: 2, d: 2 }, opts)).toBeNull();
    expect(plainRecord({ ["k".repeat(81)]: 5 }, opts)).toBeNull();
    expect(plainRecord({ "": 5 }, opts)).toBeNull();
  });
  it("allowedKeys: una chiave fuori lista invalida tutto l'oggetto", () => {
    expect(plainRecord({ a: 5 }, { ...opts, allowedKeys: ["a", "b"] })).toEqual({ a: 5 });
    expect(plainRecord({ a: 5, user_id: 5 }, { ...opts, allowedKeys: ["a", "b"] })).toBeNull();
  });
});

describe("userDataKey / jsonWithinSize", () => {
  it("chiavi di user_data: solo identificatori brevi e sicuri", () => {
    for (const k of ["settings", "uploaded_files", "interests", "a.b:c-d_e"]) expect(userDataKey(k)).toBe(k);
    // "null" è una chiave innocua (si confronta come stringa letterale): non è un caso ostile.
    const hostile = HOSTILE.filter((v) => v !== "null");
    for (const v of [...hostile, "a b", "a,b", "a)b", "a'b", "x".repeat(101), "a/b", "a\nb"]) {
      expect(userDataKey(v), JSON.stringify(v)).toBeNull();
    }
  });
  it("jsonWithinSize misura i byte serializzati e non esplode sui cicli", () => {
    expect(jsonWithinSize({ a: 1 }, 100)).toBe(true);
    expect(jsonWithinSize("x".repeat(200), 100)).toBe(false);
    expect(jsonWithinSize("è".repeat(60), 100)).toBe(false); // 2 byte per carattere
    expect(jsonWithinSize(undefined, 100)).toBe(true);
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(jsonWithinSize(cyclic, 100)).toBe(false);
  });
});
