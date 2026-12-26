/**
 * Interruttore dei pagamenti nell'interfaccia.
 *
 * `false` finché le Edge Function dei pagamenti non esistono sul progetto
 * Supabase (`get-paddle-price`, `customer-portal`, `payments-webhook`: sono
 * state rimosse dal repo perché mai distribuite, vedi CLAUDE.md → "Payments
 * (Paddle)…"). Con `false` l'app non mostra i pulsanti per passare a Pro o per
 * gestire l'abbonamento, né l'avviso "pagamenti in modalità test": chi li
 * toccasse vedrebbe solo un errore.
 *
 * Rimetterlo a `true` solo dopo aver ripristinato e distribuito le funzioni.
 */
export const PAYMENTS_ENABLED = false;
