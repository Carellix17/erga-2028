/**
 * 📊📄 PPTX/ODT/ODP → testo semplice.
 *
 * Stesso spirito di docxMarkdown.ts: modulo PURO (niente import da URL),
 * usato sia dalla edge (Deno) sia dai test (Node/vitest). Estrae solo il
 * testo — niente formattazione — con lo stesso approccio "a machete" già
 * usato come paracadute per i DOCX (extractDocxTextLegacy in upload-pdf).
 *
 * - PPTX (OOXML): ogni slide è un file slideN.xml separato nello zip; qui
 *   si legge UNA slide alla volta (<a:p> = paragrafo, <a:t> = testo).
 * - ODT (OpenDocument testo): un solo content.xml, paragrafi <text:p>/<text:h>.
 * - ODP (OpenDocument presentazione): stesso content.xml, ma diviso in
 *   slide con <draw:page>; NOTA: le eventuali note del relatore annidate
 *   nella stessa <draw:page> finiscono mischiate al testo della slide
 *   (limite accettato, come per il paracadute DOCX).
 */

function decodeXmlEntities(t: string): string {
  return t
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Testo di UNA slide PPTX, dato lo XML di ppt/slides/slideN.xml. */
export function pptxSlideXmlToText(xml: string): string {
  if (!xml) return "";
  const paragraphs: string[] = [];
  const pRe = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(xml)) !== null) {
    const runs: string[] = [];
    const tRe = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(pm[1])) !== null) runs.push(tm[1]);
    const line = decodeXmlEntities(runs.join("")).trim();
    if (line) paragraphs.push(line);
  }
  return paragraphs.join("\n");
}

/** Testo di un documento ODT (o di un frammento ODF), da content.xml. */
export function odfContentXmlToText(xml: string): string {
  if (!xml) return "";
  let s = xml;
  s = s.replace(/<text:tab\b[^>]*\/>/g, "\t");
  s = s.replace(/<text:line-break\b[^>]*\/>/g, "\n");
  s = s.replace(/<\/text:h\b[^>]*>/g, "\n\n");
  s = s.replace(/<\/text:p>/g, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = decodeXmlEntities(s);
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Testo di un ODP, diviso per slide (<draw:page>), da content.xml. */
export function odpContentXmlToText(xml: string): string {
  if (!xml) return "";
  const slides: string[] = [];
  const pageRe = /<draw:page\b[^>]*>([\s\S]*?)<\/draw:page>/g;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = pageRe.exec(xml)) !== null) {
    i++;
    const text = odfContentXmlToText(m[1]);
    if (text) slides.push(`=== SLIDE ${i} ===\n${text}`);
  }
  return slides.join("\n\n").trim();
}
