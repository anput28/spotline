# Blading Game

Simulatore di pattinaggio aggressive ambientato in luoghi reali, a partire dalla Puglia. Realizzato con [Babylon.js](https://www.babylonjs.com/) e Havok Physics.

## Avvio in locale

Requisiti: Node.js 24 o superiore (gli script in `scripts/` sono TypeScript eseguito direttamente da Node).

```bash
npm install
npm run dev
```

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Server di sviluppo con ricaricamento automatico |
| `npm test` | Test automatici (Vitest) |
| `npm run typecheck` | Controllo dei tipi TypeScript |
| `npm run build` | Build di produzione in `dist/` |
| `npm run preview` | Serve la build di produzione in locale |
| `npm run scatti` | Immagini dalla camera di gioco e misura degli fps (vedi sotto) |
| `npm run assets` | Controlla e ottimizza i GLB esportati da Blender (vedi sotto) |
| `npm run graffiti` | Ridisegna i graffiti e la rete del Tombstoned (vedi sotto) |

Il deploy su GitHub Pages avviene in automatico a ogni push su `main` o `alternative-dev` (vedi `.github/workflows/deploy.yml`): `main` in `/`, `alternative-dev` in `/alternative/`. È in preparazione il passaggio a itch.io: vedi [docs/pubblicazione-itch.md](docs/pubblicazione-itch.md).

## Comandi di gioco (provvisori)

| Azione | Tastiera | Gamepad |
|---|---|---|
| Spinta in avanti / in fakie (il comando opposto frena) | ↑ / ↓ | Stick sinistro / croce direzionale |
| Curve a terra, spin in aria (tenuto mentre si carica il salto, lo prepara), equilibrio sul grind | ← / → | Stick sinistro / croce direzionale |
| Direzione del trick, insieme al tasto Soul, Groove o Grab | W A S D | Stick destro |
| Salto (tieni premuto per caricarlo; sul grind, per uscire) | Spazio | A / Croce oppure LT / L2 |
| Soul (in aria vicino a rail, ledge o coping) | Q | RB / R1 |
| Groove: Frontside, o Backside con i pattini all'indietro (in aria vicino a rail, ledge o coping) | E | RT / R2 |
| Grab (in aria; va lasciato prima di toccare terra) | F | LB / L1 |
| Inspector (solo sviluppo) | F2 | |
| Debug livello: collisioni, linee di grind, partenza | F3 | |
| Parametri di pattinata, grind, superfici e camera (anche nella versione pubblicata) | F4 | |

Per ora i grind sono Soul (Q), Makio (W + Q), Mizou (S + Q), Acid (A + Q), Frontside / Backside (E), Royale / Backside Royale (W + E), Unity / Backside Unity (S + E) e Torque / Backside Torque (A + E); le altre direzioni danno Soul o Frontside / Backside. Per ora i grab sono Mute (F), Japan (W + F), Safety (S + F) e Method (A + F); le altre direzioni danno Mute. Le regole sono nell'[ADR 0016](docs/adr/0016-regole-dei-grind-spin-e-grab.md), lo schema completo è in [docs/input-system.md](docs/input-system.md).

## Pipeline degli asset

Le convenzioni per Blender (prefissi `COL_`, `GRIND_`, `SPAWN_` e proprietà `surface`/`kind`) sono descritte in [ADR 0004](docs/adr/0004-convenzioni-asset-e-pipeline.md).

1. Esporta da Blender con le impostazioni della pipeline:
   ```bash
   blender -b assets-src/locations/<luogo>/<luogo>.blend --python scripts/blender/export.py
   ```
   Il file viene scritto in `assets-src/locations/<luogo>/export/<luogo>.glb`.
2. Controlla e ottimizza: `npm run assets` → `public/assets/locations/<luogo>/<luogo>.glb`. Con `npm run assets -- <luogo>` lavora solo su quel file.

I luoghi generati da script si rigenerano da zero con:
```bash
blender -b --factory-startup --python scripts/blender/build_tombstoned.py -- assets-src/locations/tombstoned
blender -b --factory-startup --python scripts/blender/build_test_park.py -- assets-src/locations/test-park
```

Angelo si rigenera con (serve l'estensione gratuita MPFB di Blender, quindi senza `--factory-startup`):
```bash
blender -b --python scripts/blender/build_angelo.py -- assets-src/characters/angelo
npm run assets -- angelo
```
Lo script scrive anche `angelo-stilizzato.blend`, con i pezzi separati. Su quel file `controlla_vestiti.py` misura quanto vestiti, braccia e pattini si attraversano in ogni animazione:
```bash
blender -b assets-src/characters/angelo/angelo-stilizzato.blend --python scripts/blender/controlla_vestiti.py
```
Aggiungendo `-- push idle` controlla solo quelle animazioni.

**Controllo dei personaggi:** `npm run assets` rifiuta un personaggio a cui mancano le ossa del corpo inerte o un'animazione usata dal gioco, oppure che supera 40.000 triangoli o 2 MB.

Il gioco parte sul Tombstoned Skatepark ([ADR 0008](docs/adr/0008-scena-tombstoned.md)); lo skatepark di prova si apre aggiungendo `?luogo=test-park` all'indirizzo. `?personaggio=capsula` mette la capsula di prova al posto del personaggio.

### Graffiti del Tombstoned

I graffiti stanno in `public/assets/locations/tombstoned/graffiti.png`, separati dal file 3D. Per cambiarli basta sostituire l'immagine e ricaricare la pagina.

- **Riquadri:** ogni zona dipinta del park prende un riquadro dell'immagine. Posizione e misura (`[x, y, larghezza, altezza]`, in pixel su una griglia di 4096×4096, dall'alto a sinistra) sono in [scripts/assets/tombstoned.style.json](scripts/assets/tombstoned.style.json). L'immagine salvata è 3072×3072, perché a 4096 la grafica integrata perde qualche fotogramma; un'altra misura quadrata va bene, se mantiene le proporzioni.
- **Fondo:** ogni riquadro va riempito fino ai bordi con il colore della rampa o del muro, altrimenti si vede lo stacco. L'immagine non ha trasparenza.
- **Stili e scritte:** old school, bubble, wildstyle e tag con il fat cap sono disegnati in [scripts/assets/graffiti-stili.ts](scripts/assets/graffiti-stili.ts). Che cosa va in ogni riquadro, con parole e colori, si decide in `PIECES` di [scripts/assets/tombstoned-images.ts](scripts/assets/tombstoned-images.ts). Ogni stile ha solo le lettere usate finora: se ne manca una, lo script lo dice.
- **Zone nuove:** cambiare i riquadri o aggiungerne uno richiede di rigenerare anche il file 3D (vedi sopra).
- **`npm run graffiti`** ridisegna quelli attuali e sovrascrive l'immagine: non va usato dopo averla sostituita.

## Immagini e fps

Con `npm run dev` acceso in un altro terminale:

```bash
npm run scatti -- foto <cartella>         # le inquadrature fisse del gioco, sempre uguali a ogni esecuzione
npm run scatti -- personaggio <cartella>  # il personaggio da vicino: mezzo busto, polsiere, pattini e pose; le 6 pose estreme anche in foglio-pose.jpg
npm run scatti -- animazioni <cartella>   # ogni animazione in una sequenza di immagini, passaggi compresi: un foglio per animazione; per le cadute anche quanto il corpo affonda o galleggia
npm run scatti -- grind <cartella>        # un foglio per grind (foglio-soul.jpg): la posa da più lati e l'inclinazione, su ledge e rail del park di prova
npm run scatti -- grab <cartella>         # un foglio per grab (foglio-mute.jpg): la posa da più lati, in avanti e in fakie, nel park di prova
npm run scatti -- volo <cartella>         # lo stesso per le pose di volo senza presa: foglio-salto.jpg e foglio-spin.jpg
npm run scatti -- fps <cartella>          # fps in 1920×1080 a 60 Hz: è la misura da riportare nei ticket
npm run scatti -- fps-libero <cartella>   # senza limite di fotogrammi: quanto margine resta
```

- **Opzioni:** `--luogo test-park` (`grind`, `grab` e `volo` usano sempre il park di prova; `animazioni` lì fa solo le cadute dal rail), `--personaggio capsula`, `--solo <nome>` (solo gli scatti del personaggio o le animazioni che cominciano così, per esempio `sole` o `spinta`, o i grind, i grab o le pose di volo), `--indirizzo <url>` (di base `http://localhost:5173`).
- **Chrome:** lo strumento ne avvia uno suo, senza finestra. Se non è nella cartella solita di Windows, il percorso va nella variabile `CHROME`.
- **Fps:** durante la misura il computer non deve fare altro. Lo strumento chiede la scheda grafica integrata; quella usata è scritta nel risultato (`gpu`).
- **`persi`:** fotogrammi durati più di 25 ms; `primi_persi` dice quando.

## Struttura

```
docs/           game design, sistema di input, decisioni architetturali (adr/), piani
assets-src/     materiale sorgente degli asset, solo in locale (non versionato)
public/assets/  asset finali caricati dal gioco (GLB, texture, audio)
content/        dati dei contenuti (JSON): parametri (tuning/), trick (tricks/), superfici (surfaces/); in futuro personaggi, pattini
scripts/
  blender/      esportazione da Blender, costruzione dei luoghi (Tombstoned, park di prova) e di Angelo
  assets/       controllo e ottimizzazione dei GLB, colori e immagini del Tombstoned
src/
  app/          composizione del gioco: registra i moduli (ADR 0006)
  core/         game loop, eventi, azioni astratte, schemi dei parametri
  platform/     Babylon, Havok, loader, dispositivi di input, tasti di servizio
  sim/          logica pura testabile senza browser (skater, grind, catalogo dei trick)
  world/        convenzioni degli asset e caricamento dei luoghi
  view/         rappresentazione 3D: skater, camera, ambiente, debug del livello
  ui/           HUD di debug, HUD del trick, pannello dei parametri
```

## Documentazione

- [Game design document](docs/game-design-document.md)
- [Sistema di input](docs/input-system.md)
- [Piano del primo traguardo](docs/piano-primo-traguardo.md)
- [Materiale di riferimento per gli skatepark](docs/riferimenti-skatepark.md)
- [Modo di lavorare](docs/modo-di-lavorare.md)
- [Pubblicazione su itch.io](docs/pubblicazione-itch.md)
- [Decisioni architetturali](docs/adr/)

## Licenze

- **Codice e asset propri:** [tutti i diritti riservati](LICENSE). Non è consentito riutilizzarli o ridistribuirli senza autorizzazione. Il codice pubblicato fino al 2026-12-28 con licenza MIT resta disponibile con quella licenza ([ADR 0017](docs/adr/0017-vendita-e-pubblico.md)).
- **Asset di terzi:** ognuno con la propria licenza, elencata in [CREDITS.md](CREDITS.md).
