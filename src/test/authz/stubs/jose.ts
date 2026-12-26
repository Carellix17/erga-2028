// Stub di jose: i token di test sono `base64(JSON{sub,email})`, la verifica
// "crittografica" è sostituita dalla decodifica. Un token non valido lancia,
// proprio come jwtVerify con una firma errata.
export function createRemoteJWKSet() {
  return () => undefined;
}
export function decodeProtectedHeader() {
  return { alg: "ES256" };
}
export async function jwtVerify(token: string) {
  try {
    const payload = JSON.parse(atob(token));
    if (!payload?.sub) throw new Error("no sub");
    return { payload };
  } catch {
    throw new Error("JWSSignatureVerificationFailed");
  }
}
