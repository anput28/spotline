import { describe, expect, it } from "vitest";
import { directionOf, GrindCatalog, loadGrindCatalog, validateGrindCatalog } from "./catalog";

const soul = { id: "soul", name: "Soul", family: "soul", direction: "neutral", page: 1, level: 2, contacts: { back: 0 } };

describe("catalogo dei grind", () => {
  it("riconosce le 8 direzioni dello stick e il neutro", () => {
    expect(directionOf({ x: 0, y: 0 })).toBe("neutral");
    expect(directionOf({ x: 0.2, y: 0.2 })).toBe("neutral");
    expect(directionOf({ x: 0, y: 1 })).toBe("up");
    expect(directionOf({ x: 0.7, y: 0.7 })).toBe("up-right");
    expect(directionOf({ x: 1, y: 0 })).toBe("right");
    expect(directionOf({ x: 0, y: -1 })).toBe("down");
    expect(directionOf({ x: -1, y: 0 })).toBe("left");
    expect(directionOf({ x: -0.7, y: 0.7 })).toBe("up-left");
  });

  it("content/tricks/grinds.json è valido e contiene il Soul", () => {
    expect(loadGrindCatalog().find("soul", "neutral", 1)?.name).toBe("Soul");
  });

  it("un gesto senza grind definito usa il grind neutro della famiglia", () => {
    const catalog = loadGrindCatalog();
    expect(catalog.find("soul", "down-left", 2)?.id).toBe("soul");
    expect(new GrindCatalog([]).find("soul", "neutral", 1)).toBeNull();
  });

  it("segnala record sbagliati e combinazioni duplicate", () => {
    expect(validateGrindCatalog({ grinds: [soul, { ...soul, id: "copia", level: 3 }] })).toHaveLength(1);
    expect(validateGrindCatalog({ grinds: [{ ...soul, family: "boh", page: 3 }] })).toHaveLength(2);
    expect(validateGrindCatalog({})).toHaveLength(1);
  });

  it("ogni grind ha un livello intero da 1 in su, diverso dagli altri, e un id tutto suo", () => {
    const makio = { ...soul, id: "makio", name: "Makio", direction: "up", level: 1 };
    expect(validateGrindCatalog({ grinds: [soul, makio] })).toEqual([]);
    for (const level of [undefined, "1", 0, -1, 1.5, Number.NaN]) {
      expect(validateGrindCatalog({ grinds: [soul, { ...makio, level }] })).toEqual([expect.stringContaining("grinds[1].level")]);
    }
    expect(validateGrindCatalog({ grinds: [soul, { ...makio, level: soul.level }] })).toEqual([expect.stringContaining("grinds[1].level")]);
    expect(validateGrindCatalog({ grinds: [soul, { ...makio, id: soul.id }] })).toEqual([expect.stringContaining("grinds[1].id")]);
  });

  it("ogni grind dice dove toccano i pattini in appoggio: uno o tutti e due", () => {
    for (const contacts of [undefined, {}, { back: "0" }, { left: 0 }]) {
      expect(validateGrindCatalog({ grinds: [{ ...soul, contacts }] })).toEqual([expect.stringContaining("grinds[0].contacts")]);
    }
    expect(validateGrindCatalog({ grinds: [{ ...soul, contacts: { back: 0, front: 0.5 } }] })).toEqual([]);
  });

  it("solo un groove può avere un nome suo in backside", () => {
    const groove = { ...soul, id: "groove", name: "Frontside", family: "groove" };
    expect(validateGrindCatalog({ grinds: [{ ...groove, backsideName: "Backside" }] })).toEqual([]);
    expect(validateGrindCatalog({ grinds: [{ ...groove, backsideName: "" }] })).toEqual([expect.stringContaining("grinds[0].backsideName")]);
    expect(validateGrindCatalog({ grinds: [{ ...soul, backsideName: "Backside" }] })).toEqual([expect.stringContaining("grinds[0].backsideName")]);
  });

  it("i livelli sono quelli dell'ADR 0016", () => {
    const levels = Object.fromEntries(loadGrindCatalog().grinds.map((g) => [g.name, g.level]));
    expect(levels).toEqual({ Makio: 1, Soul: 2, Frontside: 3, Mizou: 4, Acid: 5, Royale: 6, Unity: 7, Torque: 8 });
  });

  it("la famiglia soul è completa: W Makio, S Mizou, A Acid", () => {
    const catalog = loadGrindCatalog();
    expect((["neutral", "up", "down", "left"] as const).map((d) => catalog.find("soul", d, 1)?.name)).toEqual(["Soul", "Makio", "Mizou", "Acid"]);
  });

  it("la famiglia groove è completa: W Royale, S Unity, A Torque", () => {
    const catalog = loadGrindCatalog();
    expect((["neutral", "up", "down", "left"] as const).map((d) => catalog.find("groove", d, 1)?.name)).toEqual(["Frontside", "Royale", "Unity", "Torque"]);
  });
});
