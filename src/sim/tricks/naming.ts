/** Varianti dedotte dal modo in cui lo skater arriva sull'ostacolo (docs/input-system.md). */
export interface GrindVariants {
  /** Arrivato all'indietro. */
  fakie: boolean;
  /** Ruotato dal lato opposto all'ostacolo. */
  alleyOop: boolean;
}

/** Nome a schermo di uno spin, es. "Fakie 180"; meno di mezzo giro non ha nome. */
export function spinName(takeoffFakie: boolean, halfTurns: number): string | null {
  if (halfTurns === 0) return null;
  return `${takeoffFakie ? "Fakie " : ""}${Math.abs(halfTurns) * 180}`;
}

/** Nome a schermo: varianti + grind base, es. "Fakie Alley-oop Soul". */
export function grindName(base: string, variants: GrindVariants): string {
  return [variants.fakie ? "Fakie" : null, variants.alleyOop ? "Alley-oop" : null, base].filter(Boolean).join(" ");
}
