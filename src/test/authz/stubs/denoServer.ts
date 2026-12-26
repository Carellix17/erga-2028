// Stub di https://deno.land/std/http/server.ts: cattura l'handler registrato
// da `serve(...)` così i test possono invocarlo come farebbe il runtime.
export function serve(handler: (req: Request) => Promise<Response> | Response): void {
  (globalThis as unknown as { __edgeHandler?: unknown }).__edgeHandler = handler;
}
