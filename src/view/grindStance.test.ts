import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { PreparedRail } from "../sim/grind/rails";
import { loadGrindCatalog } from "../sim/tricks/catalog";
import { stanceOnRail } from "./grindStance";

const contactsOf = (id: string) => loadGrindCatalog().grinds.find((g) => g.id === id)!.contacts;
const IDS = loadGrindCatalog().grinds.map((g) => g.id);
const rail = (points: Vector3[]) => new PreparedRail({ name: "prova", surface: "metal", kind: "coping", points, closed: false });
const RADIUS = 1.5; // come gli angoli arrotondati del coping del Tombstoned
const STEP = Math.PI / 36;
const bend = rail(Array.from({ length: 19 }, (_, i) => new Vector3(RADIUS * (1 - Math.cos(i * STEP)), 0, RADIUS * Math.sin(i * STEP))));
/** Gradi tra due direzioni. */
const between = (a: Vector3, b: Vector3) => (Math.acos(Math.min(1, Vector3.Dot(a, b))) * 180) / Math.PI;

describe("il corpo su una curva di grind", () => {
  it.each(IDS)("%s: in curva ogni punto d'appoggio resta sulla curva, nei due versi", (id) => {
    for (const facing of [1, -1] as const) {
      for (let s = 0.8; s < 1.5; s += 0.05) {
        const { position, ahead } = stanceOnRail(bend, s, facing, contactsOf(id));
        for (const offset of Object.values(contactsOf(id))) expect(bend.nearest(position.add(ahead.scale(offset))).distance).toBeLessThan(0.012);
      }
    }
  });

  it("con un solo appoggio il pattino segue la curva sotto di sé, senza scatti da un tratto all'altro", () => {
    let before: Vector3 | null = null;
    for (let s = 0.8; s < 1.5; s += 0.02) {
      const { ahead } = stanceOnRail(bend, s, 1, contactsOf("makio"));
      const angle = (s + contactsOf("makio").back!) / RADIUS;
      expect(between(ahead, new Vector3(Math.sin(angle), 0, Math.cos(angle)))).toBeLessThan(3);
      if (before) expect(between(ahead, before)).toBeLessThan(2);
      before = ahead;
    }
  });

  it("oltre la fine la curva continua dritta", () => {
    const straight = rail([Vector3.Zero(), new Vector3(0, 0, 2)]);
    for (const id of IDS) {
      const { position, ahead } = stanceOnRail(straight, 2, 1, contactsOf(id));
      expect(Vector3.Distance(position, new Vector3(0, 0, 2))).toBeLessThan(1e-6);
      expect(ahead.z).toBeCloseTo(1);
    }
  });
});
