# MATERIA

MATERIA trasferisce la resa fisica di Studio Luminoso V6 alle superfici autenticate di Erga. Il prodotto mantiene le proprie sezioni, azioni, dati e contratti. Il riferimento locale è `Erga_Studio_Luminoso_V6.html`.

## Materiali e tipografia

| Funzione | Tinta | Uso |
| --- | --- | --- |
| Canvas | `#050505` | Sfondo scuro continuo |
| Azione | `#E32A96` | Percorso in evidenza e azioni principali |
| Focus | `#5EA99F` | Timer e ritmo |
| Piano | `#4A4FB4` | Calendario, attività e organizzazione |
| Studio | `#9C65DD` | Percorsi e controlli del lettore |
| Core | `#BC90B1` | Profilo e preferenze |
| Pratica | `#CC642F` | Esercizi e verifiche |

I gradienti della V6 combinano un centro scuro, riflessi laterali e una base satinata. I moduli operativi accolgono campi e liste su superfici incassate e uniformi. Il raggio è 34 px sui contenitori principali, 20 px sulle sedi incassate, 14 px per gli inserti piccoli. La pillola è riservata ai comandi e al dock. Riservare alle materie il loro colore identificativo. Geist guida testo e titoli. Geist Mono serve a etichette tecniche e misure. Doto Latin WOFF2 della V6, distribuito con SIL OFL 1.1, è destinato a numeri, timer e progressi.

`src/styles/materia.css` contiene token e materiali. Usare il confine `data-materia` anche per contenuti autenticati distaccati via portal quando manca un antenato con i token. La galleria di sviluppo è `/visual-preview.html?view=materia` con `vite.visual.config.ts`.

## Disposizione e movimento

Home impila il timer, il percorso e il piano del giorno a partire da 320 px. Da 760 px affianca percorso e piano. Il dock flottante è centrato e riserva spazio a fondo pagina e alla safe area. Su dispositivi touch si toglie quando la tastiera copre il fondo. L'indicatore Rubber Dock usa due molle distinte sui bordi, conserva la velocità quando si inverte il movimento e torna alla geometria finale sul ridimensionamento. Le durate MATERIA sono 105 ms per pressione, 170 ms per risposta, 240 ms per cambio vista, 310 ms per pannelli e 360 ms per progressi o trasformazioni condivise.

Rispettare la preferenza di sistema e l'impostazione Erga di movimento ridotto. Il listener aptico condiviso governa i normali controlli e applica l'impostazione Erga. Eventuali controlli a trascinamento emettono un impulso soltanto sui passaggi significativi. L'orologio permanente del Focus e l'avanzamento delle lezioni restano fonti di verità.

## Rilascio e ripristino

Integrare `design/materia` in `main` soltanto dopo esito positivo di CI, verifica della PR e approvazione umana. Attendere la sincronizzazione Lovable del commit approvato. L'azione **Update** di Lovable costituisce il passaggio di produzione e richiede approvazione. Dopo la pubblicazione, verificare landing, login, percorso, Piano e timer con un account di test autorizzato.

In caso di regressione, aprire una PR di revert del singolo merge o squash di MATERIA, verificare CI, quindi sincronizzare e pubblicare quella revisione tramite **Update** previa approvazione. Usare una nuova sessione o attendere l'aggiornamento della PWA per verifica. Il ripristino del frontend non richiede migrazioni.
