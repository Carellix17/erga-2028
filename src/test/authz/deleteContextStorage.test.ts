// @vitest-environment node
/**
 * delete-context / removeFile — cancellazione dei file nello storage.
 *
 * La funzione usa la chiave di servizio: il controllo "il percorso è mio" sul
 * record non basta, perché `file_path` è una lista di percorsi e una riga
 * alterata potrebbe puntare al file di un altro utente. Ogni percorso va
 * controllato prima di toccare lo storage, restando compatibili con i percorsi
 * storici (cartella = email dell'utente, presenti sul database live).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { isOwnStoragePathOrLegacy } from "../../../supabase/functions/_shared/ownership";
import { expectDenied, newScenario, rowsOf, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

let s: Scenario;
let A: SeededUser;
let B: SeededUser;

const STORE = "study-pdfs";
const removes = () => s.db.storageLog.filter((l) => l.op === "remove");
const hasFile = (path: string) => s.db.storage[STORE]?.has(path) ?? false;

/** Ricrea il percorso di Alice con la lista di file indicata (tutti presenti nello storage). */
function setPaths(user: SeededUser, paths: string[], content = "contenuto") {
  const ctx = s.db.table("study_contexts").find((r) => r.id === user.contextId)!;
  ctx.file_path = paths.join(",");
  for (const p of paths) if (!hasFile(p)) (s.db.storage[STORE] ??= new Map()).set(p, content);
}

const removeFile = (as: Scenario["alice"], contextId: string, filePath: unknown) =>
  s.call("delete-context", { as, body: { action: "removeFile", contextId, filePath } });

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
  B = seedUser(s, s.bob);
});

describe("isOwnStoragePathOrLegacy", () => {
  const ALICE = "11111111-1111-4111-8111-111111111111";
  const BOB = "22222222-2222-4222-8222-222222222222";
  const EMAIL = "Alice@Example.test";

  it("accetta la cartella uuid e quella storica con l'email del token (senza distinguere maiuscole)", () => {
    expect(isOwnStoragePathOrLegacy(`${ALICE}/1_a.pdf`, ALICE, EMAIL)).toBe(true);
    expect(isOwnStoragePathOrLegacy(`${ALICE}/1_a.pdf`, ALICE)).toBe(true);
    expect(isOwnStoragePathOrLegacy("alice@example.test/1_a.pdf", ALICE, EMAIL)).toBe(true);
  });

  it("respinge cartelle altrui, email altrui, evasioni e forme malformate", () => {
    const bad: unknown[] = [
      `${BOB}/a.pdf`, "bob@example.test/a.pdf", `${ALICE}/../${BOB}/a.pdf`, `${ALICE}/./a.pdf`,
      `${ALICE}//a.pdf`, `${ALICE}\\..\\${BOB}\\a.pdf`, `${ALICE}/`, ALICE, "a.pdf", "/a.pdf", "", null, undefined, 42, {}, [`${ALICE}/a.pdf`],
      `${ALICE}x/a.pdf`, "alice@example.test.evil/a.pdf", "alice@example.test/../x.pdf", `${ALICE}/a\0.pdf`,
    ];
    for (const p of bad) expect(isOwnStoragePathOrLegacy(p, ALICE, EMAIL), String(p)).toBe(false);
  });

  it("senza email nel token la cartella storica non è raggiungibile; un'email non valida non apre nulla", () => {
    expect(isOwnStoragePathOrLegacy("alice@example.test/a.pdf", ALICE)).toBe(false);
    expect(isOwnStoragePathOrLegacy("alice@example.test/a.pdf", ALICE, null)).toBe(false);
    expect(isOwnStoragePathOrLegacy("../x.pdf", ALICE, "..")).toBe(false);
    expect(isOwnStoragePathOrLegacy(`${BOB}/a.pdf`, ALICE, BOB)).toBe(false);
  });
});

describe("delete-context removeFile — percorsi nello storage", () => {
  it("Alice toglie un proprio file: viene cancellato e il percorso si aggiorna", async () => {
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, `${s.alice.id}/appunti.pdf`]);
    const res = await removeFile(s.alice, A.contextId, `${s.alice.id}/appunti.pdf`);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ success: true, removed: true, contextDeleted: false });
    expect(hasFile(`${s.alice.id}/appunti.pdf`)).toBe(false);
    expect(hasFile(`${s.alice.id}/dispensa.pdf`)).toBe(true);
    expect(rowsOf(s, "study_contexts", s.alice)[0]).toMatchObject({
      file_path: `${s.alice.id}/dispensa.pdf`,
      new_material_pending: true,
    });
    expect(rowsOf(s, "mini_lessons", s.alice)).toHaveLength(2);
  });

  it("l'ultimo file tolto elimina anche percorso e lezioni di Alice, non quelli di Bob", async () => {
    const res = await removeFile(s.alice, A.contextId, `${s.alice.id}/dispensa.pdf`);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ contextDeleted: true });
    expect(rowsOf(s, "study_contexts", s.alice)).toHaveLength(0);
    expect(rowsOf(s, "mini_lessons", s.alice)).toHaveLength(0);
    expect(rowsOf(s, "study_contexts", s.bob)).toHaveLength(1);
    expect(rowsOf(s, "mini_lessons", s.bob)).toHaveLength(2);
  });

  it("Alice ha nel proprio percorso il file di Bob: il file di Bob NON viene cancellato", async () => {
    const bobFile = `${s.bob.id}/dispensa.pdf`;
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, bobFile]);
    const bobBefore = snapshotOf(s, s.bob);
    const aliceBefore = snapshotOf(s, s.alice);

    const res = await removeFile(s.alice, A.contextId, bobFile);
    expectDenied(res, B.secret, [403]);
    expect(removes()).toHaveLength(0);
    expect(snapshotOf(s, s.bob)).toBe(bobBefore);
    // Anche il percorso di Alice resta com'è: nessuna cancellazione a metà.
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });

  it("vale anche se il file di Bob è l'unico del percorso di Alice", async () => {
    const bobFile = `${s.bob.id}/dispensa.pdf`;
    setPaths(A, [bobFile]);
    const bobBefore = snapshotOf(s, s.bob);
    const res = await removeFile(s.alice, A.contextId, bobFile);
    expectDenied(res, B.secret, [403]);
    expect(removes()).toHaveLength(0);
    expect(snapshotOf(s, s.bob)).toBe(bobBefore);
    expect(rowsOf(s, "study_contexts", s.alice)).toHaveLength(1);
  });

  it("percorsi malformati o fuori dalla cartella nel record non causano nessuna cancellazione", async () => {
    const hostile = [
      `${s.alice.id}/../${s.bob.id}/dispensa.pdf`,
      `${s.alice.id}/./x.pdf`,
      `${s.alice.id}//x.pdf`,
      `${s.alice.id}\\..\\${s.bob.id}\\dispensa.pdf`,
      `${s.alice.id}/`,
      s.alice.id,
      "dispensa.pdf",
      `${s.alice.id}x/dispensa.pdf`,
      "bob@example.test/dispensa.pdf",
      `${s.bob.id}/dispensa.pdf`,
    ];
    const bobBefore = snapshotOf(s, s.bob);
    for (const p of hostile) {
      setPaths(A, [`${s.alice.id}/dispensa.pdf`, p]);
      const res = await removeFile(s.alice, A.contextId, p);
      expect([400, 403, 404], `${p} → ${res.status}`).toContain(res.status);
    }
    expect(removes()).toHaveLength(0);
    expect(snapshotOf(s, s.bob)).toBe(bobBefore);
  });

  it("filePath non stringa (array, oggetto, numero) → 400 senza cancellazioni", async () => {
    for (const bad of [[`${s.alice.id}/dispensa.pdf`], { a: 1 }, 7, true]) {
      const res = await removeFile(s.alice, A.contextId, bad);
      expect(res.status).toBe(400);
    }
    expect(removes()).toHaveLength(0);
    expect(hasFile(`${s.alice.id}/dispensa.pdf`)).toBe(true);
  });

  it("dati storici: una cartella con l'email dell'utente (dal token) continua a funzionare", async () => {
    const legacy = `${s.alice.email}/vecchia_dispensa.pdf`;
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, legacy]);
    const res = await removeFile(s.alice, A.contextId, legacy);
    expect(res.status).toBe(200);
    expect(hasFile(legacy)).toBe(false);
    expect(hasFile(`${s.alice.id}/dispensa.pdf`)).toBe(true);
  });

  it("dati storici: la cartella email di un ALTRO utente resta intoccabile", async () => {
    const bobLegacy = `${s.bob.email}/vecchia_dispensa.pdf`;
    setPaths(B, [`${s.bob.id}/dispensa.pdf`, bobLegacy]);
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, bobLegacy]);
    const res = await removeFile(s.alice, A.contextId, bobLegacy);
    expectDenied(res, B.secret, [403]);
    expect(hasFile(bobLegacy)).toBe(true);
    expect(removes()).toHaveLength(0);
  });

  it("errore dello storage: niente falso successo e il database non cambia", async () => {
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, `${s.alice.id}/appunti.pdf`]);
    const before = snapshotOf(s, s.alice);
    s.db.storageRemoveError = "storage non disponibile";

    const res = await removeFile(s.alice, A.contextId, `${s.alice.id}/appunti.pdf`);
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect((res.json as { success?: boolean }).success).not.toBe(true);
    expect(res.text).not.toContain("storage non disponibile"); // nessun dettaglio interno al client
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("errore dello storage sull'ultimo file: percorso e lezioni restano", async () => {
    const before = snapshotOf(s, s.alice);
    s.db.storageRemoveError = "boom";
    const res = await removeFile(s.alice, A.contextId, `${s.alice.id}/dispensa.pdf`);
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "mini_lessons", s.alice)).toHaveLength(2);
  });

  it("oggetto già assente nello storage: non è un errore, il riferimento viene ripulito", async () => {
    setPaths(A, [`${s.alice.id}/dispensa.pdf`, `${s.alice.id}/fantasma.pdf`]);
    s.db.storage[STORE]!.delete(`${s.alice.id}/fantasma.pdf`);
    const res = await removeFile(s.alice, A.contextId, `${s.alice.id}/fantasma.pdf`);
    expect(res.status).toBe(200);
    expect(rowsOf(s, "study_contexts", s.alice)[0].file_path).toBe(`${s.alice.id}/dispensa.pdf`);
  });

  it("Bob non può usare il percorso di Alice (anche con il file giusto): nulla cambia", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await removeFile(s.bob, A.contextId, `${s.alice.id}/dispensa.pdf`);
    expectDenied(res, A.secret, [404]);
    expect(removes()).toHaveLength(0);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });
});
