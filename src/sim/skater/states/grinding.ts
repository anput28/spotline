import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Balance } from "../../grind/balance";
import { obstacleSide, opposite, type Side } from "../../grind/obstacle";
import type { PreparedRail, RailQuery } from "../../grind/rails";
import type { GrindDefinition } from "../../tricks/catalog";
import { grindName, seesObstacle } from "../../tricks/naming";
import { WORLD_UP } from "../constants";
import type { GrindEndCause } from "../events";
import type { Skater } from "../Skater";
import { nearestHalfTurns, signedAngle } from "../skaterMath";
import type { SkaterStateBehavior } from "./types";

/** Si aggancia solo arrivando dall'alto o quasi: piedi al massimo così sotto la curva (m). */
const SNAP_BELOW_TOLERANCE = 0.1;
/** Attrito sul grind per superfici senza valori in surfaces.json (m/s²). */
const DEFAULT_GRIND_FRICTION = 1;
/** Spinta laterale con cui si scende dalla curva fermandosi o cadendo (m/s). */
const DROP_OFF_SPEED = 1.2;
/** Lo stesso cadendo da un groove verso il vuoto: i pattini sono di traverso, e più piano le punte o i talloni attraverserebbero l'ostacolo (m/s). */
const GROOVE_FALL_SPEED = 2.2;

/** Il grind in corso: dove si è sulla curva, con che velocità, equilibrio e nome del trick. */
export interface GrindContact {
  /** Il grind del catalogo: decide la posa e quanto è instabile. */
  readonly base: GrindDefinition;
  readonly rail: PreparedRail;
  /** Distanza percorsa lungo la curva (m). */
  s: number;
  /** Velocità lungo la curva (m/s), con segno: positiva nel verso crescente di `s`. */
  speed: number;
  readonly balance: Balance;
  /** Lato dell'ostacolo rispetto alla marcia, cercato all'aggancio: vale per il nome e per la posa (ADR 0016). */
  readonly obstacle: Side;
  /**
   * Solo nei groove, dove il corpo è di traverso: da che parte della marcia è il petto. Verso l'ostacolo in frontside (pattini in
   * avanti al contatto), dalla parte opposta in backside (all'indietro).
   */
  readonly chest: Side | null;
  /** Nome completo a schermo, es. "Alley-oop Soul". */
  readonly trick: string;
  time: number;
  distance: number;
}

/** Sul grind (ADR 0007): si scorre lungo la curva, si tiene l'equilibrio, si esce saltando. */
export const grinding: SkaterStateBehavior = {
  name: "grinding",

  step(s, dt, input) {
    const c = s.grind;
    if (!c) {
      s.setState("airborne");
      return;
    }
    const here = c.rail.at(c.s);

    // Gravità lungo la curva e attrito della superficie (più l'aria)
    c.speed += Vector3.Dot(s.gravity, here.tangent) * dt;
    const friction = s.surfaces[c.rail.surface as keyof typeof s.surfaces]?.grindFriction ?? DEFAULT_GRIND_FRICTION;
    const deceleration = (friction + s.tuning.movement.airDrag * c.speed * c.speed) * dt;
    c.speed = Math.sign(c.speed) * Math.max(0, Math.abs(c.speed) - deceleration);

    // Equilibrio: sinistra/destra correggono
    c.balance.step(dt, input.move.x, c.speed, s.tuning.balance);
    if (c.balance.fallen) {
      dropOff(s, c, "balance");
      return;
    }

    // Uscita con salto (caricato tenendo premuto)
    if (input.buttons.jump.down) s.jumpCharge = Math.min(s.jumpCharge + dt, s.tuning.jump.chargeTime);
    if (input.buttons.jump.released) {
      endGrind(s, c, "jump");
      s.jump(s.up);
      return;
    }

    if (Math.abs(c.speed) < s.tuning.grind.stopSpeed) {
      dropOff(s, c, "stall");
      return;
    }

    // Avanzamento lungo la curva
    c.s += c.speed * dt;
    c.time += dt;
    c.distance += Math.abs(c.speed) * dt;
    const past = c.rail.isPastEnd(c.s);
    placeOnRail(s, c.rail.at(c.s), c.speed, s.fakie);
    if (past) {
      endGrind(s, c, "end");
      s.leaveGround();
    }
  },
};

/** Se da una curva abbastanza vicina ci si può agganciare: dall'alto o quasi, e con abbastanza velocità lungo la curva. */
export function canSnap(s: Skater, query: RailQuery, feet: Vector3, velocity: Vector3): boolean {
  return feet.y >= query.point.y - SNAP_BELOW_TOLERANCE && Math.abs(Vector3.Dot(velocity, query.tangent)) >= s.tuning.grind.minSpeed;
}

/**
 * Prova ad agganciare lo skater a una curva di grind, se il giocatore l'ha chiesto e una
 * curva è abbastanza vicina (ADR 0007).
 * @returns true se il grind è iniziato
 */
export function tryStartGrind(s: Skater, dt: number): boolean {
  const request = s.grindRequest;
  if (!request) return false;
  const definition = s.catalog.find(request.family, request.direction, request.page);
  if (!definition) return false;

  const { snapDistance } = s.tuning.grind;
  const feet = s.feet;
  const query =
    s.rails.nearest(feet, snapDistance) ?? s.rails.nearest(feet.add(s.velocity.scale(dt)), snapDistance);
  if (!query || !canSnap(s, query, feet, s.velocity)) return false;
  const along = Vector3.Dot(s.velocity, query.tangent);

  const travel = query.tangent.scale(Math.sign(along));
  const fakie = s.speed > 0.5 ? Vector3.Dot(s.heading, travel) < 0 : s.fakie;
  const up = railUp(query.tangent);
  const obstacle = obstacleSide(s.world, { edge: query.point, travel, up, feet, velocity: s.velocity, fakie });
  // il verso dei pattini al contatto comanda: la curva completa la rotazione, quindi conta il mezzo giro coerente più vicino
  const rotation = s.airSpin + signedAngle(s.heading, fakie ? travel.negate() : travel, up);
  const halfTurns = nearestHalfTurns(rotation, s.takeoffFakie !== fakie);
  const sighted = seesObstacle(halfTurns, fakie, obstacle);
  const groove = definition.family === "groove";
  const contact: GrindContact = {
    base: definition,
    rail: query.rail,
    s: query.s,
    speed: along,
    balance: new Balance(s.random, definition.level, s.tuning.balance.entryKick, groove && fakie),
    obstacle,
    chest: groove ? (fakie ? opposite(obstacle) : obstacle) : null,
    trick: grindName(definition, { takeoffFakie: s.takeoffFakie, halfTurns, sighted }),
    time: 0,
    distance: 0,
  };

  s.grind = contact;
  s.grindRequest = null;
  s.fakie = fakie;
  s.jumpCharge = 0;
  placeOnRail(s, query, along, fakie);
  s.setState("grinding");
  s.events.emit("skater:grind-start", { trick: contact.trick, base: definition.name, surface: query.rail.surface, fakie, halfTurns, sighted });
  return true;
}

/**
 * Destra della marcia sul grind: l'equilibrio positivo pende da questo lato. La camera segue
 * la marcia, quindi è anche la destra sullo schermo (e lo stick a destra corregge verso destra).
 */
export function travelRight(s: Skater, c: GrindContact): Vector3 {
  const travel = c.rail.at(c.s).tangent.scale(c.speed >= 0 ? 1 : -1);
  return Vector3.Cross(s.up, travel).normalize();
}

/** Asse verticale sulla curva: perpendicolare alla curva, verso l'alto (anche sui rail inclinati). */
export function railUp(tangent: Vector3): Vector3 {
  const up = WORLD_UP.subtract(tangent.scale(Vector3.Dot(WORLD_UP, tangent)));
  return up.length() > 1e-6 ? up.normalize() : WORLD_UP.clone();
}

/** Piedi sulla curva, pattini lungo la curva nel verso di arrivo (avanti o fakie). */
function placeOnRail(s: Skater, at: { point: Vector3; tangent: Vector3 }, speed: number, fakie: boolean): void {
  const up = railUp(at.tangent);
  const travel = at.tangent.scale(speed >= 0 ? 1 : -1);
  s.up = up;
  s.groundNormal = up.clone();
  s.position = at.point.add(up.scale(s.tuning.collision.wheelRadius));
  s.velocity = at.tangent.scale(speed);
  s.heading = fakie ? travel.negate() : travel;
}

/**
 * Uscendo da un groove il corpo completa il giro cominciato entrando (ADR 0016): dal frontside si esce in fakie, dal backside in
 * avanti. Va fatto prima di staccare: il volo comincia già in quel verso, così il mezzo giro non conta come spin.
 */
function endGrind(s: Skater, c: GrindContact, cause: GrindEndCause): void {
  if (c.chest && cause !== "balance") {
    s.fakie = !s.fakie;
    s.heading = s.heading.negate();
  }
  s.grind = null;
  s.grindRequest = null;
  s.events.emit("skater:grind-end", { trick: c.trick, cause, time: c.time, distance: c.distance });
}

/** Si scende dalla curva dal lato in cui si pende: fermandosi (stall) o cadendo (equilibrio perso). */
function dropOff(s: Skater, c: GrindContact, cause: "stall" | "balance"): void {
  const side = c.balance.value >= 0 ? "right" : "left";
  const speed = c.chest && cause === "balance" && side !== c.obstacle ? GROOVE_FALL_SPEED : DROP_OFF_SPEED;
  const push = travelRight(s, c).scale(side === "right" ? speed : -speed);
  if (cause === "balance" && c.chest) s.heading = travelRight(s, c).scale(c.chest === "right" ? 1 : -1); // si cade di traverso, com'era il corpo
  endGrind(s, c, cause);
  if (cause === "stall") s.leaveGround();
  else s.bail({ cause, side, ...(c.chest && { onto: side === c.chest ? "chest" : "back" }) });
  s.velocity.addInPlace(push);
}
