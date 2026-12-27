import { BUTTON_ACTIONS, type ButtonAction, type ButtonState, type InputFrame, type RawInput, type Vec2, emptyRawInput } from "../../core/actions";

/** Riporta un vettore a lunghezza massima 1 (es. due frecce in diagonale non vanno più veloci). */
export function clampLength(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.y);
  return len > 1 ? { x: v.x / len, y: v.y / len } : v;
}

/** La direzione più inclinata: così stick e tastiera non si sommano. */
function strongest(directions: readonly Vec2[]): Vec2 {
  let result: Vec2 = { x: 0, y: 0 };
  let best = 0;
  for (const direction of directions) {
    const magnitude = Math.hypot(direction.x, direction.y);
    if (magnitude > best) {
      best = magnitude;
      result = clampLength(direction);
    }
  }
  return result;
}

/**
 * Unisce più sorgenti: i pulsanti sono in OR, per ognuna delle due direzioni vince
 * la sorgente con l'inclinazione maggiore, indipendentemente dall'altra.
 */
export function mergeRawInputs(inputs: readonly RawInput[]): RawInput {
  const result = emptyRawInput();
  result.move = strongest(inputs.map((input) => input.move));
  result.trick = strongest(inputs.map((input) => input.trick));
  for (const input of inputs) {
    for (const action of BUTTON_ACTIONS) {
      result.buttons[action] ||= input.buttons[action];
    }
  }
  return result;
}

/** Calcola pressed/released confrontando la lettura corrente con quella del passo precedente. */
export function toInputFrame(current: RawInput, previous: RawInput): InputFrame {
  const buttons = {} as Record<ButtonAction, ButtonState>;
  for (const action of BUTTON_ACTIONS) {
    const now = current.buttons[action];
    const before = previous.buttons[action];
    buttons[action] = { down: now, pressed: now && !before, released: !now && before };
  }
  return { move: { ...current.move }, trick: { ...current.trick }, buttons };
}
