import type { Side } from "../grind/obstacle";

/** Come si è arrivati su un grind (ADR 0016, "Verso e nome"). */
export interface GrindVariants {
  /** Verso allo stacco. */
  takeoffFakie: boolean;
  /** Mezzi giri tra lo stacco e il contatto, con segno (positivi a destra). */
  halfTurns: number;
  /** Nell'ultimo mezzo giro il petto è passato davanti all'ostacolo. */
  sighted: boolean;
}

/** Nome a schermo di uno spin, es. "Fakie 180"; meno di mezzo giro non ha nome. */
export function spinName(takeoffFakie: boolean, halfTurns: number): string | null {
  if (halfTurns === 0) return null;
  return `${takeoffFakie ? "Fakie " : ""}${Math.abs(halfTurns) * 180}`;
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

/** Nome a schermo di un grind della famiglia soul, es. "540 Alley-oop Soul". */
export function soulGrindName(base: string, { takeoffFakie, halfTurns, sighted }: GrindVariants): string {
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
