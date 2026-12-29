# ADR 0015 — Stile semplice e colorato, personaggi generati da script

- **Stato:** Accettato (2026-12-25)
- **Data:** 2026-12-25
- **Decisore:** Angelo (Project Manager / Design Architect)
- **Vale per:** il branch `alternative-dev`, una versione del gioco a sé. Su `main` restano validi gli ADR 0013 e 0014.
- **Sostituisce, in questo branch:** gli ADR 0013 e 0014.

## Contesto

Su `main` i personaggi sono realistici: servono scansioni, riprese video e FreeMoCap, cioè strumenti complessi e molto lavoro manuale. Questo branch vuole arrivare a una demo completa senza quella complessità.

Modellare il realismo con il codice si era fermato su pieghe, viso e capelli. Uno stile semplice toglie proprio quelle difficoltà. Il personaggio di prova Nico, già generato da script, dà uno scheletro e una prima stesura del catalogo delle animazioni.

## Decisione

### Stile

Il riferimento è **Inside** di Playdead, **più colorato**. Se ne prende lo stile, non la vista laterale: la camera resta in terza persona.

- **Forme** semplici e pulite, tinte unite, niente texture fotografiche, niente contorni.
- **Luce:** tardo pomeriggio, sole basso che entra di taglio sotto il ponte, ombre lunghe.
- **Foschia** colorata leggera, che stacca i piani lontani.
- **Colore:** una tinta dominante per zona e pochi accenti vivaci su personaggio, graffiti e coping.
- **Leggibilità:** più luminoso di Inside. Rampe e rail si devono leggere bene anche in velocità.
- **Animazioni** fluide.

**Variante scelta (Angelo, 2026-12-25): "Ora d'oro".** Tra le tre provate nel gioco è la più luminosa e allegra. Le altre due erano "Foschia" (petrolio, sagome) e "Murales" (una tinta per ogni rampa).

![La variante scelta, dalla camera di gioco](../prototipi/stile-scelto.jpg)

- **Luce:** sole dorato e basso dal lato città, ombre viola, foschia pesca leggera.
- **Cielo:** azzurro da bella giornata, chiaro e appena dorato all'orizzonte (Angelo, 2026-12-25). Sostituisce il cielo pesca che si vede nell'immagine; sole, ombre e foschia sul park restano uguali.
- **Nuvole e polvere** (chieste da Angelo il 2026-12-26): poche nuvole tonde che si spostano piano e granelli di polvere chiari nell'aria.
- **Ombre più nitide** (chieste da Angelo il 2026-12-26): il luogo è fermo, quindi le sue ombre si disegnano una volta sola in una mappa grande; lo skater ha una mappa piccola che lo segue. Un oggetto del luogo che si muove non avrebbe l'ombra giusta: andrebbe aggiunto alla mappa dello skater.
- **Superfici:** cemento color sabbia; coping arancio acceso.
- **Ledge:** il piano resta chiaro anche in ombra, altrimenti si confonde col suolo.
- **Colore d'accento di Angelo:** il marrone caldo della sua felpa (Angelo, 2026-12-25). Sostituisce il turchese che si vede nell'immagine.
- **Graffiti** (chiesti da Angelo il 2026-12-26): pezzi di quattro stili sparsi per il park, old school, bubble, wildstyle e tag con il fat cap. Sostituiscono quelli provvisori di "Foschia", poche sagome grandi con accenti rossi e gialli.
- **Prestazioni:** 60 fps in 1920×1080 su Intel UHD Graphics, senza fotogrammi persi.

I valori esatti della luce sono in `src/view/goldenHour.ts` e l'ambiente, uguale per tutti i luoghi, in `src/view/environment.ts`. I colori del Tombstoned e i riquadri dei graffiti sono in `scripts/assets/tombstoned.style.json`. Il codice di prova, varianti e ricolorazione all'avvio, è stato tolto.

### Personaggi

- Nascono da un **corpo comune** (MakeHuman, CC0) semplificato, con lo scheletro di Nico. Capelli, barba, vestiti, casco e protezioni sono pezzi intercambiabili.
- Corpo snello e credibile, testa un po' grande, vestiti dalla sagoma ampia e quasi senza pieghe.
- **Viso:** occhi e bocca minimali; barba e capelli come forme piene. Nessuna espressione.
- La persona si riconosce da sagoma, capelli, barba, vestiti e colori.
- Ogni personaggio ha **un colore d'accento**.
- **Angelo:** casco nero, barba corta, felpa larga marrone caldo, con la tinta delle foto di riferimento un po' più accesa, e jeans larghi neri (Angelo, 2026-12-26: più neri di quelli delle foto); polsiere e pattini neri. Niente stampa di terzi sulla felpa.
- **Barba di Angelo** (Angelo, 2026-12-26): sottile, lungo la mandibola e il mento; baffi e mosca sotto il labbro sono separati dal resto. Sul mento il bordo superiore curva a U, seguendo il mento. Deve sembrare poco folta: poco rilievo e una tinta più vicina alla pelle.
- **Occhi e jeans di Angelo** (Angelo, 2026-12-26): occhi ovali e sottili, non tondi; cavallo dei jeans basso, con le gambe che si uniscono a V e non su una linea orizzontale: a riposo il vuoto tra le cosce si apre piano dalla punta, e i pesi dell'interno coscia passano poco a poco da metà e metà alla propria gamba.
- **Spinta in avanti** (Angelo, 2026-12-26): gambe meno distanti, circa 37 cm tra i piedi alla massima apertura invece di 50. Il resto della spinta è descritto in "Animazioni".
- **Pattini di Angelo** (Angelo, 2026-12-26): aggressive anti-rocker simili ai Razors Cult Level One, senza marchi: due ruote chiare agli estremi e due rotelle nere più piccole al centro. Suola e telaio sono una scocca unica, sottile, con il bordo a onda e solo un leggero incavo al centro per l'H-block. Sono un modello a sé, `pattino_aggressive.py`.
- **Casco e polsiere di Angelo:** ripresi dalle foto, senza marchi né adesivi. Casco da skate con visiera corta, punta davanti all'orecchio, nuca bassa, prese d'aria e cinghie a V; polsiere a manicotto con stecca sul dorso, due strap e placca sul palmo, dita libere. Nelle foto non si vedono ginocchiere: se ci sono, stanno sotto i jeans. Sono in `protezioni.py`, montabili su altri personaggi.
- **I pattini sono l'eccezione alle forme semplici** (Angelo, 2026-12-26): ogni modello riproduce i dettagli di quello vero, altrimenti si somiglierebbero tutti. Restano tinte unite e niente marchi: al posto delle scritte, barrette chiare.
- **Come si genera:** `build_angelo.py` crea ogni pezzo a parte, con gli strumenti comuni di `personaggio.py`, e li unisce in una sola mesh con i colori nei vertici. Barba, capelli, sopracciglia, occhi e labbra si ritagliano dalla superficie della testa.
- **Braccia più aperte** in spinta e atterraggio (`OPEN_ARMS` in `build_angelo.py`); in fakie, per carica e atterraggio, è già nelle pose (`nico_catalogo.py`): con le pose di Nico le maniche larghe entravano nelle cosce.
- **Anche e ginocchia** (Angelo, 2026-12-26: più ossa e pesi migliori): ognuna ha un osso intermedio che ruota di metà rispetto all'articolazione (`add_half_bones`), e i pesi dei jeans sono scritti dalla forma della gamba invece che copiati dal corpo. Lo scheletro di Nico resta uguale per il resto; nel corpo inerte le ossa intermedie le muove il gioco.
- **In ombra** le tinte del personaggio restano un po' più chiare (`skaterGlow` in `goldenHour.ts`), altrimenti il marrone si perderebbe sotto il ponte.

### Animazioni

- Il catalogo resta quello dell'ADR 0012. Si parte dalle animazioni di Nico e si rifiniscono.
- Sono ammesse anche animazioni già pronte, se gratuite e ridistribuibili in un repo pubblico.
- **In fakie** il busto è girato: le spalle formano un angolo di 50-60 gradi con i fianchi. Nelle animazioni usate dal gioco lo script misura la posa e torce la schiena finché l'angolo è di 55 gradi (`turn_shoulders` in `nico_pose.py`); un test lo controlla sul file pubblicato.
- **Sguardo in fakie** (Angelo, 2026-12-26): guarda sempre dove va, anche mentre salta e atterra, come quando pattina. Nel salto e nell'atterraggio lo script gira collo e testa finché il viso è dritto e punta oltre la spalla sinistra, qualunque sia la piega del busto (`aim_head` in `nico_pose.py`); un test lo controlla su tutte le animazioni in fakie.
- **Spinta** (ticket #8): il pattino d'appoggio resta fermo sotto il corpo, l'altro spinge in fuori e indietro e rientra da dietro. Le braccia vanno al contrario delle gambe, come nella corsa: nella prima stesura andavano dallo stesso lato. In fakie la spinta è a "C", con tutti e due i pattini sempre a terra.
- **Gamba che spinge** (Angelo, 2026-12-26): si distende verso la fine della spinta, e il ginocchio non punta in fuori quanto il pattino (`knee` nelle pose).
- **Frenate a T** (Angelo, 2026-12-26: corrette già nel blocco 1, prima erano previste nel blocco 3): il sinistro porta il peso; il destro è trascinato di traverso con la gamba quasi distesa e il gambale inclinato verso il corpo, dietro in avanti e davanti in fakie. In fakie la punta è girata a sinistra: l'interno del pattino guarda il corpo, l'esterno guarda fuori. Lo scorrimento resta nel blocco 3.
- **Movimento continuo:** le animazioni rifinite attraversano le pose chiave senza fermarsi (`flow` in `make_action`).
- **Passaggi:** la fusione tra due animazioni parte e finisce piano. Mescolando due pose i pattini affonderebbero fino a 3 cm: a terra il gioco alza il corpo di quanto serve (`CharacterView`).
- **Salto** (ticket #9): carica con le braccia indietro, poi le gambe si distendono di colpo e le punte lasciano terra per ultime; in volo le ginocchia si raccolgono e le punte restano verso il basso (ADR 0016, ticket #28). Ogni animazione finisce nella posa in cui comincia la seguente. Lo stacco parte solo da un salto: chi lascia un bordo va subito in volo.
- **Atterraggio** (ticket #9): quando la simulazione tocca terra le gambe sono ancora raccolte, e i pattini scendono al suolo in circa un decimo di secondo mentre il corpo si piega: sembra la fine della caduta. La profondità dell'impatto è sempre la stessa; quella secondo l'altezza (ADR 0012) resta da fare.
- **Spin** (ticket #14): nella carica il busto si torce dalla parte opposta e lo sguardo resta dove si va; in rotazione il corpo è raccolto, con le braccia al petto e la testa che guida; all'atterraggio le braccia si aprono e fermano la rotazione. Le animazioni girano a sinistra, quelle `_mirror` a destra. A terra si specchiano solo busto e braccia: il piede avanti resta il sinistro, altrimenti i pattini scivolerebbero.
- **Spin in fakie** (ticket #14): nella carica spalle e sguardo restano oltre la spalla sinistra e si torcono i fianchi. In rotazione la testa guarda dalla parte in cui si gira, quindi a destra passa all'altra spalla; atterrando in fakie si guarda sempre oltre la sinistra.
- **Soul** (ticket #10), secondo Book of Grinds: il pattino dietro è piatto lungo lo spigolo, sulla soul plate esterna, con il telaio che scende fuori; quello davanti è di traverso con lo spigolo nell'H-block, punta alta sopra l'ostacolo e inclinato all'indietro. Corpo basso sul piede dietro, busto girato verso l'ostacolo, sguardo avanti. I pattini si appoggiano nei punti `CONTACTS` di `pattino_aggressive.py`; un test misura il contatto con un ledge e con un tubo da 5 cm.
- **Soul allo specchio** (Angelo, 2026-12-26): la soul plate è sul lato esterno del piede, quindi con l'ostacolo alla sinistra del corpo il telaio entrerebbe nel cemento. Lì il gioco usa `soul_mirror`, con il destro davanti: è l'eccezione alla regola "sinistro avanti" dell'ADR 0012. Il lato lo cerca la simulazione all'aggancio, e vale anche per i nomi dei trick (ADR 0016).
- **Chi arriva in fakie resta in fakie** (Angelo, 2026-12-26; vale per tutti i trick): il personaggio non si gira da solo né entrando, né durante il trick, né uscendo. Una rotazione la decide il giocatore ed è un altro trick: sul grind, per esempio, un alley-oop. Ogni trick ha quindi anche la posa in fakie, tranne il Safety e il Method, che usano sempre la stessa (Angelo, 2026-12-29). **Eccezione, i groove** (Angelo, 2026-12-26): dal frontside si esce in fakie, dal backside in avanti ([ADR 0016](0016-regole-dei-grind-spin-e-grab.md)).
- **Soul in fakie:** gli stessi appoggi (`soul_fakie`, `soul_mirror_fakie`), con il corpo all'indietro e lo sguardo dove va. Le anche sono già girate verso l'ostacolo, quindi busto e testa si aprono da quella parte: la spalla oltre cui guarda è quella verso l'ostacolo, non sempre la sinistra.
- **Makio** (ticket #16; posizione scelta da Angelo, 2026-12-27): il pattino dietro è come nel Soul e porta tutto il peso; quello davanti è sollevato accanto, dalla parte del vuoto e circa 17 cm più in alto, senza toccare nulla. Ginocchia vicine, corpo un po' meno basso che nel Soul, braccia aperte, nessuna presa.
- **Mizou** (ticket #17; posizione approvata da Angelo, 2026-12-27), secondo Book of Grinds: il pattino sulla soul plate è davanti, dritto lungo lo spigolo, e porta il peso; quello dietro è di traverso con lo spigolo nell'H-block, dal lato interno del telaio, con la punta bassa verso il vuoto e il tallone sopra l'ostacolo. Busto aperto verso il vuoto, sguardo avanti.
- **Mizou in fakie:** il busto è già aperto verso il vuoto, quindi si guarda oltre la spalla da quella parte e non da quella dell'ostacolo (`open_side` in `make_grind`): dall'altra il collo si torcerebbe troppo.
- **Acid** (ticket #17; posizione approvata da Angelo, 2026-12-27), secondo Book of Grinds: dietro è come nel Soul; il pattino davanti, a gamba distesa, è girato al contrario, con la punta bassa verso il vuoto, il tallone sopra l'ostacolo e lo spigolo nell'H-block dal lato esterno del telaio. Anche quasi dritte.
- **Frontside e Backside** (ticket #18; posizione approvata da Angelo, 2026-12-27), ricavati da Book of Grinds: i pattini sono di traverso allo spigolo, a circa 70 cm l'uno dall'altro, con lo spigolo nell'H-block dal lato interno del telaio. Gambe e pattini formano una campana (Angelo, 2026-12-27): i pattini sono inclinati di circa 30° verso l'interno, con le punte un po' in fuori, e le gambe si stringono salendo verso il bacino. Le gambe sono quasi distese, il peso è a metà, il busto è poco in avanti e le braccia sono tutte e due aperte in fuori per l'equilibrio. Lo sguardo va lungo lo spigolo. In frontside il petto è verso l'ostacolo e le punte, più alte, ci stanno sopra; in backside c'è la schiena e ci stanno sopra i talloni.
- **Royale e Backside Royale** (ticket #19; posizione approvata da Angelo, 2026-12-27), ricavati dalle immagini di Book of Grinds: corpo di traverso come nel Frontside, ma i pattini, quasi paralleli e a circa 45 cm l'uno dall'altro, sono inclinati tutti e due di circa 40° all'indietro, con le ruote verso dove si va. Quello davanti ha lo spigolo nell'H-block dal lato interno del telaio, quello dietro dal lato esterno. Anche le gambe pendono all'indietro, con il bacino circa 10 cm dietro la metà tra i piedi (Angelo, 2026-12-27). Ginocchia piegate, braccia aperte e più alte che nel Frontside. Nel Backside Royale i piedi sono gli stessi, con la stessa inclinazione dei pattini (Angelo, 2026-12-27; un test la confronta), la schiena verso l'ostacolo e i talloni sopra.
- **Unity e Backside Unity** (ticket #20; posizione approvata da Angelo, 2026-12-27), ricavati dalle immagini di Book of Grinds: busto di traverso come negli altri groove, gambe incrociate tra polpaccio e caviglia. La gamba che sta dietro nella marcia passa davanti all'altra, dalla parte del petto, e il suo pattino va avanti. I pattini sono a X, a circa 44 cm l'uno dall'altro: caviglie vicine, ruote larghe, spigolo nell'H-block dal lato esterno del telaio di tutti e due. Hanno la stessa inclinazione, 45° sul bordo esterno, in entrambe le pose (Angelo, 2026-12-27; un test la controlla). Le anche sono girate verso la marcia, di circa 23° nella Unity e 38,5° nella Backside Unity, altrimenti i jeans larghi si attraverserebbero; la schiena compensa. Nella Unity sopra l'ostacolo ci sono le punte, nella Backside Unity i talloni e il corpo è un po' più basso. Le braccia sono quelle del Royale.
- **Torque e Backside Torque** (ticket #21; posizione approvata da Angelo, 2026-12-28), ricavati dalle immagini di Book of Grinds: corpo di traverso come negli altri groove, su un piede solo. Il pattino davanti porta tutto il peso, con lo spigolo nell'H-block dal lato esterno del telaio: è coricato di 40° sul bordo esterno, con il gambale verso la marcia e le ruote che restano indietro. Quello dietro è sollevato, con le ruote circa 20 cm sopra lo spigolo, libero (nessuna presa) e quasi parallelo all'altro. Il corpo è alto e la gamba dietro poco raccolta (Angelo, 2026-12-28), con il bacino circa 10 cm dietro il punto d'appoggio. Nel Torque sopra l'ostacolo ci sono le punte, nel Backside Torque i talloni. Le braccia sono quelle del Royale.
- **Mute** (ticket #22; posizione approvata da Angelo, 2026-12-28): la mano destra passa all'esterno della gamba destra e tiene il pattino sinistro davanti, all'altezza dei lacci. Le cosce sono a circa 90° dal busto, quasi dritto; le gambe sono unite e allineate, inclinate insieme quanto basta a portare il pattino destro appena oltre la spalla destra. Punte ben in basso, braccio sinistro in fuori con la mano all'altezza della testa. In fakie cambiano solo busto e sguardo.
- **Japan** (ticket #25; posizione approvata da Angelo, 2026-12-29), ricavato dalla sua descrizione e dalle immagini di Book of Grinds: la mano destra arriva da fuori e tiene il pattino destro sui lacci. Le gambe sono basse: le ginocchia stanno davanti e gli stinchi, quasi orizzontali, vanno verso destra e all'indietro. Le ginocchia sono ben piegate (tra coscia e stinco circa 50° a sinistra e 65° a destra), così i pattini stanno vicini al busto, sotto il corpo, e il busto non si piega in avanti per raggiungerli: il pattino destro è poco oltre la spalla destra, il ginocchio destro è appoggiato sul pattino sinistro e la gamba sinistra non entra nella destra. I due pattini hanno la stessa inclinazione e la stessa direzione, con le punte in basso. Il braccio sinistro è aperto di lato, poco sopra la spalla. In fakie cambiano solo busto, braccia e sguardo: con le spalle girate il busto va circa 10° più avanti.
- **Safety** (ticket #26; posizione approvata da Angelo, 2026-12-29), con la vista "Right" di Book of Grinds come riferimento: busto e braccio sinistro sono quelli del Mute. Le ginocchia sono più vicine al petto e meno piegate (tra coscia e stinco circa 62° a sinistra e 49° a destra; nel Mute 48° e 39°), quindi i pattini stanno più avanti, con le punte in giù di circa 35° (Angelo, 2026-12-29). La mano destra scende da fuori e tiene la soul plate del pattino destro, sotto la caviglia, con le dita chiuse sotto il bordo. La posa è una sola: in fakie si usa la stessa, senza girare busto e sguardo (Angelo, 2026-12-29).
- **Method** (ticket #27; posizione approvata da Angelo, 2026-12-29), con Book of Grinds come riferimento: schiena quasi dritta, cosce quasi verticali, gambe unite e stinchi piegati indietro e in su, così i pattini, paralleli, stanno dietro il corpo ma vicini. La mano destra scende dietro il corpo e tiene il fianco esterno del pattino destro; il braccio sinistro è aperto, in alto. La posa è una sola, anche in fakie: con le spalle girate la mano dietro il corpo torcerebbe troppo il busto (Angelo, 2026-12-29).
- **Un grab nuovo** (ticket #22): un record in `content/tricks/grabs.json`, il pattino tenuto in `GRABBED` (`angelo.test.ts`) e la posa in avanti con `make_grab` (`nico_pose.py`), che ne ricava quella in fakie. Se la posa è una sola, il record ha `samePoseInFakie` e `make_grab` non riceve `fakie`. Le rotazioni del braccio le cerca `presa.py`, dato il punto del pattino da tenere; un test controlla sul file pubblicato che la mano ci arrivi.
- **Groove nel gioco** (ticket #18): il personaggio è girato davvero di traverso, quindi la posa si scrive con il corpo dritto e lo spigolo da un fianco all'altro (`make_groove`). Le quattro animazioni sono frontside e backside, verso la sinistra del corpo e allo specchio; il suffisso `_fakie` qui è il backside. Perdendo l'equilibrio si cade con `bail_knees` o `bail_back`.
- **Peso del file** (ticket #18): quello che resta fermo allo stesso modo in tutte le animazioni (dita, scale, quasi tutte le posizioni) si scrive una volta sola, nelle ossa. Il file di Angelo passa da circa 2 MB a 0,7.
- **Un grind nuovo** (ticket #16): basta un record in `content/tricks/grinds.json` e la posa in avanti con l'ostacolo a destra; se il busto è aperto verso il vuoto, come nel Mizou, anche `open_side=1` e il suo id in `OPEN_OUTWARD` (`angelo.test.ts`). `make_grind` (`nico_pose.py`) ne ricava le altre tre, allo specchio e in fakie; il gioco le sceglie dall'id del grind (`grindClip`). Il record dice anche dove toccano i pattini in appoggio (`contacts`): da lì il gioco allinea il corpo nelle curve e i test sanno che cosa controllare. Un groove ha invece due pose, frontside e backside, con `make_groove`: le altre due sono allo specchio. La posa deve muoversi almeno un po': se è del tutto ferma, il file la riduce a durata zero e il gioco non la mostra.
- **Corpo sul grind:** agganciando la curva il corpo si allinea e si sposta in circa 0,3 s invece che in un istante. L'inclinazione secondo l'equilibrio piega anche e ginocchia e lascia i pattini fermi sull'ostacolo. Sul coping, dove la linea di grind è al centro del tubo, il personaggio sale del suo raggio.
- **Cadute** (Angelo, 2026-12-25): il corpo diventa inerte solo negli urti contro un ostacolo. Per trick e atterraggi sbagliati c'è una caduta animata.
- **Quale caduta** (ticket #11): atterraggio sbagliato in avanti `bail_knees`, in fakie `bail_back`, secondo il verso più vicino a quello dei pattini al contatto; equilibrio perso nel grind `bail_grind`, che cade alla sinistra del corpo, o `bail_grind_mirror`, alla destra. Chi in volo sbatte forte contro una parete quasi verticale ha urtato un ostacolo.
- **Corpo a terra nelle cadute:** lo script misura il personaggio vestito in ogni fotogramma e lo appoggia al suolo (`rest_on_ground` in `personaggio.py`); un test lo controlla sul file pubblicato. Nel gioco il corpo si inclina come la superficie su cui scivola (`fallStance.ts`) e cade nel verso in cui puntano i pattini, anche atterrando di traverso, mentre continua a scivolare nella direzione di marcia (scelta di Angelo, 2026-12-26). Giù dal coping si gira verso la discesa, per non finire a testa in giù.
- **I grind sono fedeli** a Book of Grinds: posizione dei piedi, punto di contatto, orientamento del corpo e sguardo. Braccia e stile personale sono liberi. Per ogni grind Angelo approva un foglio con la posa da più lati. Le immagini del sito (CC BY-NC-SA) sono solo un riferimento e non entrano nel repo.

### Park

Il Tombstoned tiene forme e misure attuali, su cui è tarata la pattinata. Si rifanno colori, luce, foschia e contorno, con graffiti originali.

- **Grafica finita da Blender:** `build_tombstoned.py` produce poche mesh già unite, con i colori nei vertici. Il gioco le carica così come sono.
- **Graffiti:** una sola immagine, `public/assets/locations/tombstoned/graffiti.png`, separata dalla geometria. Le lettere sono disegnate da zero, senza caratteri di terzi. Per cambiarli si sostituisce il file (vedi il [README](../../README.md#graffiti-del-tombstoned)).
- **Pattinata protetta:** un test confronta collisioni, linee di grind e partenza del file pubblicato con quelle di prima, salvate in `scripts/assets/tombstoned.gameplay.json`. Se un giorno si cambiano apposta le misure del park, si aggiorna anche quel file.

### Contenuto della demo

- Angelo, un paio di pattini, il Tombstoned; suoni, HUD e menu essenziali.
- **Grind:** Soul, Makio, Mizou, Acid, Frontside/Backside, Royale, Unity, Torque.
- **In aria:** spin 180, 360 e 540 con il nome a schermo; grab Mute, Safety, Method e Japan.
- **Fuori dalla demo:** flip e cambio di grind sullo stesso rail.

### Metodo

- **Nessun lavoro manuale per Angelo**, che approva soltanto. Gli strumenti li sceglie Claude, solo gratuiti.
- Blender solo da script in background, mai tramite il server MCP.

### Ordine di lavoro

1. Tre varianti di colore e luce nel gioco, con un primo Angelo semplificato: Angelo ne sceglie una.
2. Personaggio e park nello stile scelto.
3. Animazioni della prova: fermo, spinta, salto, atterraggio, Soul.
4. Gli altri grind, poi spin e grab, poi il resto del catalogo.
5. Suoni, HUD e menu.

### Criterio di "fatto"

Personaggio e park approvati dalla camera di gioco, fogli dei grind approvati, 60 fps su un portatile di fascia media con grafica integrata.

## Conseguenze

- Un nuovo compagno costa poco: proporzioni, pezzi del corredo e colore, senza scansione.
- La somiglianza è meno precisa che su `main`: i lineamenti non sono quelli della persona.
- Lo stile dipende da luce, ombre e foschia, che pesano sulle prestazioni: si misurano già nelle tre varianti.
- I grind groove chiedono regole nuove per riconoscere il lato (frontside o backside). Sono nell'[ADR 0016](0016-regole-dei-grind-spin-e-grab.md).
- Il sito pubblico ospita entrambe le versioni (Angelo, 2026-12-25): `main` in `/`, questa in `/alternative/`. Ogni pubblicazione sostituisce tutto il sito: finché su `main` resta il vecchio `deploy.yml`, un push su `main` toglie questa versione e va ripubblicata da qui.
