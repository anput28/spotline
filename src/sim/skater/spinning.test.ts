import { describe, expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { EventBus } from "../../core/events";
import type { SkaterEvents } from "./events";
import type { CollisionWorld } from "./collisionWorld";
import { Skater } from "./Skater";
import { angleBetween } from "./skaterMath";
import { createDefaultTuning, type SkatingTuning } from "./tuning";
import { DT, frame, run, SlopeWorld, spawn, TestWorld } from "./testSupport";

function setup(tuning: SkatingTuning = createDefaultTuning(), world: CollisionWorld = new TestWorld()) {
  const events = new EventBus<SkaterEvents>();
  const tricks: SkaterEvents["skater:air-trick"][] = [];
  const falls: SkaterEvents["skater:bail"][] = [];
  const landings: SkaterEvents["skater:land"][] = [];
  events.on("skater:land", (e) => landings.push(e));
  events.on("skater:air-trick", (e) => tricks.push(e));
  events.on("skater:bail", (e) => falls.push(e));
  return { skater: new Skater(world, tuning, spawn, events), tuning, tricks, falls, landings };
}

/** Avanza finché lo skater tocca terra (o cade). */
function untilLanding(skater: Skater, x = 0): void {
  for (let i = 0; i < 240 && skater.state === "airborne"; i++) skater.step(DT, frame({ x }));
}

/** In volo a 5 m/s verso +z, appena staccato in avanti o in fakie, con i pattini poi girati di `degrees`. */
function flying(degrees: number, fakie = false, speed = 5, assist = 0) {
  const s = setup();
  const { skater } = s;
  s.tuning.spin.assistAngle = assist;
  skater.heading = new Vector3(0, 0, fakie ? -1 : 1);
  skater.fakie = fakie;
  skater.velocity = new Vector3(0, 0, speed);
  skater.state = "airborne";
  skater.position = new Vector3(0, 8, 0);
  const seconds = Math.abs(degrees) / s.tuning.air.spinSpeed;
  const steps = Math.ceil(seconds / DT);
  for (let i = 0; i < steps; i++) skater.step(DT, frame({ x: (Math.sign(degrees) * seconds) / (steps * DT) }));
  untilLanding(skater);
  return s;
}

describe("nome dello spin (ADR 0016)", () => {
  it.each([
    { degrees: 180, fakie: false, trick: "180", lands: true },
    { degrees: -180, fakie: false, trick: "180", lands: true },
    { degrees: 360, fakie: false, trick: "360", lands: false },
    { degrees: 540, fakie: false, trick: "540", lands: true },
    { degrees: 180, fakie: true, trick: "Fakie 180", lands: false },
    { degrees: -360, fakie: true, trick: "Fakie 360", lands: true },
  ])("$degrees gradi, stacco in fakie $fakie: $trick, atterra in fakie $lands", ({ degrees, fakie, trick, lands }) => {
    const { skater, tricks } = flying(degrees, fakie);
    expect(tricks).toMatchObject([{ trick, landed: true }]);
    expect(skater.fakie).toBe(lands);
  });

  it("sotto il mezzo giro non ha nome", () => {
    expect(flying(0).tricks).toEqual([]);
    expect(flying(0, true).tricks).toEqual([]);
    expect(flying(30).tricks).toEqual([]);
    expect(flying(80, false, 7)).toMatchObject({ tricks: [], falls: [{ cause: "landing" }] });
  });

  it.each([{ degrees: 180, halfTurns: 1 }, { degrees: -360, halfTurns: -2 }, { degrees: 0, halfTurns: 0 }])("l'atterraggio dice i mezzi giri e da che parte ($degrees gradi)", ({ degrees, halfTurns }) => {
    expect(flying(degrees).landings).toMatchObject([{ halfTurns }]);
  });

  it("se si cade il nome arriva lo stesso, segnato come non riuscito", () => {
    const { tricks, falls } = flying(300, false, 7);
    expect(falls).toHaveLength(1);
    expect(tricks).toMatchObject([{ trick: "180", landed: false }]);
  });

  it.each([100, 130, 155, -155])("una rotazione non completata non conta: a %i gradi non c'è nessun 180", (degrees) => {
    // piano, così non cade: atterra di traverso, più vicino al fakie che all'avanti
    expect(flying(degrees, false, 3.2)).toMatchObject({ skater: { fakie: true }, tricks: [], landings: [{ halfTurns: 0 }] });
  });

  it.each([{ degrees: 230, trick: "180" }, { degrees: 330, trick: "180" }, { degrees: 400, trick: "360" }, { degrees: 510, trick: "360" }])("vale l'ultimo mezzo giro completato: a $degrees gradi è $trick", ({ degrees, trick }) => {
    expect(flying(degrees, false, 3.2).tricks).toMatchObject([{ trick }]);
  });

  it.each([
    { degrees: 160, trick: "180" },
    { degrees: -165, trick: "180" },
    { degrees: 200, trick: "180" },
    { degrees: 340, trick: "360" },
    { degrees: 520, trick: "540" },
  ])("con l'aiuto $degrees gradi diventano $trick, con i pattini dritti", ({ degrees, trick }) => {
    const { skater, tricks } = flying(degrees, false, 5, createDefaultTuning().spin.assistAngle);
    expect(tricks).toMatchObject([{ trick, landed: true }]);
    expect(Math.abs(skater.heading.x)).toBeLessThan(0.05);
  });

  it.each([{ degrees: 150, trick: null }, { degrees: 330, trick: "180" }])("a $degrees gradi mancano più di 20 gradi: l'aiuto non c'è e il giro non conta", ({ degrees, trick }) => {
    const { skater, tricks } = flying(degrees, false, 3.2, createDefaultTuning().spin.assistAngle);
    expect(tricks[0]?.trick ?? null).toBe(trick);
    expect(Math.abs(skater.heading.x)).toBeGreaterThan(0.45);
  });

  it.each([{ degrees: 180, trick: "180" }, { degrees: 210, trick: "180" }, { degrees: 370, trick: "360" }])("contro un muro di faccia contano solo i gradi fatti ($degrees)", ({ degrees, trick }) => {
    const { skater, tuning, tricks, falls } = setup(undefined, new TestWorld(4));
    tuning.air.spinSpeed = degrees * 2;
    skater.velocity = new Vector3(0, 0, 6);
    skater.state = "airborne";
    skater.position = new Vector3(0, 3, 0);
    run(skater, 0.5, frame({ x: 1 }));
    untilLanding(skater);
    expect(falls).toMatchObject([{ cause: "wall" }]);
    expect(tricks).toMatchObject([{ trick, landed: false }]);
  });

  it("chi lascia un bordo in fakie senza saltare stacca in fakie", () => {
    const { skater, tricks, tuning } = setup();
    skater.heading = new Vector3(0, 0, -1);
    skater.fakie = true;
    skater.velocity = new Vector3(0, 0, 5);
    skater.position = new Vector3(0, 2, 0); // il terreno è finito
    skater.step(DT, frame());
    expect(skater.state).toBe("airborne");
    run(skater, 180 / tuning.air.spinSpeed, frame({ x: 1 }));
    untilLanding(skater);
    expect(tricks).toMatchObject([{ trick: "Fakie 180", landed: true }]);
    expect(skater.fakie).toBe(false);
  });

  it("saltando appena dopo il bordo, la rotazione già fatta conta", () => {
    const { skater, tricks, tuning } = setup();
    tuning.spin.assistAngle = 0;
    skater.velocity = new Vector3(0, 0, 2);
    skater.position = new Vector3(0, 2, 0);
    skater.step(DT, frame());
    run(skater, 0.1, frame({ x: 1 })); // 54 gradi prima del salto
    skater.step(DT, frame({ x: 1 }, { jump: "released" }));
    run(skater, 0.25, frame({ x: 1 })); // in tutto circa 190
    untilLanding(skater);
    expect(tricks).toMatchObject([{ trick: "180", landed: true }]);
  });

  describe("sul quarter la marcia si inverte da sola: quel mezzo giro non è uno spin", () => {
    const normal = new Vector3(-0.9, 0.43, 0).normalize();
    function quarter(degrees: number, carve = 0, speed = 5) {
      const s = setup(undefined, new SlopeWorld(normal));
      const { skater, tuning } = s;
      const uphill = new Vector3(normal.y * Math.cos(carve), -normal.x * Math.cos(carve), Math.sin(carve));
      skater.up = normal.clone();
      skater.heading = uphill;
      skater.velocity = uphill.scale(speed);
      skater.lastGroundNormal = normal.clone();
      skater.position = normal.scale(tuning.collision.wheelRadius + 0.02);
      skater.state = "airborne";
      run(skater, degrees / tuning.air.spinSpeed, frame({ x: 1 }));
      untilLanding(skater);
      return s;
    }

    it("senza ruotare scende in fakie, senza nome", () => {
      expect(quarter(0)).toMatchObject({ skater: { state: "rolling", fakie: true }, tricks: [] });
    });

    it("salendo in diagonale, pochi gradi non diventano un 180", () => {
      for (const degrees of [9, 45]) expect(quarter(degrees, Math.PI / 4, 3).tricks).toEqual([]);
    });

    it("salendo in diagonale, un 180 completo conta anche se i pattini non sono dritti", () => {
      expect(quarter(185, 0.35).tricks).toMatchObject([{ trick: "180" }]);
    });

    it("con un 180 scende in avanti e legge 180", () => {
      expect(quarter(180)).toMatchObject({ skater: { state: "rolling", fakie: false }, tricks: [{ trick: "180", landed: true }] });
    });
  });
});

const FULL = 0.6; // carica piena, con un po' di margine (s)

/** In corsa a 6 m/s: carica il salto e lo spin per il tempo indicato, poi salta. Restituisce lo skater appena staccato. */
function jumpSpin({ charge = FULL, spin = FULL, x = 1, tuning = createDefaultTuning() } = {}) {
  const s = setup(tuning);
  s.skater.velocity = new Vector3(0, 0, 6);
  run(s.skater, charge - spin, frame({}, { jump: "down" }));
  run(s.skater, spin, frame({ x }, { jump: "down" }));
  s.skater.step(DT, frame({ x: spin > 0 ? x : 0 }, { jump: "released" }));
  expect(s.skater.state).toBe("airborne");
  return s;
}

/** Salta, aspetta `delay`, ruota per `hold` e atterra: il nome se è riuscito, altrimenti null. */
function attempt(options: Parameters<typeof jumpSpin>[0], delay: number, hold: number): string | null {
  const s = jumpSpin(options);
  run(s.skater, delay);
  for (let t = 0; t < hold - DT / 2 && s.skater.state === "airborne"; t += DT) s.skater.step(DT, frame({ x: options?.x ?? 1 }));
  untilLanding(s.skater);
  return s.tricks.find((e) => e.landed)?.trick ?? null;
}

describe("carica dello spin (ADR 0016)", () => {
  it("caricando il salto, sinistra e destra curvano molto meno", () => {
    const turned = (jump: "down" | undefined) => {
      const { skater } = setup();
      skater.velocity = new Vector3(0, 0, 6);
      run(skater, 0.5, frame({ x: 1 }, jump ? { jump } : {}));
      return angleBetween(skater.heading, new Vector3(0, 0, 1));
    };
    expect(turned("down")).toBeGreaterThan(1);
    expect(turned("down")).toBeLessThan(turned(undefined) * 0.3);
  });

  it("si accumula verso il lato tenuto e si scioglie lasciandolo; senza caricare il salto non c'è", () => {
    const { skater } = setup();
    skater.velocity = new Vector3(0, 0, 6);
    run(skater, 0.3, frame({ x: -1 }));
    expect(skater.spinCharge).toBe(0);
    run(skater, 0.25, frame({ x: -1 }, { jump: "down" }));
    expect(skater.spinCharge).toBeLessThan(-0.3);
    expect(skater.spinCharge).toBeGreaterThan(-0.7);
    run(skater, FULL, frame({ x: -1 }, { jump: "down" }));
    expect(skater.spinCharge).toBe(-1);
    run(skater, FULL, frame({}, { jump: "down" }));
    expect(skater.spinCharge).toBe(0);
  });

  it.each([1, -1])("allo stacco parte già in rotazione, e più veloce di chi non ha caricato (verso %i)", (x) => {
    const after = (spin: number) => {
      const { skater } = jumpSpin({ spin, x });
      const start = skater.heading.clone();
      run(skater, 0.2, frame({ x }));
      return angleBetween(start, skater.heading);
    };
    expect(after(FULL)).toBeGreaterThan(after(0) + 10);

    const { skater } = jumpSpin({ x });
    const before = skater.heading.clone();
    run(skater, 0.1); // direzione già lasciata
    const right = Vector3.Cross(Vector3.Up(), before);
    expect(Vector3.Dot(skater.heading, right) * x).toBeGreaterThan(0.05);
  });

  it("dopo il salto la carica è consumata", () => {
    const { skater } = jumpSpin();
    expect(skater.spinCharge).toBe(0);
    untilLanding(skater);
    run(skater, 0.1, frame({}, { jump: "down" }));
    skater.step(DT, frame({}, { jump: "released" }));
    const heading = skater.heading.clone();
    run(skater, 0.2);
    expect(angleBetween(heading, skater.heading)).toBeLessThan(1);
  });

  it("passato il bordo senza saltare la carica si perde", () => {
    const { skater } = setup();
    skater.velocity = new Vector3(0, 0, 6);
    run(skater, FULL, frame({ x: 1 }, { jump: "down" }));
    skater.position.y += 3;
    run(skater, 0.3, frame({}, { jump: "down" }));
    expect(skater.state).toBe("airborne");
    expect(skater.spinCharge).toBe(0);
  });
});

describe("aiuto allo spin (ADR 0016)", () => {
  /** Lascia la rotazione a `degrees` in un salto lungo e dice quanto mancava ai pattini per essere allineati alla marcia, al contatto. */
  function landingError(degrees: number, assist: number): number {
    const { skater, tuning } = setup();
    tuning.spin.assistAngle = assist;
    skater.velocity = new Vector3(0, 0, 1); // piano: non cade mai per la velocità di traverso
    skater.state = "airborne";
    skater.position = new Vector3(0, 3, 0);
    tuning.air.spinSpeed = degrees;
    run(skater, 0.5, frame({ x: 1 }));
    run(skater, 0.5 - DT);
    let heading = skater.heading.clone();
    while (skater.state === "airborne") {
      heading = skater.heading.clone();
      skater.step(DT, frame());
    }
    const off = angleBetween(heading, new Vector3(0, 0, 1));
    return Math.min(off, 180 - off);
  }

  it.each([165, 195, 345, 375])("a %i gradi completa fino al mezzo giro più vicino", (degrees) => {
    expect(landingError(degrees * 2, 0)).toBeCloseTo(15, 0);
    expect(landingError(degrees * 2, 20)).toBeLessThan(3);
  });

  it.each([155, 205, 335])("a %i gradi, oltre il limite, non interviene", (degrees) => {
    expect(landingError(degrees * 2, 20)).toBeCloseTo(25, 0);
  });

  it("agisce solo vicino all'atterraggio", () => {
    const { skater } = setup();
    skater.velocity = new Vector3(0, 0, 5);
    skater.state = "airborne";
    skater.position = new Vector3(0, 3, 0);
    run(skater, 160 / 540, frame({ x: 1 }));
    const heading = skater.heading.clone();
    run(skater, 0.15);
    expect(angleBetween(heading, skater.heading)).toBeLessThan(0.1);
  });

  it("non ferma chi sta ancora ruotando: passa dal mezzo giro e va avanti", () => {
    const { skater } = jumpSpin({ spin: 0 });
    let last = 0;
    while (skater.state === "airborne") {
      const before = skater.heading.clone();
      skater.step(DT, frame({ x: 1 }));
      if (skater.state === "airborne") last = angleBetween(before, skater.heading);
      expect(last).toBeGreaterThan(4);
    }
  });
});

describe("aiuto e salto subito dopo il bordo", () => {
  it("il salto ha tutto il suo aiuto, anche se prima del bordo ne era già servito un po'", () => {
    const { skater } = setup();
    skater.velocity = new Vector3(0, 0, 5);
    skater.position = new Vector3(0, 0.45, 0);
    skater.heading = new Vector3(Math.sin(0.3), 0, Math.cos(0.3));
    skater.state = "airborne";
    skater.coyoteTimer = 0.12;
    skater.spinAssisted = -0.3;
    skater.jumpCharge = 0.5;
    skater.step(DT, frame({}, { jump: "released" }));
    untilLanding(skater);
    expect(angleBetween(skater.heading, new Vector3(0, 0, 1))).toBeLessThan(3);
  });
});

describe("spin in piano (ADR 0016)", () => {
  /** Per quanto tempo si può sbagliare il rilascio della direzione e riuscire lo stesso (s). */
  const margin = (trick: string, options: Parameters<typeof jumpSpin>[0], delay = 0) => {
    let good = 0;
    for (let hold = 0; hold <= 1; hold += DT) if (attempt(options, delay, hold) === trick) good++;
    return good * DT;
  };

  it("il 360 riesce con comodo, anche senza caricare lo spin e partendo in ritardo", () => {
    expect(margin("360", { spin: 0 })).toBeGreaterThan(0.1);
    expect(margin("360", { spin: 0 }, 0.12)).toBeGreaterThan(0.1);
    expect(margin("360", { spin: FULL })).toBeGreaterThan(0.09);
  });

  it("il 540 riesce con carica piena, tenendo la direzione fino in fondo", () => {
    expect(attempt({}, 0, 1)).toBe("540");
    expect(attempt({ x: -1 }, 0, 1)).toBe("540");
  });

  it("il 540 non riesce senza carica dello spin, con mezza carica o con un salto meno alto", () => {
    expect(margin("540", { spin: 0 })).toBe(0);
    expect(margin("540", { spin: 0.25 })).toBe(0);
    expect(margin("540", { charge: 0.35, spin: 0.35 })).toBe(0);
  });

  it("il 540 vuole tempismo: con un attimo di ritardo o lasciando troppo presto non riesce", () => {
    expect(attempt({}, 0.12, 1)).not.toBe("540");
    expect(attempt({}, 0, 0.7)).not.toBe("540");
  });
});
