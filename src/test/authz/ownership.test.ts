// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isOwnStoragePath, isUuid, ownedIds, ownerIds, ownsRecord } from "../../../supabase/functions/_shared/ownership";
import { FakeDb } from "./fakeDb";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

describe("ownership helpers", () => {
  it("isOwnStoragePath accetta solo la cartella dell'utente e blocca ogni evasione", () => {
    expect(isOwnStoragePath(`${BOB}/1_file.pdf`, BOB)).toBe(true);
    expect(isOwnStoragePath(`${ALICE}/file.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}/../${ALICE}/file.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}/./x.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}//x.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}\\..\\${ALICE}\\x.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}`, BOB)).toBe(false);
    expect(isOwnStoragePath(`${BOB}x/file.pdf`, BOB)).toBe(false);
    expect(isOwnStoragePath("", BOB)).toBe(false);
    expect(isOwnStoragePath(undefined, BOB)).toBe(false);
  });

  it("ownerIds include l'email solo per i dati storici e mai un valore vuoto", () => {
    expect(ownerIds(BOB, "bob@example.test")).toEqual([BOB, "bob@example.test"]);
    expect(ownerIds(BOB, undefined)).toEqual([BOB]);
    expect(ownerIds(BOB, null)).toEqual([BOB]);
    expect(ownerIds(BOB, BOB)).toEqual([BOB]);
  });

  it("ownedIds/ownsRecord scartano id altrui, non-UUID e payload ostili", async () => {
    const db = new FakeDb();
    const [mine] = db.seed("study_contexts", [{ user_id: BOB }]);
    const [theirs] = db.seed("study_contexts", [{ user_id: ALICE }]);
    const client = db.client();
    expect([...(await ownedIds(client, "study_contexts", [mine.id, theirs.id], [BOB]))]).toEqual([mine.id]);
    expect(await ownsRecord(client, "study_contexts", theirs.id, [BOB])).toBe(false);
    expect(await ownsRecord(client, "study_contexts", mine.id, [BOB])).toBe(true);
    expect(await ownsRecord(client, "study_contexts", `${mine.id}' or user_id=eq.${ALICE}`, [BOB])).toBe(false);
    expect(await ownsRecord(client, "study_contexts", { id: mine.id }, [BOB])).toBe(false);
    expect(await ownsRecord(client, "study_contexts", null, [BOB])).toBe(false);
    expect(isUuid("not-a-uuid")).toBe(false);
  });
});

describe("apply_plan_changes (SQL): ogni update/delete è vincolato al proprietario", () => {
  const sql = readFileSync("drizzle/migrations/0005_piano_v2_fondamenta.sql", "utf8");
  const fn = sql.slice(sql.indexOf("FUNCTION public.apply_plan_changes"), sql.indexOf("REVOKE ALL ON FUNCTION public.apply_plan_changes"));

  it("UPDATE e DELETE filtrano per user_id = p_user_id", () => {
    expect(fn).toMatch(/UPDATE study_events SET[\s\S]*WHERE id = \(c->>'event_id'\)::uuid AND user_id = p_user_id/);
    expect(fn).toMatch(/DELETE FROM study_events WHERE id = \(c->>'event_id'\)::uuid AND user_id = p_user_id/);
  });

  it("la funzione non è eseguibile dai client (solo service_role)", () => {
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.apply_plan_changes(text, text, jsonb) FROM PUBLIC, anon, authenticated;");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.apply_plan_changes(text, text, jsonb) TO service_role;");
  });
});
