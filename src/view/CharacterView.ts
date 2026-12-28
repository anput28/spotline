import type { Scene } from "@babylonjs/core/scene";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { EventBus } from "../core/events";
import type { GameModule } from "../core/module";
import { opposite, type Side } from "../sim/grind/obstacle";
import type { SkaterEvents } from "../sim/skater/events";
import type { Skater } from "../sim/skater/Skater";
import type { GrindContact } from "../sim/skater/states/grinding";
import type { Avatar } from "./avatar";
import { Ragdoll } from "./ragdoll";
import { ANIMATION_TUNING, chooseClips, type ClipTargets, ClipMixer, CLIPS, type ClipName, CrossoverSteps, FROM_START, MIN_WEIGHT, ONE_SHOT, RESTART_WEIGHT } from "./characterAnimation";
import { groundUnderFall, turnDownhill } from "./fallStance";
import { HeadLook } from "./headLook";
import { exitTurn, restOnTube, stanceOnRail } from "./grindStance";

const GRIND_LEAN = 0.35; // inclinazione sul grind con equilibrio al limite (rad)
const SETTLE_TIME = 0.28; // in quanto tempo il corpo si gira e si sposta agganciando o lasciando una curva (s)
const SETTLE_MAX = 0.8; // oltre questa distanza non è un aggancio ma una ripartenza da un altro punto (m)
const FALL_TILT_TIME = 0.08; // in quanto tempo il corpo che cade segue la pendenza sotto di lui (s)
const FALL_TURN_SPEED = 5; // quanto in fretta si gira verso la discesa cadendo dal coping (rad/s)
const RAGDOLL_SPEED_KEPT = 0.8; // velocità conservata dal corpo che cade
const RAGDOLL_TUMBLE = 0.5; // rotazione in avanti del corpo che cade, per m/s di velocità (rad/s)
const RAGDOLL_TUMBLE_MAX = 4; // rotazione massima (rad/s)

const FROM_GRIND: ReadonlySet<ClipName> = new Set(["bail_grind", "bail_grind_mirror"]);

/** Posizione e orientamento del corpo in una caduta animata; `starting` nel suo primo fotogramma. */
interface FallPlace {
  position: Vector3;
  ahead: Vector3;
  up: Vector3;
  starting: boolean;
}

/**
 * Lo skater con il suo personaggio (Angelo, scripts/blender/build_angelo.py): orientato come il
 * controller, con le animazioni scelte dallo stato della simulazione e fuse con i pesi.
 * In curva il corpo resta dritto; sul grind resta nel verso di arrivo, avanti o fakie, e pende secondo l'equilibrio, con i pattini fermi
 * sull'ostacolo. Cadendo scivola appoggiato alla superficie sotto di lui; dopo un urto diventa inerte.
 */
export class CharacterView implements GameModule {
  readonly name = "character-view";
  private readonly root: TransformNode;
  private readonly body: TransformNode;
  readonly mixer = new ClipMixer("idle");
  private readonly times = Object.fromEntries(CLIPS.map((c) => [c, 0])) as Record<ClipName, number>;
  private sinceJump = Number.POSITIVE_INFINITY;
  private sinceLanding = Number.POSITIVE_INFINITY;
  /** Mezzi giri dell'ultimo volo (con segno), per l'atterraggio. */
  private spinLanded = 0;
  private readonly crossover = new CrossoverSteps();
  private readonly look = new HeadLook();
  private ragdoll: Ragdoll | null = null;
  /** La curva su cui sta, e da che parte dei pattini al contatto ha l'ostacolo: nei soul è anche il lato del corpo. */
  private grind: GrindContact | null = null;
  private bodyObstacle: Side = "right";
  /** Quanto il corpo pende alla propria destra e, di traverso in un groove, in avanti (rad). */
  private readonly lean = { right: 0, ahead: 0 };
  /** La caduta animata in corso: verso del corpo, pendenza e rialzo sulla superficie, e se ha toccato terra. */
  private falling: { ahead: Vector3; up: Vector3; lift: number; grounded: boolean } | null = null;
  /** Scarto dalla posizione e dall'orientamento giusti nel momento dell'aggancio o dell'uscita: si azzera in SETTLE_TIME. */
  private readonly settling = { time: Number.POSITIVE_INFINITY, shift: Vector3.Zero(), axis: Vector3.Up(), angle: 0 };
  /** Velocità dello skater all'ultimo fotogramma prima della caduta. */
  private readonly lastVelocity = Vector3.Zero();

  constructor(
    private readonly scene: Scene,
    private readonly skater: Skater,
    private readonly avatar: Avatar,
    events: EventBus<SkaterEvents>,
  ) {
    this.root = new TransformNode("skater", scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    this.body = new TransformNode("skater-body", scene);
    this.body.parent = this.root;
    avatar.root.parent = this.body;
    events.on("skater:jump", () => {
      this.sinceJump = 0;
      for (const clip of ["jump_takeoff", "jump_takeoff_fakie"] as const) this.restart(clip);
    });
    events.on("skater:land", ({ halfTurns }) => {
      this.sinceLanding = 0;
      this.spinLanded = halfTurns;
      for (const clip of ["land_impact", "land_impact_fakie", "spin_land", "spin_land_mirror", "spin_land_fakie"] as const) this.restart(clip);
      // il ritorno aspetta la fine dell'impatto, così comincia dalla sua prima posa
      for (const clip of ["land_recover", "land_recover_fakie"] as const) this.restart(clip, -ANIMATION_TUNING.landImpact);
    });
    events.on("skater:respawn", () => {
      if (!this.falling) return;
      this.falling = null;
      this.mixer.reset("idle"); // si rialza altrove: la posa della caduta non lo segue
      this.settling.time = Number.POSITIVE_INFINITY;
      this.body.position.y = 0;
      this.lean.right = this.lean.ahead = 0;
      this.look.weight = 0;
    });
  }

  private restart(clip: ClipName, from = 0): void {
    this.mixer.restart(clip, Math.max(0, this.times[clip]));
    this.times[clip] = from;
  }

  get position(): Vector3 {
    return this.root.position;
  }

  /** Dove guardare mentre il corpo è inerte (null negli altri momenti). */
  get focus(): Vector3 | null {
    return this.ragdoll?.focus ?? null;
  }

  render(dt: number): void {
    const s = this.skater;
    this.sinceLanding += dt;
    // toccata terra o un rail il salto è finito: chi poi lascia un bordo non stacca di nuovo
    this.sinceJump = s.state === "airborne" ? this.sinceJump + dt : Number.POSITIVE_INFINITY;
    this.stepCrossover(dt);
    if (this.chooseClips().inert) {
      this.ragdoll ??= this.startRagdoll();
      this.ragdoll.sync();
      this.avatar.followJoints();
      this.grind = null;
      this.lean.right = this.lean.ahead = 0;
      this.look.weight = 0;
      this.settling.time = Number.POSITIVE_INFINITY;
      return;
    }
    if (this.ragdoll) {
      this.ragdoll.dispose();
      this.ragdoll = null;
    }
    this.lastVelocity.copyFrom(s.velocity);
    const grind = s.state === "grinding" ? s.grind : null;
    this.placeRoot(grind, dt, s.state === "bailing" ? this.fallPlace(dt) : null);
    this.body.rotation.x = this.body.rotation.z = 0;
    this.animate(dt);
    this.look.update(dt, s.watched, this.root);
    if (this.look.weight > MIN_WEIGHT) this.avatar.look(this.look.gaze, this.look.weight);
    this.keepSkatesAboveGround(dt);
    this.leanBody(grind, dt);
  }

  /**
   * Il personaggio sullo skater. Anche nel grind chi arriva in fakie resta in fakie: girarsi sarebbe un altro trick. Nei groove invece
   * sta di traverso, con il petto o la schiena verso l'ostacolo: entrando e uscendo fa due quarti di giro nello stesso verso.
   */
  private placeRoot(grind: GrindContact | null, dt: number, fall: FallPlace | null): void {
    const s = this.skater;
    const chest = grind?.chest ?? null; // solo nei groove, dove il corpo è di traverso alla curva
    const { position, ahead: along } = grind
      ? stanceOnRail(grind.rail, grind.s, grind.speed >= 0 !== (s.fakie && !chest) ? 1 : -1, grind.base.contacts)
      : (fall ?? { position: s.feet, ahead: s.heading });
    const beside = Vector3.Cross(fall?.up ?? s.up, along).normalize();
    const right = chest ? along.scale(chest === "right" ? -1 : 1) : beside;
    const ahead = chest ? beside.scale(chest === "right" ? 1 : -1) : along;
    const rotation = Quaternion.RotationQuaternionFromAxis(right, Vector3.Cross(ahead, right).normalize(), ahead);
    // in fakie la destra della marcia è la sinistra del corpo; nei groove conta com'era girato al contatto (grindClip)
    if (grind) this.bodyObstacle = s.fakie ? opposite(grind.obstacle) : grind.obstacle;
    if (grind) position.addInPlace(restOnTube(grind.rail, beside, s.up, chest ? grind.obstacle : this.bodyObstacle));
    if (grind !== this.grind || fall?.starting) {
      const leaving = this.grind?.chest && !grind && !fall ? this.grind.obstacle : null; // si esce da un groove
      this.startSettling(position, rotation, dt, leaving);
      this.grind = grind;
    }
    const { shift, axis, angle } = this.settling;
    this.settling.time += dt;
    const u = Math.min(1, this.settling.time / SETTLE_TIME);
    const left = 1 - u * u * (3 - 2 * u);
    this.root.position.copyFrom(position).addInPlace(shift.scale(left));
    Quaternion.RotationAxis(axis, angle * left).multiplyToRef(rotation, this.root.rotationQuaternion!);
  }

  /**
   * Dove e come sta il corpo in una caduta animata: girato come i pattini al contatto, anche di traverso alla marcia, e
   * inclinato come la superficie su cui scivola.
   */
  private fallPlace(dt: number): FallPlace {
    const s = this.skater;
    const starting = this.falling === null;
    this.falling ??= { ahead: s.heading.clone(), up: s.up.clone(), lift: 0, grounded: false };
    const f = this.falling;
    const radius = s.tuning.collision.wheelRadius;
    const ground = groundUnderFall(s.world, s.position.subtract(f.up.scale(radius)), f.ahead, f.up);
    const blend = starting && ground ? 1 : 1 - Math.exp(-dt / FALL_TILT_TIME);
    f.grounded = ground !== null;
    f.up = Vector3.Lerp(f.up, ground?.normal ?? Vector3.Up(), blend).normalize();
    const lift = ground?.lift ?? 0;
    f.lift += (lift - f.lift) * (lift > f.lift ? Math.min(1, 3 * blend) : blend); // si alza in fretta, prima che i pattini affondino
    if (ground && s.fall?.cause === "balance") f.ahead = turnDownhill(f.ahead, f.up, FALL_TURN_SPEED * dt);
    const right = Vector3.Cross(f.up, f.ahead).normalize();
    return { position: s.position.add(f.up.scale(f.lift - radius)), ahead: Vector3.Cross(right, f.up), up: f.up, starting };
  }

  /** La simulazione aggancia e lascia la curva in un istante: il corpo parte da dov'era e ci arriva piano. */
  private startSettling(position: Vector3, rotation: Quaternion, dt: number, leavingGroove: Side | null): void {
    const shift = this.root.position.add(this.skater.velocity.scale(dt)).subtract(position);
    if (shift.length() > SETTLE_MAX) {
      this.settling.time = Number.POSITIVE_INFINITY;
      return;
    }
    const turn = this.root.rotationQuaternion!.multiply(Quaternion.Inverse(rotation)).normalize();
    const half = Math.acos(Math.min(1, Math.max(-1, turn.w)));
    let angle = 2 * half;
    let axis = angle > 1e-3 ? new Vector3(turn.x, turn.y, turn.z).normalize() : Vector3.Up();
    if (angle > Math.PI) [angle, axis] = [2 * Math.PI - angle, axis.negate()];
    if (leavingGroove) {
      // lo scarto è all'indietro rispetto al giro che resta da fare
      const upright = Math.sign(Vector3.Dot(axis, this.skater.up)) || 1;
      angle = -upright * exitTurn(-upright * angle, leavingGroove);
    }
    Object.assign(this.settling, { time: 0, shift, axis, angle });
  }

  /**
   * Equilibrio positivo = pende a destra della marcia, che in fakie è la sinistra del corpo e in un groove è davanti o dietro.
   * Pende il corpo, non i pattini: quelli restano appoggiati all'ostacolo.
   */
  private leanBody(grind: GrindContact | null, dt: number): void {
    const { lean } = this;
    if (grind) {
      const amount = grind.balance.value * GRIND_LEAN;
      lean.right = grind.chest ? 0 : amount * (this.skater.fakie ? -1 : 1);
      lean.ahead = grind.chest ? amount * (grind.chest === "right" ? 1 : -1) : 0;
    } else {
      const left = Math.exp(-dt / ANIMATION_TUNING.takeoffFade);
      lean.right *= left;
      lean.ahead *= left;
    }
    if (Math.hypot(lean.right, lean.ahead) > 1e-3) {
      this.avatar.keepingFeet(() => {
        this.body.rotation.x = lean.ahead;
        this.body.rotation.z = -lean.right;
      });
    }
  }

  /** Fondendo due pose, le gambe possono allungarsi più di tutte e due: il corpo si alza di quanto i pattini affonderebbero. */
  private keepSkatesAboveGround(dt: number): void {
    const s = this.skater;
    const lift = this.body.position.y;
    this.body.position.y = 0;
    if (s.state === "rolling") this.body.position.y = Math.max(0, -this.avatar.skateHeight(s.feet, s.up));
    else if (this.falling?.grounded) this.body.position.y = Math.max(0, -this.avatar.skateHeight(this.root.position, this.falling.up));
    else this.body.position.y = lift * Math.exp(-dt / ANIMATION_TUNING.fade); // staccandosi da terra torna a zero piano
  }

  private stepCrossover(dt: number): void {
    const s = this.skater;
    const clip = CLIPS.filter((c) => c.startsWith("crossover")).reduce((a, b) => (this.mixer.weights[b] > this.mixer.weights[a] ? b : a));
    const busy = s.drive.kind === "brake" || s.jumpCharge > 0 || this.sinceLanding < ANIMATION_TUNING.landHold;
    const phase = this.times[clip] / (this.avatar.duration(clip) || 1);
    this.crossover.update(dt, { rolling: s.state === "rolling", busy, speed: s.speed, turning: s.turning, groundNormalY: s.groundNormal.y }, phase);
  }

  private chooseClips(): ClipTargets {
    const s = this.skater;
    return chooseClips({
      state: s.state,
      fakie: s.fakie,
      speed: s.speed,
      maxPushSpeed: s.tuning.movement.maxPushSpeed,
      drive: s.drive,
      turning: s.turning,
      crossover: this.crossover.side,
      jumpCharge: s.jumpChargeRatio,
      spinCharge: s.spinCharge,
      spinRate: s.spinRate,
      spinLanded: this.spinLanded,
      sinceJump: this.sinceJump,
      sinceLanding: this.sinceLanding,
      obstacle: this.bodyObstacle,
      grind: s.grind?.base.id ?? null,
      grab: s.grab?.base.id ?? null,
      fall: s.fall,
    });
  }

  private animate(dt: number): void {
    const targets = this.chooseClips();
    const fromGroove = this.skater.fall?.cause === "balance" && this.skater.fall.onto !== undefined;
    for (const clip of FROM_START) {
      if (targets.weights[clip] && this.mixer.weights[clip] < RESTART_WEIGHT) this.times[clip] = 0;
    }
    this.mixer.update(dt, targets, targets.fade);
    const entries = this.mixer.leaving.map(({ clip, weight, time }) => ({ name: clip, weight, time }));
    for (const clip of CLIPS) {
      const weight = this.mixer.weights[clip];
      const duration = this.avatar.duration(clip);
      if (duration <= 0) continue;
      let t = this.times[clip] + dt * (targets.speeds[clip] ?? 1);
      if (this.falling && !this.falling.grounded) { // finché scende
        if (FROM_GRIND.has(clip)) t = Math.min(t, ANIMATION_TUNING.fallContact);
        else if (fromGroove && targets.weights[clip]) t = Math.min(t, ANIMATION_TUNING.grooveFallStart);
      }
      this.times[clip] = ONE_SHOT.has(clip) ? Math.min(t, duration) : t % duration;
      if (weight > MIN_WEIGHT) entries.push({ name: clip, weight, time: Math.max(0, this.times[clip]) });
    }
    this.avatar.pose(entries);
  }

  /** Il corpo diventa inerte nella posa attuale, con lo slancio della corsa e un giro in avanti. */
  private startRagdoll(): Ragdoll {
    const velocity = this.lastVelocity.scale(RAGDOLL_SPEED_KEPT);
    const flat = new Vector3(velocity.x, 0, velocity.z);
    const speed = flat.length();
    // si cade in avanti rispetto alla marcia: il corpo ruota attorno all'asse orizzontale perpendicolare
    const spin = speed > 0.1
      ? Vector3.Cross(Vector3.Up(), flat.scale(1 / speed)).scale(Math.min(RAGDOLL_TUMBLE_MAX, speed * RAGDOLL_TUMBLE))
      : Vector3.Zero();
    return new Ragdoll(this.scene, this.avatar.bones, velocity, spin);
  }
}
