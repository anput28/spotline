import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { SphereHit } from "../collisionWorld";
import { FAKIE_MIN_SPEED, STEEP_NORMAL_Y, WORLD_UP } from "../constants";
import { applyFriction, sweep } from "../motor";
import { checkLanding, countHalfTurns, DEG_TO_RAD, LANDING_MIN_SPEED, type LandingCheck, projectOnPlane, rotateAround, signedAngle, tiltToward } from "../skaterMath";
import { type AirTrick, announceAirTrick, stepGrab } from "../grabbing";
import type { Skater } from "../Skater";
import { watchObstacle } from "../watching";
import { airTrickName } from "../../tricks/naming";
import { tryStartGrind } from "./grinding";
import type { SkaterStateBehavior } from "./types";

/** Fin dove si prevede la traiettoria in aria per l'aiuto all'atterraggio (s). */
const PREDICT_HORIZON = 1.5;
/** Passo della previsione (s): 15 shape cast al massimo per passo di simulazione. */
const PREDICT_STEP = 0.1;

/** In aria: gravità, spin, coyote time e buffer, inclinazione per l'atterraggio (ADR 0005). */
export const airborne: SkaterStateBehavior = {
  name: "airborne",

  enter(s) {
    startVertLaunch(s);
  },

  step(s, dt, input) {
    const { jump } = s.tuning;
    s.velocity.addInPlace(s.gravity.scale(dt));
    applyFriction(s, dt, 0);

    s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    s.bufferTimer = Math.max(0, s.bufferTimer - dt);

    // Salto concesso subito dopo aver lasciato il bordo (coyote time), anche se chiesto a terra e rimandato
    if (input.buttons.jump.released || s.pendingJump) {
      s.pendingJump = false;
      if (s.coyoteTimer > 0) {
        s.jump(s.lastGroundNormal);
        return;
      }
      s.bufferTimer = jump.bufferTime;
    }
    const charging = input.buttons.jump.down && s.coyoteTimer > 0;
    if (charging) s.chargeJump(dt, input.move.x);
    else s.spinCharge = 0; // bordo passato senza saltare

    // Mentre si carica ancora, sinistra e destra preparano lo spin invece di ruotare
    const side = charging ? 0 : input.move.x;
    spin(s, dt, side);
    const landing = predictLanding(s);
    orientForLanding(s, dt, landing);
    if (landing) assistSpin(s, dt, side, landing);
    s.watched = watchObstacle(s);
    stepGrab(s, dt);
    if (tryStartGrind(s, dt)) return;
    sweep(s, s.velocity.scale(dt), (hit) => land(s, hit));
  },
};

/** Margine per gli arrotondamenti della simulazione sui gradi di uno spin. */
const ANGLE_SLACK = 1;
/** Entro questo scarto dalla marcia i pattini sono dritti (gradi). */
const STRAIGHT_YAW = 3;

/** Rotazione libera attorno al proprio asse; la carica la rende più veloce finché si tiene la direzione. */
function spin(s: Skater, dt: number, side: number): void {
  s.spinLaunch *= Math.exp(-launchFade(s, side) * dt);
  s.spinRate = side * s.tuning.air.spinSpeed * DEG_TO_RAD + s.spinLaunch;
  turn(s, s.spinRate * dt);
}

/** Con che rapidità si spegne la carica (1/s): per niente se la direzione è tenuta tutta dalla sua parte. */
function launchFade(s: Skater, side: number): number {
  return (1 - Math.max(0, side * Math.sign(s.spinLaunch))) / s.tuning.spin.launchFade;
}

function turn(s: Skater, angle: number): void {
  s.heading = rotateAround(s.heading, s.up, angle);
  s.airSpin += angle;
}

/**
 * Aiuto allo spin (ADR 0016): poco prima del contatto completa gli ultimi gradi verso il mezzo giro più vicino, distribuiti
 * nel tempo che manca. Conta dove arriverebbero i pattini se il giocatore continuasse così; se è troppo lontano non interviene.
 */
function assistSpin(s: Skater, dt: number, side: number, landing: PredictedLanding): void {
  if (landing.time > s.tuning.spin.assistTime) return;
  const left = Math.max(0, landing.time - dt); // la rotazione di questo passo è già fatta
  const fade = launchFade(s, side);
  const launched = s.spinLaunch * (fade > 0 ? (1 - Math.exp(-fade * left)) / fade : left);
  const coming = side * s.tuning.air.spinSpeed * DEG_TO_RAD * left + launched;

  const heading = tiltToward(s.up, s.heading, landing.normal, 1).heading;
  const travel = projectOnPlane(landing.velocity, landing.normal);
  // quasi fermi non c'è una marcia: vale il verso dei pattini allo stacco
  const aim = travel.length() < LANDING_MIN_SPEED ? -s.airSpin : signedAngle(heading, travel, landing.normal);
  const missing = aim - coming;
  const correction = missing - Math.round(missing / Math.PI) * Math.PI;
  if (Math.abs(s.spinAssisted + correction) > (s.tuning.spin.assistAngle + ANGLE_SLACK) * DEG_TO_RAD) return;
  const step = correction * Math.min(1, dt / Math.max(landing.time, dt));
  s.spinAssisted += step;
  turn(s, step);
}

/** Aiuto sul quarter: da una superficie quasi verticale si sale dritti e si ricade sulla rampa. */
function startVertLaunch(s: Skater): void {
  const n = s.lastGroundNormal;
  s.vertLaunch = s.tuning.air.vertAssist && n.y < STEEP_NORMAL_Y && s.velocity.y > 0;
  if (!s.vertLaunch) return;
  const outward = new Vector3(n.x, 0, n.z);
  if (outward.length() < 1e-6) return;
  outward.normalize();
  s.velocity.subtractInPlace(outward.scale(Vector3.Dot(s.velocity, outward)));
}

/**
 * Inclinazione in aria. Con l'aiuto all'atterraggio lo skater si inclina come la superficie
 * su cui sta per arrivare (piano, rampa, deck), finendo la rotazione al momento del contatto.
 * Senza una superficie in vista si raddrizza gradualmente, tranne nel ritorno sul quarter.
 * Qui si corregge solo l'inclinazione: alla direzione dei pattini pensa l'aiuto allo spin.
 */
function orientForLanding(s: Skater, dt: number, predicted: PredictedLanding | null): void {
  const { air } = s.tuning;
  let alpha = air.levelingRate > 0 ? 1 - Math.exp(-air.levelingRate * dt) : 0;
  let target: Vector3 | null = s.vertLaunch ? null : WORLD_UP;
  const landing = air.landingAssist ? predicted : null;
  if (landing) {
    target = landing.normal;
    alpha = Math.max(alpha, Math.min(1, dt / Math.max(landing.time, dt)));
  }
  if (!target || alpha <= 0) return;
  const tilted = tiltToward(s.up, s.heading, target, alpha);
  s.up = tilted.up;
  s.heading = tilted.heading;
}

/** La superficie su cui si sta per atterrare, tra quanto (s) e con che velocità. */
interface PredictedLanding {
  normal: Vector3;
  time: number;
  velocity: Vector3;
}

/** Segue la traiettoria balistica fino alla prima superficie. */
function predictLanding(s: Skater): PredictedLanding | null {
  const gravity = s.gravity;
  const radius = s.tuning.collision.wheelRadius;
  let position = s.position;
  let velocity = s.velocity;
  for (let time = 0; time < PREDICT_HORIZON; time += PREDICT_STEP) {
    const next = position.add(velocity.scale(PREDICT_STEP)).addInPlace(gravity.scale(0.5 * PREDICT_STEP * PREDICT_STEP));
    const hit = s.world.castSphere(position, next, radius);
    const arrivalVelocity = velocity.add(gravity.scale(PREDICT_STEP * (hit?.fraction ?? 1)));
    if (hit && Vector3.Dot(arrivalVelocity, hit.normal) < 0) {
      // Una parete quasi verticale è un arrivo solo nel ritorno sul quarter: altrimenti
      // ci si scivola contro, e lo skater resta dritto.
      if (hit.normal.y < STEEP_NORMAL_Y && !s.vertLaunch) return null;
      return { normal: hit.normal, time: time + hit.fraction * PREDICT_STEP, velocity: arrivalVelocity };
    }
    position = next;
    velocity = velocity.add(gravity.scale(PREDICT_STEP));
  }
  return null;
}

/**
 * Mezzi giri completati al contatto. Con i pattini dritti sulla marcia la rotazione è finita, anche se è partita un po' storta
 * e i gradi non tornano esatti: può mancare quanto l'aiuto. Di traverso, o contro un muro, contano solo i gradi fatti.
 */
function halfTurnsAt(s: Skater, check: LandingCheck, wall = false): number {
  const straight = !wall && Math.min(check.yaw, 180 - check.yaw) <= STRAIGHT_YAW;
  return countHalfTurns(s.airSpin, (ANGLE_SLACK + (straight ? s.tuning.spin.assistAngle : 0)) * DEG_TO_RAD);
}

/** Quello che si è fatto in questo volo. */
function airTrick(s: Skater, halfTurns: number): AirTrick {
  return { trick: airTrickName(s.takeoffFakie, halfTurns, s.lastGrab), halfTurns };
}

/** @returns true se lo skater si è fermato sulla superficie (atterraggio o caduta), false se ci scivola sopra */
function land(s: Skater, hit: SphereHit): boolean {
  const { landing, bail } = s.tuning;
  const holding = s.grab?.arrived ?? false;
  const check = checkLanding(s.up, hit.normal, s.heading, s.velocity, landing);

  if (check.outcome === "bail") {
    const into = -Vector3.Dot(s.velocity, hit.normal);
    const steep = hit.normal.y < STEEP_NORMAL_Y;
    // Contro una parete presa piano si scivola invece di cadere
    if (steep && into < bail.wallBailSpeed) {
      if (into > 0) s.velocity.addInPlace(hit.normal.scale(into));
      return false;
    }
    // Una parete presa di faccia è un ostacolo; il quarter su cui si torna già inclinati è un atterraggio
    const wall = steep && check.tilt > landing.maxTilt;
    const halfTurns = halfTurnsAt(s, check, wall);
    if (!wall) {
      s.velocity = projectOnPlane(s.velocity, hit.normal); // si scivola lungo la superficie
      if (s.speed > FAKIE_MIN_SPEED) s.fakie = check.yaw > 90;
    }
    s.bail({ cause: wall ? "wall" : "landing" });
    announceAirTrick(s, airTrick(s, halfTurns), false);
    return true;
  }

  const halfTurns = halfTurnsAt(s, check);
  s.velocity = projectOnPlane(s.velocity, hit.normal);
  s.groundNormal = hit.normal.clone();
  s.up = hit.normal.clone();
  const heading = projectOnPlane(s.heading, hit.normal);
  if (heading.length() > 1e-6) s.heading = heading.normalize();
  if (!check.clean) {
    // Pattini ruotati rispetto alla marcia: le ruote non scorrono di lato, quindi si
    // conserva solo la velocità nella direzione dei pattini (a 90° ci si ferma).
    s.velocity = s.heading.scale(Vector3.Dot(s.velocity, s.heading));
  }
  if (s.speed > FAKIE_MIN_SPEED) s.fakie = check.outcome === "fakie";
  if (s.bufferTimer > 0) {
    s.bufferTimer = 0;
    s.pendingJump = true;
  }
  s.sinceLanding = 0;
  s.setState("rolling");
  s.events.emit("skater:land", { stance: check.outcome, clean: check.clean, speed: s.speed, halfTurns });
  const done = airTrick(s, halfTurns);
  if (holding) s.lateGrab = { ...done, left: s.tuning.grab.landingTolerance }; // riuscito solo se la lascia subito
  else announceAirTrick(s, done, true);
  return true;
}
