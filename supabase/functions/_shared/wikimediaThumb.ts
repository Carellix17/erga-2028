/**
 * 🧭 THUMB WIKIMEDIA → ORIGINALE — pacco P19 (seconda rotaia della "scala").
 *
 * Le miniature Wikimedia hanno una forma fissa:
 *   https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Nome.jpg/1280px-Nome.jpg?…
 * e l'originale si ricava regolarmente: via "/thumb", via il segmento
 * finale "<larghezza>px-Nome". Serve quando la miniatura fallisce e vogliamo
 * provare l'originale (dopo sonda HEAD di taglia). Puro, senza dipendenze:
 * lo importa la edge web-search e lo collaudano i test Node.
 */

/** Dall'URL di una miniatura ricava l'URL dell'originale; null se non è una thumb. */
export function originalUrlFromThumb(url: string): string | null {
  if (!url || !url.includes("/thumb/")) return null;
  const clean = url.split("?")[0];
  const idx = clean.indexOf("/thumb/");
  const head = clean.slice(0, idx);
  const rest = clean.slice(idx + "/thumb/".length); // "4/4e/Nome.jpg/1280px-Nome.jpg"
  const slash = rest.lastIndexOf("/");
  if (slash <= 0) return null;
  const orig = `${head}/${rest.slice(0, slash)}`;
  return /^https:\/\//i.test(orig) ? orig : null;
}

/** Etichetta corta di un URL per i resoconti (ultima parte, senza query, ≤48). */
export function shortImageLabel(url: string): string {
  const clean = (url || "").split("?")[0];
  const tail = clean.split("/").pop() || clean;
  try {
    return decodeURIComponent(tail).slice(-48);
  } catch {
    return tail.slice(-48);
  }
}

/**
 * Difesa in profondità contro SSRF: la funzione scarica lato server gli URL
 * delle immagini che le API di Wikipedia indicano. Quegli URL non vengono mai
 * dall'utente, ma un fetch lato server verso un host qualunque (rete interna,
 * metadata cloud) non deve dipendere dalla fiducia in una risposta esterna.
 * Si scarica SOLO da https://upload.wikimedia.org, senza credenziali né porta.
 */
export function isWikimediaImageUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.hostname === "upload.wikimedia.org" &&
      u.port === "" &&
      u.username === "" &&
      u.password === ""
    );
  } catch {
    return false;
  }
}

/**
 * Filtro anti-logo/icona della galleria di una voce: guarda SOLO il nome del
 * file (ultimo segmento del percorso, decodificato), non l'URL intero.
 * Prima la regex girava sull'URL completo, che contiene sempre "wikimedia" e
 * "wikipedia": ogni immagine della galleria veniva scartata. Il vecchio
 * " stub" con lo spazio davanti non poteva mai combaciare in un URL.
 */
const DECORATIVE_FILE_RE = /(logo|icon|commons-logo|wiki|edit|(^|[^a-z])stub([^a-z]|$)|ambox)/i;

export function isDecorativeImageFile(url: string): boolean {
  const clean = (url || "").split("?")[0].split("#")[0];
  const tail = clean.split("/").pop() || "";
  let name = tail;
  try {
    name = decodeURIComponent(tail);
  } catch { /* nome non decodificabile: si usa com'è */ }
  return DECORATIVE_FILE_RE.test(name);
}
