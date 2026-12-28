import { describe, expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { InputFrame } from "../../core/actions";
import { EventBus } from "../../core/events";
import { RailNetwork } from "../grind/rails";
import { GrindCatalog } from "../tricks/catalog";
import type { SkaterEvents } from "./events";
import { Skater } from "./Skater";
import { createDefaultTuning, type SkatingTuning } from "./tuning";
import type { CollisionWorld } from "./collisionWorld";
import { DT, frame, LedgeWorld, run, spawn, TestWorld } from "./testSupport";

const RAIL_Y = 0.5;
const metalRail = { name: "rail", surface: "metal", kind: "rail", points: [new Vector3(0, RAIL_Y, -3), new Vector3(0, RAIL_Y, 3)], closed: false };

/** Equilibrio senza disturbi: per provare scorrimento e uscite senza dipendere dal caso. */
function steadyTuning(): SkatingTuning {
  const tuning = createDefaultTuning();
  tuning.balance.disturbance = 0;
  tuning.balance.instability = 0;
  return tuning;
}

function setup(options: { tuning?: SkatingTuning; rail?: typeof metalRail; catalog?: GrindCatalog; world?: CollisionWorld } = {}) {
  const tuning = options.tuning ?? steadyTuning();
  const events = new EventBus<SkaterEvents>();
  const log: { type: string; payload: unknown }[] = [];
  events.on("skater:grind-start", (e) => log.push({ type: "start", payload: e }));
  events.on("skater:grind-end", (e) => log.push({ type: "end", payload: e }));
  events.on("skater:land", (e) => log.push({ type: "land", payload: e }));
  events.on("skater:air-trick", (e) => log.push({ type: "air-trick", payload: e }));
  const skater = new Skater(options.world ?? new TestWorld(), tuning, spawn, events, {
    rails: new RailNetwork([options.rail ?? metalRail]),
    catalog: options.catalog,
  });
  return { skater, tuning, log };
}

/** Lo skater in aria poco sopra il rail, in arrivo lungo +z. */
function approach(skater: Skater, velocity: Vector3, heading = new Vector3(0, 0, 1)): void {
  skater.state = "airborne";
  skater.heading = heading.normalize();
  skater.velocity = velocity;
  skater.position = new Vector3(0, RAIL_Y + 0.2 + skater.tuning.collision.wheelRadius, -2.5);
}

const start = (log: { type: string; payload: unknown }[]) => log.find((e) => e.type === "start")?.payload as SkaterEvents["skater:grind-start"];
const end = (log: { type: string; payload: unknown }[]) => log.find((e) => e.type === "end")?.payload as SkaterEvents["skater:grind-end"];

/** Catalogo di prova con più trick per famiglia, indipendente da quello del gioco. */
const CATALOG = new GrindCatalog([
  { id: "soul", name: "Soul", family: "soul", direction: "neutral", page: 1, level: 2, contacts: { back: 0 } },
  { id: "makio", name: "Makio", family: "soul", direction: "up", page: 1, level: 1, contacts: { back: 0 } },
  { id: "acid", name: "Acid", family: "soul", direction: "left", page: 1, level: 3, contacts: { back: 0 } },
  { id: "groove", name: "Groove", family: "groove", direction: "neutral", page: 1, level: 4, contacts: { back: 0 } },
]);
const [W, S, A, D] = [{ y: 1 }, { y: -1 }, { x: -1 }, { x: 1 }];

describe("scelta del trick (ADR 0016)", () => {
  /** Esegue un passo per ogni input lontano dal rail, poi arriva sul rail: restituisce il grind agganciato. */
  function choose(inputs: InputFrame[], after: InputFrame = frame()): string | undefined {
    const { skater, log } = setup({ catalog: CATALOG });
    approach(skater, new Vector3(0, 0, 5));
    skater.position.y += 1;
    for (const input of inputs) skater.step(DT, input);
    expect(skater.state).toBe("airborne");
    approach(skater, new Vector3(0, -1, 5));
    skater.step(DT, after);
    return start(log)?.base;
  }

  it("il grind lo sceglie la direzione del trick, non il movimento", () => {
    expect(choose([frame({ x: -1 }, { soul: "pressed" }, W)])).toBe("Makio");
    expect(choose([frame({ y: 1 }, { soul: "pressed" })])).toBe("Soul");
  });

  it("la direzione del trick non fa ruotare lo skater", () => {
    const { skater } = setup();
    approach(skater, new Vector3(0, 0, 5));
    run(skater, 0.1, frame({}, {}, A));
    expect(skater.heading.x).toBeCloseTo(0, 5);
  });

  it("si può dare o correggere finché il tasto è premuto, fino all'aggancio", () => {
    expect(choose([frame({}, { soul: "pressed" }), frame({}, { soul: "down" }, W)])).toBe("Makio");
    expect(choose([frame({}, { soul: "pressed" }, W), frame({}, { soul: "down" }, A)])).toBe("Acid");
    expect(choose([frame({}, { soul: "pressed" })], frame({}, { soul: "down" }, A))).toBe("Acid");
  });

  it("dopo il rilascio del tasto resta l'ultima", () => {
    expect(choose([frame({}, { soul: "pressed" }, W), frame({}, { soul: "released" }, A), frame({}, {}, A)])).toBe("Makio");
  });

  it("lasciare la direzione un attimo prima del tasto non la cancella", () => {
    expect(choose([frame({}, { soul: "pressed" }, W), frame({}, { soul: "down" }), frame({}, { soul: "released" })])).toBe("Makio");
  });

  it("nello stesso volo vale l'ultimo tasto premuto, anche con il primo ancora giù", () => {
    expect(choose([frame({}, { groove: "pressed" }), frame({}, { groove: "down", soul: "pressed" }, W)])).toBe("Makio");
    expect(choose([frame({}, { soul: "pressed" }, W), frame({}, { soul: "down", groove: "pressed" }), frame({}, { soul: "down" }, A)])).toBe("Groove");
  });

  it("la richiesta vale per un volo solo: un nuovo salto appena atterrati la azzera", () => {
    const { skater, log } = setup();
    skater.state = "airborne";
    skater.position = new Vector3(5, 0.3, 0); // lontano dal rail
    skater.velocity = new Vector3(0, -1, 5);
    skater.step(DT, frame({}, { soul: "pressed" }));
    skater.step(DT, frame({}, { jump: "released" })); // nel buffer: riparte appena tocca terra
    run(skater, 0.3);
    expect(skater.state).toBe("airborne");
    expect(skater.velocity.y).toBeGreaterThan(0);
    approach(skater, new Vector3(0, -1, 5));
    skater.step(DT, frame());
    expect(start(log)).toBeUndefined();
  });

  it("una direzione senza trick dà quello neutro della famiglia", () => {
    expect(choose([frame({}, { soul: "pressed" }, D)])).toBe("Soul");
    expect(choose([frame({}, { soul: "pressed" }, { x: -0.7, y: 0.7 })])).toBe("Soul");
  });
});

describe("grind Soul (ADR 0007)", () => {
  it("con il tasto in aria vicino al rail si aggancia: piedi sul rail, pattini lungo il rail", () => {
    const { skater, log } = setup();
    approach(skater, new Vector3(0, -1, 5));
    skater.step(DT, frame({}, { soul: "pressed" }));
    expect(skater.state).toBe("grinding");
    expect(skater.feet.y).toBeCloseTo(RAIL_Y, 3);
    expect(skater.feet.x).toBeCloseTo(0, 3);
    expect(Math.abs(skater.heading.z)).toBeCloseTo(1, 3);
    expect(start(log)).toMatchObject({ trick: "Soul", base: "Soul", surface: "metal", fakie: false, halfTurns: 0 });
  });

  it("senza il tasto ci passa sopra senza agganciarsi", () => {
    const { skater } = setup();
    approach(skater, new Vector3(0, -1, 5));
    run(skater, 0.3);
    expect(skater.state).not.toBe("grinding");
  });

  it("scorre fino alla fine del rail, ne esce in aria e atterra", () => {
    const { skater, log } = setup();
    approach(skater, new Vector3(0, 0, 5));
    skater.step(DT, frame({}, { soul: "pressed" }));
    run(skater, 1.5);
    expect(skater.state).not.toBe("grinding");
    expect(end(log)).toMatchObject({ trick: "Soul", cause: "end" });
    expect(end(log).distance).toBeGreaterThan(4);
    run(skater, 1);
    expect(skater.state).toBe("rolling");
    expect(skater.position.z).toBeGreaterThan(3);
  });

  it("saltando esce dal grind e atterra pulito", () => {
    const { skater, log } = setup();
    approach(skater, new Vector3(0, 0, 5));
    skater.step(DT, frame({}, { soul: "pressed" }));
    run(skater, 0.2);
    skater.step(DT, frame({}, { jump: "released" }));
    expect(skater.state).toBe("airborne");
    expect(skater.velocity.y).toBeGreaterThan(0);
    expect(end(log).cause).toBe("jump");
    run(skater, 1.5);
    expect(skater.state).toBe("rolling");
    expect(log.find((e) => e.type === "land")?.payload).toMatchObject({ clean: true });
  });

  it("il cemento frena più del metallo", () => {
    const loss = (surface: string) => {
      const { skater } = setup({ rail: { ...metalRail, surface } });
      approach(skater, new Vector3(0, 0, 5));
      skater.step(DT, frame({}, { soul: "pressed" }));
      run(skater, 0.5);
      return 5 - (skater.grind?.speed ?? 0);
    };
    expect(loss("concrete")).toBeGreaterThan(loss("metal") * 1.5);
  });

  it("troppo lento si ferma e scende dal rail", () => {
    const { skater, log } = setup();
    approach(skater, new Vector3(0, 0, 1.2));
    skater.step(DT, frame({}, { soul: "pressed" }));
    expect(skater.state).toBe("grinding");
    run(skater, 3);
    expect(end(log).cause).toBe("stall");
    expect(skater.state).toBe("rolling");
    expect(Math.abs(skater.position.x)).toBeGreaterThan(0.1); // sceso di lato, non sul rail
  });

  it("senza correggere l'equilibrio cade; correggendo arriva in fondo", () => {
    const fall = setup({ tuning: createDefaultTuning(), rail: { ...metalRail, points: [new Vector3(0, RAIL_Y, -3), new Vector3(0, RAIL_Y, 60)] } });
    approach(fall.skater, new Vector3(0, 0, 6));
    fall.skater.step(DT, frame({}, { soul: "pressed" }));
    run(fall.skater, 8);
    expect(end(fall.log).cause).toBe("balance");

    const held = setup({ tuning: createDefaultTuning() });
    approach(held.skater, new Vector3(0, 0, 6));
    held.skater.step(DT, frame({}, { soul: "pressed" }));
    for (let i = 0; i < 60 && held.skater.grind; i++) {
      held.skater.step(DT, frame({ x: -Math.sign(held.skater.grind.balance.value) }));
    }
    expect(end(held.log).cause).toBe("end");
  });

  it.each([
    { side: "right", push: 1, fakie: false },
    { side: "left", push: -1, fakie: false },
    { side: "right", push: 1, fakie: true },
    { side: "left", push: -1, fakie: true },
  ] as const)("perdendo l'equilibrio cade dal lato in cui pende, rispetto alla marcia ($side, fakie: $fakie)", ({ side, push, fakie }) => {
    const { skater } = setup({ tuning: createDefaultTuning() });
    approach(skater, new Vector3(0, 0, 5), new Vector3(0, 0, fakie ? -1 : 1));
    skater.step(DT, frame({}, { soul: "pressed" }));
    for (let i = 0; i < 120 && skater.grind; i++) skater.step(DT, frame({ x: push }));
    expect(skater.state).toBe("bailing");
    expect(skater.fall).toEqual({ cause: "balance", side });
    expect(skater.fakie).toBe(fakie);
    run(skater, 0.3);
    expect(Math.sign(skater.position.x)).toBe(push); // marcia verso +z: la destra è +x
  });

  it("il tasto premuto appena prima di toccare terra vale ancora per il buffer", () => {
    const curb = { ...metalRail, points: [new Vector3(0, 0.05, -3), new Vector3(0, 0.05, 3)] };
    const late = setup({ rail: curb });
    late.skater.state = "airborne";
    late.skater.position = new Vector3(0.6, 0.15 + late.skater.tuning.collision.wheelRadius, -2);
    late.skater.velocity = new Vector3(-1.5, -1, 4);
    late.skater.step(DT, frame({}, { soul: "pressed" })); // troppo lontano: resta la richiesta
    expect(late.skater.state).toBe("airborne");
    run(late.skater, 0.3);
    expect(late.skater.state).toBe("grinding");

    const tooLate = setup({ rail: curb });
    tooLate.skater.grindRequest = { family: "soul", direction: "neutral", page: 1 };
    tooLate.skater.sinceLanding = 1;
    tooLate.skater.position = new Vector3(0.1, tooLate.skater.tuning.collision.wheelRadius, -2);
    tooLate.skater.velocity = new Vector3(0, 0, 4);
    tooLate.skater.step(DT, frame());
    expect(tooLate.skater.state).toBe("rolling");
    expect(tooLate.skater.grindRequest).toBeNull();
  });
});

describe("verso e nome, famiglia soul (ADR 0016)", () => {
  const LEDGE_WIDTH = 0.8;
  const edge = { ...metalRail, surface: "concrete", kind: "ledge", points: [new Vector3(0, RAIL_Y, -5), new Vector3(0, RAIL_Y, 40)] };
  /** Un ledge lungo z con lo spigolo a x = 0 e il piano da un lato della marcia (che va verso +z: la destra è +x). */
  const ledge = (side: "right" | "left") => new LedgeWorld(RAIL_Y, side === "right" ? 0 : -LEDGE_WIDTH, side === "right" ? LEDGE_WIDTH : 0);

  /** Stacca lontano dallo spigolo, ruota in volo di `degrees` (positivi a destra) e ci cade sopra chiedendo il Soul. */
  function spinInto({ world, fakie, degrees, x = 0, lateral = 0, rail = edge, direction = {} }: { world?: CollisionWorld; fakie: boolean; degrees: number; x?: number; lateral?: number; rail?: typeof edge; direction?: { x?: number; y?: number } }) {
    const s = setup({ world, rail });
    const { skater, tuning } = s;
    tuning.spin.assistAngle = 0;
    skater.heading = new Vector3(0, 0, fakie ? -1 : 1);
    skater.fakie = fakie;
    skater.velocity = new Vector3(lateral, 0, 5);
    skater.position = new Vector3(x, RAIL_Y + 8, 0);
    skater.state = "airborne";
    const seconds = Math.abs(degrees) / tuning.air.spinSpeed;
    const steps = Math.ceil(seconds / DT);
    for (let i = 0; i < steps; i++) skater.step(DT, frame({ x: (Math.sign(degrees) * seconds) / (steps * DT) }));
    skater.step(DT, frame({}, { soul: "pressed" }, direction));
    for (let i = 0; i < 240 && skater.state === "airborne"; i++) skater.step(DT, frame());
    expect(skater.state).toBe("grinding");
    return s;
  }

  // Con l'ostacolo a destra. A sinistra è tutto allo specchio: stesso nome ruotando dall'altra parte.
  // In avanti, girando verso destra il petto passa davanti all'ostacolo; in fakie ci passa girando verso sinistra.
  const ROWS = [
    { fakie: false, degrees: 0, backward: false, trick: "Soul" },
    { fakie: false, degrees: 180, backward: true, trick: "Alley-oop Soul" },
    { fakie: false, degrees: -180, backward: true, trick: "Truespin Soul" },
    { fakie: false, degrees: 360, backward: false, trick: "360 Soul" },
    { fakie: false, degrees: -360, backward: false, trick: "360 Soul" },
    { fakie: false, degrees: 540, backward: true, trick: "540 Alley-oop Soul" },
    { fakie: false, degrees: -540, backward: true, trick: "540 Truespin Soul" },
    { fakie: true, degrees: 0, backward: true, trick: "Zero Spin Soul" },
    { fakie: true, degrees: -180, backward: false, trick: "Half Cab Soul" },
    { fakie: true, degrees: 180, backward: false, trick: "Fakie Soul" },
    { fakie: true, degrees: 360, backward: true, trick: "Full Cab Soul" },
    { fakie: true, degrees: -360, backward: true, trick: "Full Cab Soul" },
    { fakie: true, degrees: -540, backward: false, trick: "540 Half Cab Soul" },
    { fakie: true, degrees: 540, backward: false, trick: "540 Fakie Soul" },
  ];
  const bothSides = ROWS.flatMap((row) => [
    { ...row, side: "right" as const },
    { ...row, side: "left" as const, degrees: -row.degrees },
  ]);

  it.each(bothSides)("ostacolo a $side, stacco in fakie $fakie, $degrees gradi: $trick", ({ side, fakie, degrees, backward, trick }) => {
    const { skater, log } = spinInto({ world: ledge(side), fakie, degrees });
    expect(start(log).trick).toBe(trick);
    expect(skater.fakie).toBe(backward);
    expect(skater.heading.z).toBeCloseTo(backward ? -1 : 1);
  });

  describe.each([
    { id: "makio", name: "Makio", direction: W },
    { id: "mizou", name: "Mizou", direction: S },
    { id: "acid", name: "Acid", direction: A },
  ])("$name", ({ id, name, direction }) => {
    it.each(bothSides)("ostacolo a $side, stacco in fakie $fakie, $degrees gradi: le stesse varianti del Soul", ({ side, fakie, degrees, backward, trick }) => {
      const { skater, log } = spinInto({ world: ledge(side), fakie, degrees, direction });
      expect(start(log)).toMatchObject({ trick: trick.replace("Soul", name), base: name });
      expect(skater.grind?.base.id).toBe(id);
      expect(skater.fakie).toBe(backward);
    });
  });

  it.each([
    { degrees: 180, trick: "Truespin Soul" },
    { degrees: -180, trick: "Alley-oop Soul" },
  ])("sullo spigolo lontano l'ostacolo è il piano già passato, non il lato verso cui si va ($degrees gradi: $trick)", ({ degrees, trick }) => {
    // si arriva da sinistra, sorvolando il ledge che sta tra x = -0,8 e x = 0
    const { skater, log } = spinInto({ world: ledge("left"), fakie: false, degrees, x: -0.6, lateral: 0.5 });
    expect(skater.grind?.obstacle).toBe("left");
    expect(start(log).trick).toBe(trick);
  });

  it.each([
    { from: "sinistra", x: -0.6, lateral: 0.5, obstacle: "right", trick: "Alley-oop Soul" },
    { from: "destra", x: 0.6, lateral: -0.5, obstacle: "left", trick: "Truespin Soul" },
  ])("su un rail isolato vale il lato da cui si arriva: da $from ruotando a destra è $trick", ({ x, lateral, obstacle, trick }) => {
    const { skater, log } = spinInto({ fakie: false, degrees: 180, x, lateral });
    expect(skater.grind?.obstacle).toBe(obstacle);
    expect(start(log).trick).toBe(trick);
  });

  it.each([
    { degrees: 60, trick: "Soul" },
    { degrees: 130, trick: "Alley-oop Soul" },
    { degrees: 230, trick: "Alley-oop Soul" },
    { degrees: 300, trick: "360 Soul" },
  ])("comanda il verso dei pattini al contatto: a $degrees gradi la curva li raddrizza ed è $trick", ({ degrees, trick }) => {
    expect(start(spinInto({ world: ledge("right"), fakie: false, degrees }).log).trick).toBe(trick);
  });

  it.each([50, -50])("arrivando in diagonale (%i gradi) senza ruotare resta un Soul", (angle) => {
    const radians = (angle * Math.PI) / 180;
    const { skater, log } = setup({ world: ledge("right"), rail: edge });
    approach(skater, new Vector3(Math.sin(radians) * 5, -1, Math.cos(radians) * 5), new Vector3(Math.sin(radians), 0, Math.cos(radians)));
    skater.step(DT, frame({}, { soul: "pressed" }));
    expect(start(log)).toMatchObject({ trick: "Soul", halfTurns: 0 });
  });

  it.each([
    { fakie: false, degrees: 180, backward: true },
    { fakie: true, degrees: -180, backward: false },
    { fakie: true, degrees: 0, backward: true },
  ])("si esce nel verso in cui si grinda (stacco in fakie $fakie, $degrees gradi)", ({ fakie, degrees, backward }) => {
    for (const exit of ["jump", "end"] as const) {
      const rail = exit === "jump" ? edge : { ...edge, points: [edge.points[0], new Vector3(0, RAIL_Y, 8)] };
      const { skater, log } = spinInto({ world: ledge("right"), fakie, degrees, rail });
      if (exit === "jump") skater.step(DT, frame({}, { jump: "released" }));
      for (let i = 0; i < 240 && (skater.state === "grinding" || skater.state === "airborne"); i++) skater.step(DT, frame());
      expect(end(log).cause).toBe(exit);
      expect(skater.state).toBe("rolling");
      expect(skater.fakie).toBe(backward);
      expect(log.find((e) => e.type === "land")?.payload).toMatchObject({ clean: true, halfTurns: 0 });
    }
  });

  describe("sguardo mentre ruota", () => {
    /** Se guarda l'ostacolo a metà dell'ultimo mezzo giro, quando il petto è di traverso. */
    function watching(options: { side: "right" | "left"; fakie: boolean; degrees: number; x?: number }) {
      const s = setup({ world: ledge(options.side), rail: edge });
      const { skater, tuning } = s;
      skater.heading = new Vector3(0, 0, options.fakie ? -1 : 1);
      skater.fakie = options.fakie;
      skater.velocity = new Vector3(0, 0, 5);
      skater.position = new Vector3(options.x ?? 0, RAIL_Y + 8, 0);
      skater.state = "airborne";
      const middle = Math.abs(options.degrees) - 90;
      run(skater, middle / tuning.air.spinSpeed, frame({ x: Math.sign(options.degrees) }));
      return skater.watched;
    }

    it.each(bothSides.filter(({ degrees }) => Math.abs(degrees) === 180 || Math.abs(degrees) === 540))(
      "ostacolo a $side, $trick ($degrees gradi, stacco in fakie $fakie)",
      ({ side, fakie, degrees, trick }) => {
        const watched = watching({ side, fakie, degrees });
        if (/Alley-oop|Half Cab/.test(trick)) {
          expect(watched).toMatchObject({ obstacle: side });
          expect(watched!.point.y).toBeCloseTo(RAIL_Y);
          expect(watched!.point.x).toBeCloseTo(0);
        } else expect(watched).toBeNull();
      },
    );

    // in diagonale (gradi, positivi verso l'ostacolo) i pattini partono già girati: contano i mezzi giri rispetto alla curva, come nel nome
    it.each([
      { degrees: -240, diagonal: 0, trick: "Truespin Soul", watches: false },
      { degrees: 240, diagonal: 0, trick: "Alley-oop Soul", watches: true },
      { degrees: -270, diagonal: 60, trick: "Truespin Soul", watches: false },
      { degrees: 150, diagonal: 60, trick: "Alley-oop Soul", watches: true },
      { degrees: 400, diagonal: 60, trick: "540 Alley-oop Soul", watches: true },
    ])("fino al contatto lo sguardo resta d'accordo con il nome ($degrees gradi, diagonale $diagonal: $trick)", ({ degrees, diagonal, trick, watches }) => {
      const { skater, tuning, log } = setup({ world: ledge("right"), rail: edge });
      tuning.spin.assistAngle = 0;
      const radians = (diagonal * Math.PI) / 180;
      skater.heading = new Vector3(Math.sin(radians), 0, Math.cos(radians));
      skater.velocity = skater.heading.scale(5);
      skater.position = new Vector3(0, RAIL_Y + 8, 0);
      skater.state = "airborne";
      const seconds = Math.abs(degrees) / tuning.air.spinSpeed;
      const steps = Math.ceil(seconds / DT);
      const flight = Math.sqrt((2 * 8) / skater.gravityAcceleration);
      skater.position.x = -skater.velocity.x * flight; // arriva sullo spigolo
      for (let i = 0; i < steps; i++) skater.step(DT, frame({ x: (Math.sign(degrees) * seconds) / (steps * DT) }));
      skater.step(DT, frame({}, { soul: "pressed" }));
      const seen: boolean[] = [];
      while (skater.state === "airborne") {
        seen.push(skater.watched !== null);
        skater.step(DT, frame());
      }
      expect(start(log).trick).toBe(trick);
      expect(seen.length).toBeGreaterThan(5);
      expect(new Set(seen)).toEqual(new Set([watches]));
    });

    it("non guarda un ostacolo su cui non sta arrivando, né se non ruota", () => {
      expect(watching({ side: "right", fakie: false, degrees: 180, x: -2 })).toBeNull();
      const { skater } = setup({ world: ledge("right"), rail: edge });
      approach(skater, new Vector3(0, 0, 5));
      run(skater, 0.1);
      expect(skater.watched).toBeNull();
    });

    it("lasciando il grind con uno spin non guarda l'ostacolo da cui si allontana", () => {
      const { skater } = spinInto({ world: ledge("right"), fakie: false, degrees: 0 });
      skater.velocity.x = -2;
      skater.step(DT, frame({}, { jump: "released" }));
      skater.velocity.x = -2; // salta via verso il terreno
      run(skater, 0.2, frame({ x: 1 }));
      expect(skater.state).toBe("airborne");
      expect(skater.watched).toBeNull();
    });
  });
});

describe("famiglia groove (ADR 0016)", () => {
  const LEDGE_WIDTH = 0.8;
  const SIDES = ["right", "left"] as const;
  const edge = { ...metalRail, surface: "concrete", kind: "ledge", points: [new Vector3(0, RAIL_Y, -5), new Vector3(0, RAIL_Y, 40)] };
  const ledge = (side: "right" | "left") => new LedgeWorld(RAIL_Y, side === "right" ? 0 : -LEDGE_WIDTH, side === "right" ? LEDGE_WIDTH : 0);

  /** Stacca lontano dallo spigolo verso +z, ruota in volo di `degrees` (positivi a destra) e ci cade sopra chiedendo un groove. */
  function groove({ side = "right", fakie = false, degrees = 0, direction = {}, rail = edge, tuning }: { side?: "right" | "left"; fakie?: boolean; degrees?: number; direction?: { x?: number; y?: number }; rail?: typeof edge; tuning?: SkatingTuning }) {
    const s = setup({ world: ledge(side), rail, tuning });
    const { skater } = s;
    s.tuning.spin.assistAngle = 0;
    skater.heading = new Vector3(0, 0, fakie ? -1 : 1);
    skater.fakie = fakie;
    skater.velocity = new Vector3(0, 0, 5);
    skater.position = new Vector3(0, RAIL_Y + 8, 0);
    skater.state = "airborne";
    const seconds = Math.abs(degrees) / s.tuning.air.spinSpeed;
    const steps = Math.ceil(seconds / DT);
    for (let i = 0; i < steps; i++) skater.step(DT, frame({ x: (Math.sign(degrees) * seconds) / (steps * DT) }));
    skater.step(DT, frame({}, { groove: "pressed" }, direction));
    for (let i = 0; i < 240 && skater.state === "airborne"; i++) skater.step(DT, frame());
    expect(skater.state).toBe("grinding");
    return s;
  }

  const ROWS = [
    { fakie: false, degrees: 0, trick: "Frontside", royale: "Royale", unity: "Unity", torque: "Torque" },
    { fakie: false, degrees: 180, trick: "Backside", royale: "Backside Royale", unity: "Backside Unity", torque: "Backside Torque" },
    { fakie: true, degrees: 0, trick: "Fakie Backside", royale: "Fakie Backside Royale", unity: "Fakie Backside Unity", torque: "Fakie Backside Torque" },
    { fakie: true, degrees: 180, trick: "Fakie Frontside", royale: "Fakie Royale", unity: "Fakie Unity", torque: "Fakie Torque" },
    { fakie: false, degrees: 360, trick: "360 Frontside", royale: "360 Royale", unity: "360 Unity", torque: "360 Torque" },
    { fakie: false, degrees: 540, trick: "540 Backside", royale: "540 Backside Royale", unity: "540 Backside Unity", torque: "540 Backside Torque" },
    { fakie: true, degrees: 360, trick: "360 Fakie Backside", royale: "360 Fakie Backside Royale", unity: "360 Fakie Backside Unity", torque: "360 Fakie Backside Torque" },
    { fakie: true, degrees: 540, trick: "540 Fakie Frontside", royale: "540 Fakie Royale", unity: "540 Fakie Unity", torque: "540 Fakie Torque" },
  ];
  // ruotando guardando l'ostacolo o alla cieca il nome è lo stesso: alley-oop e truespin qui non ci sono
  const ALL = ROWS.flatMap((row) => SIDES.flatMap((side) => (row.degrees === 0 ? [1] : [1, -1]).map((turn) => ({ ...row, side, degrees: row.degrees * turn }))));

  it.each(ALL)("ostacolo a $side, stacco in fakie $fakie, $degrees gradi: $trick", ({ side, fakie, degrees, trick, royale, unity, torque }) => {
    const { skater, log } = groove({ side, fakie, degrees });
    expect(start(log).trick).toBe(trick);
    expect(skater.fakie).toBe(trick.includes("Backside"));
    expect(start(groove({ side, fakie, degrees, direction: W }).log).trick).toBe(royale);
    expect(start(groove({ side, fakie, degrees, direction: S }).log).trick).toBe(unity);
    expect(start(groove({ side, fakie, degrees, direction: A }).log).trick).toBe(torque);
  });

  const EXITS = SIDES.flatMap((side) => [
    { side, from: "Frontside", fakie: false, exitsFakie: true },
    { side, from: "Fakie Backside", fakie: true, exitsFakie: false },
  ]);

  it.each(EXITS)("dal $from (ostacolo a $side) si esce in fakie: $exitsFakie, con il salto, a fine curva e fermandosi", ({ side, from, fakie, exitsFakie }) => {
    for (const cause of ["jump", "end", "stall"] as const) {
      const rail = cause === "end" ? { ...edge, points: [edge.points[0], new Vector3(0, RAIL_Y, 8)] } : edge;
      const { skater, log } = groove({ side, fakie, rail });
      expect(start(log).trick).toBe(from);
      if (cause === "jump") skater.step(DT, frame({}, { jump: "released" }));
      if (cause === "stall") skater.grind!.speed = 0.31;
      for (let i = 0; i < 240 && skater.state === "grinding"; i++) skater.step(DT, frame());
      expect(end(log).cause).toBe(cause);
      expect(skater.state).toBe("airborne");
      expect(skater.fakie).toBe(exitsFakie);
      expect(skater.heading.z).toBeCloseTo(exitsFakie ? -1 : 1); // la marcia va sempre verso +z
      for (let i = 0; i < 240 && skater.state === "airborne"; i++) skater.step(DT, frame());
      expect(skater.state).toBe("rolling");
      expect(skater.fakie).toBe(exitsFakie);
      expect(log.find((e) => e.type === "land")?.payload).toMatchObject({ halfTurns: 0 });
      expect(log.filter((e) => e.type === "air-trick")).toEqual([]);
    }
  });

  it.each([
    { from: "Frontside", fakie: false, trick: "Fakie 180", stance: "forward" },
    { from: "Backside", fakie: true, trick: "180", stance: "fakie" },
  ])("dopo il salto d'uscita dal $from si può ruotare ancora, e conta solo quello che si è fatto: $trick", ({ fakie, trick, stance }) => {
    const { skater, tuning, log } = groove({ fakie });
    skater.step(DT, frame({}, { jump: "down" }));
    run(skater, tuning.jump.chargeTime, frame({}, { jump: "down" }));
    skater.step(DT, frame({}, { jump: "released" }));
    run(skater, 180 / tuning.air.spinSpeed, frame({ x: 1 }));
    for (let i = 0; i < 240 && skater.state === "airborne"; i++) skater.step(DT, frame());
    expect(log.find((e) => e.type === "air-trick")?.payload).toMatchObject({ trick, landed: true });
    expect(log.find((e) => e.type === "land")?.payload).toMatchObject({ stance });
  });

  it.each(SIDES.flatMap((side) => [false, true].flatMap((fakie) => (["right", "left"] as const).map((falls) => ({ side, fakie, falls })))))(
    "perdendo l'equilibrio a $falls, con l'ostacolo a $side e i pattini all'indietro $fakie, cade in avanti o all'indietro secondo com'è girato",
    ({ side, fakie, falls }) => {
      const { skater } = groove({ side, fakie, tuning: createDefaultTuning() });
      for (let i = 0; i < 120 && skater.grind; i++) skater.step(DT, frame({ x: falls === "right" ? 1 : -1 }));
      expect(skater.state).toBe("bailing");
      // in frontside il petto è verso l'ostacolo: cade in avanti se pende da quella parte; in backside è il contrario
      const forward = (falls === side) !== fakie;
      expect(skater.fall).toEqual({ cause: "balance", side: falls, onto: forward ? "chest" : "back" });
      // il corpo è di traverso, con il petto (o la schiena) dalla parte in cui cade: la destra della marcia è +x
      expect(skater.heading.x).toBeCloseTo((falls === "right") === forward ? 1 : -1);
    },
  );
});
