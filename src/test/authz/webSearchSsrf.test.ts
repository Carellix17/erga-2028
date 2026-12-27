// @vitest-environment node
/**
 * web-search: le immagini si scaricano SOLO da upload.wikimedia.org.
 * Le API di Wikipedia (simulate qui) indicano gli URL delle immagini; se
 * indicassero un host interno o un redirect fuori da Wikimedia, il server non
 * deve mai contattarlo. Controllo anche il tetto di memoria sul download.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newScenario, type Scenario } from "./harness";

let s: Scenario;
let fetched: string[];

const GOOD = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Roma.jpg/1024px-Roma.jpg";
// Senza la parola "wiki": il filtro anti-logo della galleria scarta già gli URL che la contengono,
// qui deve lavorare l'allowlist dell'host.
const EVIL = [
  "http://169.254.169.254/latest/meta-data/credenziali.jpg",
  "https://evil.test/x.jpg",
  "http://localhost:54321/rest/v1/segreto.png",
];
let mainThumb: string | null = GOOD;
let galleryUrls: string[] = EVIL;

const longText = "Roma è la capitale d'Italia. ".repeat(40);

function wikipediaApi(url: string): Response {
  const u = new URL(url);
  const q = u.searchParams;
  if (q.get("list") === "search") {
    return Response.json({ query: { search: [{ title: "Roma", snippet: "x" }] } });
  }
  if (q.get("prop")?.includes("extracts")) {
    return Response.json({ query: { pages: { 1: { title: "Roma", extract: longText, revisions: [{ timestamp: "2026-01-01T00:00:00Z" }] } } } });
  }
  if (q.get("prop") === "pageimages" || q.get("prop")?.startsWith("pageimages")) {
    return Response.json({ query: { pages: { 1: { thumbnail: mainThumb ? { source: mainThumb, width: 1024, height: 768 } : undefined } } } });
  }
  if (q.get("generator") === "images") {
    const info = (src: string) => ({ imageinfo: [{ mime: "image/jpeg", width: 1024, height: 768, url: src, thumburl: src, extmetadata: {} }] });
    return Response.json({ query: { pages: Object.fromEntries(galleryUrls.map((u, i) => [i + 2, info(u)])) } });
  }
  return Response.json({});
}

beforeEach(async () => {
  s = await newScenario();
  fetched = [];
  mainThumb = GOOD;
  galleryUrls = EVIL;
});

function stubFetch(imageHandler: (url: string) => Response) {
  vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
    const url = String(typeof input === "string" ? input : (input as { url?: string }).url);
    fetched.push(url);
    if (url.includes("wikipedia.org/w/api.php")) return wikipediaApi(url);
    return imageHandler(url);
  }));
}

const jpeg = (size: number) => new Response(new Uint8Array(size), { headers: { "content-type": "image/jpeg" } });

describe("web-search: nessun fetch verso host non Wikimedia", () => {
  it("URL immagine interni indicati da Wikipedia non vengono mai contattati", async () => {
    stubFetch(() => jpeg(20_000));
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect(res.status).toBe(200);
    for (const evil of EVIL) expect(fetched).not.toContain(evil);
    expect(fetched.some((u) => /169\.254|localhost|evil\.test/.test(u))).toBe(false);
    // L'immagine legittima viene invece scaricata e salvata nella cartella dell'utente.
    expect(fetched).toContain(GOOD);
    expect((res.json as { imagesCount: number }).imagesCount).toBe(1);
    expect(s.db.storageLog.filter((l) => l.op === "upload").every((l) => l.path.startsWith(`${s.alice.id}/`))).toBe(true);
  });

  it("anche l'immagine principale con host non consentito non viene contattata", async () => {
    mainThumb = "http://169.254.169.254/latest/meta-data/principale.jpg";
    stubFetch(() => jpeg(20_000));
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect(res.status).toBe(200);
    expect(fetched.some((u) => /169\.254|localhost|evil\.test/.test(u))).toBe(false);
    expect((res.json as { imagesCount: number }).imagesCount).toBe(0);
  });

  it("un redirect fuori da Wikimedia viene scartato", async () => {
    stubFetch(() => {
      const r = jpeg(20_000);
      Object.defineProperty(r, "url", { value: "http://169.254.169.254/latest/meta-data/" });
      return r;
    });
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect(res.status).toBe(200);
    expect((res.json as { imagesCount: number }).imagesCount).toBe(0);
    expect(s.db.storageLog.filter((l) => l.op === "upload")).toHaveLength(0);
  });

  it("un file enorme viene interrotto senza essere caricato per intero", async () => {
    let pulled = 0;
    stubFetch(() => {
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          pulled += 1_000_000;
          controller.enqueue(new Uint8Array(1_000_000));
          if (pulled > 50_000_000) controller.close();
        },
      });
      return new Response(stream);
    });
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect(res.status).toBe(200);
    expect((res.json as { imagesCount: number }).imagesCount).toBe(0);
    // Due tentativi (miniatura + originale), ognuno interrotto subito dopo il tetto di 4MB
    // (più qualche MB di prelettura del flusso): lontano dai 50MB+ che il file avrebbe.
    expect(pulled).toBeLessThan(20_000_000);
  });

  it("senza sessione l'endpoint non fa nessuna chiamata in uscita", async () => {
    stubFetch(() => jpeg(20_000));
    const res = await s.call("web-search", { body: { topic: "Roma" } });
    expect([401, 403, 500]).toContain(res.status);
    expect(fetched).toHaveLength(0);
  });
});

describe("web-search: galleria della voce", () => {
  const IMG = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${name}/1024px-${name}`;

  it("le foto della galleria vengono scaricate (l'host contiene 'wiki') e i loghi no", async () => {
    mainThumb = null; // niente immagine principale: conta solo la galleria
    galleryUrls = [IMG("Colosseo.jpg"), IMG("Foro_Romano.jpg"), IMG("Wikipedia-logo-v2.png"), IMG("Commons-logo.png")];
    stubFetch(() => jpeg(20_000));
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect(res.status).toBe(200);
    expect(fetched).toContain(IMG("Colosseo.jpg"));
    expect(fetched).toContain(IMG("Foro_Romano.jpg"));
    expect(fetched.some((u) => /logo/i.test(u))).toBe(false);
    expect((res.json as { imagesCount: number }).imagesCount).toBe(2);
  });

  it("al massimo 3 immagini per corso, anche con una galleria lunga", async () => {
    mainThumb = null;
    galleryUrls = ["A", "B", "C", "D", "E"].map((n) => IMG(`Foto_${n}.jpg`));
    stubFetch(() => jpeg(20_000));
    const res = await s.call("web-search", { as: s.alice, body: { topic: "Roma", title: "Roma" } });
    expect((res.json as { imagesCount: number }).imagesCount).toBe(3);
  });
});
