import { describe, expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { EventBus } from "../../core/events";
import type { CollisionWorld } from "./collisionWorld";
import type { SkaterEvents } from "./events";
import { GrabCatalog } from "../tricks/grabs";
import { Skater } from "./Skater";
import { createDefaultTuning } from "./tuning";
import { DT, frame, LedgeWorld, run, spawn, TestWorld } from "./testSupport";

/** Più grab di quelli che ha oggi il gioco, per provare la scelta della direzione. */
const grabs = new GrabCatalog([
  { id: "mute", name: "Mute", direction: "neutral" },
  { id: "japan", name: "Japan", direction: "up" },
  { id: "safety", name: "Safety", direction: "down" },
  { id: "method", name: "Method", direction: "left" },
]);

/** In volo a 5 m/s verso +z, abbastanza in alto da fare tutto con calma. */
function flying(fakie = false, world: CollisionWorld = new TestWorld()) {
  const events = new EventBus<SkaterEvents>();
  const log: string[] = [];
  events.on("skater:grab", (e) => log.push(`presa ${e.trick}`));
  events.on("skater:air-trick", (e) => log.push(`${e.landed ? "riuscito" : "fallito"} ${e.trick}`));
  events.on("skater:bail", (e) => log.push(`caduta ${e.cause}`));
  const tuning = createDefaultTuning();
  const skater = new Skater(world, tuning, spawn, events, { grabs });
  skater.heading = new Vector3(0, 0, fakie ? -1 : 1);
  skater.fakie = fakie;
  skater.velocity = new Vector3(0, 0, 5);
  skater.state = "airborne";
  skater.position = new Vector3(0, 4, 0);
  return { skater, tuning, log };
}

/** Preme Grab con una direzione e lo tiene per un po'. */
function hold(skater: Skater, seconds: number, trick = {}, move = {}): void {
  skater.step(DT, frame(move, { grab: "pressed" }, trick));
  run(skater, seconds - DT, frame(move, { grab: "down" }, trick));
}

describe("grab (ADR 0016)", () => {
  it.each([
    { keys: "neutro", trick: {}, name: "Mute" },
    { keys: "W", trick: { y: 1 }, name: "Japan" },
    { keys: "S", trick: { y: -1 }, name: "Safety" },
    { keys: "A", trick: { x: -1 }, name: "Method" },
    { keys: "D, senza trick", trick: { x: 1 }, name: "Mute" },
  ])("$keys: $name", ({ trick, name }) => {
    const { skater, log } = flying();
    hold(skater, 0.4, trick);
    expect(log).toEqual([`presa ${name}`]);
    expect(skater.grab?.base.name).toBe(name);
  });

  /** Prende il pattino in volo e lo tiene fino al contatto. */
  function heldToContact(fakie = false) {
    const s = flying(fakie);
    hold(s.skater, 0.3);
    while (s.skater.state === "airborne") s.skater.step(DT, frame({}, { grab: "down" }));
    return s;
  }

  it("lasciata prima di terra: all'atterraggio il nome è riuscito", () => {
    const { skater, log } = flying();
    hold(skater, 0.4);
    skater.step(DT, frame({}, { grab: "released" }));
    expect(skater.grab).toBeNull();
    run(skater, 1);
    expect(skater.state).toBe("rolling");
    expect(log).toEqual(["presa Mute", "riuscito Mute"]);
  });

  it.each([
    { fakie: false, degrees: 360, name: "360 Mute" },
    { fakie: true, degrees: 360, name: "Fakie 360 Mute" },
    { fakie: true, degrees: 0, name: "Fakie Mute" },
  ])("si combina con lo spin: $name", ({ fakie, degrees, name }) => {
    const { skater, tuning, log } = flying(fakie);
    if (degrees > 0) hold(skater, degrees / tuning.air.spinSpeed, {}, { x: 1 });
    else hold(skater, 0.4);
    run(skater, 1.2);
    expect(log).toEqual(["presa Mute", `riuscito ${name}`]);
  });

  it("un tocco troppo breve non dà nome", () => {
    const { skater, log } = flying();
    hold(skater, 0.1);
    run(skater, 1.2);
    expect(skater.state).toBe("rolling");
    expect(log).toEqual([]);
  });

  it("chi la tiene ancora dopo la tolleranza cade, e il nome è fallito", () => {
    const { skater, log } = heldToContact(true);
    run(skater, 0.2, frame({}, { grab: "down" }));
    expect(skater.state).toBe("bailing");
    expect(log).toEqual(["presa Mute", "caduta landing", "fallito Fakie Mute"]);
  });

  it("chi la lascia subito dopo il contatto si salva; il nome arriva solo allora", () => {
    const { skater, log } = heldToContact();
    run(skater, 0.05, frame({}, { grab: "down" }));
    expect(log).toEqual(["presa Mute"]);
    run(skater, 0.3);
    expect(skater.state).toBe("rolling");
    expect(log).toEqual(["presa Mute", "riuscito Mute"]);
  });

  it("la tolleranza si regola: a zero si cade al contatto", () => {
    const s = flying();
    s.tuning.grab.landingTolerance = 0;
    hold(s.skater, 0.3);
    run(s.skater, 1, frame({}, { grab: "down" }));
    expect(s.log).toEqual(["presa Mute", "caduta landing", "fallito Mute"]);
  });

  it("saltare appena atterrati non evita la caduta di chi tiene ancora la presa", () => {
    const { skater, log } = heldToContact();
    skater.step(DT, frame({}, { grab: "down", jump: "released" }));
    run(skater, 0.2, frame({}, { grab: "down" }));
    expect(log).toContain("caduta landing");
  });

  it("chi la lascia in tempo salta lo stesso, se l'ha chiesto appena atterrato", () => {
    const { skater } = heldToContact();
    skater.step(DT, frame({}, { grab: "down", jump: "released" }));
    run(skater, 0.1);
    expect(skater.state).toBe("airborne");
  });

  it("chi sbatte contro un muro prima di averla lasciata è caduto, e il nome è fallito", () => {
    const touchdown = heldToContact().skater.position.z;
    const { skater, log } = flying(false, new TestWorld(touchdown + 0.4));
    skater.tuning.bail.wallBailSpeed = 2;
    hold(skater, 0.3);
    run(skater, 1.2, frame({}, { grab: "down" }));
    expect(log).toEqual(["presa Mute", "caduta wall", "fallito Mute"]);
  });

  /** Come heldToContact, ma tocca un ledge poco prima del bordo. */
  function heldToEdge() {
    const s = flying(false, new LedgeWorld(3, -10, 0.2));
    s.skater.heading = new Vector3(1, 0, 0);
    s.skater.velocity = new Vector3(5, 0, 0);
    s.skater.position.x = -5 * 0.45;
    hold(s.skater, 0.3);
    while (s.skater.state === "airborne") s.skater.step(DT, frame({}, { grab: "down" }));
    expect(s.skater.position.y).toBeGreaterThan(3);
    return s;
  }

  it("uscire da un bordo non salva chi continua a tenerla", () => {
    const { skater, log } = heldToEdge();
    run(skater, 0.3, frame({}, { grab: "down" }));
    expect(log).toEqual(["presa Mute", "caduta landing", "fallito Mute"]);
  });

  it("il salto chiesto appena atterrato parte dal bordo, non all'atterraggio dopo", () => {
    const { skater, log } = heldToEdge();
    skater.step(DT, frame({}, { grab: "down", jump: "released" }));
    while (skater.state === "rolling") skater.step(DT, frame({}, { grab: "down" }));
    run(skater, 0.05);
    expect(skater.velocity.y).toBeGreaterThan(0);
    run(skater, 1.5);
    expect(skater.state).toBe("rolling");
    expect(log).toEqual(["presa Mute", "riuscito Mute"]);
  });

  it("se la mano non è ancora arrivata, al contatto non si cade", () => {
    const { skater, log } = flying();
    skater.position.y = 0.3;
    hold(skater, 0.6);
    expect(skater.state).toBe("rolling");
    expect(log).toEqual([]);
  });

  it("chi cade per altro legge il nome in rosso", () => {
    const { skater, log } = flying();
    skater.velocity.z = 7;
    hold(skater, 0.3);
    run(skater, 300 / 540, frame({ x: 1 }));
    run(skater, 1);
    expect(log).toEqual(["presa Mute", "caduta landing", "fallito 180 Mute"]);
  });

  it("la direzione si corregge fino all'arrivo della mano; lasciarla non la cancella", () => {
    const early = flying();
    hold(early.skater, 0.1);
    run(early.skater, 0.05, frame({}, { grab: "down" }, { y: 1 }));
    run(early.skater, 0.4, frame({}, { grab: "down" }));
    expect(early.log).toEqual(["presa Japan"]);
    const late = flying();
    hold(late.skater, 0.4);
    run(late.skater, 0.4, frame({}, { grab: "down" }, { y: 1 }));
    expect(late.log).toEqual(["presa Mute"]);
  });

  it("con più prese nello stesso volo conta l'ultima; nel volo dopo si ricomincia", () => {
    const { skater, log } = flying();
    hold(skater, 0.3);
    run(skater, 0.05);
    hold(skater, 0.3, { y: 1 });
    run(skater, 1);
    skater.step(DT, frame({}, { jump: "released" }));
    run(skater, 1);
    expect(log).toEqual(["presa Mute", "presa Japan", "riuscito Japan"]);
  });

  it("tenuta già da terra, la presa comincia allo stacco", () => {
    const { skater, log } = flying();
    skater.position.y = 0.12;
    skater.state = "rolling";
    hold(skater, 0.5);
    expect(skater.grab).toBeNull();
    run(skater, 0.4, frame({}, { grab: "down", jump: "down" }));
    skater.step(DT, frame({}, { grab: "down", jump: "released" }));
    run(skater, 0.3, frame({}, { grab: "down" }));
    expect(log).toEqual(["presa Mute"]);
  });

  it("chiesta allo stacco, la mano parte solo quando le gambe si sono distese", () => {
    const { skater, tuning, log } = flying();
    skater.position.y = 0.12;
    skater.state = "rolling";
    skater.jumpCharge = 0.5;
    skater.step(DT, frame({}, { grab: "pressed", jump: "released" }));
    run(skater, 0.05, frame({}, { grab: "down" }));
    expect(skater.grab).toBeNull();
    run(skater, tuning.grab.reachTime, frame({}, { grab: "down" }));
    expect(log).toEqual([]);
    run(skater, 0.06, frame({}, { grab: "down" }));
    expect(log).toEqual(["presa Mute"]);
  });

  it("chiedere un grind lascia la presa, e chiedere un grab annulla il grind chiesto", () => {
    const { skater, log } = flying();
    hold(skater, 0.3);
    skater.step(DT, frame({}, { grab: "down", soul: "pressed" }));
    expect(skater).toMatchObject({ grab: null, grindRequest: { family: "soul" } });
    run(skater, 0.1, frame({}, { grab: "down" }));
    expect(skater.grab).toBeNull();
    skater.step(DT, frame({}, { grab: "pressed" }));
    expect(skater.grindRequest).toBeNull();
    run(skater, 1);
    expect(log).toEqual(["presa Mute", "riuscito Mute"]);
  });
});
