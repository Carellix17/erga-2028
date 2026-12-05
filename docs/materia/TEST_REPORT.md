# Verifica MATERIA

Baseline `a7e4a4c9e173ab59086f5c19e1ef36c18e81a35a` con Bun 1.3.14 e fixture Chromium isolata.

| Controllo | Baseline |
| --- | --- |
| TypeScript | Superato |
| Vitest | 140 file, 1.099 test superati |
| Build | Superata. Precache di 119 risorse, 4.911,40 KiB |
| Visuale | Home, Studio e foglio materiali catturati. Fallisce alla vecchia aspettativa outline della CTA Studio |

I PNG sono salvati in `/workspace/shared/downloads/materia`. Le immagini V6 mostrano contenuti dimostrativi del riferimento. Le catture Erga usano fixture locali deterministiche. La baseline e la verifica dispositivo vengono eseguite senza account o dati personali.

## Risultati MATERIA

| Controllo | Esito e perimetro |
| --- | --- |
| `bun run typecheck` | Superato localmente |
| `bun run test` | 141 file e 1.104 test superati. Inclusi storia e deep link, orologio Focus, pause, ripresa e limiti delle lezioni, pianificazione e feedback aptico |
| `bun run build` | Superata localmente con endpoint di test loopback |
| `bun run visual:check` | Superata localmente. Home tra 320 e 1920 px. Studio, pannelli materiali, lettore, calendario, ghiera e dock nella fixture isolata |
| Ghiera | Tastiera agli estremi 5 e 90 e passo 89. Trascinamento touch emulato a 33 minuti e durata consegnata all'avvio. Selettore personalizzato assente in Free |
| Lettore | Formula KaTeX con MathML, grafico da materiale di prova, apertura/chiusura dello zoom, esercizio interattivo e riepilogo. La suite Vitest copre anche ripresa, widget e limiti |
| Dock | Allungamento, interruzione e inversione. Movimento ridotto verificato. Il campione Chromium misura la cadenza durante la sequenza, distinta dalle prestazioni su un dispositivo fisico |
| Accessibilità | Nessuna violazione automatica WCAG A/AA nella fixture mobile per Home, Studio, Piano, Focus Free/Pro, lettore e galleria al nuovo controllo axe-core. I gradienti e alcuni controlli sovrapposti richiedono verifica manuale. Home senza overflow a 320 px con testo al 200% e contrasto elevato. Passaggio a 844×390 verificato |
| Superfici pubbliche | Landing, login e registrazione identici pixel per pixel nelle build confrontate a 390×844 e 1440×900. Stessi controlli e nessun errore JavaScript nei sei confronti |
| Dati e servizi | Le verifiche browser usano fixture. L’avvio della build autenticata è verificato con API simulate su loopback per Home, Studio, Piano, Core, profilo, ritmo, impostazioni e accessibilità. La suite Chromium non ha rilevato richieste esterne |

## Prestazioni

Gli asset sono misurati dalle due build create con gli stessi strumenti. I tempi sono mediane di cinque aperture Chromium alternate per build, con sessioni nuove e API locali simulate.

| Misura | Baseline | MATERIA |
| --- | ---: | ---: |
| JS iniziale, gzip (Vite) | 276,3 kB | 278,6 kB |
| CSS iniziale, gzip (Vite) | 58,9 kB | 62,0 kB |
| JS di Index, gzip (Vite) | 456,0 kB | 456,2 kB |
| CSS di Index, gzip (Vite) | 8,7 kB | 10,6 kB |
| Precache PWA | 4.911,40 KiB | 4.932,06 KiB |
| Prima visualizzazione della landing, FCP | 1,43 s | 1,43 s |
| Prima visualizzazione dell'app, FCP | 1,58 s | 1,62 s |
| App con contenuto Home pronto | 2,18 s | 2,19 s |

Un primo campione sotto carico concorrente ha avuto maggiore variabilità, con 3,19 s e 3,73 s al contenuto Home. Nella registrazione Chromium con inversioni rapide del dock, l'intervallo mediano fra frame è stato 16,7 ms. Undici intervalli su 47 hanno superato 25 ms. La misura attesta la cadenza osservata nella fixture, senza certificare 60 FPS costanti.

## Revisione umana

1. Aprire il confronto Home a 390 e 1440 px. Passare rapidamente tra le quattro sezioni e usare Indietro da Studio e Piano.
2. Su un account di test Pro, ruotare la ghiera e avviare un'attività. Passare a Studio e tornare al timer. Ripetere l'apertura con un account Free.
3. Riprendere la stessa lezione da Home e Studio. Aprire una formula lunga, ingrandire una figura, rispondere a un esercizio e verificare l'avanzamento.
4. Aprire il foglio giorno, spostare un'attività, verificare un conflitto e aprire Cronologia modifiche per controllare il ripristino.
5. Confrontare i flussi secondari su un account di test con materiali PDF e notifiche autorizzate. Verificare anche la tastiera fisica e virtuale.

## Dispositivi fisici

| Dispositivo | Prove |
| --- | --- |
| Samsung Galaxy A54 | Portrait/landscape, ingrandimento testo, dock e indietro, selezione touch della durata, tastiera nel foglio, timer in background, disattivazione vibrazione |
| Redmi Pad | Portrait/landscape, calendario e selezione mese/giorno, split-screen, lettura con figure, passaggio tra Studio e Focus |
| Lenovo IdeaPad | Dock e reader via Tab, scorciatoie browser, annullamento delle modifiche al Piano, contrasto elevato, riduzione movimento, zoom al 200% |

Le prove su questi tre dispositivi richiedono hardware reale. Le catture Chromium costituiscono emulazione.
