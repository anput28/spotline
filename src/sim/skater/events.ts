import type { SkaterStateName } from "./states/types";

/** Come finisce un grind: salto, fine della curva, stop per velocità troppo bassa, equilibrio perso. */
export type GrindEndCause = "jump" | "end" | "stall" | "balance";

/**
 * Perché si cade: atterraggio sbagliato, urto contro un ostacolo o equilibrio perso nel grind, da un lato della marcia. Nei groove
 * il corpo è di traverso, quindi quel lato è davanti o dietro: `onto` dice se cade in avanti (petto) o all'indietro (schiena).
 */
export type Fall = { cause: "landing" | "wall" } | { cause: "balance"; side: "left" | "right"; onto?: "chest" | "back" };

/** Eventi emessi dallo skater (ADR 0006): li ascoltano HUD, suoni, punteggio, animazioni. */
export interface SkaterEvents {
  /** Cambio di stato della macchina a stati. */
  "skater:state": { from: SkaterStateName; to: SkaterStateName };
  /** Salto da terra (o con il coyote time). */
  "skater:jump": { height: number };
  /** Atterraggio riuscito: verso, pulizia (pattini allineati), velocità dopo il contatto e mezzi giri con segno (positivi a destra). */
  "skater:land": { stance: "forward" | "fakie"; clean: boolean; speed: number; halfTurns: number };
  /** In volo la mano è arrivata al pattino: nome del grab. */
  "skater:grab": { trick: string };
  /**
   * Contatto con il terreno (o un muro) dopo almeno mezzo giro o una presa; un volo che finisce in un grind non lo emette. Nome a schermo
   * (es. "Fakie 360 Mute"), mezzi giri con segno (positivi a destra) e se è riuscito o si è caduti. Chi tocca terra con la presa ancora in
   * mano lo sa un attimo dopo, quando la lascia o cade.
   */
  "skater:air-trick": { trick: string; halfTurns: number; landed: boolean };
  /** Caduta, con la causa. */
  "skater:bail": Fall;
  /** Inizio di un grind: nome completo a schermo, verso in cui si grinda, mezzi giri con segno (positivi a destra) e se l'ultimo guardava l'ostacolo. */
  "skater:grind-start": { trick: string; base: string; surface: string; fakie: boolean; halfTurns: number; sighted: boolean };
  /** Fine di un grind: causa, durata (s) e distanza percorsa (m). */
  "skater:grind-end": { trick: string; cause: GrindEndCause; time: number; distance: number };
  /** Lo skater si è rialzato nell'ultimo punto sicuro. */
  "skater:respawn": Record<string, never>;
}
