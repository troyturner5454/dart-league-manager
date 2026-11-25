"use client";

import { useEffect, useRef, useState } from "react";
import {
  BIG_DOUBLES_MAX,
  bigDoublesPoints,
  bobsLoss,
  bobsScore,
  doubleLabel,
  FINISH_DOUBLES,
  finishNumbers,
  finishSetup,
  finishVisit,
  HALVE_ROUNDS,
  halveRoundPoints,
  halveScore,
  bobsTargetLabel,
  bobsTargetValue,
  SavePayload,
  shanghaiCount,
} from "./practiceMeta";
import {
  CountButtons,
  DartsCard,
  ErrorBox,
  Frame,
  giveFeedback,
  HitLine,
  LevelBullets,
  QuitControls,
  QuitLink,
  SaveButton,
  Tile,
  UndoButton,
  usePersisted,
  useSaver,
} from "./PracticeUi";

type DrillProps = {
  onSave: (payload: SavePayload) => Promise<string | null>;
  onQuit: () => void;
};

/* ------------------------------------------------------------------ */
/* Checkout Practice                                                   */
/* ------------------------------------------------------------------ */

const IMPOSSIBLE_FINISHES = new Set([159, 162, 163, 165, 166, 168, 169]);

const CHECKOUT_RANGES: Record<string, { label: string; min: number; max: number }> = {
  easy: { label: "Easy (2-60)", min: 2, max: 60 },
  medium: { label: "Medium (61-100)", min: 61, max: 100 },
  hard: { label: "Hard (101-170)", min: 101, max: 170 },
  all: { label: "Everything (2-170)", min: 2, max: 170 },
};

const CHECKOUT_ATTEMPTS = 10;

const DARTS_OPTIONS = [
  { darts: 3, label: "3 darts", note: "One visit" },
  { darts: 6, label: "6 darts", note: "Two visits" },
  { darts: 9, label: "9 darts", note: "Three visits" },
];

function pickFinishes(min: number, max: number, count: number) {
  const pool: number[] = [];
  for (let n = min; n <= max; n++) {
    if (!IMPOSSIBLE_FINISHES.has(n)) pool.push(n);
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

// A dart: m = 0 miss, 1 single, 2 double, 3 treble. n = 1-20, or 25 for the bull.
type Dart = [number, number];

type Attempt = { f: number; h: boolean; d: Dart[] };

type SlotKind = "pending" | "hit" | "miss" | "bust" | "finish" | "void";

type Slot = { kind: SlotKind; label: string };

function dartValue([m, n]: Dart) {
  return m === 0 ? 0 : m * n;
}

function dartLabel([m, n]: Dart) {
  if (m === 0) return "Miss";
  if (n === 25) return m === 2 ? "Bull" : "25";
  return `${["", "S", "D", "T"][m]}${n}`;
}

/**
 * Plays a finish dart by dart (double-out). A bust (below 0, leaving 1, or
 * reaching 0 without a double) ends that visit and puts the score back to
 * where the visit started.
 */
function simulate(finish: number, darts: Dart[], dartsAllowed: number) {
  const slots: Slot[] = Array.from({ length: dartsAllowed }, () => ({
    kind: "pending" as SlotKind,
    label: "",
  }));

  const dartAt: number[] = Array.from({ length: dartsAllowed }, () => -1);

  let remaining = finish;
  let visitStart = finish;
  let visit = 0;
  let position = 0;
  let finished = false;
  let busted = false;

  for (const [dartIndex, dart] of darts.entries()) {
    const index = visit * 3 + position;
    if (index >= dartsAllowed) break;

    const after = remaining - dartValue(dart);
    const label = dartLabel(dart);
    dartAt[index] = dartIndex;

    if (after === 0 && dart[0] === 2) {
      slots[index] = { kind: "finish", label };
      finished = true;
      break;
    }

    if (after <= 1) {
      // Bust: this dart and the rest of the visit do not count.
      slots[index] = { kind: "bust", label };
      for (let p = position + 1; p < 3; p++) {
        if (visit * 3 + p < dartsAllowed) {
          slots[visit * 3 + p] = { kind: "void", label: "" };
        }
      }
      remaining = visitStart;
      visit += 1;
      position = 0;
      busted = true;
      continue;
    }

    busted = false;
    remaining = after;
    slots[index] = {
      kind: dart[0] === 0 ? "miss" : "hit",
      label,
    };
    position += 1;

    if (position === 3) {
      visit += 1;
      position = 0;
      visitStart = remaining;
    }
  }

  const over = finished || visit * 3 + position >= dartsAllowed;

  return {
    slots,
    dartAt,
    remaining,
    finished,
    over,
    busted,
    visit: Math.min(visit, dartsAllowed / 3 - 1),
    position,
  };
}

const SLOT_STYLE: Record<SlotKind, string> = {
  pending: "border-slate-600 text-slate-500",
  hit: "border-sky-500 bg-sky-950 text-sky-100",
  miss: "border-amber-500 bg-amber-950 text-amber-100",
  bust: "border-red-500 bg-red-700 text-white",
  finish: "border-green-400 bg-green-600 text-white",
  void: "border-slate-800 bg-slate-950 text-slate-700",
};

export function CheckoutPractice({ onSave, onQuit }: DrillProps) {
  const [range, setRange] = usePersisted<string | null>("cp:range", null);
  const [perFinish, setPerFinish] = usePersisted<number | null>("cp:per", null);
  const [finishes, setFinishes] = usePersisted<number[]>("cp:finishes", []);
  const [attempts, setAttempts] = usePersisted<Attempt[]>("cp:attempts", []);
  const [darts, setDarts] = usePersisted<Dart[]>("cp:darts", []);
  const [mult, setMult] = usePersisted("cp:mult", 1);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  if (!range) {
    return (
      <Frame title="Checkout Practice">
        <p className="mt-2 text-slate-400">
          {CHECKOUT_ATTEMPTS} finishes. Pick a range.
        </p>

        <div className="mt-5 space-y-3">
          {Object.entries(CHECKOUT_RANGES).map(([key, info]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setRange(key);
                setFinishes(pickFinishes(info.min, info.max, CHECKOUT_ATTEMPTS));
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 p-4 text-left text-lg font-semibold"
            >
              {info.label}
            </button>
          ))}
        </div>

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  if (perFinish === null) {
    return (
      <Frame
        title="Checkout Practice"
        onBack={() => {
          setRange(null);
          setFinishes([]);
        }}
      >
        <p className="mt-2 text-slate-400">
          How many darts do you get for each finish?
        </p>

        <div className="mt-5 space-y-3">
          {DARTS_OPTIONS.map((option) => (
            <button
              key={option.darts}
              type="button"
              onClick={() => setPerFinish(option.darts)}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 p-4 text-left"
            >
              <span className="text-lg font-semibold">{option.label}</span>
              <span className="ml-3 text-slate-400">{option.note}</span>
            </button>
          ))}
        </div>

      </Frame>
    );
  }

  const done = attempts.length === finishes.length;
  const hits = attempts.filter((a) => a.h).length;
  const finish = done ? 0 : finishes[attempts.length];
  const sim = simulate(finish, darts, perFinish);

  function throwDart(m: number, n: number) {
    const dart: Dart = [m, n];
    const next = [...darts, dart];
    const result = simulate(finish, next, perFinish as number);
    const last = result.slots.filter((s) => s.kind !== "pending" && s.kind !== "void");
    const lastKind = last.length > 0 ? last[last.length - 1].kind : "hit";

    giveFeedback(cardRef.current, lastKind === "finish" || lastKind === "hit");
    setMult(1);

    if (result.over) {
      setAttempts([...attempts, { f: finish, h: result.finished, d: next }]);
      setDarts([]);
      setNote(
        result.finished
          ? `Checked out ${finish} with dart ${next.length}!`
          : `Missed ${finish} - left ${result.remaining}`,
      );
    } else {
      setDarts(next);
      setNote(lastKind === "bust" ? "BUST - the score goes back to the start of the visit" : "");
    }
  }

  function undo() {
    setNote("");

    if (darts.length > 0) {
      setDarts(darts.slice(0, -1));
    } else if (attempts.length > 0) {
      const last = attempts[attempts.length - 1];
      setAttempts(attempts.slice(0, -1));
      setDarts(last.d.slice(0, -1));
    }
  }

  function save() {
    run({
      drill: "checkout_practice",
      range: range as string,
      dartsPerFinish: perFinish as number,
      attempts,
    });
  }

  const started = attempts.length > 0 || darts.length > 0;

  if (!done) {
    const visitSlots = sim.slots.slice(sim.visit * 3, sim.visit * 3 + 3);
    // One LED per thrown dart: green for a scoring dart or the finish, red for a miss or bust.
    const thrown = visitSlots
      .filter((slot) => slot.kind !== "pending" && slot.kind !== "void")
      .map((slot) => slot.kind === "hit" || slot.kind === "finish");

    return (
      <Frame title="Checkout Practice" compact fill>
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold tracking-widest text-red-500">
            CHECKOUT PRACTICE
          </p>

          <div className="flex gap-1.5">
            {finishes.map((_, i) => {
              const result = attempts[i];
              return (
                <span
                  key={i}
                  className={
                    "h-3 w-3 rounded-full border-2 " +
                    (result
                      ? result.h
                        ? "border-green-500 bg-green-500"
                        : "border-red-500 bg-red-500"
                      : i === attempts.length
                        ? "border-white"
                        : "border-slate-600")
                  }
                />
              );
            })}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-[1fr_auto] gap-3">
        <div
          ref={cardRef}
          className="rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center"
        >
          <p className="text-xs text-slate-400">
            Finish {finish} · visit {sim.visit + 1} of {(perFinish as number) / 3}
          </p>
          <p className="mt-1 text-6xl font-bold leading-none">
            {sim.remaining}
            <span className="ml-2 text-base font-normal text-slate-400">left</span>
          </p>
          <p
            className={
              "mt-1 min-h-4 text-xs " +
              (note.startsWith("BUST") || note.startsWith("Missed")
                ? "text-red-300"
                : "text-green-300")
            }
          >
            {note}
          </p>
        </div>
        <DartsCard column dart={sim.position} results={thrown} />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            { m: 1, label: "Single" },
            { m: 2, label: "Double" },
            { m: 3, label: "Treble" },
          ].map((option) => (
            <button
              key={option.m}
              type="button"
              onClick={() => setMult(option.m)}
              className={
                mult === option.m
                  ? "rounded-lg bg-red-600 p-3 font-bold"
                  : "rounded-lg border border-slate-600 bg-slate-800 p-3 font-semibold text-slate-300"
              }
            >
              {option.label}
            </button>
          ))}
        </div>

        <div
          className="mt-2 grid grid-cols-5 gap-1.5"
          style={{
            flex: "1 1 0%",
            gridTemplateRows: "repeat(4, minmax(48px, 1fr))",
          }}
        >
          {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => throwDart(mult, n)}
              style={{ height: "100%" }}
              className="rounded-lg bg-slate-700 text-xl font-bold"
            >
              {n}
            </button>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={mult === 3}
            onClick={() => throwDart(mult, 25)}
            className={`rounded-lg p-4 font-bold disabled:opacity-30 ${mult === 2 ? "bg-red-600" : "bg-green-600"}`}
          >
            {mult === 2 ? "Bull (50)" : "Bull (25)"}
          </button>

          <button
            type="button"
            onClick={() => throwDart(0, 0)}
            className="rounded-lg bg-amber-700 p-4 font-bold"
          >
            Miss
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-sm text-slate-300">
          <span>
            Finish{" "}
            <strong>
              {Math.min(attempts.length + 1, finishes.length)}/{finishes.length}
            </strong>
            {"  ·  "}Checked out <strong>{hits}</strong>
          </span>

          <span className="flex gap-3">
            <button
              type="button"
              disabled={!started}
              onClick={undo}
              className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Undo
            </button>

            <QuitLink started={started} onQuit={onQuit} />
          </span>
        </div>
      </Frame>
    );
  }

  return (
    <Frame title="Checkout Practice">
      <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
        <p className="text-xl font-bold">Session complete</p>
        <p className="mt-2 text-5xl font-bold">
          {hits} / {finishes.length}
        </p>
        <p className="mt-1 text-slate-300">
          {Math.round((hits / finishes.length) * 100)}% checked out with{" "}
          {perFinish} darts each
        </p>
      </div>

      <div className="mt-4 space-y-1 text-sm text-slate-300">
        {attempts.map((a, i) => (
          <p
            key={i}
            className="flex justify-between rounded-lg bg-slate-950 px-3 py-2"
          >
            <span>{a.f}</span>
            <span className={a.h ? "text-green-400" : "text-red-400"}>
              {a.h
                ? `checked out · dart ${a.d.length}`
                : `missed · left ${simulate(a.f, a.d, perFinish).remaining}`}
            </span>
          </p>
        ))}
      </div>

      <UndoButton disabled={false} onClick={undo} label="Undo last dart" />

      <ErrorBox message={error} />
      <SaveButton saving={saving} onClick={save} />
      <QuitControls
        started={started}
        onQuit={onQuit}
        label="Discard and exit"
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Scoring (dart by dart)                                              */
/* ------------------------------------------------------------------ */

export function DartPad({
  mult,
  setMult,
  onThrow,
  compact = false,
  rowMin,
}: {
  mult: number;
  setMult: (value: number) => void;
  onThrow: (m: number, n: number) => void;
  /** Shorter buttons, for screens that are tight on height. */
  compact?: boolean;
  /** Smallest height of a number button in px (default 48, or 38 when compact). */
  rowMin?: number;
}) {
  return (
    <>
      <div className={`${compact ? "mt-2" : "mt-3"} grid grid-cols-3 gap-2`}>
        {[
          { m: 1, label: "Single" },
          { m: 2, label: "Double" },
          { m: 3, label: "Treble" },
        ].map((option) => (
          <button
            key={option.m}
            type="button"
            onClick={() => setMult(option.m)}
            className={
              mult === option.m
                ? `rounded-lg bg-red-600 font-bold ${compact ? "p-2" : "p-3"}`
                : `rounded-lg border border-slate-600 bg-slate-800 font-semibold text-slate-300 ${compact ? "p-2" : "p-3"}`
            }
          >
            {option.label}
          </button>
        ))}
      </div>

      <div
        className="mt-2 grid grid-cols-5 gap-1.5"
        style={{
          flex: "1 1 0%",
          gridTemplateRows: `repeat(4, minmax(${rowMin ?? (compact ? 38 : 48)}px, 1fr))`,
        }}
      >
        {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onThrow(mult, n)}
            style={{ height: "100%" }}
            className="rounded-lg bg-slate-700 text-xl font-bold"
          >
            {n}
          </button>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={mult === 3}
          onClick={() => onThrow(mult, 25)}
          className={`rounded-lg font-bold disabled:opacity-30 ${compact ? "p-2.5" : "p-4"} ${mult === 2 ? "bg-red-600" : "bg-green-600"}`}
        >
          {mult === 2 ? "Bull (50)" : "Bull (25)"}
        </button>

        <button
          type="button"
          onClick={() => onThrow(0, 0)}
          className={`rounded-lg bg-amber-700 font-bold ${compact ? "p-2.5" : "p-4"}`}
        >
          Miss
        </button>
      </div>
    </>
  );
}

const SCORING_ROUNDS = 10;

export function ScoringDrill({ onSave, onQuit }: DrillProps) {
  const [rounds, setRounds] = useState<Dart[][]>([]);
  const [current, setCurrent] = useState<Dart[]>([]);
  const [mult, setMult] = useState(1);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  const roundTotals = rounds.map((r) => r.reduce((s, d) => s + dartValue(d), 0));
  const total = roundTotals.reduce((a, b) => a + b, 0);
  const average = rounds.length > 0 ? total / rounds.length : 0;
  const best = roundTotals.reduce((a, b) => Math.max(a, b), 0);
  const currentTotal = current.reduce((s, d) => s + dartValue(d), 0);
  const started = rounds.length > 0 || current.length > 0;
  const done = rounds.length === SCORING_ROUNDS;

  function throwDart(m: number, n: number) {
    if (done) return;

    const dart: Dart = [m, n];
    const next = [...current, dart];

    giveFeedback(cardRef.current, m !== 0);
    setMult(1);

    if (next.length === 3) {
      const roundScore = next.reduce((s, d) => s + dartValue(d), 0);
      setRounds([...rounds, next]);
      setCurrent([]);
      setNote(
        `Round ${rounds.length + 1}: ${roundScore} (${next.map(dartLabel).join(", ")})`,
      );
    } else {
      setCurrent(next);
      setNote("");
    }
  }

  function undo() {
    setNote("");

    if (current.length > 0) {
      setCurrent(current.slice(0, -1));
    } else if (rounds.length > 0) {
      const last = rounds[rounds.length - 1];
      setRounds(rounds.slice(0, -1));
      setCurrent(last.slice(0, -1));
    }
  }

  function save() {
    run({ drill: "scoring", visits: rounds });
  }

  const canFinish = rounds.length > 0 && current.length === 0;

  return (
    <Frame title="Scoring" compact fill>
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold tracking-widest text-red-500">
          SCORING PRACTICE
        </p>
        <p className="text-xs text-slate-400">
          Round {Math.min(rounds.length + 1, SCORING_ROUNDS)} of {SCORING_ROUNDS}
        </p>
      </div>

      <div
        ref={cardRef}
        className="mt-3 rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center"
      >
        <p className="text-xs text-slate-400">
          3-dart average <strong className="text-white">{average.toFixed(1)}</strong>
          {" · "}best round <strong className="text-white">{best}</strong>
        </p>
        <p className="mt-1 text-6xl font-bold leading-none">
          {done ? total : currentTotal}
          <span className="ml-2 text-base font-normal text-slate-400">
            {done ? `total · ${SCORING_ROUNDS} rounds` : `round ${rounds.length + 1}`}
          </span>
        </p>
        <p className="mt-1 min-h-4 text-xs text-green-300">{note}</p>
      </div>

      {done && (
        <div
          className="mt-3 rounded-2xl border border-green-700 bg-green-950 p-4"
          style={{ flex: "1 1 0%" }}
        >
          <p className="text-center text-lg font-bold">
            {SCORING_ROUNDS} rounds complete
          </p>
          <p className="mt-1 text-center text-slate-300">
            Tap Finish and Save to keep this session.
          </p>

          <div className="mt-4 grid grid-cols-5 gap-2 text-center">
            {roundTotals.map((score, i) => (
              <div key={i} className="rounded-lg bg-slate-950 py-2">
                <p className="text-xs text-slate-400">R{i + 1}</p>
                <p className="text-lg font-bold">{score}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {!done && (
        <>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => {
          const dart = current[i];

          return dart ? (
            <button
              key={i}
              type="button"
              onClick={() => {
                setCurrent(current.slice(0, i));
                setNote("");
              }}
              className={
                "h-16 rounded-xl border-2 text-xl font-bold " +
                (dart[0] === 0
                  ? SLOT_STYLE.miss
                  : SLOT_STYLE.hit)
              }
            >
              {dartLabel(dart)}
              <span className="block text-xs font-normal opacity-70">
                {dartValue(dart)}
              </span>
            </button>
          ) : (
            <div
              key={i}
              className={
                "flex h-16 items-center justify-center rounded-xl border-2 text-sm font-bold " +
                (i === current.length
                  ? "border-white text-white"
                  : SLOT_STYLE.pending)
              }
            >
              {i === current.length ? `Dart ${i + 1}` : ""}
            </div>
          );
        })}
      </div>

      <DartPad mult={mult} setMult={setMult} onThrow={throwDart} />
        </>
      )}

      <ErrorBox message={error} />

      <button
        type="button"
        disabled={!canFinish || saving}
        onClick={save}
        className="mt-3 w-full rounded-xl bg-red-600 p-3 font-bold disabled:opacity-40"
      >
        {saving
          ? "Saving..."
          : current.length > 0
            ? "Finish this round to save"
            : rounds.length === 0
              ? "Throw a round to save"
              : "Finish and Save"}
      </button>

      <div className="mt-3 flex items-center justify-end gap-3 text-sm">
        <button
          type="button"
          disabled={!started}
          onClick={undo}
          className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40"
        >
          Undo
        </button>

        <QuitLink started={started} onQuit={onQuit} />
      </div>
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Bob's 27                                                            */
/* ------------------------------------------------------------------ */

export function Bobs27({ onSave, onQuit }: DrillProps) {
  // Easy: start on 50 and a miss costs half. Hard: start on 27, a miss costs the full value.
  const [level, setLevel] = usePersisted<"easy" | "hard" | null>("bobs:level", null);
  const [chosen, setChosen] = usePersisted<"easy" | "hard">("bobs:chosen", "easy");
  const [hits, setHits] = usePersisted<number[]>("bobs:hits", []);
  const { saving, error, run } = useSaver(onSave);

  if (level === null) {
    return (
      <Frame title="Bob's 27">
        <LevelBullets value={chosen} onChange={setChosen} />
        <p className="mt-4 text-slate-300">
          {chosen === "easy"
            ? "Start on 50. A miss only costs half the double's value."
            : "Start on 27. A miss costs the full value of the double."}
        </p>
        <p className="mt-2 text-sm text-slate-400">
          D1 to D20, then Bull, 3 darts each. Every hit adds the double's value. Drop to 0 or
          below and you bust.
        </p>
        <button
          type="button"
          onClick={() => setLevel(chosen)}
          className="mt-6 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
        >
          Start
        </button>
        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const score = bobsScore(hits, level);
  const bust = hits.length > 0 && score <= 0;
  const done = bust || hits.length === 21;
  const index = hits.length;

  function save() {
    run({ drill: "bobs_27", hits, level: level as "easy" | "hard" });
  }

  return (
    <Frame title={`Bob's 27: ${level === "easy" ? "Easy" : "Hard"}`}>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Tile label="Score" value={String(score)} />
        <Tile
          label="Doubles done"
          value={`${hits.length} / 21`}
        />
      </div>
      <HitLine hits={hits.reduce((a, b) => a + b, 0)} darts={hits.length * 3} />

      {!done && (
        <>
          <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-800 p-6 text-center">
            <p className="text-sm text-slate-400">
              How many of your 3 darts hit it?
            </p>
            <p className="mt-2 text-7xl font-bold">{bobsTargetLabel(index)}</p>
            <p className="mt-2 text-slate-400">
              Each hit +{bobsTargetValue(index)} · all miss −{bobsLoss(index, level)}
            </p>
          </div>

          <CountButtons max={3} onPick={(value) => setHits([...hits, value])} />

          <UndoButton
            disabled={hits.length === 0}
            onClick={() => setHits(hits.slice(0, -1))}
            label="Undo last double"
          />
        </>
      )}

      {done && (
        <div
          className={
            bust
              ? "mt-5 rounded-2xl border border-red-700 bg-red-950 p-6 text-center"
              : "mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center"
          }
        >
          <p className="text-xl font-bold">
            {bust
              ? `Bust on ${bobsTargetLabel(hits.length - 1)}`
              : "All 21 doubles done!"}
          </p>
          <p className="mt-2 text-5xl font-bold">{score}</p>
          <p className="mt-1 text-slate-300">final score</p>
        </div>
      )}

      {done && (
        <UndoButton
          disabled={false}
          onClick={() => setHits(hits.slice(0, -1))}
          label="Undo last double"
        />
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={hits.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/** Ten round boxes, three dots each, coloured per dart. */
function RoundTracker({ darts, count }: { darts: (string | undefined)[]; count: number }) {
  const rounds = Math.ceil(count / 3);
  const done = darts.length >= count;
  return (
    <div className="mt-4 grid gap-1" style={{ gridTemplateColumns: `repeat(${rounds}, minmax(0, 1fr))` }}>
      {Array.from({ length: rounds }, (_, r) => {
        const current = !done && Math.floor(darts.length / 3) === r;
        return (
          <div
            key={r}
            className={`flex flex-col items-center gap-1 rounded-md border px-0.5 py-1.5 ${
              current ? "border-white bg-slate-700" : "border-slate-700 bg-slate-900"
            }`}
          >
            <span className="text-[10px] text-slate-400">{r + 1}</span>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full ${darts[r * 3 + i] ?? "bg-slate-600"}`}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Big Doubles                                                         */
/* ------------------------------------------------------------------ */

// D20 down to D10, then Bull. 3 darts at each.
const BIG_TARGETS = [
  "D20", "D19", "D18", "D17", "D16", "D15",
  "D14", "D13", "D12", "D11", "D10", "Bull",
];

export function BigDoubles({ onSave, onQuit }: DrillProps) {
  // One entry per dart thrown: true = finished the double (or your route to it).
  const [log, setLog] = useState<boolean[]>([]);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  // Replay the darts into finished targets: a hit ends the target, as do 3 darts.
  const results: { cleared: boolean; darts: number }[] = [];
  const colours: (string | undefined)[] = [];
  let visit: boolean[] = [];
  for (const hit of log) {
    visit.push(hit);
    if (hit || visit.length === 3) {
      results.push({ cleared: hit, darts: visit.length });
      for (let i = 0; i < 3; i++) {
        colours.push(
          i < visit.length ? (visit[i] ? "bg-green-600" : "bg-red-600") : undefined,
        );
      }
      visit = [];
    }
  }

  const index = results.length;
  const done = index === 12;
  const cleared = results.filter((v) => v.cleared).length;
  const points = bigDoublesPoints(results.map((v) => [v.cleared ? 1 : 0, v.darts]));
  const last = index > 0 ? results[index - 1] : null;

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit]);
  }

  function save() {
    run({
      drill: "big_doubles",
      visits: results.map((v) => [v.cleared ? 1 : 0, v.darts] as [number, number]),
    });
  }

  return (
    <Frame title="Big Doubles">
      <RoundTracker
        count={36}
        darts={[...colours, ...visit.map((h) => (h ? "bg-green-600" : "bg-red-600"))]}
      />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Target" value={`${Math.min(index + 1, 12)} / 12`} />
        <Tile label="Dart" value={done ? "-" : `${visit.length + 1} / 3`} />
        <Tile label="Points" value={String(points)} />
      </div>
      <HitLine hits={log.filter(Boolean).length} darts={log.length} />

      {!done && (
        <>
          <div
            ref={cardRef}
            className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
          >
            <p className="text-sm text-slate-400">Finish</p>
            <p className="mt-1 text-6xl font-bold">{BIG_TARGETS[index]}</p>
            <p className="mt-2 text-sm text-slate-400">
              3 darts: 3, 2 or 1 points{index === 11 ? " (Bull counts double)" : ""}. Missed it? Pick your own route.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => throwDart(true)}
              className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
            >
              HIT
            </button>
            <button
              type="button"
              onClick={() => throwDart(false)}
              className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
            >
              MISS
            </button>
          </div>

          {last && (
            <p className="mt-3 text-center text-xs text-slate-500">
              {BIG_TARGETS[index - 1]}:{" "}
              {last.cleared
                ? `finished in ${last.darts} dart${last.darts === 1 ? "" : "s"}`
                : "not cleared"}
            </p>
          )}

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">{points} / {BIG_DOUBLES_MAX}</p>
          <p className="mt-1 text-slate-300">
            {cleared} of 12 cleared · {results.reduce((a, v) => a + v.darts, 0)} darts thrown
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Halve-It                                                            */
/* ------------------------------------------------------------------ */

type HalveDart = [number, number];
type HalveChip = { label: string; dart: HalveDart; cls: string };

const HALVE_DARTS = 27;

const MISS_CHIP: HalveChip = { label: "Miss", dart: [0, 0], cls: "bg-red-600" };

function halvePad(round: number): { cols: number; chips: HalveChip[] } {
  if (round <= 5) {
    const t = 20 - round;
    return {
      cols: 2,
      chips: [
        { label: `Single (${t})`, dart: [1, t], cls: "bg-slate-700" },
        { label: `Double (${t * 2})`, dart: [2, t], cls: "bg-green-700" },
        { label: `Treble (${t * 3})`, dart: [3, t], cls: "bg-green-600" },
        MISS_CHIP,
      ],
    };
  }

  if (round === 8) {
    return {
      cols: 3,
      chips: [
        { label: "Bull (25)", dart: [1, 25], cls: "bg-green-600" },
        { label: "Bull (50)", dart: [2, 25], cls: "bg-red-700" },
        { label: "Miss", dart: [0, 0], cls: "bg-amber-700" },
      ],
    };
  }

  const mult = round === 6 ? 2 : 3;
  const letter = round === 6 ? "D" : "T";
  const chips: HalveChip[] = Array.from({ length: 20 }, (_, i) => {
    const n = 20 - i;
    return { label: `${letter}${n}`, dart: [mult, n] as HalveDart, cls: "bg-slate-700" };
  });
  if (round === 6) {
    chips.push({ label: "Bull (50)", dart: [2, 25], cls: "bg-red-700" });
  }
  chips.push(MISS_CHIP);
  return { cols: 5, chips };
}

export function HalveIt({ onSave, onQuit }: DrillProps) {
  const [log, setLog] = usePersisted<HalveDart[]>("halve:log", []);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  const round = Math.floor(log.length / 3);
  const done = log.length === HALVE_DARTS;

  const visits: HalveDart[][] = [];
  for (let r = 0; r < 9; r++) {
    const v = log.slice(r * 3, r * 3 + 3);
    if (v.length === 3) visits.push(v);
  }

  const { score, halved } = halveScore(visits);
  const current = log.slice(round * 3);
  const thisRound = done ? 0 : halveRoundPoints(round, current);
  const lastPoints =
    visits.length > 0
      ? halveRoundPoints(visits.length - 1, visits[visits.length - 1])
      : null;

  function throwDart(dart: HalveDart) {
    giveFeedback(cardRef.current, halveRoundPoints(round, [dart]) > 0);
    setLog([...log, dart]);
  }

  function save() {
    run({ drill: "halve_it", visits });
  }

  const pad = done ? null : halvePad(round);

  return (
    <Frame title="Halve-It">
      <RoundTracker
        count={HALVE_DARTS}
        darts={log.map((d, i) =>
          halveRoundPoints(Math.floor(i / 3), [d]) > 0 ? "bg-green-600" : "bg-red-600",
        )}
      />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Round" value={`${Math.min(round + 1, 9)} / 9`} />
        <Tile label="Score" value={String(score)} />
        <Tile label="This round" value={done ? "-" : `+${thisRound}`} />
      </div>
      <HitLine
        hits={log.filter((d, i) => halveRoundPoints(Math.floor(i / 3), [d]) > 0).length}
        darts={log.length}
      />

      {!done && pad && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center"
            >
              <p className="text-sm text-slate-400">
                Round {round + 1} · dart {(log.length % 3) + 1} of 3
              </p>
              <p className="mt-1 text-5xl font-bold">{HALVE_ROUNDS[round]}</p>
              {lastPoints !== null && (
                <p
                  className={`mt-2 text-sm font-semibold ${
                    lastPoints === 0 ? "text-red-400" : "text-slate-400"
                  }`}
                >
                  {lastPoints === 0
                    ? "Last round: no hit, score halved!"
                    : `Last round: +${lastPoints}`}
                </p>
              )}
            </div>
            <DartsCard
              column
              dart={log.length % 3}
              results={log
                .slice(log.length - (log.length % 3))
                .map((d) => halveRoundPoints(round, [d]) > 0)}
            />
          </div>

          <div
            className="mt-4 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${pad.cols}, minmax(0, 1fr))` }}
          >
            {pad.chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => throwDart(chip.dart)}
                className={`rounded-lg p-3 font-bold ${chip.cls} ${
                  pad.cols === 5 ? "text-lg" : "p-5 text-lg"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">{score} pts</p>
          <p className="mt-1 text-slate-300">
            Halved {halved} time{halved === 1 ? "" : "s"}
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Pick-a-Double                                                       */
/* ------------------------------------------------------------------ */

export function PickADouble({ onSave, onQuit }: DrillProps) {
  const [target, setTarget] = useState<number | null>(null);
  const [log, setLog] = useState<boolean[]>([]);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  if (target === null) {
    const choices = [...Array.from({ length: 20 }, (_, i) => 20 - i), 25];
    return (
      <Frame title="Pick-a-Double">
        <p className="mt-2 text-slate-400">
          30 darts at one double. Pick yours.
        </p>

        <div className="mt-5 grid grid-cols-5 gap-2">
          {choices.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTarget(t)}
              className="rounded-xl border border-slate-700 bg-slate-800 p-3 text-lg font-bold"
            >
              {t === 25 ? "Bull" : `D${t}`}
            </button>
          ))}
        </div>

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const label = doubleLabel(target);
  const total = log.filter(Boolean).length;
  const done = log.length === 30;

  const hits: number[] = [];
  for (let v = 0; v < 10; v++) {
    hits.push(log.slice(v * 3, v * 3 + 3).filter(Boolean).length);
  }

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit]);
  }

  function save() {
    run({ drill: "pick_a_double", target: target as number, hits });
  }

  return (
    <Frame title="Pick-a-Double">
      <RoundTracker
        count={30}
        darts={log.map((h) => (h ? "bg-green-600" : "bg-red-600"))}
      />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Target" value={label} />
        <Tile label="Dart" value={`${Math.min(log.length + 1, 30)} / 30`} />
        <Tile label="Hits" value={String(total)} />
      </div>
      <HitLine hits={total} darts={log.length} />

      {!done && (
        <>
          <div
            ref={cardRef}
            className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
          >
            <p className="text-sm text-slate-400">
              Visit {Math.floor(log.length / 3) + 1} · dart {(log.length % 3) + 1} of 3
            </p>
            <p className="mt-1 text-6xl font-bold">{label}</p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => throwDart(true)}
              className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
            >
              HIT
            </button>
            <button
              type="button"
              onClick={() => throwDart(false)}
              className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
            >
              MISS
            </button>
          </div>

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">{total} / 30</p>
          <p className="mt-1 text-slate-300">
            {Math.round((total / 30) * 100)}% on {label}
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Marks drills: Pick-a-Number and Cricket Marks                       */
/* ------------------------------------------------------------------ */

// Colour of each dart's dot: miss, single, double, treble.
const MARK_COLOURS = ["bg-red-600", "bg-green-700", "bg-green-500", "bg-sky-500"];

function MarksCore({
  title,
  count,
  labelFor,
  noTreble,
  maxScore,
  scoreLabel,
  payload,
  onSave,
  onQuit,
}: DrillProps & {
  title: string;
  count: number;
  labelFor: (dart: number) => string;
  noTreble: (dart: number) => boolean;
  maxScore: number;
  scoreLabel: string;
  payload: (marks: number[]) => SavePayload;
}) {
  // One entry per dart: 0 = miss, 1 = single, 2 = double, 3 = treble.
  const [marks, setMarks] = usePersisted<number[]>("marks:marks", []);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  const index = marks.length;
  const done = index === count;
  const total = marks.reduce((a, b) => a + b, 0);
  const hits = marks.filter((m) => m > 0).length;
  const bull = !done && noTreble(index);

  function throwDart(mark: number) {
    giveFeedback(cardRef.current, mark > 0);
    setMarks([...marks, mark]);
  }

  const buttons = bull
    ? [
        { mark: 0, label: "Miss" },
        { mark: 1, label: "Bull (25)" },
        { mark: 2, label: "Bull (50)" },
      ]
    : [
        { mark: 0, label: "Miss" },
        { mark: 1, label: "Single" },
        { mark: 2, label: "Double" },
        { mark: 3, label: "Treble" },
      ];

  return (
    <Frame title={title}>
      <RoundTracker count={count} darts={marks.map((m) => MARK_COLOURS[m])} />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Target" value={done ? "-" : labelFor(index)} />
        <Tile label="Dart" value={`${Math.min(index + 1, count)} / ${count}`} />
        <Tile label={scoreLabel} value={String(total)} />
      </div>
      <HitLine hits={hits} darts={marks.length} />

      {!done && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">
                Visit {Math.floor(index / 3) + 1} · dart {(index % 3) + 1} of 3
              </p>
              <p className="mt-1 text-6xl font-bold">{labelFor(index)}</p>
            </div>
            <DartsCard
              column
              dart={index % 3}
              results={marks.slice(index - (index % 3)).map((mk) => mk > 0)}
            />
          </div>

          <div
            className="mt-4 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${buttons.length}, minmax(0, 1fr))` }}
          >
            {buttons.map((b) => (
              <button
                key={b.mark}
                type="button"
                onClick={() => throwDart(b.mark)}
                className={`rounded-xl p-5 text-lg font-bold ${MARK_COLOURS[b.mark]}`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <UndoButton
            disabled={marks.length === 0}
            onClick={() => setMarks(marks.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">
            {total} / {maxScore}
          </p>
          <p className="mt-1 text-slate-300">
            {Math.round((hits / count) * 100)}% hit
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={() => run(payload(marks))} />}
      <QuitControls
        started={marks.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

export function PickANumber(props: DrillProps) {
  const [target, setTarget] = useState<number | null>(null);

  if (target === null) {
    return (
      <Frame title="Pick-a-Number">
        <p className="mt-2 text-slate-400">
          30 darts at one number. Single 1, double 2, treble 3. Pick yours.
        </p>

        <div className="mt-5 grid grid-cols-5 gap-2">
          {Array.from({ length: 20 }, (_, i) => 20 - i).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTarget(n)}
              className="rounded-xl border border-slate-700 bg-slate-800 p-3 text-lg font-bold"
            >
              {n}
            </button>
          ))}
        </div>

        <QuitControls started={false} onQuit={props.onQuit} label="Back" />
      </Frame>
    );
  }

  return (
    <MarksCore
      title="Pick-a-Number"
      count={30}
      labelFor={() => String(target)}
      noTreble={() => false}
      maxScore={90}
      scoreLabel="Points"
      payload={(marks) => ({ drill: "pick_a_number", target, marks })}
      {...props}
    />
  );
}

const CRICKET_TARGETS = ["20", "19", "18", "17", "16", "15", "Bull"];

export function CricketMarks(props: DrillProps) {
  return (
    <MarksCore
      title="Cricket Marks"
      count={21}
      labelFor={(dart) => CRICKET_TARGETS[Math.floor(dart / 3)]}
      noTreble={(dart) => dart >= 18}
      maxScore={60}
      scoreLabel="Marks"
      payload={(marks) => ({ drill: "cricket_marks", marks })}
      {...props}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Checkout 41 to 50                                                   */
/* ------------------------------------------------------------------ */

export function CheckoutFinish({ onSave, onQuit }: DrillProps) {
  const [pick, setPick] = usePersisted<{ double: number; level: "easy" | "hard" } | null>("finish:pick", null);
  // Easy / Hard choice on the start screen (the bullets above the doubles).
  const [chosenLevel, setChosenLevel] = usePersisted<"easy" | "hard">("finish:level", "easy");
  // One entry per dart: 1 = hit, 0 = miss.
  const [log, setLog] = usePersisted<number[]>("finish:log", []);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  // Picker -> play screen (and back) starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pick === null]);

  if (pick === null) {
    return (
      <Frame title="Single to Double">
        <div className="mt-4 flex gap-6" role="radiogroup" aria-label="Level">
          {(["easy", "hard"] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={chosenLevel === l}
              onClick={() => setChosenLevel(l)}
              className="flex items-center gap-2 text-lg font-bold"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  chosenLevel === l ? "border-red-500" : "border-slate-500"
                }`}
              >
                {chosenLevel === l && (
                  <span className="h-3 w-3 rounded-full bg-red-500" />
                )}
              </span>
              {l === "easy" ? "Easy" : "Hard"}
            </button>
          ))}
        </div>

        <p className="mt-2 text-sm text-slate-400">
          {chosenLevel === "easy"
            ? "3 darts at each number from 41 to 50, then move on."
            : "Move up only when you finish. Miss and you drop back a number."}
        </p>

        <div className="mt-5 space-y-3">
          {FINISH_DOUBLES.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setPick({ double: d, level: chosenLevel })}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 p-4 text-left"
            >
              <span className="block text-2xl font-bold">D{d} finish</span>
              <span className="block text-sm text-slate-400">
                Leave {d * 2}: 41 to {2 * d + 20}, hit S{finishSetup(41, d)} up to S20
              </span>
            </button>
          ))}
        </div>

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const { double, level } = pick;
  const hard = level === "hard";
  const numbers = finishNumbers(double);
  const count = numbers.length;

  // Replay the darts: setup single first, then the double. A finish or 3 darts ends a number.
  // Easy always moves on; Hard moves up only on a finish and drops back one on a miss.
  const visits: number[][] = [];
  let visit: number[] = [];
  let stage = 0; // 0 = aiming at the setup single, 1 = aiming at the double
  let index = 0; // position on the ladder
  let lastNote = "";
  for (const dart of log) {
    visit.push(dart);
    let finished = false;
    if (stage === 0) {
      if (dart === 1) stage = 1;
    } else if (dart === 1) {
      finished = true;
    }
    if (finished || visit.length === 3) {
      const number = numbers[Math.min(index, count - 1)];
      visits.push(visit);
      if (hard) {
        index = finished ? index + 1 : Math.max(0, index - 1);
        lastNote = finished
          ? index >= count
            ? `${number} finished, that is the top!`
            : `${number} finished, up to ${numbers[index]}`
          : number === 41
            ? "41 missed, stay on 41"
            : `${number} missed, back to ${numbers[index]}`;
      } else {
        index = visits.length;
        lastNote = finished
          ? `${number} finished in ${visit.length} darts`
          : `${number} not finished`;
      }
      visit = [];
      stage = 0;
    }
  }

  const done = hard ? index >= count : visits.length === count;
  const number = numbers[Math.min(index, count - 1)];
  const setup = finishSetup(number, double);
  const cleared = visits.filter((v) => finishVisit(v)?.cleared).length;
  const hits = log.filter((d) => d === 1).length;

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit ? 1 : 0]);
  }

  function save() {
    run({ drill: "checkout_41_50", target: double, level, visits });
  }

  return (
    <Frame title={`D${double} ${hard ? "Hard" : "Easy"}: 41 to ${numbers[count - 1]}`}>
      <div className="mt-4 flex items-stretch gap-3">
        <div
          className="grid flex-1 gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.ceil(count / 2)}, minmax(0, 1fr))` }}
        >
          {numbers.map((n, i) => {
            const result = hard
              ? i < index
                ? "pass"
                : null
              : i < visits.length
                ? finishVisit(visits[i])?.cleared
                  ? "pass"
                  : "fail"
                : null;
            return (
              <div
                key={n}
                className={`rounded-md border py-2.5 text-center text-sm font-bold ${
                  result === "pass"
                    ? "border-green-700 bg-green-700"
                    : result === "fail"
                      ? "border-red-700 bg-red-700"
                      : i === index && !done
                        ? "border-white bg-slate-700"
                        : "border-slate-700 bg-slate-900 text-slate-400"
                }`}
              >
                {n}
              </div>
            );
          })}
        </div>
        <div className="flex flex-col items-center justify-center gap-3">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full ${
                visit[i] === undefined
                  ? "bg-slate-600"
                  : visit[i]
                    ? "bg-green-600"
                    : "bg-red-600"
              }`}
            />
          ))}
        </div>
      </div>

      {!done && (
        <div
          className="mt-3 grid grid-cols-3 gap-3"
          style={{ containerType: "inline-size" }}
        >
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-6 text-center">
            <p className="text-xs text-slate-400">Checkout</p>
            <p
              className="mt-2 font-bold leading-none"
              style={{ fontSize: "min(4.5rem, 16cqw)" }}
            >
              {number}
            </p>
          </div>
          <div
            ref={cardRef}
            className="col-span-2 flex flex-col items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-6 text-center"
          >
            <p className="text-xs text-slate-400">
              S{setup} - D{double}
            </p>
            <p
              className="mt-2 font-bold leading-none"
              style={{ fontSize: "min(4.5rem, 16cqw)" }}
            >
              {stage === 0 ? `S${setup}` : `D${double}`}
            </p>
          </div>
        </div>
      )}

      <HitLine hits={hits} darts={log.length} />

      {!done && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => throwDart(true)}
              className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
            >
              HIT
            </button>
            <button
              type="button"
              onClick={() => throwDart(false)}
              className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
            >
              MISS
            </button>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-3 text-center text-2xl font-bold">
            {hard ? `${log.length} - Darts` : `${cleared} - Finished`}
          </div>

          {lastNote && (
            <p className="mt-3 text-center text-xs text-slate-500">{lastNote}</p>
          )}

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          {hard ? (
            <>
              <p className="mt-2 text-5xl font-bold">{log.length} darts</p>
              <p className="mt-1 text-slate-300">
                to reach {numbers[count - 1]} on D{double} · {visits.length} visits
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-5xl font-bold">{cleared} / {count}</p>
              <p className="mt-1 text-slate-300">finished on D{double}</p>
            </>
          )}
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Treble Practice                                                     */
/* ------------------------------------------------------------------ */

const TREBLE_VISITS = 10;
const TREBLE_DARTS = TREBLE_VISITS * 3;

/** Treble Practice, Hard: climb T20 to T15, a treble within 3 darts moves you on. */
const TREBLE_LADDER = [20, 19, 18, 17, 16, 15];

function replayTrebleLadder(log: number[]) {
  let pos = 0;
  let streak = 0;
  for (const dart of log) {
    if (pos >= TREBLE_LADDER.length) break;
    if (dart === 1) {
      pos += 1;
      streak = 0;
    } else {
      streak += 1;
      if (streak === 3) {
        pos = Math.max(0, pos - 1);
        streak = 0;
      }
    }
  }
  return { pos, streak };
}

function TrebleLadder({ onSave, onQuit }: DrillProps) {
  const [log, setLog] = usePersisted<number[]>("treble:ladder", []);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  const { pos, streak } = replayTrebleLadder(log);
  const done = pos >= TREBLE_LADDER.length;
  const hits = log.filter((d) => d === 1).length;

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit ? 1 : 0]);
  }

  function save() {
    run({ drill: "treble_practice", level: "hard", log });
  }

  return (
    <Frame title="Treble Practice: Hard">
      <div className="mt-4 grid grid-cols-6 gap-1">
        {TREBLE_LADDER.map((t, i) => (
          <div
            key={t}
            className={`rounded-md border py-2 text-center text-sm font-bold ${
              i < pos
                ? "border-green-700 bg-green-700"
                : i === pos && !done
                  ? "border-white bg-slate-700"
                  : "border-slate-700 bg-slate-900 text-slate-400"
            }`}
          >
            T{t}
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Darts" value={String(log.length)} />
        <Tile label="Reached" value={`${pos} / ${TREBLE_LADDER.length}`} />
      </div>
      <HitLine hits={hits} darts={log.length} />

      {!done ? (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">Try {streak + 1} of 3 at this treble</p>
              <p className="mt-1 text-7xl font-bold leading-none">T{TREBLE_LADDER[pos]}</p>
            </div>
            <DartsCard
              column
              dart={log.length % 3}
              results={log.slice(log.length - (log.length % 3)).map((d) => d === 1)}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => throwDart(true)}
              className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
            >
              HIT
            </button>
            <button
              type="button"
              onClick={() => throwDart(false)}
              className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
            >
              MISS
            </button>
          </div>

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      ) : (
        <>
          <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
            <p className="text-xl font-bold">All 6 trebles done</p>
            <p className="mt-2 text-5xl font-bold">{log.length} darts</p>
            <p className="mt-1 text-slate-300">
              {Math.round((6 / log.length) * 100)}% hit
            </p>
          </div>
          <UndoButton
            disabled={false}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

export function TreblePractice({ onSave, onQuit }: DrillProps) {
  const [chosen, setChosen] = usePersisted<"easy" | "hard">("treble:chosen", "easy");
  const [ladder, setLadder] = usePersisted("treble:hard", false);
  const [target, setTarget] = usePersisted<number | null>("treble:target", null);
  // One entry per dart thrown: true = hit the treble.
  const [log, setLog] = usePersisted<boolean[]>("treble:log", []);
  const { saving, error, run } = useSaver(onSave);
  const cardRef = useRef<HTMLDivElement>(null);

  if (ladder) return <TrebleLadder onSave={onSave} onQuit={onQuit} />;

  if (target === null) {
    return (
      <Frame title="Treble Practice">
        <LevelBullets value={chosen} onChange={setChosen} />

        {chosen === "easy" ? (
          <>
            <p className="mt-4 text-slate-400">
              {TREBLE_VISITS} visits of 3 darts. Pick your treble.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-3">
              {[20, 19, 18].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTarget(t)}
                  className="rounded-xl border border-slate-700 bg-slate-800 p-5 text-2xl font-bold"
                >
                  T{t}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-slate-400">
              T20, T19, T18, T17, T16, then T15. Hit a treble within 3 darts to move on.
              Miss all 3 and you go back a number. Fewest darts wins.
            </p>

            <button
              type="button"
              onClick={() => setLadder(true)}
              className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
            >
              Start
            </button>
          </>
        )}

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const total = log.filter(Boolean).length;
  const done = log.length === TREBLE_DARTS;

  // Hits per visit of 3 darts, for saving.
  const hits: number[] = [];
  for (let v = 0; v < TREBLE_VISITS; v++) {
    hits.push(log.slice(v * 3, v * 3 + 3).filter(Boolean).length);
  }

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit]);
  }

  function save() {
    run({ drill: "treble_practice", target: target as number, hits });
  }

  return (
    <Frame title="Treble Practice">
      <RoundTracker
        count={TREBLE_DARTS}
        darts={log.map((h) => (h ? "bg-green-600" : "bg-red-600"))}
      />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Target" value={`T${target}`} />
        <Tile label="Dart" value={`${Math.min(log.length + 1, TREBLE_DARTS)} / ${TREBLE_DARTS}`} />
        <Tile label="Trebles hit" value={`${total}`} />
      </div>
      <HitLine hits={total} darts={log.length} />

      {!done && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">
                Visit {Math.floor(log.length / 3) + 1} · dart {(log.length % 3) + 1} of 3
              </p>
              <p className="mt-1 text-6xl font-bold">T{target}</p>
            </div>
            <DartsCard
              column
              dart={log.length % 3}
              results={log.slice(log.length - (log.length % 3))}
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => throwDart(true)}
              className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
            >
              HIT
            </button>
            <button
              type="button"
              onClick={() => throwDart(false)}
              className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
            >
              MISS
            </button>
          </div>

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">{total} / 30</p>
          <p className="mt-1 text-slate-300">
            {Math.round((total / 30) * 100)}% on T{target}
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Bull Practice                                                       */
/* ------------------------------------------------------------------ */

type BullDart = "B" | "S" | "M";

const BULL_DARTS = 30;

export function BullPractice({ onSave, onQuit }: DrillProps) {
  const [log, setLog] = useState<BullDart[]>([]);
  const { saving, error, run } = useSaver(onSave);

  const bullseyes = log.filter((d) => d === "B").length;
  const singles = log.filter((d) => d === "S").length;
  const points = bullseyes * 50 + singles * 25;
  const done = log.length === BULL_DARTS;

  function save() {
    run({ drill: "bull_practice", bullseyes, singles });
  }

  return (
    <Frame title="Bull Practice">
      <RoundTracker
        count={BULL_DARTS}
        darts={log.map((d) => (d === "B" ? "bg-red-600" : d === "S" ? "bg-green-600" : "bg-amber-700"))}
      />

      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Dart" value={`${Math.min(log.length + 1, BULL_DARTS)} / ${BULL_DARTS}`} />
        <Tile label="Bull (50)" value={String(bullseyes)} />
        <Tile label="Bull (25)" value={String(singles)} />
      </div>
      <HitLine hits={bullseyes + singles} darts={log.length} />

      {!done && (
        <>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setLog([...log, "B"])}
              className="rounded-xl bg-red-600 p-5 text-lg font-bold"
            >
              Bull (50)
            </button>

            <button
              type="button"
              onClick={() => setLog([...log, "S"])}
              className="rounded-xl bg-green-600 p-5 text-lg font-bold"
            >
              Bull (25)
            </button>

            <button
              type="button"
              onClick={() => setLog([...log, "M"])}
              className="rounded-xl bg-amber-700 p-5 text-lg font-bold"
            >
              Miss
            </button>
          </div>

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Session complete</p>
          <p className="mt-2 text-5xl font-bold">{points} pts</p>
          <p className="mt-1 text-slate-300">
            {bullseyes} × Bull (50) · {singles} × Bull (25) · {BULL_DARTS - bullseyes - singles} misses
          </p>
        </div>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Shanghai                                                            */
/* ------------------------------------------------------------------ */

// Each dart: 0 = miss, 1 = single, 2 = double, 3 = treble.
export function Shanghai({ onSave, onQuit }: DrillProps) {
  const [visits, setVisits] = useState<number[][]>([]);
  const [current, setCurrent] = useState<number[]>([]);
  const { saving, error, run } = useSaver(onSave);

  const number = visits.length + 1;
  const done = visits.length === 20;

  const points =
    visits.reduce(
      (sum, visit, i) => sum + visit.reduce((a, b) => a + b, 0) * (i + 1),
      0,
    ) +
    current.reduce((a, b) => a + b, 0) * number;

  function throwDart(code: number) {
    const next = [...current, code];

    if (next.length === 3) {
      setVisits([...visits, next]);
      setCurrent([]);
    } else {
      setCurrent(next);
    }
  }

  function undo() {
    if (current.length > 0) {
      setCurrent(current.slice(0, -1));
    } else if (visits.length > 0) {
      const last = visits[visits.length - 1];
      setVisits(visits.slice(0, -1));
      setCurrent(last.slice(0, -1));
    }
  }

  function save() {
    run({ drill: "shanghai", visits });
  }

  const dartsThrown = visits.length * 3 + current.length;
  const shanghais = shanghaiCount(visits);

  return (
    <Frame title="Shanghai">
      <div className="mt-5 grid grid-cols-3 gap-3">
        <Tile label="Number" value={done ? "20" : String(number)} />
        <Tile label="Points" value={String(points)} />
        <Tile label="Shanghais" value={String(shanghais)} />
      </div>
      <HitLine
        hits={[...visits.flat(), ...current].filter((code) => code > 0).length}
        darts={dartsThrown}
      />

      {!done && (
        <>
          <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-800 p-6 text-center">
            <p className="text-sm text-slate-400">
              Dart {current.length + 1} of 3 at
            </p>
            <p className="mt-2 text-7xl font-bold">{number}</p>
            <p className="mt-2 text-sm text-slate-400">
              S {number} · D {number * 2} · T {number * 3}
            </p>
          </div>

          <div className="mt-5 grid grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => throwDart(0)}
              className="rounded-xl bg-slate-700 p-4 text-lg font-bold"
            >
              Miss
            </button>
            <button
              type="button"
              onClick={() => throwDart(1)}
              className="rounded-xl bg-green-700 p-4 text-lg font-bold"
            >
              S
            </button>
            <button
              type="button"
              onClick={() => throwDart(2)}
              className="rounded-xl bg-green-600 p-4 text-lg font-bold"
            >
              D
            </button>
            <button
              type="button"
              onClick={() => throwDart(3)}
              className="rounded-xl bg-red-600 p-4 text-lg font-bold"
            >
              T
            </button>
          </div>

          <UndoButton
            disabled={dartsThrown === 0}
            onClick={undo}
            label="Undo last dart"
          />
        </>
      )}

      {done && (
        <>
          <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
            <p className="text-xl font-bold">Session complete</p>
            <p className="mt-2 text-5xl font-bold">{points} pts</p>
            <p className="mt-1 text-slate-300">
              {shanghais} Shanghai{shanghais === 1 ? "" : "s"}
            </p>
          </div>

          <UndoButton disabled={false} onClick={undo} label="Undo last dart" />
        </>
      )}

      <ErrorBox message={error} />
      {done && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={dartsThrown > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit drill"}
      />
    </Frame>
  );
}
