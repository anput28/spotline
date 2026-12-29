import json from "../../../content/tricks/grabs.json" with { type: "json" }; // l'attributo e l'estensione .ts servono a Node (`npm run assets`)
import { type Direction, DIRECTIONS } from "./catalog.ts";

export interface GrabDefinition {
  readonly id: string;
  readonly name: string;
  readonly direction: Direction;
  /** Il grab ha una posa sola, usata anche in fakie; senza, ne ha una per verso. */
  readonly samePoseInFakie?: boolean;
}

/** Controlla i record del catalogo: campi, direzioni ammesse, id e direzioni duplicate, e che ci sia il grab neutro. */
export function validateGrabCatalog(value: unknown): string[] {
  const grabs = (value as { grabs?: unknown })?.grabs;
  if (!Array.isArray(grabs)) return ["grabs: attesa una lista"];
  const errors: string[] = [];
  const ids = new Set<unknown>();
  const directions = new Set<unknown>();
  grabs.forEach((g: Partial<Record<keyof GrabDefinition, unknown>>, i) => {
    const path = `grabs[${i}]`;
    if (typeof g.id !== "string" || !g.id) errors.push(`${path}.id: atteso un testo`);
    else if (ids.has(g.id)) errors.push(`${path}.id: ${g.id} già usato`);
    ids.add(g.id);
    if (typeof g.name !== "string" || !g.name) errors.push(`${path}.name: atteso un testo`);
    if (!DIRECTIONS.includes(g.direction as Direction)) errors.push(`${path}.direction: atteso ${DIRECTIONS.join(" | ")}`);
    else if (directions.has(g.direction)) errors.push(`${path}.direction: ${String(g.direction)} già usata`);
    directions.add(g.direction);
    if (g.samePoseInFakie !== undefined && typeof g.samePoseInFakie !== "boolean") errors.push(`${path}.samePoseInFakie: atteso true o false`);
  });
  if (!directions.has("neutral")) errors.push("grabs: manca quello neutro, usato dalle direzioni senza trick");
  return errors;
}

/** Catalogo dei grab (ADR 0016): in aria, il tasto Grab con una direzione sceglie la presa. */
export class GrabCatalog {
  readonly grabs: readonly GrabDefinition[];

  constructor(grabs: readonly GrabDefinition[]) {
    this.grabs = grabs; // non nei parametri: Node legge questo file togliendo solo i tipi
  }

  /** Il grab di una direzione; se non ne ha uno, quello neutro. */
  find(direction: Direction): GrabDefinition {
    return this.grabs.find((g) => g.direction === direction) ?? this.grabs.find((g) => g.direction === "neutral")!;
  }
}

/** Catalogo letto e validato da content/tricks/grabs.json. */
export function loadGrabCatalog(): GrabCatalog {
  const errors = validateGrabCatalog(json);
  if (errors.length > 0) throw new Error(`content/tricks/grabs.json non valido:\n${errors.join("\n")}`);
  return new GrabCatalog(json.grabs as GrabDefinition[]);
}
