# [Audit Fase 1] Blocchi della beta e piano di 8 settimane

> Bozza per revisione. Non è stata creata o pubblicata una issue remota. Completare i campi `[da confermare]` prima della pubblicazione.

## Sintesi

L’audit statico del 29 dicembre 2026 non autorizza una beta pubblica con dati reali. Restano blocchi sull’identificazione del backend, sulla CI, su RLS e storage, sulla privacy e sui minori, sulla cancellazione, sui backup e sulla qualità dei contenuti AI. Il piano proposto prevede 16 attività in 8 settimane e 148 ore stimate; calendario e responsabili devono essere approvati.

**Perimetro:** repository `Carellix17/erga-2028`, commit di partenza `9a208585b3c7d03fa125a2c5e9fcaba0a4fed4e5`; audit statico, controlli GitHub/Supabase in sola lettura e pagine pubbliche. Zero test locali eseguiti: `bun` e `node_modules` assenti. Nessun test autenticato sulla produzione, nessun accesso a dati utente reali, nessun contatto con terzi.

## Evidenze principali

1. **CI:** l’esecuzione corrente `52560612984` del 29/12/2026 è fallita a `Install locked dependencies`; `secret-scan` è riuscito. Dettaglio dell’errore non disponibile. Ultima esecuzione di main verde nota `50776943277` del 21/12; il successivo esito negativo `51115734324` del 22/12 era dovuto ai font nei test Vitest.
2. **File di lock e font:** `motion ^15.0.3` è presente in `package.json` e `package-lock.json` ma non nella radice di `bun.lock`; gli import dei font in `src/main.tsx` non corrispondono alle attese di `src/test/appShellDesignSystem.test.ts:135-136`. Sono indizi, non una causa provata senza log o installazione autorizzata.
3. **Supabase:** organizzazione `Applicazioni Secondarie`; progetti `Erga` (`kbrujxiwgglihlwvpjdx`) e `Carellix17's Project` (`ygakeqiaufqgwpghrhwu`) entrambi `INACTIVE`; un terzo ref `hckdunneusrjrplkftsb` restituisce 403. Schema online, RLS, storage, funzioni, regioni operative e backup restano da verificare.
4. **SQL statico:** 68 migrazioni Supabase e 7 Drizzle; 31 tabelle con `CREATE TABLE`, 35 istruzioni `ENABLE ROW LEVEL SECURITY` e 143 istruzioni `CREATE POLICY` nel testo scansito. `rate_limits` e `demo_rate_limits` non hanno una regola individuata da questa scansione. Non è una prova online.
5. **AI e privacy:** il codice invia anche `userId`, nome, istituto, livelli e punteggi ai fornitori AI; `aiUsage.ts` registra `user_id` UUID. Questo contrasto con le dichiarazioni pubbliche su contatori anonimi e dati non identificanti va risolto prima della beta.
6. **Minori e storage:** la scansione non trova un flusso completo di consenso parentale in registrazione e inserimento iniziale; `user_age_checks` esiste ma non risulta usato nel codice applicativo. `delete-context` con `action=delete` non rimuove storage; `removeFile` controlla `file_path` del contesto ma non `isOwnStoragePath`, caso limite da verificare senza presumere una vulnerabilità online.
7. **Funzioni e costi:** `PAYMENTS_ENABLED=false` mentre i termini descrivono Pro 4,99 €/mese con Paddle; `text-to-speech`, `customer-portal` e `get-paddle-price` sono chiamati senza una cartella corrispondente nel repository.

## Blocchi richiesti

- **BLOCCO:** identificare il progetto Supabase online e fornire accesso autorizzato in sola lettura.
- **BLOCCO:** correggere file di lock e test font, quindi completare installazione, typecheck, Vitest, build e controllo dei segreti.
- **BLOCCO:** verificare RLS, permessi, RPC e storage online con account di prova autorizzati.
- **BLOCCO:** definire età ammessa e consenso parentale con revisione professionale, oppure limitare l’accesso.
- **BLOCCO:** implementare e testare cancellazione completa, backup e ripristino.
- **BLOCCO:** allineare privacy, fornitori AI, regioni, DPA/ZDR e contatori anonimi.
- **BLOCCO:** definire griglia didattica, budget AI, limiti e interruzione di emergenza.

## Piano di 8 settimane

Calendario ipotetico: S1 29 dic–4 gen; S2 5–11 gen; S3 12–18 gen; S4 19–25 gen; S5 26 gen–1 feb; S6 2–8 feb; S7 9–15 feb; S8 16–22 feb 2027.

| ID | Settimana | Responsabile | Ore | Dipendenze | Criterio di completamento |
|---|---|---|---:|---|---|
| F2-01 | S1 | Valerio + Assistente | 8 | — | File di lock e test font coerenti; CI completa verde. |
| F2-02 | S1 | Valerio | 4 | — | Progetto online e responsabile della distribuzione documentati. |
| F2-03 | S1 | Valerio + Assistente | 16 | F2-02 | Catalogo online/repository verificato. |
| F2-04 | S2 | Alessandro + Valerio | 8 | F2-02 | Matrice AI e registro delle dichiarazioni pubbliche. |
| F2-05 | S2 | Alessandro + Valerio + Assistente | 8 | F2-04 | Contatori anonimi e report dei costi. |
| F2-06 | S2 | Valerio + Assistente | 16 | F2-03, F2-04 | Cancellazione completa testata. |
| F2-07 | S2 | Valerio + Assistente | 4 | F2-03 | Storage protetto nei test tra utenti. |
| F2-08 | S2 | Alessandro (decide) + Valerio (supporta) | 12 | F2-04 | Regola età/consenso approvata o restrizione esplicita. |
| F2-09 | S3 | Alessandro (piano/profilo) + Valerio (funzioni) + Assistente | 12 | F2-04 | Funzioni mancanti risolte o disattivate; flusso del piano deciso. |
| F2-10 | S3 | Alessandro | 12 | F2-09 | Griglia didattica e campione di valutazione. |
| F2-11 | S3 | Valerio + Assistente | 8 | F2-02, F2-03 | Backup/ripristino documentato e testato. |
| F2-12 | S4 | Valerio + Assistente | 8 | F2-06, F2-09 | Prove authenticate sull’app pubblicata completate. |
| F2-13 | S5 | Alessandro + Valerio | 8 | F2-12 | Gruppo pilota chiuso e procedura di supporto approvata. |
| F2-14 | S6 | Valerio + Assistente | 8 | F2-03, F2-06, F2-07 | Test tra utenti negati con evidenza. |
| F2-15 | S7 | Alessandro + Valerio | 6 | F2-05, F2-10 | Indicatori, budget e interruzione testati. |
| F2-16 | S8 | Alessandro + Valerio | 10 | F2-08, F2-11, F2-13, F2-14, F2-15 | Decisione di avvio firmata dopo prova pilota limitata. |

## Allegati locali

Per la pubblicazione allegare questi file, dopo revisione:

- `docs/fase1-2026-12-29/audit-fase1.md`
- `docs/fase1-2026-12-29/audit-fase1.csv`
- `docs/fase1-2026-12-29/piano-fase2-8-settimane.csv`
- `docs/fase1-2026-12-29/sintesi-genitori.md`
- `docs/fase1-2026-12-29/checklist-beta.md`

## Campi da confermare prima della pubblicazione

- [ ] `[da confermare]` titolo definitivo, etichette e assegnatari.
- [ ] `[da confermare]` calendario, responsabili e stima delle 148 ore.
- [ ] `[da confermare]` allegati e eventuali dati sensibili da oscurare.
- [ ] `[da confermare]` decisione del proprietario sull’apertura della issue.

## Note

Questa segnalazione non sostituisce una consulenza legale, una certificazione di sicurezza o la verifica della versione online. Le fonti tecniche e legali consultate sono elencate in `audit-fase1.md`.
