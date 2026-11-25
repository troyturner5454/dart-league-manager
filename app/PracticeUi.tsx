"use client";

import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { PRACTICE_PREFIX } from "./practiceState";
import type { SavePayload } from "./practiceMeta";

/**
 * Like useState, but the value is also kept on the phone, so an unfinished
 * practice comes back after a reload. Cleared when a practice ends.
 */
export function usePersisted<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(PRACTICE_PREFIX + key);
      if (raw !== null) return JSON.parse(raw) as T;
    } catch {
      // Fall back to the starting value.
    }
    return initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem(PRACTICE_PREFIX + key, JSON.stringify(value));
    } catch {
      // Storage can be blocked; the practice still works.
    }
  }, [key, value]);

  return [value, setValue];
}

type WakeLockSentinelLike = { release: () => Promise<void> };
type WakeLockNavigator = Navigator & {
  wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
};

/** Keeps the phone screen on while a practice is open. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinelLike | null = null;
    let cancelled = false;

    async function request() {
      try {
        const sentinel = await (navigator as WakeLockNavigator).wakeLock?.request("screen");
        if (!sentinel) return;
        if (cancelled) {
          await sentinel.release();
          return;
        }
        lock = sentinel;
      } catch {
        // Not supported, or the phone said no. The practice still works.
      }
    }

    function onVisible() {
      if (document.visibilityState === "visible") request();
    }

    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => undefined);
    };
  }, []);
}

/** Easy / Hard radio bullets for a start screen. */
export function LevelBullets({
  value,
  onChange,
}: {
  value: "easy" | "hard";
  onChange: (level: "easy" | "hard") => void;
}) {
  return (
    <div className="mt-4 flex gap-6" role="radiogroup" aria-label="Level">
      {(["easy", "hard"] as const).map((level) => (
        <button
          key={level}
          type="button"
          role="radio"
          aria-checked={value === level}
          onClick={() => onChange(level)}
          className="flex items-center gap-2 text-lg font-bold"
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
              value === level ? "border-red-500" : "border-slate-500"
            }`}
          >
            {value === level && <span className="h-3 w-3 rounded-full bg-red-500" />}
          </span>
          {level === "easy" ? "Easy" : "Hard"}
        </button>
      ))}
    </div>
  );
}

type QuitInfo = { started: boolean; onQuit: () => void };

// QuitControls tells its Frame how to leave the drill, so the Frame can show
// a small Back button at the top without every drill passing it in.
const QuitContext = createContext<((info: QuitInfo) => void) | null>(null);

/** Small "Back" button for the top of a drill. Asks first if a session is under way. */
export function BackButton({ started, onQuit }: QuitInfo) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className="flex items-center gap-2">
        <button
          type="button"
          onClick={onQuit}
          className="rounded-xl bg-red-600 px-4 py-3 text-base font-bold"
        >
          Quit?
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="px-3 py-3 text-base text-slate-400"
        >
          No
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => (started ? setConfirming(true) : onQuit())}
      className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-base font-semibold"
    >
      ← Back
    </button>
  );
}

export function Frame({
  title,
  children,
  compact = false,
  fill = false,
  onBack,
  fitTitle = false,
}: {
  title: string;
  children: ReactNode;
  compact?: boolean;
  fill?: boolean;
  // Shrink a long title on phones so it stays on one line.
  fitTitle?: boolean;
  // Go back one step inside the drill (instead of leaving it).
  onBack?: () => void;
}) {
  const [quit, setQuit] = useState<QuitInfo | null>(null);

  // Every drill screen opens at the top (phones keep the old scroll position).
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, []);

  // Keep the screen on during any practice.
  useWakeLock();

  const register = useCallback((info: QuitInfo) => {
    setQuit((prev) =>
      prev && prev.started === info.started && prev.onQuit === info.onQuit
        ? prev
        : info,
    );
  }, []);

  return (
    <QuitContext.Provider value={register}>
      <section
        className={
          "w-full max-w-lg rounded-3xl bg-slate-900 text-white shadow-2xl " +
          (compact ? "p-4" : "p-6") +
          // fill: stretch to the full phone height so the buttons can grow.
          (fill ? " flex min-h-[calc(100dvh-2rem)] flex-col self-start" : "")
        }
      >
        {!compact && (
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold tracking-widest text-red-500">
                PRACTICE
              </p>
              {fitTitle ? (
                <h1
                  className="mt-2 whitespace-nowrap font-bold"
                  style={{ fontSize: "clamp(0.9rem, 4.2vw, 1.875rem)" }}
                >
                  {title}
                </h1>
              ) : (
                <h1 className="mt-2 text-3xl font-bold">{title}</h1>
              )}
            </div>

            {onBack ? (
              <BackButton started={false} onQuit={onBack} />
            ) : (
              quit && <BackButton started={quit.started} onQuit={quit.onQuit} />
            )}
          </div>
        )}
        {children}
      </section>
    </QuitContext.Provider>
  );
}

/** A small "Quit" text button that asks before throwing away a session. */
export function QuitLink({
  started,
  onQuit,
}: {
  started: boolean;
  onQuit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className="flex items-center gap-2">
        <button
          type="button"
          onClick={onQuit}
          className="rounded-xl bg-red-600 px-4 py-3 text-base font-bold"
        >
          Quit?
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="px-3 py-3 text-base text-slate-400"
        >
          No
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => (started ? setConfirming(true) : onQuit())}
      className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-base font-semibold text-slate-300"
    >
      Quit
    </button>
  );
}

export function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center">
      <p className="text-3xl font-bold">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{label}</p>
    </div>
  );
}

/** "Hit %: 47% (14 of 30 darts)", shown once the first dart is thrown. */
export function HitLine({ hits, darts }: { hits: number; darts: number }) {
  if (darts <= 0) return null;
  return (
    <p className="mt-3 text-center text-sm text-slate-300">
      Hit %: <strong>{Math.round((hits / darts) * 100)}%</strong>{" "}
      <span className="text-slate-500">
        ({hits} of {darts} darts)
      </span>
    </p>
  );
}

export function ErrorBox({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mt-4 rounded-xl bg-red-950 p-3 text-red-200">{message}</div>
  );
}

/**
 * Draws nothing: it only tells the Frame how to leave the drill, so the one
 * "← Back" button at the top works (and asks first if a session is under way).
 */
export function QuitControls({
  started,
  onQuit,
}: {
  started: boolean;
  onQuit: () => void;
  label?: string;
}) {
  const register = useContext(QuitContext);

  useEffect(() => {
    register?.({ started, onQuit });
  }, [register, started, onQuit]);

  return null;
}

export function UndoButton({
  disabled,
  onClick,
  label = "Undo",
  compact = false,
}: {
  disabled: boolean;
  onClick: () => void;
  label?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-xl border border-slate-600 bg-slate-800 font-semibold disabled:opacity-40 ${
        compact ? "mt-2 p-2 text-sm" : "mt-3 p-3"
      }`}
    >
      {label}
    </button>
  );
}

export function SaveButton({
  saving,
  onClick,
  label = "Save Session",
}: {
  saving: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold disabled:opacity-50"
    >
      {saving ? "Saving..." : label}
    </button>
  );
}

/** Buttons 0..max, used to say how many darts hit. */
export function CountButtons({
  max,
  onPick,
}: {
  max: number;
  onPick: (value: number) => void;
}) {
  return (
    <div
      className="mt-4 grid gap-3"
      style={{ gridTemplateColumns: `repeat(${max + 1}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: max + 1 }, (_, value) => (
        <button
          key={value}
          type="button"
          onClick={() => onPick(value)}
          className={
            value === 0
              ? "rounded-xl bg-slate-700 p-5 text-3xl font-bold"
              : "rounded-xl bg-red-600 p-5 text-3xl font-bold"
          }
        >
          {value}
        </button>
      ))}
    </div>
  );
}

export function useSaver(
  onSave: (payload: SavePayload) => Promise<string | null>,
) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function run(payload: SavePayload) {
    setSaving(true);
    setError("");
    const message = await onSave(payload);
    if (message) setError(message);
    setSaving(false);
  }

  return { saving, error, run };
}

/** Flash (green for good, red for bad), shake on bad, and buzz the phone. */
export function giveFeedback(el: HTMLElement | null, good: boolean) {
  try {
    navigator.vibrate?.(good ? 40 : [90, 60, 90]);
  } catch {
    // Vibration is not supported everywhere; ignore.
  }

  if (!el || typeof el.animate !== "function") return;

  el.animate(
    [
      { backgroundColor: good ? "#166534" : "#b91c1c" },
      { backgroundColor: "#1e293b" },
    ],
    { duration: 550, easing: "ease-out" },
  );

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  el.animate(
    good
      ? [
          { transform: "scale(1)" },
          { transform: "scale(1.05)" },
          { transform: "scale(1)" },
        ]
      : [
          { transform: "translateX(0)" },
          { transform: "translateX(-12px)" },
          { transform: "translateX(12px)" },
          { transform: "translateX(-9px)" },
          { transform: "translateX(9px)" },
          { transform: "translateX(0)" },
        ],
    { duration: good ? 250 : 420, easing: "ease-in-out" },
  );
}

/**
 * Three LEDs for the visit. A thrown dart is green for a hit and red for a
 * miss; the dart in your hand glows white. `pair` lights darts 1 and 2 together.
 */
export function DartsCard({
  dart,
  results,
  pair = false,
  wide = false,
  column = false,
  snug = false,
}: {
  dart: number;
  results: boolean[];
  pair?: boolean;
  wide?: boolean;
  column?: boolean;
  // Less padding, for screens that are tight on height.
  snug?: boolean;
}) {
  const label = pair ? "Darts 1 and 2" : `Dart ${dart + 1}`;
  return (
    <div
      className={`flex items-center rounded-2xl border border-slate-700 bg-slate-800 text-center ${
        wide
          ? "mt-3 justify-between px-5 py-3"
          : column
            ? `flex-col justify-center px-2 ${snug ? "py-2" : "py-3"}`
            : "flex-col justify-center p-3"
      }`}
    >
      <p className={column ? "text-xs text-slate-400" : "text-sm text-slate-400"}>Darts</p>
      <div
        className={`flex ${snug ? "gap-1.5" : "gap-2"} ${wide ? "" : snug ? "mt-1.5" : "mt-3"} ${column ? "flex-col" : ""}`}
        role="img"
        aria-label={label}
      >
        {[0, 1, 2].map((i) => {
          const result = results[i];
          const now = pair ? i < 2 : i === dart;
          return (
            <span
              key={i}
              className={`h-5 w-5 rounded-full border-2 ${
                result === true
                  ? "border-green-500 bg-green-500"
                  : result === false
                    ? "border-red-500 bg-red-500"
                    : now
                      ? "border-white bg-transparent shadow-[0_0_10px_2px_rgba(255,255,255,0.55)]"
                      : "border-slate-600 bg-transparent"
              }`}
            />
          );
        })}
      </div>
      <p className={`text-xs text-slate-400 ${wide ? "" : snug ? "mt-1" : "mt-2"}`}>
        {column ? `${dart + 1}` : label}
      </p>
    </div>
  );
}

/** A grid of numbers (or targets) that fill in green as you get through them. */
export function Boxes({
  labels,
  states,
  current,
  columns,
  small = false,
}: {
  labels: (string | number)[];
  states: (string | undefined)[];
  current: number;
  columns: number;
  small?: boolean;
}) {
  return (
    <div
      className={`grid ${small ? "mt-2 gap-0.5" : "mt-4 gap-1"}`}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {labels.map((label, i) => {
        const state = states[i];
        return (
          <div
            key={`${label}-${i}`}
            className={`rounded-md border text-center font-bold ${
              small ? "py-1 text-[10px]" : "py-2 text-sm"
            } ${
              state === "p"
                ? "border-green-700 bg-green-700"
                : state === "f"
                  ? "border-red-700 bg-red-700"
                  : i === current
                    ? "border-white bg-slate-700"
                    : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
}
