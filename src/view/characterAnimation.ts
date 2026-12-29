import type { Side } from "../sim/grind/obstacle";
import type { Fall } from "../sim/skater/events";
import type { SkaterDrive } from "../sim/skater/Skater";
import type { SkaterStateName } from "../sim/skater/states/types";
import { loadGrabCatalog } from "../sim/tricks/grabs.ts";
import { loadGrindCatalog } from "../sim/tricks/catalog.ts"; // con l'estensione: questo file lo legge anche Node (`npm run assets`)

/**
 * Le animazioni del personaggio che il gioco usa già. Il catalogo intero è nell'ADR 0012 e la prima
 * stesura in scripts/blender/nico_pose.py; le altre voci aspettano i comportamenti nuovi della
 * simulazione. `npm run assets` rifiuta un personaggio a cui ne manca una.
 * Tutte sul posto: lo spostamento lo dà la simulazione. Dopo un urto contro un ostacolo il corpo è
 * un ragdoll (ragdoll.ts), senza animazione; le altre cadute sono animate.
 */
const BASE_CLIPS = [
  "idle",
  "turn_left",
  "turn_right",
  "crossover_left",
  "crossover_right",
  "crossover_left_fakie",
  "crossover_right_fakie",
  "glide_slow",
  "glide_fast",
  "glide_fakie",
  "push",
  "push_fakie",
  "brake",
  "brake_fakie",
  "jump_charge",
  "jump_charge_fakie",
  "jump_takeoff",
  "jump_takeoff_fakie",
  "air",
  "air_fakie",
  "land_impact",
  "land_impact_fakie",
  "land_recover",
  "land_recover_fakie",
  "spin_windup",
  "spin_windup_fakie",
  "spin_windup_mirror",
  "spin_windup_mirror_fakie",
  "spin_rotate",
  "spin_rotate_fakie",
  "spin_rotate_mirror",
  "spin_rotate_mirror_fakie",
  "spin_land",
  "spin_land_mirror",
  "spin_land_fakie",
  "bail_knees",
  "bail_back",
  "bail_grind",
  "bail_grind_mirror",
] as const;
type BaseClip = (typeof BASE_CLIPS)[number];

/** La posa di un grind: il nome viene dal suo id nel catalogo (grindClip). */
type GrindClip = string & { readonly grindClip: true };
/** La posa di un grab: il nome viene dal suo id nel catalogo (grabClip). */
type GrabClip = string & { readonly grabClip: true };
export type ClipName = BaseClip | GrindClip | GrabClip;

/**
 * La posa di un grind. Ognuno ne ha quattro, generate da `make_grind` o, nei groove, da `make_groove` (nico_pose.py): quella con l'ostacolo a destra del
 * corpo, quella allo specchio, e le stesse in fakie. Lo specchio serve perché la soul plate è sul lato esterno del pattino.
 * Nei groove il corpo è di traverso: "in fakie", cioè con i pattini all'indietro al contatto, è il backside. Lì `obstacle` è il lato
 * dei pattini al contatto, e a destra vuol dire che si scivola verso la sinistra del corpo, allo specchio verso la destra.
 */
export function grindClip(grind: string, obstacle: Side, fakie: boolean): ClipName {
  return `${grind}${obstacle === "left" ? "_mirror" : ""}${fakie ? "_fakie" : ""}` as GrindClip;
}

/** Le pose di tutti i grind del catalogo. */
export const GRIND_CLIPS: readonly ClipName[] = loadGrindCatalog().grinds.flatMap(({ id }) =>
  [false, true].flatMap((fakie) => (["right", "left"] as const).map((obstacle) => grindClip(id, obstacle, fakie))));

const SAME_POSE_IN_FAKIE: ReadonlySet<string> = new Set(loadGrabCatalog().grabs.filter((g) => g.samePoseInFakie).map((g) => g.id));

/** La posa di un grab, in avanti o in fakie: alcuni ne hanno una sola. Non c'è allo specchio: la mano è sempre la destra. */
export function grabClip(grab: string, fakie: boolean): ClipName {
  return `${grab}${fakie && !SAME_POSE_IN_FAKIE.has(grab) ? "_fakie" : ""}` as GrabClip;
}

/** Le pose di tutti i grab del catalogo. */
export const GRAB_CLIPS: readonly ClipName[] = [...new Set(loadGrabCatalog().grabs.flatMap(({ id }) => [grabClip(id, false), grabClip(id, true)]))];

export const CLIPS: readonly ClipName[] = [...BASE_CLIPS, ...GRIND_CLIPS, ...GRAB_CLIPS];

/** Si eseguono una volta dall'inizio, e restano ferme sull'ultimo fotogramma. */
export const ONE_SHOT: ReadonlySet<ClipName> = new Set([
  "jump_takeoff",
  "jump_takeoff_fakie",
  "land_impact",
  "land_impact_fakie",
  "land_recover",
  "land_recover_fakie",
  "spin_land",
  "spin_land_mirror",
  "spin_land_fakie",
  "bail_knees",
  "bail_back",
  "bail_grind",
  "bail_grind_mirror",
]);

/** Sotto questo peso un'animazione non si vede. */
export const MIN_WEIGHT = 1e-3;

/**
 * Quando entrano ripartono dalla prima posa, con i pattini sotto il corpo. Se la spinta si riprende
 * subito, mentre si vede ancora (sopra RESTART_WEIGHT), continua da dov'era: ripartire darebbe uno scatto.
 */
export const RESTART_WEIGHT = 0.02;
export const FROM_START: ReadonlySet<ClipName> = new Set([
  "turn_left",
  "turn_right",
  "crossover_left",
  "crossover_right",
  "crossover_left_fakie",
  "crossover_right_fakie",
  "push",
  "push_fakie",
  "bail_knees",
  "bail_back",
  "bail_grind",
  "bail_grind_mirror",
]);

/** Quello che serve per scegliere le animazioni: letto dalla simulazione. */
export interface SkaterSnapshot {
  state: SkaterStateName;
  fakie: boolean;
  speed: number;
  maxPushSpeed: number;
  drive: SkaterDrive;
  /** Velocità con cui si gira a terra (rad/s, positiva a destra). */
  turning: number;
  /** Da che parte sta incrociando i pattini (CrossoverSteps). */
  crossover: CurveSide;
  /** Carica del salto da 0 a 1. */
  jumpCharge: number;
  /** Carica dello spin da -1 (a sinistra) a 1 (a destra). */
  spinCharge: number;
  /** Velocità di rotazione in volo (rad/s, positiva a destra). */
  spinRate: number;
  /** Mezzi giri dell'ultimo volo, con segno: zero se è atterrato senza spin. */
  spinLanded: number;
  /** Secondi dall'ultimo salto, infinito se è in aria senza aver saltato. */
  sinceJump: number;
  /** Secondi dall'ultimo atterraggio riuscito. */
  sinceLanding: number;
  /** Nel grind: da che parte del corpo sta l'ostacolo (in fakie è il contrario che dalla marcia). */
  obstacle: Side;
  /** L'id del grind in corso, se grinda. */
  grind: string | null;
  /** L'id del grab, da quando la mano parte a quando lascia il pattino. */
  grab: string | null;
  /** Com'è cominciata l'ultima caduta: conta solo mentre cade. */
  fall: Fall | null;
}

/** Da che parte della marcia va la curva: -1 a sinistra, 1 a destra, 0 nessuna. */
export type CurveSide = -1 | 0 | 1;

export const ANIMATION_TUNING = {
  /** Tempo di sfumatura tra un'animazione e l'altra (s). */
  fade: 0.18,
  /** Lo stesso allo stacco: le gambe si distendono in un attimo (s). */
  takeoffFade: 0.1,
  /** Lo stesso all'atterraggio: l'impatto si deve vedere subito (s). */
  landFade: 0.08,
  /** Lo stesso andando a prendere il pattino: finisce insieme all'arrivo della mano, che dà il nome (reachTime in skating.json) (s). */
  grabFade: 0.09,
  /** Lo stesso cominciando una caduta (s). */
  fallFade: 0.14,
  /** Sotto questa velocità sta fermo (m/s). */
  idleSpeed: 0.5,
  /** Velocità di rotazione dei passi da fermo: è quella per cui è fatta l'animazione, 105 gradi in 0,6 s (nico_catalogo.py), così i pattini non scivolano (rad/s). */
  turnStepRate: (175 * Math.PI) / 180,
  /** Girando da fermo più piano di così i passi sono solo accennati (rad/s). */
  turnFullRate: 1,
  /** Crossover: da che velocità (m/s), quanto stretta dev'essere la curva (rad/s) e da quanto tempo tenuta (s). */
  crossoverSpeed: 1.5,
  crossoverTurn: 1,
  crossoverDelay: 0.25,
  /** Solo in piano: quanto può pendere il terreno (componente verticale della normale, circa 8 gradi). */
  crossoverFlat: 0.99,
  /** Parte del ciclo, attorno al suo inizio, in cui le gambe non sono incrociate e si può smettere. */
  crossoverOpenUntil: 0.15,
  crossoverOpenFrom: 0.95,
  /** Velocità dei passi a bassa e ad alta velocità. */
  crossoverSlow: 0.9,
  crossoverFast: 1.3,
  /** Velocità della spinta a bassa e ad alta velocità. */
  pushSlow: 0.8,
  pushFast: 1.35,
  /** Quanto dura lo stacco prima di sfumare nel volo (s): meno del salto più basso, che dura mezzo secondo. */
  takeoff: 0.28,
  /** Con uno spin, da quando comincia a raccogliersi e in quanto tempo ci arriva: prima le gambe si distendono (s). */
  tuckFrom: 0.08,
  tuckTime: 0.1,
  /** Velocità di rotazione a cui è raccolto del tutto (rad/s). */
  tuckRate: 1.5 * Math.PI,
  /** Durata dell'impatto all'atterraggio, poi il ritorno alla posa (s). */
  landImpact: 0.15,
  /** Cadendo dal grind, il momento dell'animazione in cui tocca terra: finché è in aria si ferma lì (s). */
  fallContact: 0.3,
  /** Cadendo da un groove si usano le cadute da terra: finché è in aria sono appena cominciate (s). */
  grooveFallStart: 0.12,
  /** Quanto dura l'atterraggio in tutto prima di sfumare (s). */
  landHold: 0.5,
  /** Lo stesso dopo uno spin: le braccia devono anche fermare la rotazione (s). */
  spinLandHold: 0.65,
};

export interface ClipTargets {
  weights: Partial<Record<ClipName, number>>;
  speeds: Partial<Record<ClipName, number>>;
  /** Tempo di sfumatura con cui arrivarci (s). */
  fade: number;
  /** Il corpo è inerte e nessuna animazione lo muove: solo dopo un urto contro un ostacolo. */
  inert: boolean;
}

/** Le animazioni che hanno anche la versione in fakie. */
type StanceClip = { [C in BaseClip]: `${C}_fakie` extends BaseClip ? C : never }[BaseClip];

function inStance(clip: StanceClip, fakie: boolean): ClipName {
  return fakie ? `${clip}_fakie` : clip;
}

/** Le animazioni dello spin sono fatte per girare a sinistra; a destra si usano quelle allo specchio. */
function spinClip(clip: "spin_windup" | "spin_rotate", direction: number, fakie: boolean): ClipName {
  return inStance(direction > 0 ? `${clip}_mirror` : clip, fakie);
}

/** L'atterraggio di uno spin; in fakie è uno solo, perché si guarda sempre oltre la spalla sinistra. */
function spinLandClip(direction: number, fakie: boolean): ClipName {
  if (fakie) return "spin_land_fakie";
  return direction > 0 ? "spin_land_mirror" : "spin_land";
}

/** Il crossover dalla parte del corpo verso cui va la curva: in fakie è il contrario che dalla marcia. */
function crossoverClip(curve: CurveSide, fakie: boolean): ClipName {
  return inStance(curve > 0 !== fakie ? "crossover_right" : "crossover_left", fakie);
}

/** La caduta animata: nei grind dal lato in cui pendeva, che nei groove è davanti o dietro; altrimenti secondo il verso di marcia. */
function fallClip(fall: Fall | null, fakie: boolean): ClipName {
  if (fall?.cause === "balance" && fall.onto) return fall.onto === "chest" ? "bail_knees" : "bail_back";
  if (fall?.cause !== "balance") return fakie ? "bail_back" : "bail_knees";
  // `bail_grind` cade alla sinistra del corpo, che in fakie è la destra della marcia
  return (fall.side === "left") !== fakie ? "bail_grind" : "bail_grind_mirror";
}

/** Sceglie le animazioni e i loro pesi dallo stato dello skater: somma 1, o nessuna se il corpo è inerte. */
export function chooseClips(s: SkaterSnapshot, t = ANIMATION_TUNING): ClipTargets {
  if (s.state === "bailing") {
    if (s.fall?.cause === "wall") return { weights: {}, speeds: {}, fade: t.fade, inert: true };
    return { weights: { [fallClip(s.fall, s.fakie)]: 1 }, speeds: {}, fade: t.fallFade, inert: false };
  }
  if (s.state === "airborne" && s.grab) return { weights: { [grabClip(s.grab, s.fakie)]: 1 }, speeds: {}, fade: t.grabFade, inert: false };
  if (s.state === "airborne") {
    const takingOff = s.sinceJump < t.takeoff;
    const clip = inStance(takingOff ? "jump_takeoff" : "air", s.fakie);
    const tuck = clamp01(Math.abs(s.spinRate) / t.tuckRate) * clamp01((s.sinceJump - t.tuckFrom) / t.tuckTime);
    const weights: Partial<Record<ClipName, number>> = {};
    if (tuck < 1) weights[clip] = 1 - tuck;
    if (tuck > 0) weights[spinClip("spin_rotate", s.spinRate, s.fakie)] = tuck;
    return { weights, speeds: {}, fade: takingOff ? t.takeoffFade : t.fade, inert: false };
  }
  // si appoggia il piede dalla parte dell'ostacolo. Chi arriva in fakie ci resta
  if (s.state === "grinding" && s.grind) return { weights: { [grindClip(s.grind, s.obstacle, s.fakie)]: 1 }, speeds: {}, fade: t.fade, inert: false };

  const weights: Partial<Record<ClipName, number>> = {};
  const speeds: Partial<Record<ClipName, number>> = {};
  const landing = s.sinceLanding < (s.spinLanded !== 0 ? t.spinLandHold : t.landHold);
  if (landing && s.spinLanded !== 0) {
    weights[spinLandClip(s.spinLanded, s.fakie)] = 1;
  } else if (s.sinceLanding < t.landImpact) {
    weights[inStance("land_impact", s.fakie)] = 1;
  } else if (landing) {
    weights[inStance("land_recover", s.fakie)] = 1;
  } else if (s.drive.kind === "push" && s.crossover === 0) {
    const clip = inStance("push", s.fakie);
    const ratio = s.maxPushSpeed > 0 ? Math.min(1, s.speed / s.maxPushSpeed) : 1;
    weights[clip] = 1;
    speeds[clip] = t.pushSlow + (t.pushFast - t.pushSlow) * ratio;
  } else {
    // a terra senza spingere: fermo, oppure scorre (rilassato piano, raccolto veloce)
    const rest: Partial<Record<ClipName, number>> = {};
    if (s.speed < t.idleSpeed) {
      const stepping = clamp01(Math.abs(s.turning) / t.turnFullRate);
      if (stepping < 1) rest.idle = 1 - stepping;
      if (stepping > 0) rest[s.turning < 0 ? "turn_left" : "turn_right"] = stepping;
      // quando smette di girare il passo si ferma, e sfumando il pattino si posa
      speeds.turn_left = speeds.turn_right = Math.abs(s.turning) / t.turnStepRate;
    }
    else if (s.crossover !== 0) {
      const clip = crossoverClip(s.crossover, s.fakie);
      rest[clip] = 1;
      speeds[clip] = t.crossoverSlow + (t.crossoverFast - t.crossoverSlow) * (s.maxPushSpeed > 0 ? clamp01(s.speed / s.maxPushSpeed) : 1);
    }
    else if (s.fakie) rest.glide_fakie = 1;
    else {
      const fast = s.maxPushSpeed > 0 ? clamp01(s.speed / s.maxPushSpeed) : 0;
      if (fast < 1) rest.glide_slow = 1 - fast;
      if (fast > 0) rest.glide_fast = fast;
    }
    const brake = s.drive.kind === "brake" ? clamp01(s.drive.amount) : 0;
    if (brake > 0) weights[inStance("brake", s.fakie)] = brake;
    for (const k of Object.keys(rest) as ClipName[]) {
      if (1 - brake > 0) weights[k] = rest[k]! * (1 - brake);
    }
  }
  // La carica del salto accovaccia sopra qualunque animazione a terra; quella dello spin torce il busto
  const crouch = clamp01(s.jumpCharge);
  if (crouch > 0) {
    for (const k of Object.keys(weights) as ClipName[]) weights[k]! *= 1 - crouch;
    const coiled = clamp01(Math.abs(s.spinCharge));
    weights[inStance("jump_charge", s.fakie)] = crouch * (1 - coiled);
    if (coiled > 0) weights[spinClip("spin_windup", s.spinCharge, s.fakie)] = crouch * coiled;
  }
  return { weights, speeds, fade: landing ? t.landFade : t.fade, inert: false };
}

/** Com'è la curva in questo momento. */
export interface CurveSnapshot {
  rolling: boolean;
  /** Sta frenando, atterrando o caricando il salto. */
  busy: boolean;
  speed: number;
  /** Velocità di rotazione a terra (rad/s, positiva a destra). */
  turning: number;
  /** Componente verticale della normale del terreno: 1 in piano. */
  groundNormalY: number;
}

/**
 * Quando incrociare i pattini: in piano, in una curva stretta tenuta per un attimo. Un passo cominciato si finisce, perché
 * sfumando a gambe incrociate i pattini si attraverserebbero.
 */
export class CrossoverSteps {
  side: CurveSide = 0;
  private wanted: CurveSide = 0;
  private held = 0;

  /** @param phase a che punto è il ciclo dei passi (0-1) */
  update(dt: number, now: CurveSnapshot, phase: number, t = ANIMATION_TUNING): void {
    const tight = !now.busy && now.speed >= t.crossoverSpeed && now.groundNormalY >= t.crossoverFlat && Math.abs(now.turning) >= t.crossoverTurn;
    const wanted = now.rolling && tight ? (Math.sign(now.turning) as CurveSide) : 0;
    this.held = wanted !== 0 && wanted === this.wanted ? this.held + dt : 0;
    this.wanted = wanted;
    const open = phase <= t.crossoverOpenUntil || phase >= t.crossoverOpenFrom;
    if (!now.rolling || now.speed < t.idleSpeed || (this.side !== wanted && open)) this.side = 0;
    if (this.side === 0 && this.held >= t.crossoverDelay) this.side = wanted;
  }
}

/** Una posa che si sta lasciando: l'animazione è già ripartita, ma quella vecchia resta ferma qui e sfuma. */
interface LeavingPose {
  clip: ClipName;
  time: number;
  weight: number;
  average: number;
}

/**
 * Porta i pesi verso quelli voluti in un tempo di sfumatura; restano con somma 1. I pesi inseguono una
 * media che a sua volta insegue quelli voluti: così un passaggio parte e finisce piano, senza strappi.
 */
export class ClipMixer {
  readonly weights: Record<ClipName, number>;
  leaving: LeavingPose[] = [];
  private readonly average: Record<ClipName, number>;

  constructor(initial: ClipName = "idle") {
    this.weights = Object.fromEntries(CLIPS.map((c) => [c, c === initial ? 1 : 0])) as Record<ClipName, number>;
    this.average = { ...this.weights };
  }

  update(dt: number, targets: Pick<ClipTargets, "weights">, fade: number): void {
    const step = fade > 0 ? 1 - Math.exp((-2 * dt) / fade) : 1;
    let total = 0;
    for (const clip of CLIPS) {
      this.average[clip] += ((targets.weights[clip] ?? 0) - this.average[clip]) * step;
      this.weights[clip] += (this.average[clip] - this.weights[clip]) * step;
      total += this.weights[clip];
    }
    for (const pose of this.leaving) {
      pose.average -= pose.average * step;
      pose.weight += (pose.average - pose.weight) * step;
      total += pose.weight;
    }
    if (total > 0) {
      for (const pose of this.leaving) pose.weight /= total;
      for (const clip of CLIPS) this.weights[clip] /= total;
    }
    this.leaving = this.leaving.filter((pose) => pose.weight > MIN_WEIGHT);
  }

  /** L'animazione ricomincia da peso zero; se si vedeva ancora, la posa in cui era (al tempo `time`) resta e sfuma, senza scatti. */
  restart(clip: ClipName, time: number): void {
    if (this.weights[clip] > MIN_WEIGHT) this.leaving.push({ clip, time, weight: this.weights[clip], average: this.average[clip] });
    this.weights[clip] = this.average[clip] = 0;
  }

  /** Tutto il peso a un'animazione, senza sfumare: il personaggio ricomincia da un altro punto. */
  reset(clip: ClipName): void {
    this.leaving = [];
    for (const c of CLIPS) this.weights[c] = this.average[c] = c === clip ? 1 : 0;
  }

  get dominant(): ClipName {
    return CLIPS.reduce((best, c) => (this.weights[c] > this.weights[best] ? c : best), CLIPS[0]);
  }
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}
