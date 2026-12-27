import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { obstacleSide, type Side } from "../grind/obstacle";
import type { RailQuery } from "../grind/rails";
import { seesObstacle } from "../tricks/naming";
import type { Skater } from "./Skater";
import { DEG_TO_RAD, signedAngle } from "./skaterMath";
import { canSnap, railUp } from "./states/grinding";

/** Fin dove (s) si segue la traiettoria per sapere su quale ostacolo si sta arrivando, e il passo più lungo (s). */
const HORIZON = 1.5;
const MAX_STEP = 0.25;
/** Guarda un po' più avanti di dove toccherà (m). */
const LOOK_AHEAD = 1;
/** Sotto questa rotazione non è uno spin. */
const MIN_SPIN = 5 * DEG_TO_RAD;

/** L'ostacolo che lo skater guarda mentre ruota: un punto della curva, e da che parte della marcia sta. */
export interface Watched {
  readonly point: Vector3;
  readonly obstacle: Side;
}

/**
 * Ruotando verso una curva di grind lo skater la guarda, se il mezzo giro in corso gli fa passare il petto davanti all'ostacolo:
 * è la stessa regola che distingue alley-oop e truespin nel nome (ADR 0016).
 */
export function watchObstacle(s: Skater): Watched | null {
  if (Math.abs(s.airSpin) < MIN_SPIN) return null;
  const arrival = predictContact(s);
  if (!arrival) return null;

  const { query, velocity, feet, time } = arrival;
  const along = Math.sign(velocity.dot(query.tangent));
  const travel = query.tangent.scale(along);
  const up = railUp(query.tangent);
  const halfTurn = decidingHalfTurn(s, travel, up, time);
  if (halfTurn === 0) return null;
  const endsFakie = s.takeoffFakie !== (halfTurn % 2 === 1);
  const obstacle = obstacleSide(s.world, { edge: query.point, travel, up, feet, velocity, fakie: endsFakie });
  if (!seesObstacle(s.airSpin, endsFakie, obstacle)) return null;
  return { point: query.rail.at(query.s + along * LOOK_AHEAD).point, obstacle };
}

/**
 * Quale mezzo giro decide lo sguardo: quello in corso, ma non oltre l'ultimo che conterà nel nome continuando a ruotare così fino
 * al contatto. Zero se la rotazione è troppo corta per averne uno. I mezzi giri si misurano rispetto alla curva: arrivando in
 * diagonale i pattini allo stacco sono già un po' girati.
 */
function decidingHalfTurn(s: Skater, travel: Vector3, up: Vector3, time: number): number {
  const offAxis = signedAngle(s.takeoffFakie ? travel.negate() : travel, s.heading, up);
  const direction = Math.sign(s.airSpin);
  const turned = direction * (offAxis + 2 * Math.PI * Math.round((s.airSpin - offAxis) / (2 * Math.PI)));
  const atContact = turned + direction * s.spinRate * time;
  const current = Math.max(1, Math.ceil(turned / Math.PI));
  return Math.max(0, Math.min(current, Math.round(atContact / Math.PI)));
}

/** Dove, quando (s) e come la traiettoria raggiunge la prima curva. Salendo conta solo se il grind è già chiesto: chi salta via da una curva ce l'ha ancora vicina. */
function predictContact(s: Skater): { query: RailQuery; velocity: Vector3; feet: Vector3; time: number } | null {
  const start = s.feet;
  const { snapDistance } = s.tuning.grind;
  let step = 0;
  for (let time = 0; time <= HORIZON; time += step) {
    const velocity = s.velocity.add(s.gravity.scale(time));
    const feet = start.add(s.velocity.scale(time)).addInPlace(s.gravity.scale((time * time) / 2));
    const query = s.rails.nearest(feet, Number.POSITIVE_INFINITY);
    if (!query) return null;
    const asked = velocity.y <= 0 || s.grindRequest !== null;
    if (asked && query.distance <= snapDistance && canSnap(s, query, feet, velocity)) return { query, velocity, feet, time };
    // lontano dalle curve si va avanti di quanto manca alla più vicina, vicino a passi corti: così non se ne salta nessuna
    const fastest = velocity.length() + s.gravityAcceleration * MAX_STEP;
    step = Math.min(MAX_STEP, Math.max(snapDistance / 4, query.distance - snapDistance) / fastest);
  }
  return null;
}
