import { pptxSlideXmlToText, odfContentXmlToText, odpContentXmlToText } from "../../supabase/functions/_shared/officeXml";

/**
 * 🧪 Collaudo degli estrattori di testo per PPTX/ODT/ODP.
 * Gli XML di ingresso imitano quelli reali (semplificati).
 */
describe("pptxSlideXmlToText", () => {
  it("stringa vuota → stringa vuota", () => {
    expect(pptxSlideXmlToText("")).toBe("");
  });

  it("un paragrafo con un solo run", () => {
    const xml = `<a:p><a:r><a:t>Titolo slide</a:t></a:r></a:p>`;
    expect(pptxSlideXmlToText(xml)).toBe("Titolo slide");
  });

  it("più run nello stesso paragrafo si uniscono senza spazi aggiunti", () => {
    const xml = `<a:p><a:r><a:t>Con</a:t></a:r><a:r><a:t>cetto</a:t></a:r></a:p>`;
    expect(pptxSlideXmlToText(xml)).toBe("Concetto");
  });

  it("più paragrafi → righe separate", () => {
    const xml = `<a:p><a:r><a:t>Prima riga</a:t></a:r></a:p><a:p><a:r><a:t>Seconda riga</a:t></a:r></a:p>`;
    expect(pptxSlideXmlToText(xml)).toBe("Prima riga\nSeconda riga");
  });

  it("paragrafi vuoti vengono scartati", () => {
    const xml = `<a:p><a:r><a:t>Testo</a:t></a:r></a:p><a:p></a:p>`;
    expect(pptxSlideXmlToText(xml)).toBe("Testo");
  });

  it("decodifica le entità XML", () => {
    const xml = `<a:p><a:r><a:t>A &amp; B &lt;C&gt;</a:t></a:r></a:p>`;
    expect(pptxSlideXmlToText(xml)).toBe("A & B <C>");
  });
});

describe("odfContentXmlToText (ODT)", () => {
  it("stringa vuota → stringa vuota", () => {
    expect(odfContentXmlToText("")).toBe("");
  });

  it("un paragrafo semplice", () => {
    expect(odfContentXmlToText("<text:p>Ciao mondo</text:p>")).toBe("Ciao mondo");
  });

  it("più paragrafi → a capo", () => {
    expect(odfContentXmlToText("<text:p>Primo</text:p><text:p>Secondo</text:p>")).toBe("Primo\nSecondo");
  });

  it("titoli (text:h) → doppio a capo", () => {
    const xml = `<text:h text:outline-level="1">Capitolo</text:h><text:p>Contenuto</text:p>`;
    expect(odfContentXmlToText(xml)).toBe("Capitolo\n\nContenuto");
  });

  it("tabulazioni e interruzioni di riga dentro un paragrafo", () => {
    const xml = `<text:p>Nome<text:tab/>Cognome<text:line-break/>riga 2</text:p>`;
    expect(odfContentXmlToText(xml)).toBe("Nome\tCognome\nriga 2");
  });

  it("elenco: ogni text:p di un text:list-item resta su riga propria", () => {
    const xml = `<text:list><text:list-item><text:p>primo</text:p></text:list-item><text:list-item><text:p>secondo</text:p></text:list-item></text:list>`;
    expect(odfContentXmlToText(xml)).toBe("primo\nsecondo");
  });
});

describe("odpContentXmlToText (ODP)", () => {
  it("stringa vuota → stringa vuota", () => {
    expect(odpContentXmlToText("")).toBe("");
  });

  it("una sola slide", () => {
    const xml = `<draw:page><draw:frame><draw:text-box><text:p>Titolo</text:p></draw:text-box></draw:frame></draw:page>`;
    expect(odpContentXmlToText(xml)).toBe("=== SLIDE 1 ===\nTitolo");
  });

  it("più slide numerate in ordine", () => {
    const xml =
      `<draw:page><draw:frame><draw:text-box><text:p>Prima</text:p></draw:text-box></draw:frame></draw:page>` +
      `<draw:page><draw:frame><draw:text-box><text:p>Seconda</text:p></draw:text-box></draw:frame></draw:page>`;
    expect(odpContentXmlToText(xml)).toBe("=== SLIDE 1 ===\nPrima\n\n=== SLIDE 2 ===\nSeconda");
  });

  it("slide senza testo vengono saltate (niente marcatore vuoto), ma la numerazione resta quella reale", () => {
    const xml =
      `<draw:page><draw:frame><draw:image/></draw:frame></draw:page>` +
      `<draw:page><draw:frame><draw:text-box><text:p>Seconda slide, con testo</text:p></draw:text-box></draw:frame></draw:page>`;
    expect(odpContentXmlToText(xml)).toBe("=== SLIDE 2 ===\nSeconda slide, con testo");
  });
});
