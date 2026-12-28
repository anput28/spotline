import type { Side } from "../grind/obstacle";
import type { GrindDefinition } from "./catalog";

/** Come si è arrivati su un grind (ADR 0016, "Verso e nome"). */
export interface GrindVariants {
  /** Verso allo stacco. */
  takeoffFakie: boolean;
  /** Mezzi giri tra lo stacco e il contatto, con segno (positivi a destra). */
  halfTurns: number;
  /** Nell'ultimo mezzo giro il petto è passato davanti all'ostacolo. */
  sighted: boolean;
}

/** Nome a schermo di spin e grab fatti in un volo, es. "Fakie 360 Mute"; senza una presa e con meno di mezzo giro non c'è. */
export function airTrickName(takeoffFakie: boolean, halfTurns: number, grab: string | null): string | null {
  const words: string[] = [];
  if (halfTurns !== 0) words.push(`${Math.abs(halfTurns) * 180}`);
  if (grab) words.push(grab);
  if (words.length === 0) return null;
  return [...(takeoffFakie ? ["Fakie"] : []), ...words].join(" ");
}

/**
 * Guardando o alla cieca: se un mezzo giro fa passare il petto davanti all'ostacolo.
 * @param direction verso della rotazione, positivo a destra
 * @param endsFakie il mezzo giro finisce con i pattini all'indietro
 * @param obstacle lato dell'ostacolo rispetto alla marcia
 */
export function seesObstacle(direction: number, endsFakie: boolean, obstacle: Side): boolean {
  // girando a destra il petto passa a destra della marcia se si comincia in avanti, a sinistra se si comincia all'indietro
  const chest: Side = direction > 0 === endsFakie ? "right" : "left";
  return direction !== 0 && chest === obstacle;
}

/** Nome completo a schermo di un grind. */
export function grindName(grind: GrindDefinition, variants: GrindVariants): string {
  return grind.family === "groove" ? grooveGrindName(grind, variants) : soulGrindName(grind.name, variants);
}

/** Famiglia groove, es. "Fakie Backside Royale": decide il verso dei pattini al contatto, non se si guardava l'ostacolo. */
function grooveGrindName({ name, backsideName }: GrindDefinition, { takeoffFakie, halfTurns }: GrindVariants): string {
  const turns = Math.abs(halfTurns);
  const words: string[] = [];
  if (turns > 1) words.push(`${turns * 180}`);
  if (takeoffFakie) words.push("Fakie");
  const backside = takeoffFakie !== (turns % 2 === 1);
  words.push(backside ? (backsideName ?? `Backside ${name}`) : name);
  return words.join(" ");
}

/** Famiglia soul, es. "540 Alley-oop Soul". */
function soulGrindName(base: string, { takeoffFakie, halfTurns, sighted }: GrindVariants): string {
  const turns = Math.abs(halfTurns);
  const degrees = `${turns * 180}`;
  const words: string[] = [];
  if (turns % 2 === 1) {
    if (turns > 1) words.push(degrees);
    if (takeoffFakie) words.push(sighted ? "Half Cab" : "Fakie");
    else words.push(sighted ? "Alley-oop" : "Truespin");
  } else if (takeoffFakie) {
    if (turns > 2) words.push(degrees);
    words.push(turns === 0 ? "Zero Spin" : "Full Cab");
  } else if (turns > 0) words.push(degrees);
  return [...words, base].join(" ");
}
