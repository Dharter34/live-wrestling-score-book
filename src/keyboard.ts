import {
  canScoreMove,
  canScoreNearFall,
  scoreMove,
  scoreNearFall,
  type Bout,
  type Position,
  type Side,
} from "./rules.ts";

/** Pause after the last arrow tap before the sequence is scored or cleared. */
export const TAP_PAUSE_MS = 450;

export type KeyboardMove =
  | { kind: "takedown" }
  | { kind: "escape" }
  | { kind: "reversal" }
  | { kind: "nearfall"; points: 2 | 3 | 4 };

/**
 * Map a completed tap count to a legal folkstyle move for that wrestler.
 * Illegal counts return null and must not change the score.
 */
export function moveFromTapCount(position: Position, side: Side, taps: number): KeyboardMove | null {
  if (!Number.isInteger(taps) || taps < 1) return null;

  if (position === "neutral") {
    return taps === 3 ? { kind: "takedown" } : null;
  }

  const onBottom = position !== side;
  if (onBottom) {
    if (taps === 1) return { kind: "escape" };
    if (taps === 2) return { kind: "reversal" };
    return null;
  }

  if (taps === 2) return { kind: "nearfall", points: 2 };
  if (taps === 3) return { kind: "nearfall", points: 3 };
  if (taps === 4) return { kind: "nearfall", points: 4 };
  return null;
}

/** Apply a completed tap sequence using the same control checks as the scoring buttons. */
export function applyKeyboardScore(bout: Bout, side: Side, taps: number, now: number): Bout {
  const move = moveFromTapCount(bout.position, side, taps);
  if (!move) return bout;
  if (move.kind === "nearfall") {
    if (!canScoreNearFall(bout.position, side)) return bout;
    return scoreNearFall(bout, side, move.points, now);
  }
  if (!canScoreMove(bout.position, side, move.kind)) return bout;
  return scoreMove(bout, side, move.kind, now);
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}
