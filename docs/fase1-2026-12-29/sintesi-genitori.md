# Erga — sintesi per i genitori

**Data della verifica:** 29 dicembre 2026<br>
**Stato:** audit di sola lettura; non è una consulenza legale e non sostituisce l’informativa privacy o i termini di servizio.

## Che cos’è Erga

Erga è un’app in beta per studenti delle scuole superiori. Aiuta a trasformare materiali di studio in lezioni, esercizi e proposte di piano. Il prodotto prevede l’uso di PDF, documenti, foto e ricerche su Wikipedia, più un profilo di studio e un calendario.

I contenuti generati dall’intelligenza artificiale possono contenere errori. Uno studente deve sempre confrontarli con il libro, con i materiali di classe e con l’insegnante.

## Quali dati può usare l’app

A seconda delle funzioni, l’app può trattare:

- email, nome e, se vengono aggiunti, foto del profilo e scuola;
- materiali caricati, contenuti generati, chat, esercizi e risultati;
- profilo di studio, risposte al questionario e punteggi cognitivi;
- verifiche, compiti, eventi e sessioni di concentrazione;
- informazioni tecniche necessarie per sicurezza, errori e stima dei costi.

La presenza di queste possibilità nel codice non dimostra quali dati siano effettivamente salvati o inviati nella versione online.

## Intelligenza artificiale e fornitori

Il codice prevede diversi fornitori di intelligenza artificiale. Le pagine privacy attuali dichiarano Mistral come fornitore principale, elaborazione su server nell’Unione europea, addestramento disattivato e presenza di un accordo di trattamento dei dati.

Questo audit **non ha verificato** il contratto, la configurazione online, le regioni effettivamente utilizzate, i subfornitori o le condizioni di trasferimento dei dati. Prima della beta pubblica i responsabili devono confermare per iscritto questi punti e allineare le pagine privacy al servizio reale.

Il codice può inoltre inserire nel contesto per il modello nome, scuola, livelli e punteggi cognitivi. La frase pubblica secondo cui non vengono inviati il nome o altri dati identificativi è quindi troppo assoluta e va rivistata dopo la verifica dei flussi.

## Minori e consenso dei genitori

I termini attuali dicono che, se necessario, per un minorenne serve il consenso di un genitore o di chi ne fa le veci. Nel codice non è stata trovata una raccolta completa di questo consenso durante la registrazione o l’inserimento iniziale. La tabella `user_age_checks`, da sola, non dimostra che un consenso sia stato raccolto.

Prima della beta devono essere definite l’età ammessa, il flusso di consenso e la base giuridica, con una revisione da parte di un professionista qualificato. Non si deve presumere che il consenso esista.

## Pagamenti

I termini attuali descrivono un piano Pro a 4,99 € al mese tramite Paddle. Nel codice i pagamenti sono però disattivati (`PAYMENTS_ENABLED=false`) e l’acquisto Pro è nascosto.

Finché termini, pagina iniziale e funzionamento non sono allineati, non si devono chiedere pagamenti ai genitori.

## Cancellazione dei dati

Le impostazioni attuali invitano a scrivere a `privacy@erga-learning.app` per cancellare l’account. La promessa di cancellazione di account, chat, profilo e file entro 30 giorni non è stata verificata come flusso completo.

In particolare, l’azione di eliminazione del contesto nel codice rimuove righe del database ma non i file dello storage. Prima di usare dati reali serve una procedura documentata e una prova che non restino file o dati non desiderati.

## Stato della beta

L’audit non autorizza una beta pubblica con dati reali. Restano da chiudere, tra gli altri:

- identificazione del progetto Supabase online e verifica delle regole di accesso (RLS), dei permessi e dell’archiviazione dei file;
- controlli automatici (CI) e suite di test riusciti;
- privacy, fornitori AI, regioni e consenso per i minori;
- cancellazione completa, backup e ripristino;
- qualità delle lezioni, costi AI e interruzione di emergenza;
- prove di funzionamento con account di prova e procedura di supporto.

## Cosa si può chiedere ai responsabili

Prima di iscrivere un figlio, è opportuno chiedere:

1. chi è il titolare del trattamento e quale società gestisce Erga;
2. quali fornitori AI, modelli e regioni sono usati e quali accordi di trattamento dei dati (DPA) e trasferimenti esistono;
3. come funziona il consenso parentale e quale età è richiesta;
4. come vengono cancellati account, chat, profilo e file e come vengono verificati i backup;
5. quale procedura di supporto e di comunicazione degli incidenti è attiva.

Il contatto privacy indicato nell’app è `privacy@erga-learning.app`. Durante questo audit non è stato contattato alcun recapito.
