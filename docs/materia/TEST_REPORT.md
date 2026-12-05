# Verifica MATERIA

Baseline `a7e4a4c9e173ab59086f5c19e1ef36c18e81a35a` con Bun 1.3.14 e fixture Chromium isolata.

| Controllo | Baseline |
| --- | --- |
| TypeScript | Superato |
| Vitest | 140 file, 1.099 test superati |
| Build | Superata. Precache di 119 risorse, 4.911,40 KiB |
| Visuale | Home, Studio e foglio materiali catturati. Fallisce alla vecchia aspettativa outline della CTA Studio |

I PNG sono salvati in `/workspace/shared/downloads/materia`. Le immagini V6 mostrano contenuti dimostrativi del riferimento. Le catture Erga usano fixture locali deterministiche. La baseline e la verifica dispositivo vengono eseguite senza account o dati personali.

## Dispositivi fisici

| Dispositivo | Prove |
| --- | --- |
| Samsung Galaxy A54 | Portrait/landscape, ingrandimento testo, dock e indietro, selezione touch della durata, tastiera nel foglio, timer in background, disattivazione vibrazione |
| Redmi Pad | Portrait/landscape, calendario e selezione mese/giorno, split-screen, lettura con figure, passaggio tra Studio e Focus |
| Lenovo IdeaPad | Dock e reader via Tab, scorciatoie browser, annullamento delle modifiche al Piano, contrasto elevato, riduzione movimento, zoom al 200% |

Le prove su questi tre dispositivi richiedono hardware reale. Le catture Chromium costituiscono emulazione.
