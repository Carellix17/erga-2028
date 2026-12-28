/**
 * Pattern LIKE letterale per confrontare una email senza che i caratteri
 * speciali di LIKE (`%`, `_`) diventino jolly: un confronto ambiguo
 * potrebbe associare i dati alle righe sbagliate. Usare SEMPRE con
 * il risultato di normalizeEmail e con l'operatore PostgREST `ilike`.
 */
export function emailLikePattern(email: string): string {
  return email.replace(/[\\%_]/g, (m) => "\\" + m);
}
