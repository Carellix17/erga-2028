import { originalUrlFromThumb, shortImageLabel } from "../../supabase/functions/_shared/wikimediaThumb";

/**
 * 🧪 P19 — Collaudo della ricetta thumb → originale (la "scala" web).
 */
describe("originalUrlFromThumb / shortImageLabel (P19)", () => {
  const THUMB =
    "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Prise_de_la_Bastille.jpg/1280px-Prise_de_la_Bastille.jpg?utm_source=x";
  const ORIG = "https://upload.wikimedia.org/wikipedia/commons/4/4e/Prise_de_la_Bastille.jpg";

  it("thumb commons + query → originale pulito", () => {
    expect(originalUrlFromThumb(THUMB)).toBe(ORIG);
  });

  it("thumb della wiki italiana → originale", () => {
    const t = "https://upload.wikimedia.org/wikipedia/it/thumb/a/ab/Mappa%20antica.png/1024px-Mappa%20antica.png";
    expect(originalUrlFromThumb(t)).toBe("https://upload.wikimedia.org/wikipedia/it/a/ab/Mappa%20antica.png");
  });

  it("URL già originale (senza /thumb/) → null (niente scala)", () => {
    expect(originalUrlFromThumb(ORIG)).toBeNull();
    expect(originalUrlFromThumb("https://it.wikipedia.org/wiki/Special:FilePath/x.jpg")).toBeNull();
  });

  it("URL di un altro mondo → null", () => {
    expect(originalUrlFromThumb("https://esempio.it/foto.jpg")).toBeNull();
    expect(originalUrlFromThumb("")).toBeNull();
  });

  it("shortImageLabel: ultima parte, senza query, decodificata, max 48", () => {
    expect(shortImageLabel(THUMB)).toBe("1280px-Prise_de_la_Bastille.jpg");
    expect(shortImageLabel("https://x.it/a/Mappa%20di%20Italia.jpg")).toBe("Mappa di Italia.jpg");
    expect(shortImageLabel(`https://x.it/${"z".repeat(80)}.jpg`).length).toBeLessThanOrEqual(48);
  });
});

import { isWikimediaImageUrl } from "../../supabase/functions/_shared/wikimediaThumb";

describe("isWikimediaImageUrl (anti-SSRF)", () => {
  it("accetta solo https://upload.wikimedia.org", () => {
    expect(isWikimediaImageUrl("https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/A.jpg/1024px-A.jpg")).toBe(true);
  });

  it.each([
    "http://upload.wikimedia.org/a.jpg",
    "https://upload.wikimedia.org:8443/a.jpg",
    "https://user:pw@upload.wikimedia.org/a.jpg",
    "https://upload.wikimedia.org.evil.test/a.jpg",
    "https://evil.test/upload.wikimedia.org/a.jpg",
    "https://it.wikipedia.org/wiki/Special:FilePath/a.jpg",
    "http://169.254.169.254/latest/meta-data/iam.jpg",
    "http://localhost:8080/a.jpg",
    "https://10.0.0.5/a.jpg",
    "file:///etc/passwd",
    "//upload.wikimedia.org/a.jpg",
    "",
    "non un url",
  ])("rifiuta %j", (url) => {
    expect(isWikimediaImageUrl(url)).toBe(false);
  });
});
