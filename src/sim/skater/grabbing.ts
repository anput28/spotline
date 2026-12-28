import type { InputFrame } from "../../core/actions";
import { directionOf } from "../tricks/catalog";
import type { GrabDefinition } from "../tricks/grabs";
import type { Skater } from "./Skater";

/** Allo stacco le gambe prima si distendono: la mano parte solo dopo (s). */
const LEGS_OUT_TIME = 0.08;

/** Una presa in volo (ADR 0016): la mano ci mette un attimo ad arrivare al pattino, e solo da lì conta. */
export interface GrabHold {
  base: GrabDefinition;
  /** Da quanto la mano sta andando al pattino (s). */
  time: number;
  /** La mano è arrivata: la presa ha un nome, non cambia più e va lasciata prima di toccare terra. */
  arrived: boolean;
}

/** Quello che si è fatto in un volo: il nome a schermo, se ne ha uno, e i mezzi giri con segno. */
export interface AirTrick {
  trick: string | null;
  halfTurns: number;
}

/** Atterrato con la presa ancora in mano: quanto resta per lasciarla (s) e il trick che ne dipende. */
export interface LateGrab extends AirTrick {
  left: number;
}

/**
 * Il tasto Grab chiede la presa finché resta premuto, con l'ultima direzione data. Se era già premuto a terra
 * la presa comincia allo stacco. Chi chiede un grab rinuncia al grind chiesto prima.
 */
export function readGrabRequest(s: Skater, input: InputFrame): void {
  const { grab } = input.buttons;
  if (grab.pressed && s.state !== "bailing") {
    s.grabRequest = "neutral";
    s.grindRequest = null;
  }
  if (!grab.down) s.grabRequest = null;
  if (!s.grabRequest) return;
  const direction = directionOf(input.trick);
  if (direction !== "neutral") s.grabRequest = direction;
}

/** Un passo della presa in volo: comincia, arriva al pattino, si lascia. */
export function stepGrab(s: Skater, dt: number): void {
  s.airTime += dt;
  if (!s.grabRequest) {
    s.grab = null;
    return;
  }
  if (s.grab?.arrived || s.airTime < LEGS_OUT_TIME) return;
  const base = s.grabs.find(s.grabRequest);
  if (s.grab?.base !== base) s.grab = { base, time: 0, arrived: false };
  s.grab.time += dt;
  if (s.grab.time < s.tuning.grab.reachTime) return;
  s.grab.arrived = true;
  s.lastGrab = base.name;
  s.events.emit("skater:grab", { trick: base.name });
}

/** Toccata terra con la presa ancora in mano: chi la lascia entro la tolleranza ha chiuso il trick, gli altri cadono, anche se intanto escono da un bordo. */
export function settleLateGrab(s: Skater, dt: number): void {
  const late = s.lateGrab;
  if (!late) return;
  const fallen = s.state === "bailing"; // per altro, per esempio contro un muro
  const released = !s.grabRequest && !fallen;
  late.left -= dt;
  if (!released && !fallen && late.left > 0) return;
  s.lateGrab = null;
  if (!released && !fallen) s.bail({ cause: "landing" });
  announceAirTrick(s, late, released);
}

export function announceAirTrick(s: Skater, { trick, halfTurns }: AirTrick, landed: boolean): void {
  if (trick) s.events.emit("skater:air-trick", { trick, halfTurns, landed });
}
