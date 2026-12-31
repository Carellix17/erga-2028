// Stub di jose per i test degli handler: i token di test sono nel formato JWT
// (header.payload.firma, base64url, vedi tokenFor in fakeDb.ts) e la "verifica
// crittografica" è sostituita da un controllo sul terzo segmento: vale solo
// "valid". La politica vera (algoritmo, issuer, audience, scadenza, claims) è
// in _shared/jwtVerify.ts ed è provata con la libreria reale in
// src/test/jwtVerify.test.ts.
class StubJoseError extends Error {
  constructor(message: string, public code: string) {
    super(message);
  }
}

const decode = (segment: string) => JSON.parse(atob(segment.replace(/-/g, "+").replace(/_/g, "/")));

export function createRemoteJWKSet() {
  return () => undefined;
}
export function decodeProtectedHeader(token: string) {
  try {
    return decode(token.split(".")[0]);
  } catch {
    throw new StubJoseError("Invalid Token or Protected Header formatting", "ERR_JWT_INVALID");
  }
}
export async function jwtVerify(token: string, _keys: unknown, options?: { algorithms?: string[] }) {
  const [h, p, sig] = token.split(".");
  let header: { alg?: string };
  let payload: Record<string, unknown>;
  try {
    header = decode(h);
    payload = decode(p);
  } catch {
    throw new StubJoseError("JWT is malformed", "ERR_JWT_INVALID");
  }
  if (options?.algorithms && !options.algorithms.includes(String(header.alg))) {
    throw new StubJoseError("alg not allowed", "ERR_JOSE_ALG_NOT_ALLOWED");
  }
  if (sig !== "valid") throw new StubJoseError("signature verification failed", "ERR_JWS_SIGNATURE_VERIFICATION_FAILED");
  return { payload };
}
