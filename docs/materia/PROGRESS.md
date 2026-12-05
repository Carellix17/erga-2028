# Avanzamento MATERIA

## A — Fondamenta e pilota

- Riferimento iniziale `a7e4a4c9e173ab59086f5c19e1ef36c18e81a35a` (`origin/main`). Verificato con Git. Il ramo di lavoro è `design/materia`.
- Verificati React, TypeScript, Vite, Tailwind, shadcn/Radix, Framer Motion, Geist, Geist Mono, KaTeX, Vitest e Puppeteer. I principali meccanismi esistenti sono `RoomClarify`, `useDockIndicator`, `MotionPreferences`, `InteractionFeedback`, `AccessibilityContext`, `FocusContext` e `focusClock`.
- Catturata in Chromium la V6 a 390 px e 1440 px, comprese Home, Piano, Sessione e Materiali. Provato il controllo durata con freccia da tastiera. La baseline Erga usa i componenti reali disponibili nella fixture locale.
- Implementati materiali, tema scuro nel guscio, dock condiviso con fisica originale, Home, skeleton, pulsante Focus collegato alla configurazione effettiva, galleria interna. Il piano e il percorso riprendono dati e azioni esistenti. Il feedback delle nuove azioni passa dal listener condiviso.
- File chiave: `src/styles/materia.css`, `src/assets/fonts/`, `src/components/layout/`, `src/components/home/`, `src/visual-preview/MateriaGallery.tsx` e aspettative visive in `src/test/` e `scripts/visual-check.mjs`.
- L'audit ha rilevato una regressione nella suite di baseline: il test richiedeva una classe outline mentre Studio applicava già lo sfondo avorio via CSS. La verifica aggiornata misura lo sfondo risolto e conserva i controlli funzionali.
- Prossimo compito: integrare una manopola accessibile nel flusso Focus, mantenendo la selezione di durata personalizzata nel perimetro Pro. Seguono lettore, Piano, aree secondarie e validazione.

## B — Focus

- Ghiera a 270° con 61 tacche, indicatore rotante, trascinamento con pointer capture, valore accessibile e passi di un minuto. Pro usa il controllo già presente `hasFeature("custom_pomodoro", isPro)`. Lo start usa l'argomento opzionale già disponibile in FocusContext.
- Display e trasporto aggiornati in fullscreen, nel pannello, nel chip e nella pagina statistiche. Il tempo e la persistenza restano in `FocusContext` e `focusClock`. Aggiunte verifiche della disponibilità e dei limiti del selettore.
- File chiave: `src/components/focus/`, `src/styles/materia-focus.css`, `src/pages/FocusStats.tsx`, `src/i18n/locales/` e `src/test/materiaFocus.test.tsx`.

## B — Studio e lettore

- Studio, generazione, test finale e modali ereditano il materiale viola. Sostituiti i valori avorio precedenti nello scope Studio.
- Lettore con chassis a contrasto, area piana di lettura, progressi annunciabili e azioni nel footer. Le fasi cambiano senza attendere la transizione. Rimangono attivi formule, figure, esercizi, modalità di lettura, ripresa, assistente e gestione dei limiti.
- File chiave: `src/components/studio/`, `src/styles/materia-study.css`, `src/index.css`, `scripts/visual-check.mjs`.

## B — Piano

- Calendario indaco, celle con cifre Doto, separazione visiva fra data selezionata e oggi, colori materia conservati. Elenco mensile con righe incassate e riposizionamento animato. Aggiornati i fogli del giorno e di aggiunta/modifica. Rotte, tastiera, modifiche, ripianificazione, cronologia e motore restano quelli esistenti.
- File chiave: `src/components/piano/{AppointmentsCalendar,AddEventSheet,PianoView}.tsx`, `src/styles/materia-plan.css`, `src/test/appointmentsCalendar.test.tsx`.

## B — Superfici autenticate secondarie

- I token shadcn/Radix si riassociano al tema solo con `data-materia-root` nel DOM, incluse le superfici nei portal. Il marker arriva dopo la verifica di autenticazione. Galleria e mock restano nell'entry separata.
- Aggiornati Core, profilo, rituali di onboarding, impostazioni, abbonamenti, notifiche, materiali, upload, chat, pratica e palestra. Gli strumenti Studio restano montati durante il passaggio da selezione a sessione. I fogli usano trappola focus e restituzione tramite Radix.
- Le formule lunghe espongono uno scorrimento orizzontale da tastiera. Il passaggio di stanza usa la stessa struttura e lo stesso ripristino dello scroll, con dissolvenza su opacità. I colori semantici e quelli delle materie restano distinti.
- Prossimo compito: completare verifica browser, confronto dei bundle e delle superfici pubbliche, poi CI e PR unica.

## C — Verifica e revisione

- Alla base `main` non risultavano commit concorrenti al momento della verifica del 5 dicembre. Il ramo contiene checkpoint separati per pilota, Focus, Studio, Piano, componenti trasversali e QA.
- Localmente passano TypeScript, build, 141 file Vitest con 1.104 test, Chromium da 320 a 1920 px, e le prove specifiche per ghiera, lettore e dock. È attivo un controllo CI sul ramo.
- Corrette due barriere rilevate da axe-core: la riga dei nomi dei giorni appartiene alla griglia del calendario e lo skeleton della galleria ha il ruolo stato. Verificata anche la combinazione 320 px, contrasto elevato e testo al 200%.
- Ripristinato l'accesso al dialogo Cronologia modifiche dal calendario. Il callback e l'annullamento erano già implementati. La barra del mese ora rende raggiungibile il dialogo.
- La revisione della build autenticata ha individuato testo scuro ereditato nella scheda abbonamento e nelle impostazioni. Ora i componenti usano i token semantici del tema.
- Il confronto delle due build locali ha confermato landing, login e registrazione equivalenti nei due viewport acquisiti. Cifre e dettagli in [TEST_REPORT.md](TEST_REPORT.md).
- Modifiche trasversali in `src/styles/materia-app.css`, `src/components/auth/ProtectedRoute.tsx`, `src/components/ui/`, `src/components/{core,profile,settings,onboarding,upload,chat}/`, `src/components/studio/StudioPractice.tsx`, `src/components/shared/RoomClarify.tsx` e `.github/workflows/frontend.yml`. I test e fixture sono in `src/test/`, `scripts/visual-check.mjs`, `scripts/interface-checks.mjs` e `src/visual-preview/`.
- Prossimo compito umano: rivedere il confronto Home/dock/materiali e svolgere le prove fisiche del report. Merge e pubblicazione richiedono approvazione esplicita.

## Inventario operativo

| Entrata | Aree e stati da coprire |
| --- | --- |
| `/app?tab=home` | Ripresa corso, stato vuoto, generazione, piano del giorno, dati in attesa o in errore, scorciatoia Focus |
| `/app?tab=piano` | Giorno, mese, scadenze, aggiunta/modifica, spostamento, conflitti, ripianificazione, cronologia, annulla e routine |
| `/app?tab=studio` | Riepilogo, selezione percorso, moduli, generazione, caricamento, ritaglio PDF, materiali, lettore, figure, esercizi, test, AI, chat, interrogazione, palestra |
| `/app?tab=core` | Profilo cognitivo, esagono, radar, routine, progressi, avvio onboarding |
| `/app/ritmo` | Serie, oggi, grafico, cronologia, stati vuoti/errore, accesso Focus |
| `/app/profilo` e `/app/impostazioni/*` | Profilo, account, privacy, accessibilità, aspetto, lingua, abbonamento, notifiche |
| Trasversali | Onboarding, disconnessione, overlay portalled, toast, skeleton, errori, Free/Pro |
| Superfici pubbliche | Landing, login, registrazione, pagine legali e callback da preservare |
