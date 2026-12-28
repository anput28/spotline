# ADR 0017 — Vendita del gioco, pubblico e personaggi inventati

- **Stato:** Accettato (2026-12-28)
- **Data:** 2026-12-28
- **Decisore:** Angelo (Project Manager / Design Architect)
- **Vale per:** il branch `alternative-dev`, la versione del gioco che si vende.
- **Sostituisce, su questo branch:**
  - dell'[ADR 0002](0002-repository-e-pubblicazione.md) i punti 1 (repository pubblico), 3 (GitHub Pages), 4 e 5 (personaggi ispirati a persone reali);
  - dell'[ADR 0003](0003-licenze.md) la licenza MIT del codice;
  - dell'[ADR 0015](0015-stile-e-personaggi-stilizzati.md) la conseguenza sui "nuovi compagni" e, dal passaggio a itch.io, quella sul sito con le due versioni.

## Contesto

Il gioco era nato per i compagni di academy di Angelo. Ora si vuole vendere, quindi deve parlare a **qualsiasi pattinatore**.

- **La domanda esiste, in una nicchia.** [Rollout Inline](https://store.steampowered.com/app/4464990/Rollout_Inline/), di un solo sviluppatore, è in accesso anticipato su Steam dal 15 settembre 2026 a 18,99 €: 523 recensioni, 96% positive (dato del 2026-12-28). Prevede la versione completa tra il terzo e il quarto trimestre 2027. Ha già molti trick, replay e sfide.
- **Oggi il gioco è tutto pubblico:** chiunque lo gioca gratis e può riusarne il codice.

## Decisione

### Prodotto e pubblico

- **A chi si rivolge:** a chi pratica o segue il pattinaggio aggressive, ovunque. L'academy resta il primo gruppo di prova.
- **Che cosa lo distingue:** "gli spot veri, i grind veri", cioè luoghi reali e trick fedeli a Book of Grinds, da provare subito nel browser. Non si insegue Rollout Inline sul numero di trick.
- **Come si vende:** gioco completo a pagamento **su Steam, per Windows**; **demo gratuita nel browser**, su itch.io.
- **Prezzo indicativo:** circa 10 €, da confermare con i tester prima del lancio.
- **Lingue:** inglese e italiano.
- **Gioco completo, non accesso anticipato.** Si rivede solo se i contenuti tardano, dopo il secondo luogo.

### Personaggi inventati

- I personaggi sono **inventati**: non rappresentano i compagni né altre persone reali. Non servono quindi consensi.
- Un personaggio nuovo non si modella dalle foto di una persona. Se un giorno si vuole inserire una persona reale, per esempio un pattinatore sponsorizzato, serve prima il suo permesso scritto.
- **Angelo resta** il primo personaggio: è ispirato al decisore stesso.

### Luoghi

- I luoghi restano **reali**, a partire dalla Puglia. Per parlare anche all'estero, **almeno uno è famoso tra i pattinatori fuori dalla Puglia**.
- Nessun marchio e nessuna copia di graffiti esistenti, come già deciso. L'uso commerciale dei nomi dei luoghi va verificato con un professionista prima dell'annuncio.

### Contenuti

| Versione | Contenuto |
|---|---|
| **Demo** | Un luogo, un personaggio, una parte dei trick |
| **Gioco completo, minimo** | 4-5 luoghi, 4 personaggi, punteggio, livelli e sblocchi, suoni e menu |

I blocchi di lavoro sono in [modo-di-lavorare.md](../modo-di-lavorare.md).

### Codice e pubblicazione

- **Repository privato.** Le nuove versioni, codice compreso, sono "tutti i diritti riservati". Le versioni già pubblicate con licenza MIT restano tali.
- **Dal sito GitHub Pages a itch.io:** prima una pagina ad accesso limitato, con password, per i tester; più avanti la demo pubblica. Con un account GitHub gratuito, rendere privato il repository spegne il sito attuale.
- **Ordine:** il repository diventa privato solo quando la pagina itch.io funziona. I passi sono in [pubblicazione-itch.md](../pubblicazione-itch.md).
- Su itch.io va solo questa versione. Quella di `main` non ha più un sito.

### Promozione

| Quando | Cosa | Per passare oltre |
|---|---|---|
| Da gennaio 2027 | Profilo Instagram/TikTok, 1-2 clip a settimana (spot reale e spot nel gioco), prove con l'academy | 10-20 pattinatori provano il gioco senza spiegazioni e molti tornano da soli |
| Fine del blocco 3 | Trailer, pagina Steam, Discord | Oltre 100 wishlist in 2 settimane |
| Primavera-estate 2027 | Demo pubblica, media e creator, eventi, primi sponsor | Almeno 2.000 wishlist |
| Ottobre 2027 | Steam Next Fest (date non ancora pubblicate) | Gioco quasi finito |
| 1-3 mesi dopo | Lancio, lontano dalla versione completa di Rollout Inline | |

- **Next Fest a ottobre e non a giugno:** ogni gioco partecipa una volta sola, e chi arriva con più wishlist ne raccoglie di più.
- **Sponsor**, solo con demo, trailer e numeri: prima negozi, skatepark e academy, poi i marchi di pattini.
- **Budget fino al lancio:** sotto i 300 €, compresi i 100 $ di Steam. Niente pubblicità a pagamento.

Le date sono obiettivi, non impegni: si passa alla fase dopo solo quando la condizione è raggiunta.

## Conseguenze

- **Il lavoro aumenta.** Il secondo luogo dirà quanto costa davvero ognuno, e se la fine del 2027 è realistica.
- **I ricavi attesi sono modesti.** A 9,99 € restano circa 5 € a copia prima delle tasse. Con 2.000 wishlist si stimano 200-300 copie nella prima settimana, con 8.000 circa 800-1.200.
- **Serve un programma Windows** che contenga il gioco web, da provare bene con il gamepad.
- **IA:** Steam chiede di dichiarare i contenuti per il giocatore creati con strumenti di IA, come grafica e audio. I modelli prodotti con Claude vanno dichiarati, apertamente.
- **Asset di terzi:** la licenza deve permettere l'uso commerciale, oltre a essere registrata in `CREDITS.md`.
- **Da verificare prima dell'annuncio:** marchi registrati sul nome "spotline", aspetti fiscali della vendita.

## Fonti

Consultate il 2026-12-28.

- [Next Fest di giugno 2027](https://partner.steamgames.com/doc/marketing/upcoming_events/nextfest/june_2027), [costo di Steam](https://partner.steamgames.com/doc/gettingstarted/appfee) e [dichiarazione dell'IA](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) (Steamworks)
- [Benchmark sulle wishlist](https://howtomarketagame.com/benchmarks/) e [sul Next Fest](https://howtomarketagame.com/2025/03/26/benchmarks-how-many-wishlists-can-i-get-from-steam-next-fest/) (How To Market A Game)
- [Conversione delle wishlist in vendite](https://manalens.dev/blog/how-many-steam-wishlists-before-launch) (dati GameDiscoverCo, di seconda mano)
- [Accesso alle pagine itch.io](https://itch.io/docs/creators/access-control) e [visibilità dei repository GitHub](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility)

Prezzo, budget, contenuti minimi e numero di tester sono valutazioni, non dati.
