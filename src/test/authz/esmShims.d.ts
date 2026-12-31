// Le Edge Function importano jose da esm.sh (Deno). Nei test e nel typecheck dell'app
// il modulo è risolto dall'alias di vitest; qui gli si danno solo i tipi della libreria vera.
declare module "https://esm.sh/jose@5.9.6" {
  export * from "jose";
}
