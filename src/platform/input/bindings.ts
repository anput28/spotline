import type { ButtonAction } from "../../core/actions";

/**
 * Mappature dei dispositivi (vedi tabella "Schema comandi per piattaforma"
 * in docs/input-system.md). Sono dati: per cambiare un comando si modifica solo questo file.
 */

/** Tastiera: si usa `KeyboardEvent.code`, indipendente dal layout (QWERTY, AZERTY…). */
export const KEYBOARD_BUTTONS: Record<ButtonAction, readonly string[]> = {
  jump: ["Space"],
  soul: ["KeyQ"],
  groove: ["KeyE"],
  grab: ["KeyF"],
  page2: [], // senza tasto finché non serve (ADR 0016)
  style: [],
};

export const KEYBOARD_MOVE = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" } as const;
export const KEYBOARD_TRICK = { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } as const;

/** Gamepad con mappatura "standard" del W3C (Xbox: A B X Y, PlayStation: Croce Cerchio Quadrato Triangolo). */
export const GAMEPAD_BUTTONS: Record<ButtonAction, readonly number[]> = {
  jump: [0, 6], // A / Croce, LT / L2
  soul: [5], // RB / R1
  groove: [7], // RT / R2
  grab: [4], // LB / L1
  page2: [],
  style: [],
};

export const GAMEPAD_DPAD = { up: 12, down: 13, left: 14, right: 15 } as const;
export const GAMEPAD_MOVE_AXES = { x: 0, y: 1 } as const; // stick sinistro
export const GAMEPAD_TRICK_AXES = { x: 2, y: 3 } as const; // stick destro
export const GAMEPAD_DEADZONE = 0.15;
