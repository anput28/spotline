import { afterEach, describe, expect, it, vi } from "vitest";
import { BUTTON_ACTIONS, emptyRawInput, type RawInput } from "../../core/actions";
import { applyRadialDeadzone, GamepadSource } from "./gamepad";
import { KeyboardSource } from "./keyboard";
import { clampLength, mergeRawInputs, toInputFrame } from "./merge";

describe("clampLength", () => {
  it("normalizza la diagonale da tastiera", () => {
    const v = clampLength({ x: 1, y: 1 });
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });
  it("lascia invariati i vettori corti", () => {
    expect(clampLength({ x: 0.3, y: 0.4 })).toEqual({ x: 0.3, y: 0.4 });
  });
});

describe("mergeRawInputs", () => {
  it("unisce i pulsanti in OR e prende la direzione più inclinata", () => {
    const keyboard = emptyRawInput();
    keyboard.buttons.jump = true;
    keyboard.move = { x: 0, y: 0.2 };
    const pad = emptyRawInput();
    pad.buttons.soul = true;
    pad.move = { x: -0.8, y: 0 };

    const merged = mergeRawInputs([keyboard, pad]);
    expect(merged.buttons.jump).toBe(true);
    expect(merged.buttons.soul).toBe(true);
    expect(merged.buttons.groove).toBe(false);
    expect(merged.move).toEqual({ x: -0.8, y: 0 });
  });

  it("sceglie movimento e direzione del trick una indipendente dall'altra", () => {
    const keyboard = emptyRawInput();
    keyboard.move = { x: 1, y: 0 };
    keyboard.trick = { x: 0, y: 0.2 };
    const pad = emptyRawInput();
    pad.move = { x: 0, y: -0.5 };
    pad.trick = { x: -0.8, y: 0 };

    const merged = mergeRawInputs([keyboard, pad]);
    expect(merged.move).toEqual({ x: 1, y: 0 });
    expect(merged.trick).toEqual({ x: -0.8, y: 0 });
  });
});

const held = (input: RawInput) => BUTTON_ACTIONS.filter((action) => input.buttons[action]);

describe("tastiera (ADR 0016)", () => {
  function press(...codes: string[]): RawInput {
    const target = new EventTarget();
    const keyboard = new KeyboardSource(target as Window);
    for (const code of codes) target.dispatchEvent(Object.assign(new Event("keydown"), { code }));
    return keyboard.sample();
  }

  it("le frecce muovono, WASD sceglie il trick, anche insieme", () => {
    expect(press("ArrowLeft")).toMatchObject({ move: { x: -1, y: 0 }, trick: { x: 0, y: 0 } });
    expect(press("KeyA")).toMatchObject({ move: { x: 0, y: 0 }, trick: { x: -1, y: 0 } });
    const both = press("ArrowRight", "ArrowUp", "KeyS", "KeyQ", "Space");
    expect(both).toMatchObject({ move: { x: 1, y: 1 }, trick: { x: 0, y: -1 } });
    expect(held(both)).toEqual(["jump", "soul"]);
  });

  it.each([
    ["Space", ["jump"]],
    ["KeyQ", ["soul"]],
    ["KeyE", ["groove"]],
    ["KeyF", ["grab"]],
    // tasti di prima, ora liberi
    ...["KeyV", "KeyK", "KeyI", "KeyL", "ShiftLeft", "ShiftRight", "KeyR"].map((code) => [code, []] as const),
  ] as const)("%s: %j", (code, actions) => {
    expect(held(press(code))).toEqual(actions);
  });
});

describe("gamepad (ADR 0016)", () => {
  afterEach(() => vi.unstubAllGlobals());

  function sample(pad: { axes?: number[]; pressed?: number[] }): RawInput {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pad.pressed?.includes(i) ?? false }));
    vi.stubGlobal("navigator", { getGamepads: () => [{ id: "prova", connected: true, mapping: "standard", axes: pad.axes ?? [0, 0, 0, 0], buttons }] });
    return new GamepadSource().sample();
  }

  it("lo stick sinistro muove, il destro sceglie il trick", () => {
    const input = sample({ axes: [1, 0, 0, -1] });
    expect(input.move).toEqual({ x: 1, y: expect.closeTo(0) });
    expect(input.trick).toEqual({ x: expect.closeTo(0), y: 1 }); // su è avanti
  });

  it("la croce direzionale muove lo skater e non sceglie il trick", () => {
    const input = sample({ pressed: [14] });
    expect(input.move).toEqual({ x: -1, y: 0 });
    expect(Math.hypot(input.trick.x, input.trick.y)).toBe(0);
  });

  it.each([
    ["A / Croce", 0, ["jump"]],
    ["LT / L2", 6, ["jump"]],
    ["RB / R1", 5, ["soul"]],
    ["RT / R2", 7, ["groove"]],
    ["LB / L1", 4, ["grab"]],
    ["B / Cerchio", 1, []],
    ["X / Quadrato", 2, []],
    ["Y / Triangolo", 3, []],
  ] as const)("%s", (_name, index, actions) => {
    expect(held(sample({ pressed: [index] }))).toEqual(actions);
  });
});

describe("toInputFrame", () => {
  it("rileva pressione e rilascio per un solo passo", () => {
    const up = emptyRawInput();
    const down = emptyRawInput();
    down.buttons.jump = true;

    expect(toInputFrame(down, up).buttons.jump).toEqual({ down: true, pressed: true, released: false });
    expect(toInputFrame(down, down).buttons.jump).toEqual({ down: true, pressed: false, released: false });
    expect(toInputFrame(up, down).buttons.jump).toEqual({ down: false, pressed: false, released: true });
  });

  it("porta al gioco tutte e due le direzioni", () => {
    const now = { ...emptyRawInput(), move: { x: 1, y: 0 }, trick: { x: 0, y: -1 } };
    expect(toInputFrame(now, emptyRawInput())).toMatchObject({ move: { x: 1, y: 0 }, trick: { x: 0, y: -1 } });
  });
});

describe("applyRadialDeadzone", () => {
  it("azzera i piccoli movimenti dello stick", () => {
    expect(applyRadialDeadzone({ x: 0.1, y: 0.05 }, 0.15)).toEqual({ x: 0, y: 0 });
  });
  it("riscala da 0 a 1 oltre la soglia", () => {
    const full = applyRadialDeadzone({ x: 1, y: 0 }, 0.15);
    expect(full.x).toBeCloseTo(1);
    const mid = applyRadialDeadzone({ x: 0, y: 0.575 }, 0.15);
    expect(mid.y).toBeCloseTo(0.5);
  });
});
