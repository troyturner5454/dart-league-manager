"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Boxes,
  ErrorBox,
  Frame,
  HitLine,
  DartsCard,
  LevelBullets,
  QuitControls,
  SaveButton,
  Tile,
  UndoButton,
  giveFeedback,
  usePersisted,
  useSaver,
} from "./PracticeUi";
import {
  finishSetup,
  routineParts,
  routineScore,
  routineTarget,
  type RoutineDetails,
  type RoutineLevel,
  type SavePayload,
} from "./practiceMeta";
import { DartPad } from "./PracticeMore";

type DrillProps = {
  onSave: (payload: SavePayload) => Promise<string | null>;
  onQuit: () => void;
};

type StepId = "warm" | "s1" | "s19" | "s2" | "s3" | "g1" | "g2" | "c" | "b1" | "b2";

type Report = (id: StepId, patch: Partial<RoutineDetails>, darts: number) => void;

const STEPS: { id: StepId; title: string; minutes: number; how: string }[] = [
  {
    id: "warm",
    title: "Warm-up",
    minutes: 15,
    how: "Throw at 20, 6, 3, 11 and the Bull in any order. Start slow and loosen the arm, and follow through with your hand pointing at the board. A new throwing tip shows every minute. Nothing is scored.",
  },
  {
    id: "g1",
    title: "Around the Clock 1 to Bull",
    minutes: 5,
    how: "Hit the big single of 1, then 2, up to 20, then finish on the Bull. You get 3 darts for each number. Hit it and move on. Miss all 3 and go back a number.",
  },
  {
    id: "g2",
    title: "Around the Clock 20 to Bull",
    minutes: 5,
    how: "The same, from 20 down to 1, then finish on the Bull. 3 darts for each number. Hit it and move on. Miss all 3 and go back a number.",
  },
  {
    id: "s1",
    title: "Scoring: 20s",
    minutes: 5,
    how: "Throw at the 20. Single 1 point, double 2, treble 3. Your first miss ends the run, then start a new run. Your best run counts.",
  },
  {
    id: "s19",
    title: "Scoring: 19s",
    minutes: 5,
    how: "Throw at the 19. Single 1 point, double 2, treble 3. Your first miss ends the run, then start a new run. Your best run counts.",
  },
  {
    id: "s2",
    title: "Switching 20, 19, 18",
    minutes: 5,
    how: "Throw at 20, then 19, then 18, and round again. Same points. Your first miss ends the run, then start a new run.",
  },
  {
    id: "s3",
    title: "Scoring: 10 visits",
    minutes: 5,
    how: "",
  },
  {
    id: "c",
    title: "Checkouts 41 to 50",
    minutes: 15,
    how: "",
  },
  {
    id: "b1",
    title: "Bullseye Checkouts",
    minutes: 5,
    how: "3 darts for each number. Pick your own route and enter every dart. A finish is leaving 50 and hitting the Bull (50).",
  },
  {
    id: "b2",
    title: "Bullseye darts",
    minutes: 5,
    how: "Practice the bull-up that starts a match: throw 1 dart at the Bullseye, then step back to the oche. Log each dart: Bull (50), Outer Bull (25) or a miss.",
  },
];

/** Bullseye Checkouts: Easy starts on 60 (60 to 74), Hard on 75 (75 to 89). */
function bullFirst(level: RoutineLevel) {
  return level === "easy" ? 60 : 75;
}

const TOTAL_MINUTES = STEPS.reduce((a, s) => a + s.minutes, 0);

/** A part's title and instructions, which change a little with the level. */
function stepInfo(step: (typeof STEPS)[number], level: RoutineLevel) {
  if (step.id === "s3") {
    const target = routineTarget(level);
    return {
      ...step,
      title: `Scoring: ${target} or more`,
      how: `Throw 10 visits of 3 darts. Enter every dart. A visit of ${target} or more scores 1 point.`,
    };
  }
  if (step.id === "g1" || step.id === "g2") {
    if (level === "easy") return step;
    const down = step.id === "g2";
    return {
      ...step,
      how: `${
        down
          ? "The same, from 20 down to 1, then finish on the Bull."
          : "Hit the big single of 1, then 2, up to 20, then finish on the Bull."
      } You get 3 darts for each number and must hit it 2 times to move on. Fewer than 2 hits from your 3 darts and you go back a number.`,
    };
  }
  if (step.id === "b1") {
    const first = bullFirst(level);
    return {
      ...step,
      title: `Bullseye Checkouts ${first} to ${first + 14}`,
      how: `${first} to ${first + 14}, 3 darts each. Pick your own route and enter every dart. A finish is leaving 50 and hitting the Bull (50). Once you are below 50 that number is over. Count how many you finish.`,
    };
  }
  if (step.id === "c") {
    return level === "easy"
      ? {
          ...step,
          how: "A single, then the double. 41 to 50 on D20, then D16, then D18. 3 darts per number. Miss one and you still move on to the next number. Count how many you finish. If time is left, start a new run.",
        }
      : {
          ...step,
          title: "Checkouts 61 to 70",
          how: "61 to 70 on D20, then D16, then D18. 3 darts per number. Pick your own route, enter every dart and finish on that double. Miss one and you still move on to the next number. Count how many you finish. If time is left, start a new run.",
        };
  }
  return step;
}

const EMPTY: RoutineDetails = {
  s1: [],
  s19: [],
  s2: [],
  s3: [],
  g1: [],
  g2: [],
  c: [],
  b1: [],
  b2: [0, 0, 0],
  darts: 0,
};

function fmt(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Best-effort beep when time is up (phones without vibration still hear it). */
function beep() {
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // Sound is optional.
  }
}

function useCountdown(seconds: number, id: string) {
  // The end time is kept, so a reload picks the clock up where it was.
  const [end, setEnd] = usePersisted<number>(`routine:end:${id}`, 0);
  // Milliseconds left while the clock is paused; 0 means it is running.
  const [frozen, setFrozen] = usePersisted<number>(`routine:paused:${id}`, 0);
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (end === 0 && frozen === 0) setEnd(Date.now() + seconds * 1000);
  }, [end, frozen, seconds, setEnd]);

  useEffect(() => {
    if (frozen > 0) {
      setLeft(Math.ceil(frozen / 1000));
      return;
    }
    if (end === 0) return;
    const remainingNow = () => Math.max(0, Math.ceil((end - Date.now()) / 1000));
    // No beep when you come back to a part whose time already ran out.
    let buzzed = remainingNow() === 0;

    const tick = () => {
      const remaining = remainingNow();
      setLeft(remaining);
      if (remaining === 0 && !buzzed) {
        buzzed = true;
        try {
          navigator.vibrate?.([300, 150, 300, 150, 300]);
        } catch {
          // Vibration is not supported everywhere.
        }
        beep();
      }
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [end, frozen]);

  function pause() {
    const ms = end - Date.now();
    if (ms > 0) setFrozen(ms);
  }

  function resume() {
    if (frozen > 0) {
      setEnd(Date.now() + frozen);
      setFrozen(0);
    }
  }

  return { left, paused: frozen > 0, pause, resume };
}

/** Seconds used so far in the part on screen (for things that change as time passes). */
const ElapsedContext = createContext(0);

function Block({
  index,
  level,
  onNext,
  children,
}: {
  index: number;
  level: RoutineLevel;
  onNext: () => void;
  children: ReactNode;
}) {
  const step = stepInfo(STEPS[index], level);
  const { left, paused, pause, resume } = useCountdown(step.minutes * 60, step.id);
  const up = left === 0;
  const isLast = index === STEPS.length - 1;

  return (
    <div>
      <div className="sticky top-0 z-10 mt-4 rounded-2xl border border-slate-700 bg-slate-900/95 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">
              Part {index + 1} of {STEPS.length}
            </p>
            <p className="font-bold">{step.title}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {!up && (
              <button
                type="button"
                onClick={paused ? resume : pause}
                aria-label={paused ? "Resume the timer" : "Pause the timer"}
                className={`flex h-11 w-11 items-center justify-center rounded-full text-xl ${
                  paused
                    ? "bg-red-600 text-white"
                    : "border border-slate-600 bg-slate-800 text-slate-200"
                }`}
              >
                {paused ? "▶" : "⏸"}
              </button>
            )}
            <p
              className={`font-mono text-4xl font-bold ${
                up
                  ? "text-red-500"
                  : paused
                    ? "text-slate-500"
                    : left <= 30
                      ? "text-amber-400"
                      : ""
              }`}
            >
              {fmt(left)}
            </p>
          </div>
        </div>
        {up && (
          <p className="mt-2 rounded-lg bg-red-950 p-2 text-center text-sm text-red-200">
            Time&apos;s up. Finish your visit, then tap Next.
          </p>
        )}
        {paused && (
          <p className="mt-2 rounded-lg bg-slate-800 p-2 text-center text-sm text-slate-300">
            Paused. Tap ▶ to carry on.
          </p>
        )}
      </div>

      <ElapsedContext.Provider value={Math.max(0, step.minutes * 60 - left)}>
        <div className={paused ? "pointer-events-none opacity-40" : ""} aria-disabled={paused}>
          {children}
        </div>
      </ElapsedContext.Provider>

      <button
        type="button"
        onClick={onNext}
        className={`mt-6 w-full rounded-xl p-4 text-lg font-bold ${
          up ? "bg-red-600" : "border border-slate-600 bg-slate-800"
        }`}
      >
        {isLast ? "Finish routine" : `Next: ${stepInfo(STEPS[index + 1], level).title}`}
      </button>
    </div>
  );
}

const WARMUP_TIPS = [
  "Start easy. Throw the first few darts slow and loose, then build up to your normal speed.",
  "Hold the dart lightly, like a pen. A tight grip pulls the dart off line.",
  "Pick one small spot, not the whole segment. Keep your eyes on it until the dart lands.",
  "Keep your elbow up and steady. Only your forearm swings, like a hinge.",
  "Follow through. Finish with your hand and fingers pointing at the target, and hold it until the dart lands.",
  "Use the same smooth rhythm every dart. Don't rush the 3rd dart.",
  "Release at the same point every time. A jerky release sends the dart high or low.",
  "Breathe out as you throw and stay relaxed. Shake out your shoulder if it gets tight.",
  "Read your misses. High or low is usually release timing. Left or right is usually your elbow or follow-through. Change one thing at a time.",
  "Use the same grip every dart. A different grip sends the dart to a different place.",
  "Aim for the middle of the target, not the edge. Group your darts tight and the score follows.",
  "Don't change anything just because you missed. Throw the next dart with the same smooth motion.",
  "Count a slow rhythm in your head: aim, draw back, throw, follow through.",
  "Take a breath between visits. Pull your darts, step back and reset before you throw again.",
  "In the last minutes, throw freely and smoothly so you start the routine relaxed.",
];

/** One throwing tip per minute of the warm-up. */
function WarmupTips() {
  const elapsed = useContext(ElapsedContext);
  const index = Math.min(Math.floor(elapsed / 60), WARMUP_TIPS.length - 1);

  return (
    <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-5">
      <p className="text-xs font-bold tracking-widest text-red-500">
        THROWING TIP {index + 1} OF {WARMUP_TIPS.length}
      </p>
      <p className="mt-2 text-lg leading-snug text-slate-100">{WARMUP_TIPS[index]}</p>
    </div>
  );
}

function HitMiss({
  onHit,
  onMiss,
  hit = "HIT",
  miss = "MISS",
}: {
  onHit: () => void;
  onMiss: () => void;
  hit?: string;
  miss?: string;
}) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={onHit}
        className="rounded-xl bg-green-600 p-5 text-2xl font-bold"
      >
        {hit}
      </button>
      <button
        type="button"
        onClick={onMiss}
        className="rounded-xl bg-red-600 p-5 text-2xl font-bold"
      >
        {miss}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Scoring: runs at 20s, or 20 / 19 / 18                               */
/* ------------------------------------------------------------------ */

function runsOf(log: number[]) {
  const runs: number[] = [];
  let cur = 0;
  let since = 0;
  for (const v of log) {
    if (v === 0) {
      runs.push(cur);
      cur = 0;
      since = 0;
    } else {
      cur += v;
      since += 1;
    }
  }
  return { runs, cur, since };
}

function ScoreRuns({
  id,
  targets,
  report,
}: {
  id: "s1" | "s19" | "s2";
  targets: number[];
  report: Report;
}) {
  const [log, setLog] = usePersisted<number[]>(`routine:${id}:log`, []);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { runs, cur } = runsOf(log);
    const results = cur > 0 ? [...runs, cur] : runs;
    report(id, { [id]: results } as Partial<RoutineDetails>, log.length);
  }, [log, id, report]);

  const { runs, cur, since } = runsOf(log);
  const results = cur > 0 ? [...runs, cur] : runs;
  const best = results.length > 0 ? Math.max(...results) : 0;
  const target = targets[since % targets.length];
  const justMissed = log.length > 0 && log[log.length - 1] === 0;
  // The dart in hand, 1 to 3, whatever the run is doing.
  const dartInVisit = log.length % 3;

  function throwDart(points: number) {
    giveFeedback(cardRef.current, points > 0);
    setLog([...log, points]);
  }

  return (
    <>
      <div className="mt-2 grid grid-cols-3 rounded-2xl border border-slate-700 bg-slate-800 px-2 py-2 text-center">
        {[
          ["This run", cur],
          ["Best", best],
          ["Runs", runs.length + (cur > 0 ? 1 : 0)],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-3xl font-bold leading-tight">{value}</p>
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-[1fr_auto] gap-3">
        <div
          ref={cardRef}
          className="flex flex-col justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center"
        >
          {justMissed && (
            <p className="mb-1 text-base font-bold text-red-300">
              Run over: {runs[runs.length - 1]} pts. New run.
            </p>
          )}
          <p className="text-sm text-slate-400">Throw at</p>
          <p className="text-6xl font-bold leading-tight">{target}</p>
        </div>

        <DartsCard column snug
          dart={dartInVisit}
          results={log.slice(log.length - dartInVisit).map((v) => v > 0)}
        />
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => throwDart(0)}
          className="rounded-xl bg-red-600 px-1 py-4 text-base font-bold"
        >
          Miss
        </button>
        {[1, 2, 3].map((points) => (
          <button
            key={points}
            type="button"
            onClick={() => throwDart(points)}
            className="min-w-0 rounded-xl bg-green-600 px-1 py-4 text-base font-bold"
          >
            {points === 1 ? "Single" : points === 2 ? "Double" : "Treble"}
            <span className="block text-sm font-semibold text-green-100">
              +{points}
            </span>
          </button>
        ))}
      </div>

      <UndoButton
        compact
        disabled={log.length === 0}
        onClick={() => setLog(log.slice(0, -1))}
        label="Undo last dart"
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Scoring: 10 visits, 65 or more                                      */
/* ------------------------------------------------------------------ */

function ScoreVisits({ report, target }: { report: Report; target: number }) {
  const [darts, setDarts] = usePersisted<number[]>("routine:s3:darts", []);
  const [mult, setMult] = usePersisted("routine:s3:mult", 1);
  const cardRef = useRef<HTMLDivElement>(null);

  const visits: number[] = [];
  for (let i = 0; i + 3 <= darts.length; i += 3) {
    visits.push(darts[i] + darts[i + 1] + darts[i + 2]);
  }
  const thisVisit = darts.slice(visits.length * 3);
  const total = thisVisit.reduce((sum, d) => sum + d, 0);
  const done = visits.length >= 10;
  const last = visits.length > 0 ? visits[visits.length - 1] : null;

  useEffect(() => {
    report("s3", { s3: visits }, darts.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [darts, report]);

  const points = visits.filter((v) => v >= target).length;

  function throwDart(m: number, n: number) {
    const score = m * n;
    giveFeedback(cardRef.current, score > 0);
    setDarts([...darts, score]);
    setMult(1);
  }

  return (
    <>
      <div className="mt-2 rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center text-sm text-slate-300">
        Visits of {target}+ <strong className="text-lg text-white">{points}</strong>
        <span className="mx-2 text-slate-600">·</span>
        Visit <strong className="text-lg text-white">{Math.min(visits.length + 1, 10)} / 10</strong>
      </div>

      {done ? (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-5 text-center">
          <p className="text-xl font-bold">All 10 visits done</p>
          <p className="mt-1 text-slate-300">
            {points} of 10 visits at {target} or more
          </p>
        </div>
      ) : (
        <>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="flex flex-col justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center"
            >
              <p className="text-sm text-slate-400">
                {last !== null && thisVisit.length === 0 ? (
                  <span className={last >= target ? "text-green-300" : ""}>
                    Last visit: {last}
                  </span>
                ) : (
                  "This visit"
                )}
              </p>
              <p className="text-5xl font-bold leading-tight">{total}</p>
              <p className="text-sm text-slate-400">
                {total >= target
                  ? `${target} reached`
                  : `${target - total} to ${target}`}
              </p>
            </div>
            <DartsCard column snug dart={thisVisit.length} results={thisVisit.map((d) => d > 0)} />
          </div>

          <DartPad mult={mult} setMult={setMult} onThrow={throwDart} compact rowMin={44} />
        </>
      )}

      <UndoButton
        compact
        disabled={darts.length === 0}
        onClick={() => setDarts(darts.slice(0, -1))}
        label="Undo last dart"
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Around the Clock: around the board, 3 darts, a miss goes back one     */
/* ------------------------------------------------------------------ */

/**
 * Easy: hit the number to move on; 3 misses in a row take you back one.
 * Hard: 3 darts at each number and you need 2 hits to move on; fewer than 2
 * and you go back one. `thrown` and `hits` are for the visit under way.
 */
const BOARD_STEPS = 21; // 1 to 20, then the Bull

function replayBoard(log: number[], hard = false) {
  let pos = 0;
  let streak = 0;
  let reached = 0;
  let thrown = 0;
  let hits = 0;
  for (const dart of log) {
    if (pos >= BOARD_STEPS) break;
    if (hard) {
      thrown += 1;
      if (dart === 1) hits += 1;
      if (hits === 2) {
        pos += 1;
        reached = Math.max(reached, pos);
        thrown = 0;
        hits = 0;
      } else if (thrown === 3) {
        pos = Math.max(0, pos - 1);
        thrown = 0;
        hits = 0;
      }
      continue;
    }
    if (dart === 1) {
      pos += 1;
      streak = 0;
      reached = Math.max(reached, pos);
    } else {
      streak += 1;
      if (streak === 3) {
        pos = Math.max(0, pos - 1);
        streak = 0;
      }
    }
  }
  return { pos, streak, reached, thrown, hits };
}

function AroundBoard({
  id,
  descending,
  report,
  level,
}: {
  id: "g1" | "g2";
  descending: boolean;
  report: Report;
  level: RoutineLevel;
}) {
  const hard = level === "hard";
  const [log, setLog] = usePersisted<number[]>(`routine:${id}:log`, []);
  const [attempts, setAttempts] = usePersisted<number[]>(`routine:${id}:attempts`, []);
  const [past, setPast] = usePersisted(`routine:${id}:past`, 0);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { reached } = replayBoard(log, hard);
    const results = log.length > 0 ? [...attempts, reached] : attempts;
    report(id, { [id]: results } as Partial<RoutineDetails>, past + log.length);
  }, [log, attempts, past, id, report, hard]);

  const { pos, streak, reached, thrown, hits } = replayBoard(log, hard);
  const done = pos >= BOARD_STEPS;
  const numberAt = (i: number) => (i >= 20 ? "Bull" : descending ? 20 - i : i + 1);
  const labels = Array.from({ length: BOARD_STEPS }, (_, i) => numberAt(i));
  const states = labels.map((_, i) => (i < pos ? "p" : undefined));

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit ? 1 : 0]);
  }

  function again() {
    setAttempts([...attempts, BOARD_STEPS]);
    setPast(past + log.length);
    setLog([]);
  }

  return (
    <>
      <Boxes labels={labels} states={states} current={done ? -1 : pos} columns={7} />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Darts" value={String(past + log.length)} />
        <Tile
          label="Furthest"
          value={`${Math.max(reached, ...attempts, 0)} / ${BOARD_STEPS}`}
        />
      </div>

      {!done ? (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">
                {hard
                  ? `Dart ${thrown + 1} of 3 · hit it 2 times (${hits} of 2)`
                  : `Try ${streak + 1} of 3 at this number`}
              </p>
              <p className="mt-1 text-7xl font-bold leading-none">{numberAt(pos)}</p>
            </div>
            <DartsCard column
              dart={hard ? thrown : log.length % 3}
              results={
                hard
                  ? log.slice(log.length - thrown).map((v) => v === 1)
                  : log.slice(log.length - (log.length % 3)).map((v) => v === 1)
              }
            />
          </div>

          <HitMiss onHit={() => throwDart(true)} onMiss={() => throwDart(false)} />

          <UndoButton
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-5 text-center">
          <p className="text-xl font-bold">Board and Bull done in {log.length} darts</p>
          <button
            type="button"
            onClick={again}
            className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
          >
            Go again
          </button>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Checkouts on D20, D16, D18. A miss moves you on to the next number.  */
/* Easy: 41 to 50, a single then the double. Hard: 61 to 70, your own   */
/* route to the double.                                                 */
/* ------------------------------------------------------------------ */

const C_DOUBLES = [20, 16, 18];
const C_NUMBERS = Array.from({ length: 10 }, (_, i) => 41 + i);

function replayCheckouts(log: number[], strict: boolean) {
  let d = 0;
  let n = 0;
  let visit: number[] = [];
  const out: string[][] = [[], [], []];
  for (const dart of log) {
    if (d >= 3) break;
    const hadSetup = visit.includes(1);
    visit = [...visit, dart];
    if (dart === 1 && hadSetup) {
      out[d].push("p");
    } else if (visit.length === 3) {
      out[d].push("f");
      if (strict) {
        visit = [];
        d += 1;
        n = 0;
        continue;
      }
    } else {
      continue;
    }
    visit = [];
    n += 1;
    if (n === 10) {
      d += 1;
      n = 0;
    }
  }
  const cleared = out.reduce((a, row) => a + row.filter((x) => x === "p").length, 0);
  return { d, n, visit, out, cleared, done: d >= 3 };
}

function CheckoutsBlock({ report }: { report: Report }) {
  const [log, setLog] = usePersisted<number[]>("routine:c:log", []);
  const [finished, setFinished] = usePersisted<number[]>("routine:c:done", []);
  const [past, setPast] = usePersisted("routine:c:past", 0);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { cleared } = replayCheckouts(log, false);
    const results = log.length > 0 ? [...finished, cleared] : finished;
    report("c", { c: results }, past + log.length);
  }, [log, finished, past, report]);

  const state = replayCheckouts(log, false);
  const { d, n, visit, out, cleared, done } = state;
  const shown = Math.min(d, 2);
  const double = C_DOUBLES[shown];
  const number = C_NUMBERS[Math.min(n, 9)];
  const setup = finishSetup(number, double);
  const stage = visit.includes(1) ? 1 : 0;
  const best = Math.max(cleared, ...finished, 0);

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit ? 1 : 0]);
  }

  function newRun() {
    setFinished([...finished, cleared]);
    setPast(past + log.length);
    setLog([]);
  }

  return (
    <>
      <div className="mt-4 flex justify-center gap-2">
        {C_DOUBLES.map((x, i) => (
          <span
            key={x}
            className={`rounded-lg border px-3 py-1 text-sm font-bold ${
              !done && i === d
                ? "border-white bg-slate-700"
                : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            D{x} · {out[i].filter((v) => v === "p").length}
          </span>
        ))}
      </div>

      <Boxes
        labels={C_NUMBERS}
        states={out[shown]}
        current={done ? -1 : n}
        columns={5}
      />

      <div className="mt-2 rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center text-sm text-slate-300">
        Cleared this run <strong className="text-lg text-white">{cleared} / 30</strong>
        <span className="mx-2 text-slate-600">·</span>
        Best <strong className="text-lg text-white">{best} / 30</strong>
      </div>

      {!done ? (
        <>
          <div
            className="mt-2 grid grid-cols-[1fr_2fr_auto] gap-3"
            style={{ containerType: "inline-size" }}
          >
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 px-2 py-3 text-center">
              <p className="text-xs text-slate-400">Checkout</p>
              <p
                className="mt-2 font-bold leading-none"
                style={{ fontSize: "min(4.5rem, 15cqw)" }}
              >
                {number}
              </p>
            </div>
            <div
              ref={cardRef}
              className="flex flex-col items-center justify-center rounded-2xl border border-slate-700 bg-slate-800 px-2 py-3 text-center"
            >
              <p className="text-xs text-slate-400">
                S{setup} - D{double}
              </p>
              <p
                className="mt-2 font-bold leading-none"
                style={{ fontSize: "min(4.5rem, 15cqw)" }}
              >
                {stage === 0 ? `S${setup}` : `D${double}`}
              </p>
            </div>
            <DartsCard dart={visit.length} results={visit.map((v) => v === 1)} column snug />
          </div>

          <HitMiss onHit={() => throwDart(true)} onMiss={() => throwDart(false)} />

          <UndoButton
            compact
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            label="Undo last dart"
          />
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-5 text-center">
          <p className="text-xl font-bold">Run over: {cleared} / 30</p>
          <p className="mt-1 text-sm text-slate-300">
            Time left? Start a new run.
          </p>
          <button
            type="button"
            onClick={newRun}
            className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
          >
            Start new run
          </button>
        </div>
      )}
    </>
  );
}

const HARD_FIRST = 61;

/**
 * Hard checkouts: 61 to 70 on D20, then D16, then D18, 3 darts per number and
 * your own route. A number is cleared by finishing on that round's double. Once
 * the score is below the double (or 3 darts are thrown) the number ends and you
 * move on, cleared or not.
 */
function hardCheckoutRun(darts: BullDart[]) {
  const target = (i: number) => ({
    number: HARD_FIRST + (i % 10),
    double: C_DOUBLES[Math.min(Math.floor(i / 10), 2)],
  });
  const results: boolean[] = [];
  let remaining = target(0).number;
  let thrown: BullDart[] = [];

  const next = () => {
    thrown = [];
    remaining = results.length < 30 ? target(results.length).number : 0;
  };

  for (const dart of darts) {
    if (results.length >= 30) break;
    const t = target(results.length);
    const value = dart[0] === 0 ? 0 : dart[0] * dart[1];
    const after = remaining - value;

    if (after === 0 && dart[0] === 2 && dart[1] === t.double) {
      results.push(true);
      next();
      continue;
    }

    thrown = [...thrown, dart];
    if (after < 2 * t.double || thrown.length === 3) {
      results.push(false);
      next();
      continue;
    }
    remaining = after;
  }

  const index = Math.min(results.length, 29);
  return {
    results,
    remaining,
    thrown,
    index,
    d: Math.min(Math.floor(results.length / 10), 2),
    n: index % 10,
    number: target(index).number,
    double: target(index).double,
    cleared: results.filter(Boolean).length,
    done: results.length >= 30,
  };
}

function HardCheckouts({ report }: { report: Report }) {
  const [darts, setDarts] = usePersisted<BullDart[]>("routine:c:hdarts", []);
  const [mult, setMult] = usePersisted("routine:c:hmult", 1);
  const [finished, setFinished] = usePersisted<number[]>("routine:c:hdone", []);
  const [past, setPast] = usePersisted("routine:c:hpast", 0);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);

  const run = hardCheckoutRun(darts);
  const { cleared, done } = run;
  const best = Math.max(cleared, ...finished, 0);

  useEffect(() => {
    const now = hardCheckoutRun(darts);
    const results = darts.length > 0 ? [...finished, now.cleared] : finished;
    report("c", { c: results }, past + darts.length);
  }, [darts, finished, past, report]);

  const rows = [0, 1, 2].map((i) =>
    Array.from({ length: 10 }, (_, k) => {
      const r = run.results[i * 10 + k];
      return r === undefined ? undefined : r ? "p" : "f";
    }),
  );

  function throwDart(m: number, n: number) {
    const next = [...darts, [m, n] as BullDart];
    const after = hardCheckoutRun(next);
    const ended = after.results.length > run.results.length;
    const ok = ended ? after.results[after.results.length - 1] : m > 0;
    giveFeedback(cardRef.current, ok);
    setNote(
      ended
        ? ok
          ? `Checked out ${run.number} on D${run.double}`
          : `No finish on ${run.number}`
        : "",
    );
    setDarts(next);
    setMult(1);
  }

  function newRun() {
    setFinished([...finished, cleared]);
    setPast(past + darts.length);
    setDarts([]);
    setNote("");
  }

  return (
    <>
      <div className="mt-4 flex justify-center gap-2">
        {C_DOUBLES.map((x, i) => (
          <span
            key={x}
            className={`rounded-lg border px-3 py-1 text-sm font-bold ${
              !done && i === run.d
                ? "border-white bg-slate-700"
                : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            D{x} · {rows[i].filter((v) => v === "p").length}
          </span>
        ))}
      </div>

      <Boxes
        labels={Array.from({ length: 10 }, (_, i) => HARD_FIRST + i)}
        states={rows[run.d]}
        current={done ? -1 : run.n}
        columns={5}
      />

      <div className="mt-2 rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center text-sm text-slate-300">
        Cleared this run <strong className="text-lg text-white">{cleared} / 30</strong>
        <span className="mx-2 text-slate-600">·</span>
        Best <strong className="text-lg text-white">{best} / 30</strong>
      </div>

      {!done ? (
        <>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="flex flex-col justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center"
            >
              <p className="text-xs text-slate-400">
                Checkout {run.number} · finish on D{run.double}
              </p>
              <p className="text-5xl font-bold leading-none">
                {run.remaining}
                <span className="ml-2 text-sm font-normal text-slate-400">left</span>
              </p>
              <p
                className={`min-h-4 text-xs ${
                  note.startsWith("No finish") ? "text-red-300" : "text-green-300"
                }`}
              >
                {note}
              </p>
            </div>
            <DartsCard
              column
              snug
              dart={run.thrown.length}
              results={run.thrown.map((d) => d[0] > 0)}
            />
          </div>

          <DartPad mult={mult} setMult={setMult} onThrow={throwDart} compact rowMin={44} />

          <UndoButton
            compact
            disabled={darts.length === 0}
            onClick={() => {
              setDarts(darts.slice(0, -1));
              setNote("");
            }}
            label="Undo last dart"
          />
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-5 text-center">
          <p className="text-xl font-bold">Run over: {cleared} / 30</p>
          <p className="mt-1 text-sm text-slate-300">Time left? Start a new run.</p>
          <button
            type="button"
            onClick={newRun}
            className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
          >
            Start new run
          </button>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Bullseye Checkouts: 15 numbers, any route, finish on the Bull       */
/* ------------------------------------------------------------------ */

const BULL_NUMBERS = 15;

type BullDart = [number, number];

/**
 * Replays a run of Bullseye Checkouts. Each number gets up to 3 darts and the
 * last dart must be the Bull (50). Once the score is below 50 the Bull can no
 * longer finish it, so that number ends there. `left50` counts a number where
 * you stood on exactly 50 at any point.
 */
function bullRun(first: number, darts: BullDart[]) {
  const results: { finished: boolean; left50: boolean }[] = [];
  let remaining = first;
  let thrown: BullDart[] = [];
  let left50 = false;

  for (const dart of darts) {
    if (results.length >= BULL_NUMBERS) break;
    const value = dart[0] === 0 ? 0 : dart[0] * dart[1];
    const after = remaining - value;

    if (after === 0 && dart[0] === 2 && dart[1] === 25) {
      results.push({ finished: true, left50: true });
      remaining = first + results.length;
      thrown = [];
      left50 = false;
      continue;
    }

    thrown = [...thrown, dart];
    if (after < 50 || thrown.length === 3) {
      results.push({ finished: false, left50 });
      remaining = first + results.length;
      thrown = [];
      left50 = false;
      continue;
    }

    remaining = after;
    if (remaining === 50) left50 = true;
  }

  const f = results.filter((r) => r.finished).length;
  const b = results.filter((r) => r.left50).length;
  return {
    results,
    remaining,
    thrown,
    number: first + Math.min(results.length, BULL_NUMBERS - 1),
    done: results.length >= BULL_NUMBERS,
    f,
    // The run in progress counts too, so a number you have left on 50 is not lost.
    b: left50 ? b + 1 : b,
  };
}

function BullFinishes({ report, level }: { report: Report; level: RoutineLevel }) {
  const first = bullFirst(level);
  const [darts, setDarts] = usePersisted<BullDart[]>("routine:b1:darts", []);
  const [mult, setMult] = usePersisted("routine:b1:mult", 1);
  const [finished, setFinished] = usePersisted<{ f: number; b: number }[]>("routine:b1:done", []);
  const [past, setPast] = usePersisted("routine:b1:past", 0);
  const [note, setNote] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);

  const run = bullRun(first, darts);
  const { f, b } = run;

  useEffect(() => {
    const now = bullRun(first, darts);
    const results = darts.length > 0 ? [...finished, { f: now.f, b: now.b }] : finished;
    report("b1", { b1: results }, past + darts.length);
  }, [darts, finished, past, first, report]);

  const states = Array.from({ length: BULL_NUMBERS }, (_, i) =>
    i < run.results.length ? (run.results[i].finished ? "p" : "f") : undefined,
  );

  function throwDart(m: number, n: number) {
    const dart: BullDart = [m, n];
    const next = [...darts, dart];
    const after = bullRun(first, next);
    const ended = after.results.length > run.results.length;
    const result = ended ? after.results[after.results.length - 1] : null;

    giveFeedback(cardRef.current, result ? result.finished : m > 0);
    setNote(
      result
        ? result.finished
          ? `Checked out ${run.number} on the Bull`
          : `No finish on ${run.number}`
        : "",
    );
    setDarts(next);
    setMult(1);
  }

  function newRun() {
    setFinished([...finished, { f, b }]);
    setPast(past + darts.length);
    setDarts([]);
    setNote("");
  }

  return (
    <>
      <Boxes
        labels={Array.from({ length: BULL_NUMBERS }, (_, i) => first + i)}
        states={states}
        current={run.done ? -1 : run.results.length}
        columns={BULL_NUMBERS}
        small
      />

      <div className="mt-2 rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center text-sm text-slate-300">
        Finished <strong className="text-lg text-white">{f} / {BULL_NUMBERS}</strong>
        <span className="mx-2 text-slate-600">·</span>
        Left 50{" "}
        <strong className="text-lg text-white">
          {b} / {Math.min(run.results.length + (run.thrown.length > 0 ? 1 : 0), BULL_NUMBERS)}
        </strong>
      </div>

      {!run.done ? (
        <>
          <div className="mt-2 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="flex flex-col justify-center rounded-2xl border border-slate-700 bg-slate-800 px-3 py-2 text-center"
            >
              <p className="text-xs text-slate-400">
                Check out {run.number} · finish on the Bull
              </p>
              <p className="text-5xl font-bold leading-none">
                {run.remaining}
                <span className="ml-2 text-sm font-normal text-slate-400">left</span>
              </p>
              <p
                className={`min-h-4 text-xs ${
                  note.startsWith("No finish") ? "text-red-300" : "text-green-300"
                }`}
              >
                {note}
              </p>
            </div>
            <DartsCard
              column
              dart={run.thrown.length}
              results={run.thrown.map((d) => d[0] > 0)}
            />
          </div>

          <DartPad mult={mult} setMult={setMult} onThrow={throwDart} compact />

          <UndoButton
            compact
            disabled={darts.length === 0}
            onClick={() => {
              setDarts(darts.slice(0, -1));
              setNote("");
            }}
            label="Undo last dart"
          />
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-5 text-center">
          <p className="text-xl font-bold">
            {f} finished out of {BULL_NUMBERS}
          </p>
          <p className="mt-1 text-sm text-slate-300">Time left? Go again.</p>
          <button
            type="button"
            onClick={newRun}
            className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
          >
            Start new run
          </button>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Bullseye darts: one dart at a time                                  */
/* ------------------------------------------------------------------ */

function BullDarts({ report }: { report: Report }) {
  // 2 = Bull (50), 1 = Outer Bull (25), 0 = miss.
  const [log, setLog] = usePersisted<number[]>("routine:b2:log", []);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const counts: [number, number, number] = [0, 0, 0];
    for (const v of log) {
      if (v === 2) counts[0] += 1;
      else if (v === 1) counts[1] += 1;
      else counts[2] += 1;
    }
    report("b2", { b2: counts }, log.length);
  }, [log, report]);

  const bull = log.filter((v) => v === 2).length;
  const outer = log.filter((v) => v === 1).length;
  const last = log[log.length - 1];

  function throwDart(code: number) {
    giveFeedback(cardRef.current, code > 0);
    setLog([...log, code]);
  }

  return (
    <>
      <div className="mt-4 grid grid-cols-3 gap-3">
        <Tile label="Bull (50)" value={String(bull)} />
        <Tile label="Bull (25)" value={String(outer)} />
        <Tile label="Darts" value={String(log.length)} />
      </div>
      <HitLine hits={bull + outer} darts={log.length} />

      <div
        ref={cardRef}
        className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
      >
        <p className="text-sm text-slate-400">Throw 1 dart at</p>
        <p className="mt-1 text-4xl font-bold">Bullseye</p>
        <p className="mt-2 text-sm text-slate-300">Then back to the oche</p>
        <p
          className={`mt-2 min-h-5 text-sm font-semibold ${
            last === undefined ? "" : last > 0 ? "text-green-300" : "text-red-300"
          }`}
        >
          {last === undefined
            ? ""
            : `Dart ${log.length}: ${last === 2 ? "Bull (50)" : last === 1 ? "Bull (25)" : "Miss"}`}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => throwDart(2)}
          className="rounded-xl bg-red-600 p-4 text-lg font-bold"
        >
          Bull (50)
        </button>
        <button
          type="button"
          onClick={() => throwDart(1)}
          className="rounded-xl bg-green-600 p-4 text-lg font-bold"
        >
          Bull (25)
        </button>
        <button
          type="button"
          onClick={() => throwDart(0)}
          className="rounded-xl bg-amber-600 p-4 text-lg font-bold"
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
  );
}

/* ------------------------------------------------------------------ */
/* The routine                                                          */
/* ------------------------------------------------------------------ */

export function HourRoutine({ onSave, onQuit }: DrillProps) {
  // -1 = start screen, 0..8 = the parts, 9 = summary.
  const [step, setStep] = usePersisted("routine:step", -1);
  const [started, setStarted] = usePersisted("routine:started", false);
  const [level, setLevel] = usePersisted<RoutineLevel>("routine:level", "easy");
  const [results, setResults] = usePersisted<RoutineDetails>("routine:results", EMPTY);
  const [dartMap, setDartMap] = usePersisted<Record<string, number>>("routine:darts", {});
  const { saving, error, run } = useSaver(onSave);

  const report: Report = useCallback(
    (id: StepId, patch: Partial<RoutineDetails>, darts: number) => {
      setResults((r) => ({ ...r, ...patch }));
      setDartMap((m) => (m[id] === darts ? m : { ...m, [id]: darts }));
    },
    [],
  );

  // Every new screen starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [step, started]);

  const target = routineTarget(level);

  const details: RoutineDetails = {
    ...results,
    level,
    darts: Object.values(dartMap).reduce((a, b) => a + b, 0),
  };

  function next() {
    setStarted(false);
    setStep(step + 1);
  }

  function save() {
    run({ drill: "hour_routine", details });
  }

  // Start screen.
  if (step === -1) {
    return (
      <Frame title="1 Hour 10 min Routine">
        <QuitControls started={false} onQuit={onQuit} />
        <LevelBullets value={level} onChange={setLevel} />
        <p className="mt-3 text-sm font-semibold text-slate-200">
          {level === "easy" ? "Easy" : "Hard"} changes these parts:
        </p>
        <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
          {(level === "easy"
            ? [
                ["Around the Clock", "hit a number once to move on. 3 misses in a row and you go back one."],
                ["Scoring", `a visit of ${routineTarget("easy")} or more counts.`],
                ["Checkouts", "41 to 50, a single then the double. A miss still moves you on to the next number."],
                ["Bullseye Checkouts", `${bullFirst("easy")} to ${bullFirst("easy") + 14}.`],
              ]
            : [
                ["Around the Clock", "3 darts per number and you must hit it 2 times to move on. Fewer than 2 and you go back one."],
                ["Scoring", `a visit of ${routineTarget("hard")} or more counts.`],
                ["Checkouts", "61 to 70, pick your own route to the double. A miss still moves you on to the next number."],
                ["Bullseye Checkouts", `${bullFirst("hard")} to ${bullFirst("hard") + 14}.`],
              ]
          ).map(([name, text]) => (
            <li key={name}>
              <span className="font-semibold text-white">{name}:</span> {text}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-slate-400">
          {TOTAL_MINUTES} minutes. Each part has its own timer, and the next part
          starts when you tap Start.
        </p>
        <p className="mt-2 text-sm text-slate-400">
          To try one part, tap it to start there.
        </p>
        <button
          type="button"
          onClick={() => setStep(0)}
          className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
        >
          Start the routine
        </button>
        <div className="mt-3 space-y-2">
          {STEPS.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setStarted(false);
                setStep(i);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-left"
            >
              <span>
                <span className="text-slate-500">{i + 1}.</span> {stepInfo(s, level).title}
              </span>
              <span className="font-bold text-slate-300">{s.minutes} min</span>
            </button>
          ))}
        </div>
      </Frame>
    );
  }

  // Summary.
  if (step >= STEPS.length) {
    const p = routineParts(details);
    const rows: [string, string][] = [
      ["Around the Clock 1 to Bull", `${p.g1} / 21`],
      ["Around the Clock 20 to Bull", `${p.g2} / 21`],
      ["Scoring: 20s (best run)", `${p.s1} pts`],
      ["Scoring: 19s (best run)", `${p.s19} pts`],
      ["Switching 20, 19, 18 (best run)", `${p.s2} pts`],
      [`Scoring: visits of ${target}+`, `${p.s3} / 10`],
      [`${stepInfo(STEPS.find((x) => x.id === "c") ?? STEPS[6], level).title} (best run)`, `${p.c} / 30`],
      [`${stepInfo(STEPS.find((x) => x.id === "b1") ?? STEPS[7], level).title} (best run)`, `${p.b1} / 15`],
      ["Bullseye darts: Bull (50)", `${p.b2}`],
    ];

    return (
      <Frame title="Routine complete">
        <QuitControls started={true} onQuit={onQuit} />
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-5xl font-bold">{routineScore(details)}</p>
          <p className="mt-1 text-slate-300">routine points · {details.darts} darts</p>
        </div>
        <div className="mt-4 space-y-2">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-800 px-4 py-3"
            >
              <span className="text-slate-300">{label}</span>
              <span className="font-bold">{value}</span>
            </div>
          ))}
        </div>
        <ErrorBox message={error} />
        <SaveButton saving={saving} onClick={save} />
      </Frame>
    );
  }

  const current = stepInfo(STEPS[step], level);

  // Ready screen for a part.
  if (!started) {
    return (
      <Frame title={`1 Hour 10 min Routine: ${level === "easy" ? "Easy" : "Hard"}`} fitTitle>
        <QuitControls started={step > 0} onQuit={onQuit} />
        <p className="mt-4 text-sm text-slate-400">
          Part {step + 1} of {STEPS.length}
        </p>
        <h2 className="mt-1 text-2xl font-bold">{current.title}</h2>
        <p className="mt-3 text-slate-300">{current.how}</p>
        <button
          type="button"
          onClick={() => setStarted(true)}
          className="mt-6 w-full rounded-xl bg-red-600 p-5 text-xl font-bold"
        >
          Start {current.minutes}:00
        </button>
      </Frame>
    );
  }

  return (
    <Frame title={`1 Hour 10 min Routine: ${level === "easy" ? "Easy" : "Hard"}`} fitTitle>
      <QuitControls started={true} onQuit={onQuit} />
      <Block key={current.id} index={step} level={level} onNext={next}>
        {current.id === "warm" && (
          <>
            <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-800 p-6 text-center">
              <p className="text-sm text-slate-400">Throw at, in any order</p>
              <p className="mt-2 text-4xl font-bold">20 · 6 · 3 · 11 · Bull</p>
              <p className="mt-3 text-sm text-slate-300">
                Warm up your arm and follow through with your hand pointing at the board.
              </p>
            </div>
            <WarmupTips />
          </>
        )}
        {current.id === "s1" && <ScoreRuns id="s1" targets={[20]} report={report} />}
        {current.id === "s19" && <ScoreRuns id="s19" targets={[19]} report={report} />}
        {current.id === "s2" && (
          <ScoreRuns id="s2" targets={[20, 19, 18]} report={report} />
        )}
        {current.id === "s3" && <ScoreVisits report={report} target={target} />}
        {current.id === "g1" && (
          <AroundBoard id="g1" descending={false} report={report} level={level} />
        )}
        {current.id === "g2" && (
          <AroundBoard id="g2" descending={true} report={report} level={level} />
        )}
        {current.id === "c" &&
          (level === "hard" ? <HardCheckouts report={report} /> : <CheckoutsBlock report={report} />)}
        {current.id === "b1" && <BullFinishes report={report} level={level} />}
        {current.id === "b2" && <BullDarts report={report} />}
      </Block>
    </Frame>
  );
}
