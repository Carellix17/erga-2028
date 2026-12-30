# Checklist beta Erga

**Data di riferimento:** 29 dicembre 2026<br>
**Perimetro:** prove richieste prima di una beta pubblica con dati reali.<br>
**Regole:** non scrivere segreti, token, password o dati utente reali in questo file. Per ogni voce compilare data, responsabile ed evidenza verificabile.

## Come leggere gli stati

- **APERTO:** attività non completata.
- **DA VERIFICARE:** manca una prova online o un documento del proprietario.
- **BLOCCO:** impedisce la beta pubblica.
- **PARZIALE:** esiste una parte di prova, ma non è completa.
- **FATTA:** solo quando esiste un’evidenza datata. In questa sessione non sono state chiuse nuove voci con questo stato.

> Questo documento riflette l’audit e integra le prove manuali di `AGENTS.md` §8; non modifica quella checklist e non sostituisce le decisioni del proprietario.

## Blocco 0 — Identità del backend e accesso

- [ ] **BLOCCO — Progetto online identificato.** Il proprietario indica il ref Supabase online e il responsabile della distribuzione.<br>
  Evidenza richiesta: mappatura approvata, senza segreti. I progetti `INACTIVE` non vengono interpretati come pausa o eliminazione.
- [ ] **DA VERIFICARE — Accesso in sola lettura.** Il connettore o la dashboard permette di leggere catalogo, migrazioni, RLS, permessi, RPC, storage e funzioni.<br>
  Evidenza richiesta: rapporto di sola lettura datato.
- [ ] **DA VERIFICARE — Mappatura dei metadati locali.** `supabase/.temp/linked-project.json` e `cli-latest` sono spiegati e non creano confusione tra progetti.<br>
  Azione: chiarire o ignorare i metadati dopo approvazione, senza cancellare dati online.

## Blocco 1 — CI, build e test

- [ ] **BLOCCO — Installazione con file di lock bloccati.** `bun install --frozen-lockfile` completa senza errori.<br>
  Prova attuale: l’esecuzione `52560612984` si ferma a `Install locked dependencies`; `motion` è presente in `package.json`/`package-lock.json` ma non nella radice di `bun.lock`.
- [ ] **BLOCCO — Test font allineati.** `src/test/appShellDesignSystem.test.ts` corrisponde agli import di `src/main.tsx`.<br>
  Prova attuale: la riga 135 attende `@fontsource/geist/400.css`, mentre il codice importa `@fontsource/geist/latin-400.css`.
- [ ] **APERTO — TypeScript.** Comando da autorizzare e poi eseguire: `bun run typecheck`.
- [ ] **APERTO — Suite completa.** Comando da autorizzare e poi eseguire: `bun run test`; registrare numero di test, fallimenti e durata.<br>
  In questa sessione: zero test eseguiti perché `bun` e `node_modules` sono assenti.
- [ ] **APERTO — Build di produzione.** Comando da autorizzare e poi eseguire: `bun run build`.
- [ ] **APERTO — Controllo del pacchetto.** Dopo la build: `node scripts/check-bundle-secrets.mjs dist`; il job `secret-scan` dell’esecuzione corrente è riuscito, ma il controllo locale del pacchetto non è stato eseguito.
- [ ] **APERTO — PR e ramo di rilascio.** PR #152 è `CONFLICTING`; fare una valutazione con il proprietario prima di una nuova fusione.

## Blocco 2 — Backend, RLS e storage

- [ ] **DA VERIFICARE — Catalogo online contro migrazioni.** Tabelle, colonne, regole, permessi, RPC e trigger corrispondono al repository o hanno differenze documentate.
- [ ] **DA VERIFICARE — Permessi privilegiati.** Campi Pro, `is_demo`, contatori e `user_age_checks` non sono scrivibili da un client non autorizzato.
- [ ] **DA VERIFICARE — Test tra due utenti.** Con account usa-e-getta, un utente non legge o modifica dati dell’altro tramite PostgREST, RPC o storage.
- [ ] **DA VERIFICARE — Percorso di storage.** Un contesto con `file_path` costruito non può far eliminare il file di un altro utente; verificare `removeFile` e `isOwnStoragePath` lato server.
- [ ] **DA VERIFICARE — Limitazione delle richieste.** Il comportamento quando il controllo fallisce è documentato: dove è accettabile procedere e dove serve bloccare.
- [ ] **APERTO — Controllo dei segreti e del pacchetto.** Nessun segreto privato in codice, cronologia o artefatti della build.

## Blocco 3 — Autenticazione, email e app pubblicata

- [ ] **BLOCCO — Funzione email di autenticazione.** Verificare nella dashboard se “Send Email” è attiva, se punta ad `auth-email-hook` e se `SEND_EMAIL_HOOK_SECRET` esiste. Non stampare il segreto.
- [ ] **APERTO — Registrazione e accesso.** Prova con account di prova sull’app pubblicata; verificare email di conferma e recupero password.
- [ ] **APERTO — Profilo e avatar.** Salvataggio del profilo, cambio avatar e assenza di `permission denied`.
- [ ] **APERTO — Lezioni e grafici.** Apertura di una lezione, lettura dei contenuti e statistiche.
- [ ] **APERTO — Chat AI.** Risposta del tutor, anche con un’immagine, senza errori di autorizzazione o CSP.
- [ ] **APERTO — Caricamento e ricerca.** Caricamento di un file, percorso creato da ricerca Wikipedia con miniature ed eliminazione del percorso.
- [ ] **APERTO — Demo.** Slide, grassetto, password debole rifiutata e password robusta accettata.
- [ ] **APERTO — Piano Free/Pro.** Campi Pro fermi per Free e salvati per Pro; utenti Pro esistenti conservano il piano.
- [ ] **APERTO — CSP da utente autenticato.** Console senza errori oltre al badge Lovable noto; verificare anche le intestazioni HTTP.
- [ ] **APERTO — Email di benvenuto con nome ostile.** Dopo la risoluzione della funzione email, verificare che il nome sia reso come testo letterale.

## Blocco 4 — Privacy, aspetti legali e minori

- [ ] **DA VERIFICARE — Titolare e società.** Titolare, partita IVA, accordi scolastici e ruoli del trattamento documentati.
- [ ] **DA VERIFICARE — Fornitori AI.** Matrice funzione/fornitore/modello/regione e configurazione online senza valori dei segreti.
- [ ] **DA VERIFICARE — DPA e trasferimenti.** Contratto, subfornitori, regioni e trasferimenti fuori UE verificati.
- [ ] **DA VERIFICARE — Addestramento e ZDR.** Esclusione dall’addestramento e, se richiesta, ZDR documentati separatamente.
- [ ] **BLOCCO — Contatori anonimi.** `generate-lessons` → OpenRouter → `ai_usage.user_id` non deve contraddire la privacy; righe generate testate senza UUID.
- [ ] **BLOCCO — Consenso parentale.** Definire età ammessa, flusso di consenso e base giuridica, oppure limitare l’accesso.
- [ ] **DA VERIFICARE — Cookie e analisi.** Richieste di rete, memoria locale e cookie della versione pubblicata.
- [ ] **DA VERIFICARE — Dichiarazioni pubbliche.** Privacy, termini, pagina iniziale e interfaccia coincidono con fornitori, pagamenti e hosting reali.

## Blocco 5 — Qualità didattica e costi AI

- [ ] **APERTO — Griglia didattica.** Criteri per accuratezza, completezza, linguaggio, fonti, errori e contenuti adatti ai minori.
- [ ] **APERTO — Campione di valutazione.** Lezioni, esercizi, tutor e interrogazioni revisionati da una persona qualificata.
- [ ] **APERTO — Funzioni mancanti.** `text-to-speech`, `customer-portal` e `get-paddle-price` sono ripristinati, rimossi o disattivati; nessuna chiamata a una funzione inesistente.
- [ ] **APERTO — Piano e profilo.** Alessandro decide se il piano usa `buildPlan` locale o `generate-plan` e come entra il profilo cognitivo.
- [ ] **APERTO — Costi reali.** Report mensile per fornitore/funzione, token, tentativi ripetuti e fornitori alternativi.
- [ ] **APERTO — Budget e interruzione.** Budget mensile AI, limite per utente, avvisi e interruttore di emergenza testati.
- [ ] **DA VERIFICARE — Conservazione dei contatori.** Pulizia, conservazione di 90 giorni e aggregati settimanali verificati online.

## Blocco 6 — Cancellazione, backup e ripristino

- [ ] **BLOCCO — Cancellazione completa.** Procedura per account, righe, chat, profilo, storage, nuovi tentativi e audit; prova con account di prova.
- [ ] **BLOCCO — File storage.** La cancellazione del contesto o dell’account non lascia file orfani.
- [ ] **DA VERIFICARE — Backup.** Configurazione, frequenza e conservazione documentate.
- [ ] **DA VERIFICARE — Ripristino.** Ripristino di prova con RTO/RPO e procedura di annullamento della distribuzione.
- [ ] **DA VERIFICARE — Attività pianificate.** Attività di pulizia e aggregazione attive, con soluzione alternativa manuale documentata.

## Blocco 7 — Accessibilità e uso su dispositivi mobili

- [ ] **APERTO — Larghezze.** Prove a 375, 768, 1024 e 1440 px senza scorrimento laterale involontario.
- [ ] **APERTO — Tastiera e focus.** Ordine logico, focus visibile e nomi accessibili per i pulsanti con sola icona.
- [ ] **APERTO — Touch.** Aree di almeno 44 × 44 px dove previsto e testo principale almeno 16 px.
- [ ] **APERTO — Movimento.** Rispetto di `prefers-reduced-motion` e assenza di rimbalzi molesti.
- [ ] **APERTO — Zoom e dispositivo.** Prova su telefono/tablet o emulazione documentata, in tema scuro e modalità di movimento ridotto.

## Blocco 8 — Supporto, distribuzione e decisione finale

- [ ] **APERTO — Procedura di supporto.** Canali, tempi di risposta, gestione dei casi urgenti e comunicazione degli incidenti.
- [ ] **APERTO — Annullamento della distribuzione.** Procedura per annullare una distribuzione difettosa e comunicare lo stato agli utenti.
- [ ] **APERTO — Gruppo pilota.** Numero, età, consenso e criteri di inclusione approvati.
- [ ] **APERTO — Indicatori.** Attivazione, completamento, accuratezza, errori, supporto, costo e conservazione con soglia e revisione settimanale.
- [ ] **APERTO — Decisione finale.** Alessandro e Valerio firmano la decisione di avvio dopo la verifica di tutti i controlli critici.

## Prove manuali ereditate da `AGENTS.md` §8

Le voci seguenti sono trasferite dalla documentazione del repository. Non sono state rieseguite in questa sessione; gli stati sono quelli documentati in `AGENTS.md`, non nuove verifiche.

| Voce | Stato documentato | Prova richiesta o nota |
|---|---|---|
| 1 | APERTO | Funzione email “Send Email” e segreto associato. |
| 2 e 10 | APERTO, priorità bassa | Anteprima email solo se `EMAIL_PREVIEW_KEY` è impostata. |
| 3a–3e e 3g | APERTO | Registrazione, profilo, piano Free/Pro, demo, caricamento/ricerca ed eliminazione. |
| 3f | FATTA il 27/12/2026 | Creazione e rinomina di un percorso, secondo `AGENTS.md`. |
| 4 | APERTO | Tentativo di scalata a Pro con un utente di prova: tutti i tentativi devono fallire. |
| 5 | APERTO | Ramo 503 della demo, solo se autorizzato perché consuma crediti AI. |
| 6 | APERTO | Utenti Pro esistenti conservano il piano. |
| 7 | APERTO | Workflow del frontend verde dopo la correzione dei file di lock. |
| 8 | APERTO | Confronto sistematico tra catalogo online e migrazioni in sola lettura. |
| 9 | APERTO | Email di benvenuto con nome ostile. |
| 11 | APERTO | Prove di funzionamento dopo la distribuzione `nosniff`. |
| 12 | PARZIALE | CSP: pagine pubbliche verificate secondo la documentazione; schermate con accesso ancora da provare. |
| 13 | FATTA il 29/12/2026 | Token CLI revocato dal proprietario, secondo `AGENTS.md`; non riattivarlo. |

## Registrazione dell’evidenza

Per ogni voce usare questa riga, senza dati sensibili:

```text
ID: ____________________  Stato: ____________________
Responsabile: ____________________  Data: ____________________
Evidenza/verifica: __________________________________________
Note e limiti: _______________________________________________
```

**Decisione di avvio:** non firmare finché un blocco `BLOCCO` è ancora aperto.
