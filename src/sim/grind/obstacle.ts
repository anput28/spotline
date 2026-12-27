import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { CollisionWorld } from "../skater/collisionWorld";

/** Un lato. Nella simulazione è rispetto alla marcia, nelle pose rispetto al corpo: in fakie è il contrario (`opposite`). */
export type Side = "left" | "right";

export function opposite(side: Side): Side {
  return side === "right" ? "left" : "right";
}

/** Sonda che cerca il piano dell'ostacolo accanto allo spigolo: distanza, raggio, partenza e arrivo rispetto allo spigolo (m). */
const PROBE = { aside: 0.12, radius: 0.02, from: 0.08, to: -0.01 };
/** Sotto questa velocità di traverso (m/s) e questo scarto dalla curva (m) non si arriva da nessun lato. */
const MIN_LATERAL_SPEED = 0.1;
const MIN_OFFSET = 0.01;

/** Come si arriva su un punto di una curva di grind. */
export interface Arrival {
  /** Il punto della curva. */
  edge: Vector3;
  /** Verso di marcia lungo la curva e asse verticale. */
  travel: Vector3;
  up: Vector3;
  feet: Vector3;
  velocity: Vector3;
  /** I pattini sono all'indietro rispetto alla marcia. */
  fakie: boolean;
}

/**
 * Da che parte della marcia c'è l'ostacolo (ADR 0016): dov'è il suo piano, il cemento del ledge o il deck dietro il coping.
 * Un rail isolato non ha un piano e vale il lato da cui si arriva: chi ci arriva da sinistra ha l'ostacolo a destra. Arrivando
 * dritti sopra il rail nessun lato è più giusto: si tiene l'ostacolo alla destra del corpo, col piede sinistro avanti (ADR 0012).
 */
export function obstacleSide(world: CollisionWorld, { edge, travel, up, feet, velocity, fakie }: Arrival): Side {
  const right = Vector3.Cross(up, travel).normalize();
  const solid = (side: number) => {
    const beside = edge.add(right.scale(side * PROBE.aside));
    return world.castSphere(beside.add(up.scale(PROBE.from)), beside.add(up.scale(PROBE.to)), PROBE.radius) !== null;
  };
  const [onLeft, onRight] = [solid(-1), solid(1)];
  if (onLeft !== onRight) return onRight ? "right" : "left";

  const speed = Vector3.Dot(velocity, right);
  if (Math.abs(speed) > MIN_LATERAL_SPEED) return speed > 0 ? "right" : "left";
  const offset = Vector3.Dot(edge.subtract(feet), right);
  if (Math.abs(offset) > MIN_OFFSET) return offset > 0 ? "right" : "left";
  return fakie ? "left" : "right";
}
