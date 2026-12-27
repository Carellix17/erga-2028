/**
 * Confronto di segreti a tempo costante (digest SHA-256 di entrambi i lati,
 * quindi indipendente anche dalla lunghezza). Usare per ogni segreto
 * condiviso (chiavi di anteprima, webhook interni) al posto di `===`.
 * Un segreto atteso vuoto non corrisponde MAI a nulla (default-deny).
 */
export async function timingSafeEqualStrings(expected: string | null | undefined, actual: string | null | undefined): Promise<boolean> {
  if (!expected || typeof actual !== "string") return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
    crypto.subtle.digest("SHA-256", enc.encode(actual)),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
