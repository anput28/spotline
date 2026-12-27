import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Side } from "../sim/grind/obstacle";
import type { PreparedRail } from "../sim/grind/rails";
import type { GrindContacts } from "../sim/tricks/catalog";

/** Con un solo pattino in appoggio il corpo segue il tratto di curva che gli sta sotto: metà della sua lunghezza (m). */
const SKATE_HALF = 0.12;

/**
 * Origine e direzione del personaggio, girato nel verso `facing` della curva, con i pattini in appoggio sulla curva: dove la pendenza cambia, il pattino davanti
 * è già sul tratto seguente. `contacts` viene dal catalogo dei grind. Oltre la fine la curva continua dritta.
 */
export function stanceOnRail(rail: PreparedRail, s: number, facing: 1 | -1, contacts: GrindContacts): { position: Vector3; ahead: Vector3 } {
  const at = (offset: number) => {
    const wanted = s + offset * facing;
    const { point, tangent } = rail.at(wanted);
    const beyond = rail.closed ? 0 : wanted - Math.min(Math.max(wanted, 0), rail.length);
    return point.add(tangent.scale(beyond));
  };
  const touching = Object.values(contacts);
  const [back, front] = [Math.min(...touching), Math.max(...touching)];
  const ahead = (touching.length > 1 ? at(front).subtract(at(back)) : at(back + SKATE_HALF).subtract(at(back - SKATE_HALF))).normalize();
  return { position: at(back).subtract(ahead.scale(back)), ahead };
}

/** Fino a questo scarto (rad) il corpo prende la via più corta, da qualunque parte sia. */
const SHORT_WAY = (2 * Math.PI) / 3;

/**
 * Quanto gira il corpo lasciando un groove (rad, positivo a destra): nello stesso verso in cui era entrato, cioè verso il lato
 * dell'ostacolo (ADR 0016). `shortest` è la via più corta: a giro d'entrata non ancora finito andrebbe dalla parte opposta.
 */
export function exitTurn(shortest: number, obstacle: Side): number {
  const side = obstacle === "right" ? 1 : -1;
  return shortest * side < -SHORT_WAY ? shortest + side * 2 * Math.PI : shortest;
}

/**
 * Un coping di metallo è un tubo con la linea di grind al centro, non in cima: il personaggio sale del suo raggio e si
 * scosta verso la rampa, perché il telaio passi accanto al tubo. `obstacle` è il lato rispetto al corpo, come `right`.
 */
export const COPING_REST = { up: 0.045, outward: 0.01 };

export function restOnTube(rail: PreparedRail, right: Vector3, up: Vector3, obstacle: Side): Vector3 {
  if (rail.source.kind !== "coping" || rail.surface !== "metal") return Vector3.Zero();
  return up.scale(COPING_REST.up).add(right.scale(obstacle === "right" ? -COPING_REST.outward : COPING_REST.outward));
}
