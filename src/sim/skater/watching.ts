import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { obstacleSide, type Side } from "../grind/obstacle";
import type { RailQuery } from "../grind/rails";
import { seesObstacle } from "../tricks/naming";
import type { Skater } from "./Skater";
import { DEG_TO_RAD } from "./skaterMath";
import { canSnap, railUp } from "./states/grinding";

/** Fin dove (s) e ogni quanto (s) si segue la traiettoria per sapere su quale ostacolo si sta arrivando. */
const HORIZON = 1.5;
const STEP = 0.05;
/** Guarda un po' più avanti di dove toccherà (m). */
const LOOK_AHEAD = 1;
/** Sotto questa rotazione non è uno spin; finito un mezzo giro, quello dopo comincia solo oltre questi gradi in più. */
const MIN_SPIN = 5 * DEG_TO_RAD;
const OVERSHOOT = 45 * DEG_TO_RAD;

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
  const spin = Math.abs(s.airSpin);
  if (spin < MIN_SPIN) return null;
  const arrival = predictArrival(s);
  if (!arrival) return null;

  const { rail, velocity, feet } = arrival;
  const along = Math.sign(velocity.dot(rail.tangent));
  const halfTurn = 1 + Math.floor(Math.max(0, spin - OVERSHOOT) / Math.PI);
  const endsFakie = s.takeoffFakie !== (halfTurn % 2 === 1);
  const obstacle = obstacleSide(s.world, { edge: rail.point, travel: rail.tangent.scale(along), up: railUp(rail.tangent), feet, velocity, fakie: endsFakie });
  if (!seesObstacle(s.airSpin, endsFakie, obstacle)) return null;
  return { point: rail.rail.at(rail.s + along * LOOK_AHEAD).point, obstacle };
}

/** La curva che la traiettoria raggiunge per prima. Salendo conta solo se il grind è già chiesto: chi salta via da una curva ce l'ha ancora vicina. */
function predictArrival(s: Skater): { rail: RailQuery; velocity: Vector3; feet: Vector3 } | null {
  const start = s.feet;
  for (let time = 0; time <= HORIZON; time += STEP) {
    const velocity = s.velocity.add(s.gravity.scale(time));
    if (velocity.y > 0 && !s.grindRequest) continue;
    const feet = start.add(s.velocity.scale(time)).addInPlace(s.gravity.scale((time * time) / 2));
    const rail = s.rails.nearest(feet, s.tuning.grind.snapDistance);
    if (rail && canSnap(s, rail, feet, velocity)) return { rail, velocity, feet };
  }
  return null;
}
