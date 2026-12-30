# ADR 0016 — Regole di grind, spin e grab

- **Stato:** Accettato (2026-12-26)
- **Data:** 2026-12-26
- **Decisore:** Angelo (Project Manager / Design Architect)
- **Vale per:** il branch `alternative-dev`, blocco 2.
- **Modifica, in questo branch:** l'ADR 0005 (l'aiuto all'atterraggio ora completa anche gli ultimi gradi dello spin), l'ADR 0007 (comandi, nomi, lato dell'ostacolo, equilibrio), l'ADR 0012 (carica dello spin, animazioni dei grab) e l'ADR 0015 (uscita dai groove).

## Contesto

Il gioco ha un solo grind, il Soul. Il blocco 2 aggiunge gli altri grind della demo, gli spin e i grab, e chiede regole che mancavano:
- come distinguere frontside e backside;
- come scegliere un trick mentre si ruota: in aria la stessa levetta faceva tutte e due le cose, e tenere ← per 0,2 s per un Acid girava lo skater di circa 108 gradi;
- come chiamare i grind preceduti da una rotazione: chi arrivava in avanti e faceva un 180 leggeva "Fakie Soul", che per Book of Grinds è sbagliato.

I termini sono nel [glossario](../../GLOSSARY.md#trick).

## Decisione

### Contenuto

- **Grind:** Soul, Makio, Mizou, Acid, Frontside/Backside, Royale, Unity, Torque.
- **Spin:** 180, 360 e 540. **Grab:** Mute, Japan, Safety, Method.
- **Fuori dal blocco:** punti, combo, topside, flip, cambio di grind, tasto stile e indicatore radiale dei comandi (questo si valuta nel blocco 3, con l'HUD).

### Comandi

Due direzioni separate: una muove lo skater, l'altra sceglie il trick.

| Azione | Tastiera | Gamepad |
|---|---|---|
| Movimento, spin, equilibrio | Frecce | Stick sinistro |
| Direzione del trick | WASD | Stick destro |
| Salto | Spazio | A / Croce oppure LT / L2 |
| Soul | Q | RB / R1 |
| Groove | E | RT / R2 |
| Grab | F | LB / L1 |

- Sul gamepad i trick stanno sui dorsali, perché il pollice destro è sullo stick.
- Il comando "Ricomincia" (R) si elimina.
- Pagina 2 e stile restano senza tasto finché non servono.
- **Il trick parte con il tasto della famiglia.** La direzione si può dare o correggere finché il tasto è premuto, fino all'aggancio; dopo il rilascio resta valida l'ultima. Se nello stesso volo si premono più tasti vale l'ultimo, e chiedere un grind lascia la presa del grab.
- **Lasciare la direzione non la cancella** (Angelo, 2026-12-27): se si tiene il tasto e si lascia W, resta valida W. Così il trick non si perde lasciando la direzione un attimo prima del tasto. Per tornare al neutro si preme di nuovo il tasto.

| Direzione | Soul | Groove | Grab |
|---|---|---|---|
| Neutro | Soul | Frontside / Backside | Mute |
| W | Makio | Royale | Japan |
| S | Mizou | Unity | Safety |
| A | Acid | Torque | Method |

Una direzione senza trick (D e diagonali) dà quello neutro.

### Spin

- La rotazione è **libera**. Vicino all'atterraggio il gioco completa gli ultimi gradi verso il mezzo giro più vicino, al massimo 20 (Angelo, 2026-12-27; prima erano circa 30): chi arriva a 160 gradi viene portato a 180, chi arriva a 340 a 360.
- **Carica:** sinistra o destra, tenute mentre si carica il salto, torcono il busto e curvano molto meno del solito; allo stacco la rotazione parte più veloce. La velocità in più cresce con il quadrato della carica, così il 540 chiede una carica quasi piena; lasciando la direzione si spegne in un attimo.
- **Obiettivo in piano:** 360 comodo, 540 possibile solo con carica piena e buon tempismo. Prima era impossibile: il salto più alto dura circa 0,86 s, cioè circa 460 gradi. Con la carica piena sono circa 540, solo ruotando dallo stacco fino a terra.
- **Conteggio** (Angelo, 2026-12-27): uno spin vale l'ultimo mezzo giro completato. Una rotazione di 150 gradi non è un 180, anche se si atterra in fakie, e una di 330 è ancora un 180. Contano i gradi fatti in volo: il mezzo giro che la marcia fa da sola su un quarter non è uno spin.

### Lato dell'ostacolo

È il lato dove c'è il **piano dell'ostacolo**: il cemento del ledge o il deck dietro il coping. Vale sia per i nomi sia per le pose. Prima i nomi lo deducevano da dove si arrivava, e agganciando lo spigolo lontano di un ledge contraddicevano l'animazione. Un rail isolato, che oggi c'è solo nel park di prova, usa il lato da cui si arriva: chi ci arriva da sinistra ha l'ostacolo a destra. Arrivandoci dritti sopra vale la destra del corpo.

La simulazione lo cerca una volta, all'aggancio (`src/sim/grind/obstacle.ts`), e la vista usa quel risultato.

### Verso e nome

Contano tre cose: il verso allo **stacco** (avanti o fakie), la **rotazione** in aria, contata in mezzi giri, e il verso dei pattini al **contatto**.

**Famiglia soul**, con il Soul come esempio:

| Stacco | Rotazione | Si grinda | Nome |
|---|---|---|---|
| Avanti | nessuna | in avanti | Soul |
| Avanti | 180 guardando l'ostacolo | all'indietro | Alley-oop Soul |
| Avanti | 180 alla cieca | all'indietro | Truespin Soul |
| Avanti | 360 | in avanti | 360 Soul |
| Fakie | nessuna | all'indietro | Zero Spin Soul |
| Fakie | 180 guardando l'ostacolo | in avanti | Half Cab Soul |
| Fakie | 180 alla cieca | in avanti | Fakie Soul |
| Fakie | 360 | all'indietro | Full Cab Soul |

- **Guardando o alla cieca** (precisazione di Angelo): conta se durante la rotazione lo skater vede l'ostacolo, non se gira a sinistra o a destra. Il gioco lo ricava dall'ultimo mezzo giro prima del contatto: se il petto passa davanti all'ostacolo lo vede. La testa segue la stessa regola.
- **Sguardo mentre ruota** (ticket #15): quando la traiettoria porta su una curva di grind, spalle e testa si girano verso l'ostacolo nel mezzo giro in cui il petto ci passa davanti; alla cieca resta lo sguardo dello spin. I mezzi giri si contano come nel nome, quindi sguardo e nome non si contraddicono. Non serve aver già chiesto il grind.
- **Rotazione non finita** (ticket #15): agganciando una curva i pattini si raddrizzano nel verso più vicino, e il nome segue quel verso. A 150 gradi si grinda all'indietro, quindi è un Alley-oop o un Truespin, anche se atterrando non sarebbe un 180.
- Con il 540 i gradi vanno davanti: "540 Alley-oop Soul", "540 Half Cab Soul".
- "Fakie Soul" per il 180 alla cieca è una scelta nostra: Book of Grinds non gli dà un nome.

**Famiglia groove:** decide il verso dei pattini al contatto. In avanti è frontside, all'indietro è backside.

| Stacco | Rotazione | Nome |
|---|---|---|
| Avanti | nessuna | Frontside |
| Avanti | 180 | Backside |
| Fakie | nessuna | Fakie Backside |
| Fakie | 180 | Fakie Frontside |

- Royale, Unity e Torque aggiungono "Backside" solo quando lo sono: "Royale", "Backside Royale".
- Da 360 in su i gradi vanno davanti a tutto, come nei soul: "360 Backside Royale", "360 Fakie Backside".
- Alley-oop e truespin nei groove non si nominano: un 180 produce già il backside.

### Uscita

- **Groove** (Angelo): chi è rivolto verso l'ostacolo esce in fakie, chi gli dà la schiena esce in avanti. Quindi dal **frontside** si esce **in fakie** e dal **backside** **in avanti**. Il corpo completa così il giro cominciato entrando. Vale per ogni uscita: salto, fine della curva, stop.
- **Verso del giro** (ticket #18): entrando il corpo gira di un quarto dai pattini al contatto alla posizione di traverso, uscendo ne fa un altro nello stesso verso, sempre verso il lato dell'ostacolo.
- È un'eccezione alla regola "chi arriva in fakie resta in fakie" dell'ADR 0015. Questo mezzo giro automatico non è uno spin e non ha nome.
- **Soul:** si esce nel verso in cui si grinda, come oggi.
- Dopo il salto d'uscita il giocatore può ruotare; quello spin prende il suo nome all'atterraggio.

### Difficoltà ed equilibrio

Ogni grind ha un **livello di difficoltà** diverso nel catalogo. Più è alto, più il grind è instabile. In futuro il livello deciderà quando si sblocca; nella demo sono tutti sbloccati.

1. Makio
2. Soul
3. Frontside / Backside
4. Mizou
5. Acid
6. Royale
7. Torque
8. Unity

L'ordine è confermato da Angelo giocando (2026-12-30): il Torque è passato prima dell'Unity.

- Il Soul mantiene l'equilibrio di oggi. Il Makio è un po' più stabile.
- **Formula** (ticket #16): l'instabilità del pannello è quella del Soul; ogni livello sopra ne aggiunge una quota e ogni livello sotto la toglie. La quota è 0,15, "Instabilità in più per livello" in F4. In una simulazione con un giocatore che reagisce in 0,15-0,22 s, il Makio si tiene circa il 5-7% in più del Soul e un grind di livello 8 circa il 25% in meno.
- Il backside è un po' più instabile del frontside dello stesso grind: aggiunge una quota di 0,08, "Instabilità in più in backside" in F4 (ticket #18).
- L'equilibrio si corregge con sinistra/destra in tutti i grind.
- **Difficoltà e punteggio** (Angelo, 2026-12-30; si realizza con il punteggio, nel blocco 4):
  - anche spin e grab hanno difficoltà diverse, e a difficoltà diverse corrispondono punteggi diversi;
  - per ogni grind e trick in aria, le versioni con spin o in fakie sono sempre più difficili di quella base.
  - Restano da decidere l'ordine dei grab e degli spin, e di quanto salgono le versioni con spin e in fakie. Oggi il livello c'è solo nei grind; spin e fakie non cambiano l'equilibrio.
- Cadendo da un groove si usano le cadute in avanti e all'indietro, perché il corpo è di traverso.

### Grab

- La presa dura finché si tiene il tasto. Chi non la lascia prima di toccare terra **cade**, con circa 0,1 s di tolleranza: chi lascia il tasto entro quel tempo dopo il contatto atterra.
- **La mano arriva in 0,2 s**, e parte almeno 0,08 s dopo lo stacco, quando le gambe hanno finito di spingere. Solo da lì il grab ha un nome e può far cadere: un tocco più breve non conta. Si può tenere il tasto già da terra: la presa parte allo stacco.
- La direzione si corregge finché la mano non è arrivata; dopo, per cambiare grab si lascia e si riprende il tasto.
- Se nello stesso volo se ne fanno più d'uno, il nome all'atterraggio è quello dell'ultimo arrivato.

### Nomi a schermo

- Il grind compare al contatto, il grab quando la mano arriva al pattino, lo spin all'atterraggio riuscito insieme al resto: "Fakie 360 Mute".
- Se si cade il nome diventa rosso. Meno di un mezzo giro non ha nome.

### Pose

- Ogni trick, tranne il Safety e il Method (Angelo, 2026-12-29: una posa sola, i nomi restano "Fakie Safety" e "Fakie Method"), ha anche la versione in fakie e quella con l'ostacolo dall'altro lato, dove servono.
- Prima di animare, Angelo approva un foglio con la posa da più lati e una descrizione a parole dei piedi. Può fornire lui la descrizione, che si chiede all'inizio del ticket: Book of Grinds mostra Royale, Unity e Torque solo in foto, e per i grab manca una fonte che dica quale mano prende quale pattino.
- **In volo le punte dei pattini sono sempre inclinate verso il basso**, in tutti i trick (Angelo, 2026-12-28). Nel salto semplice e negli spin sono in giù di 50° (ticket #28; scelti da Angelo tra 20°, 35° e 50°), nel Mute di circa 55°, nel Japan di circa 50°, nel Safety di circa 35° (Angelo, 2026-12-29), nel Method di circa 50°, verso il basso e indietro. A terra i pattini tornano piatti.

### Parametri

Aiuto allo spin, carica, tolleranza del grab e instabilità per livello si regolano dal pannello F4, come gli altri (ADR 0005). Angelo li ha provati insieme e li tiene così per ora (2026-12-30): la taratura fine si fa nel blocco 3, dopo aver migliorato la giocabilità.

## Alternative scartate

- **Una sola levetta**, con il tasto del trick che blocca la rotazione: niente tasti nuovi, ma non si potrebbe ruotare mentre si sceglie.
- **Backside con una piccola rotazione dalla parte opposta all'ostacolo:** più vicino alla realtà, ma più difficile da controllare. La regola adottata è una semplificazione voluta.
- **Frontside e backside secondo il verso allo stacco:** chi arriva in avanti non potrebbe mai fare un backside.

## Conseguenze

- Cambia la memoria delle mani di chi ha già provato il gioco: WASD non muove più lo skater.
- La simulazione deve ricordare il verso allo stacco e conoscere il piano dell'ostacolo, che prima cercava solo la vista.
- Cambiano anche i nomi del Soul già fatto. Le sue pose all'indietro si riusano per Alley-oop, Truespin, Zero Spin e Full Cab.
- Alcune tastiere non leggono tre o quattro tasti insieme: i nuovi comandi vanno provati su quella di Angelo.
