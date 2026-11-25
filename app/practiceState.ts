// Keeps an unfinished practice on the phone, so a reload, a lock screen or a
// dropped connection does not lose your place. Plain helpers, no React.

import type { DrillId } from "./practiceMeta";

export const PRACTICE_PREFIX = "pdl:practice:";
const ACTIVE_KEY = "pdl:practice-active";

/** Forget the saved progress of every drill. */
export function clearPracticeState() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PRACTICE_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage can be blocked (private windows); the practice still works.
  }
}

/** Remember which drill is under way, and for which player. */
export function setActivePractice(playerId: number, drill: string) {
  try {
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ playerId, drill }));
  } catch {
    // Optional.
  }
}

export function clearActivePractice() {
  try {
    localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // Optional.
  }
}

/** The drill this player left unfinished, if any. */
export function getActivePractice(playerId: number): DrillId | null {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { playerId?: unknown; drill?: unknown };
    if (value.playerId !== playerId || typeof value.drill !== "string") return null;
    return value.drill as DrillId;
  } catch {
    return null;
  }
}

/** Start from nothing: used when a drill is started fresh or finished. */
export function endPractice() {
  clearPracticeState();
  clearActivePractice();
}
