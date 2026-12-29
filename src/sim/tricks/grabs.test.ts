import { describe, expect, it } from "vitest";
import { GrabCatalog, loadGrabCatalog, validateGrabCatalog } from "./grabs";

const mute = { id: "mute", name: "Mute", direction: "neutral" };

describe("catalogo dei grab", () => {
  it("W dà il Japan, S il Safety e A il Method; le direzioni senza grab danno il Mute", () => {
    const catalog = loadGrabCatalog();
    expect((["neutral", "up", "down", "left", "right", "up-left"] as const).map((d) => catalog.find(d).name)).toEqual(["Mute", "Japan", "Safety", "Method", "Mute", "Mute"]);
  });

  it("una direzione sceglie il suo grab; quelle senza danno quello neutro", () => {
    const catalog = new GrabCatalog([{ id: "mute", name: "Mute", direction: "neutral" }, { id: "japan", name: "Japan", direction: "up" }]);
    expect((["neutral", "up", "down"] as const).map((d) => catalog.find(d).name)).toEqual(["Mute", "Japan", "Mute"]);
  });

  it("segnala record sbagliati, id e direzioni duplicate, e il grab neutro che manca", () => {
    expect(validateGrabCatalog({ grabs: [mute] })).toEqual([]);
    expect(validateGrabCatalog({})).toHaveLength(1);
    expect(validateGrabCatalog({ grabs: [mute, { ...mute, direction: "up" }] })).toEqual([expect.stringContaining("grabs[1].id")]);
    expect(validateGrabCatalog({ grabs: [mute, { ...mute, id: "japan" }] })).toEqual([expect.stringContaining("grabs[1].direction")]);
    expect(validateGrabCatalog({ grabs: [mute, { id: "japan", name: "", direction: "su" }] })).toHaveLength(2);
    expect(validateGrabCatalog({ grabs: [{ ...mute, samePoseInFakie: true }] })).toEqual([]);
    expect(validateGrabCatalog({ grabs: [{ ...mute, samePoseInFakie: "sì" }] })).toEqual([expect.stringContaining("grabs[0].samePoseInFakie")]);
    expect(validateGrabCatalog({ grabs: [{ ...mute, direction: "up" }] })).toEqual([expect.stringContaining("neutro")]);
  });
});
