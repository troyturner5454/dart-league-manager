"use client";

import { useRef, useState } from "react";
import { DartPad } from "./PracticeMore";
import {
  BULL_LIMITS,
  BULL_START_SCORE,
  X01_MAX_ROUNDS,
  X01_STARTS,
  x01DartsText,
  x01Run,
  type BullLevel,
  type SavePayload,
  type X01Dart,
} from "./practiceMeta";
import {
  ErrorBox,
  Frame,
  giveFeedback,
  QuitControls,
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

function dartText([m, n]: X01Dart) {
  if (m === 0) return "Miss";
  if (n === 25) return m === 2 ? "Bull" : "25";
  return `${["", "S", "D", "T"][m]}${n}`;
}

function dartValue([m, n]: X01Dart) {
  return m === 0 ? 0 : m * n;
}

/** The three darts of the visit under way. */
function VisitSlots({
  darts,
  pos,
  firstAtBull = false,
  onlyFirstVisit = false,
}: {
  darts: X01Dart[];
  pos: number;
  firstAtBull?: boolean;
  onlyFirstVisit?: boolean;
}) {
  const visit = pos > 0 ? darts.slice(darts.length - pos) : [];
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {[0, 1, 2].map((i) => {
        const dart = visit[i];
        const isNext = i === visit.length;
        return (
          <div
            key={i}
            className={`flex h-16 flex-col items-center justify-center rounded-xl border-2 text-xl font-bold ${
              dart
                ? dart[0] === 0
                  ? "border-amber-500 bg-amber-950 text-amber-100"
                  : "border-sky-500 bg-sky-950 text-sky-100"
                : isNext
                  ? "border-white text-white"
                  : "border-slate-600 text-slate-500"
            }`}
          >
            {dart ? (
              <>
                {dartText(dart)}
                <span className="text-xs font-normal opacity-70">{dartValue(dart)}</span>
              </>
            ) : isNext ? (
              <span className="text-sm">
                {firstAtBull && onlyFirstVisit && darts.length === 0 && i === 0
                  ? "At the Bull"
                  : `Dart ${i + 1}`}
              </span>
            ) : (
              ""
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* X01                                                                 */
/* ------------------------------------------------------------------ */

const X01_ROUND_CHOICES = ["5", "10", "custom"] as const;
type X01RoundChoice = (typeof X01_ROUND_CHOICES)[number];

export function X01Game({ onSave, onQuit }: DrillProps) {
  const [start, setStart] = usePersisted<number | null>("x01:start", null);
  const [rounds, setRounds] = usePersisted("x01:rounds", 1);
  const [choice, setChoice] = usePersisted<X01RoundChoice>("x01:roundChoice", "5");
  const [custom, setCustom] = usePersisted("x01:customRounds", 3);
  const [legs, setLegs] = usePersisted<X01Dart[][]>("x01:legs", []);
  const [darts, setDarts] = usePersisted<X01Dart[]>("x01:darts", []);
  const [mult, setMult] = usePersisted("x01:mult", 1);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  if (start === null) {
    const chosenRounds =
      choice === "custom"
        ? Math.min(Math.max(Math.floor(Number(custom)) || 1, 1), X01_MAX_ROUNDS)
        : Number(choice);

    return (
      <Frame title="X01">
        <p className="mt-2 text-slate-400">
          Double out. Count the darts it takes to finish each round. A bust sends you back to
          where the visit started.
        </p>

        <p className="mt-5 text-sm text-slate-400">Rounds to play</p>
        <div className="mt-2 flex flex-wrap items-center gap-5" role="radiogroup" aria-label="Rounds">
          {X01_ROUND_CHOICES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={choice === c}
              onClick={() => setChoice(c)}
              className="flex items-center gap-2 text-lg font-bold"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  choice === c ? "border-red-500" : "border-slate-500"
                }`}
              >
                {choice === c && <span className="h-3 w-3 rounded-full bg-red-500" />}
              </span>
              {c === "custom" ? "Custom" : c}
            </button>
          ))}

          {choice === "custom" && (
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={X01_MAX_ROUNDS}
              value={custom}
              onChange={(e) => setCustom(Number(e.target.value))}
              aria-label="Custom number of rounds"
              className="w-20 rounded-lg border border-slate-600 bg-slate-800 p-2 text-center text-lg font-bold"
            />
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          {X01_STARTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setRounds(chosenRounds);
                setLegs([]);
                setDarts([]);
                setStart(s);
              }}
              className="rounded-xl border border-slate-700 bg-slate-800 p-5 text-3xl font-bold"
            >
              {s}
            </button>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-slate-500">
          Tap 101, 201 or 301 to start {chosenRounds} round{chosenRounds === 1 ? "" : "s"}
        </p>

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const state = x01Run(start, darts) ?? x01Run(start, []);
  const remaining = state ? state.remaining : start;
  const pos = state ? state.pos : 0;
  const used = state ? state.used : 0;
  const finished = state?.finished ?? false;

  const leg = legs.length + 1;
  const complete = finished && leg >= rounds;
  const allLegs = finished ? [...legs, darts] : legs;
  const totalDarts = allLegs.reduce((sum, l) => sum + (x01Run(start, l)?.used ?? 0), 0);

  function throwDart(m: number, n: number) {
    const dart: X01Dart = [m, n];
    const next = [...darts, dart];
    const result = x01Run(start as number, next);
    const bust = result?.lastBust ?? false;
    giveFeedback(cardRef.current, !bust);
    setNote(
      bust
        ? `BUST with ${dartText(dart)}. Back to ${result?.remaining}`
        : result?.finished
          ? `Double out with ${dartText(dart)}`
          : "",
    );
    setDarts(next);
    setMult(1);
  }

  function nextLeg() {
    setLegs([...legs, darts]);
    setDarts([]);
    setNote("");
  }

  function undo() {
    setNote("");
    if (darts.length > 0) {
      setDarts(darts.slice(0, -1));
    } else if (legs.length > 0) {
      // Back into the leg before, without its last dart.
      setDarts(legs[legs.length - 1].slice(0, -1));
      setLegs(legs.slice(0, -1));
    }
  }

  function save() {
    run({ drill: "x01", start: start as number, legs: allLegs });
  }

  return (
    <Frame title={`X01: ${start}`}>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Round" value={`${Math.min(leg, rounds)} / ${rounds}`} />
        <Tile label="Darts this round" value={String(used)} />
      </div>

      <div
        ref={cardRef}
        className="mt-3 rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center"
      >
        <p className="text-xs text-slate-400">Remaining</p>
        <p className="mt-1 text-6xl font-bold leading-none">{remaining}</p>
        <p
          className={`mt-2 min-h-4 text-xs ${
            note.startsWith("BUST") ? "text-red-300" : "text-green-300"
          }`}
        >
          {note}
        </p>
      </div>

      {!finished ? (
        <>
          <VisitSlots darts={darts} pos={pos} />
          <DartPad mult={mult} setMult={setMult} onThrow={throwDart} />
        </>
      ) : complete ? (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">
            {rounds === 1 ? "Finished" : `${rounds} rounds finished`}
          </p>
          <p className="mt-2 text-5xl font-bold">{totalDarts} darts</p>
          <p className="mt-1 text-slate-300">
            {rounds === 1
              ? `to double out from ${start}`
              : `${x01DartsText(totalDarts / rounds)} from ${start}`}
          </p>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Round {leg} finished</p>
          <p className="mt-2 text-5xl font-bold">{used} darts</p>
          <p className="mt-1 text-slate-300">to double out from {start}</p>
          <button
            type="button"
            onClick={nextLeg}
            className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
          >
            Next round
          </button>
        </div>
      )}

      <UndoButton
        disabled={darts.length === 0 && legs.length === 0}
        onClick={undo}
        label="Undo last dart"
      />

      <ErrorBox message={error} />
      {complete && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={darts.length > 0 || legs.length > 0}
        onQuit={onQuit}
        label={complete ? "Discard and exit" : "Quit game"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* Bull Start 101                                                      */
/* ------------------------------------------------------------------ */

const BULL_LEVELS: { level: BullLevel; label: string }[] = [
  { level: "easy", label: "Easy" },
  { level: "normal", label: "Normal" },
  { level: "hard", label: "Hard" },
];

export function BullStart({ onSave, onQuit }: DrillProps) {
  const [level, setLevel] = usePersisted<BullLevel | null>("bull:level", null);
  const [chosen, setChosen] = usePersisted<BullLevel>("bull:chosen", "easy");
  const [darts, setDarts] = usePersisted<X01Dart[]>("bull:darts", []);
  const [mult, setMult] = usePersisted("bull:mult", 1);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  if (level === null) {
    return (
      <Frame title="Bull Start 101">
        <div className="mt-4 flex gap-5" role="radiogroup" aria-label="Level">
          {BULL_LEVELS.map(({ level: l, label }) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={chosen === l}
              onClick={() => setChosen(l)}
              className="flex items-center gap-2 text-lg font-bold"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  chosen === l ? "border-red-500" : "border-slate-500"
                }`}
              >
                {chosen === l && <span className="h-3 w-3 rounded-full bg-red-500" />}
              </span>
              {label}
            </button>
          ))}
        </div>

        <p className="mt-4 text-slate-300">
          Double out 101 in {BULL_LIMITS[chosen]} darts.{" "}
          {chosen === "easy" ? "3 visits." : chosen === "normal" ? "2 visits." : "1 visit."}
        </p>
        <p className="mt-2 text-sm text-slate-400">
          Your 1st dart must be thrown at the Bull, so you get a different checkout path. Log
          what you actually hit.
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

  const limit = BULL_LIMITS[level];
  const state = x01Run(BULL_START_SCORE, darts) ?? x01Run(BULL_START_SCORE, []);
  const remaining = state ? state.remaining : BULL_START_SCORE;
  const pos = state ? state.pos : 0;
  const used = state ? state.used : 0;
  const finished = state?.finished ?? false;
  const over = finished || used >= limit;

  function throwDart(m: number, n: number) {
    const dart: X01Dart = [m, n];
    const next = [...darts, dart];
    const result = x01Run(BULL_START_SCORE, next);
    const bust = result?.lastBust ?? false;
    giveFeedback(cardRef.current, !bust);
    setNote(
      bust
        ? `BUST with ${dartText(dart)}. Back to ${result?.remaining}`
        : result?.finished
          ? `Double out with ${dartText(dart)}`
          : "",
    );
    setDarts(next);
    setMult(1);
  }

  function save() {
    run({ drill: "bull_start", level: level as BullLevel, darts });
  }

  const name = BULL_LEVELS.find((x) => x.level === level)?.label ?? "";

  return (
    <Frame title={`Bull Start 101: ${name}`}>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Darts used" value={`${Math.min(used, limit)} / ${limit}`} />
        <Tile label="Visit" value={`${Math.min(Math.floor(used / 3) + 1, limit / 3)} / ${limit / 3}`} />
      </div>

      <div
        ref={cardRef}
        className="mt-3 rounded-2xl border border-slate-700 bg-slate-800 p-4 text-center"
      >
        <p className="text-xs text-slate-400">
          {darts.length === 0 ? "Dart 1: throw at the Bull" : "Remaining"}
        </p>
        <p className="mt-1 text-6xl font-bold leading-none">{remaining}</p>
        <p
          className={`mt-2 min-h-4 text-xs ${
            note.startsWith("BUST") ? "text-red-300" : "text-green-300"
          }`}
        >
          {note}
        </p>
      </div>

      {!over ? (
        <>
          <VisitSlots darts={darts} pos={pos} firstAtBull onlyFirstVisit />
          <DartPad mult={mult} setMult={setMult} onThrow={throwDart} />
        </>
      ) : finished ? (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Finished</p>
          <p className="mt-2 text-5xl font-bold">
            {used} of {limit} darts
          </p>
          <p className="mt-1 text-slate-300">{name}: double out from 101</p>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-red-700 bg-red-950 p-6 text-center">
          <p className="text-xl font-bold">No finish</p>
          <p className="mt-2 text-5xl font-bold">{remaining} left</p>
          <p className="mt-1 text-slate-300">after {limit} darts</p>
        </div>
      )}

      <UndoButton
        disabled={darts.length === 0}
        onClick={() => {
          setDarts(darts.slice(0, -1));
          setNote("");
        }}
        label="Undo last dart"
      />

      <ErrorBox message={error} />
      {over && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={darts.length > 0}
        onQuit={onQuit}
        label={over ? "Discard and exit" : "Quit game"}
      />
    </Frame>
  );
}
