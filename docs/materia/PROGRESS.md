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
