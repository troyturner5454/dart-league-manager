"use client";

import { useRef, useState } from "react";
import {
  hitPercent,
  ROUND_BOARD_DOUBLES,
  ROUND_BOARD_LIMITS,
  roundBoardLabel,
  roundOrderText,
  ROUND_BOARD_CLOCK,
  type RoundOrder,
  roundBoardRun,
  type BullLevel,
  type SavePayload,
} from "./practiceMeta";
import {
  BackButton,
  Boxes,
  DartsCard,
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

// Easy doubles ladder: one way down, no turning back, Bull to finish.
const DOUBLES_EASY_TARGETS = [
  "D20", "D10", "D5",
  "D19",
  "D18", "D9",
  "D17",
  "D16", "D8", "D4", "D2", "D1",
  "D15",
  "D14", "D7",
  "D13",
  "D12", "D6",
  "D11",
  "Bull",
];

// Hard doubles ladder: practise the big-double transitions, finish on Bull.
const DOUBLES_TARGETS = [
  "D20", "D10", "D5", "D5", "D10", "D20",
  "D19",
  "D18", "D9", "D9", "D18",
  "D17",
  "D16", "D8", "D4", "D2", "D1", "D1", "D2", "D4", "D8", "D16",
  "D15",
  "D14", "D7", "D7", "D14",
  "D13",
  "D12", "D6", "D6", "D12",
  "D11",
  "Bull",
];

type ClockMode = "up" | "down" | "random";

function clockTargets(mode: ClockMode, doubles = false): string[] {
  const numbers = Array.from({ length: 20 }, (_, i) => String(i + 1));
  if (mode === "down") numbers.reverse();
  if (mode === "random") {
    for (let i = numbers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
    }
  }
  return [...(doubles ? numbers.map((n) => `D${n}`) : numbers), "Bull"];
}

const CLOCK_MODES: { id: ClockMode; label: string; note: string }[] = [
  { id: "up", label: "1 → 20", note: "Classic order, Bull to finish" },
  { id: "down", label: "20 → 1", note: "Count down, Bull to finish" },
  { id: "random", label: "Random", note: "Shuffled numbers, Bull to finish" },
];

function ClockDrill({
  drill,
  title,
  doubles,
  ...props
}: DrillProps & {
  drill: "around_the_clock" | "around_the_world_doubles";
  title: string;
  doubles: boolean;
}) {
  // The doubles version only counts down (D20 to D1, then Bull): no order choice.
  const [targets, setTargets] = usePersisted<string[] | null>(
    `${drill}:targets`,
    doubles ? clockTargets("down", true) : null,
  );
  // Easy / Hard (Around the Clock only).
  const [hard, setHard] = usePersisted(`${drill}:hard`, false);

  if (targets === null) {
    return (
      <Frame title={title}>
        {!doubles && (
          <>
            <div className="mt-4 flex gap-6" role="radiogroup" aria-label="Level">
              {([false, true] as const).map((isHard) => (
                <button
                  key={String(isHard)}
                  type="button"
                  role="radio"
                  aria-checked={hard === isHard}
                  onClick={() => setHard(isHard)}
                  className="flex items-center gap-2 text-lg font-bold"
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                      hard === isHard ? "border-red-500" : "border-slate-500"
                    }`}
                  >
                    {hard === isHard && (
                      <span className="h-3 w-3 rounded-full bg-red-500" />
                    )}
                  </span>
                  {isHard ? "Hard" : "Easy"}
                </button>
              ))}
            </div>

            <p className="mt-2 text-sm text-slate-400">
              {hard
                ? "3 darts at each number. Hit it 2 times to move on. Fewer than 2 hits and you drop back a number."
                : "Hit a number to move on. Miss 3 darts in a row and you drop back a number."}
            </p>
          </>
        )}

        <p className="mt-3 text-slate-400">
          Hit every number, then finish on Bull. Pick the order.
        </p>

        <div className="mt-5 grid gap-3">
          {CLOCK_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setTargets(clockTargets(m.id))}
              className="rounded-xl border border-slate-700 bg-slate-800 p-4 text-left"
            >
              <span className="block text-2xl font-bold">{m.label}</span>
              <span className="block text-sm text-slate-400">{m.note}</span>
            </button>
          ))}
        </div>

        <QuitControls started={false} onQuit={props.onQuit} label="Back" />
      </Frame>
    );
  }

  return (
    <HitDrill
      drill={drill}
      title={!doubles ? `${title}: ${hard ? "Hard" : "Easy"}` : title}
      targets={targets}
      rules={doubles ? undefined : hard ? "hard" : "easy"}
      {...props}
    />
  );
}

export function AroundTheClock(props: DrillProps) {
  return (
    <ClockDrill
      drill="around_the_clock"
      title="Around the Clock Singles"
      doubles={false}
      {...props}
    />
  );
}

export function AroundTheWorldDoubles(props: DrillProps) {
  return (
    <ClockDrill
      drill="around_the_world_doubles"
      title="Around the Clock Doubles"
      doubles
      {...props}
    />
  );
}

export function DoublesLadder(props: DrillProps) {
  const [variant, setVariant] = usePersisted<"easy" | "hard" | null>("ladder:variant", null);

  if (variant === null) {
    return (
      <Frame title="Doubles Ladder">
        <p className="mt-2 text-slate-400">Pick your ladder.</p>

        <div className="mt-5 grid gap-3">
          <button
            type="button"
            onClick={() => setVariant("easy")}
            className="rounded-xl border border-slate-700 bg-slate-800 p-4 text-left"
          >
            <span className="block text-2xl font-bold">Easy</span>
            <span className="block text-sm text-slate-400">
              20 doubles, one way down: D20, D10, D5, D19, D18, D9... Bull to finish
            </span>
          </button>

          <button
            type="button"
            onClick={() => setVariant("hard")}
            className="rounded-xl border border-slate-700 bg-slate-800 p-4 text-left"
          >
            <span className="block text-2xl font-bold">Hard</span>
            <span className="block text-sm text-slate-400">
              34 doubles with the turn-backs: D20, D10, D5, D5, D10, D20, D19... Bull to finish
            </span>
          </button>
        </div>

        <QuitControls started={false} onQuit={props.onQuit} label="Back" />
      </Frame>
    );
  }

  return (
    <HitDrill
      drill="doubles_ladder"
      title={variant === "easy" ? "Doubles Ladder: Easy" : "Doubles Ladder: Hard"}
      targets={variant === "easy" ? DOUBLES_EASY_TARGETS : DOUBLES_TARGETS}
      {...props}
    />
  );
}

function HitDrill({
  drill,
  title,
  targets,
  rules,
  onSave,
  onQuit,
}: DrillProps & {
  drill: "around_the_clock" | "doubles_ladder" | "around_the_world_doubles";
  title: string;
  targets: string[];
  // Around the Clock Singles, same as the 1 Hour Routine.
  // easy: hit to move on, 3 misses in a row drop you back a number.
  // hard: 3 darts per number, 2 hits to move on, fewer than 2 drops you back.
  rules?: "easy" | "hard";
}) {
  const hard = rules === "hard";
  // One entry per dart thrown: true = hit the current target.
  const [log, setLog] = usePersisted<boolean[]>(`${drill}:log`, []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const hits = log.filter(Boolean).length;
  const darts = log.length;

  // Where you are on the list. Doubles drills: one step per hit.
  // Singles easy: 3 misses in a row go back a step.
  // Singles hard: 3 darts per number, 2 hits to move on, otherwise back a step.
  let pos = hits;
  let hardStreak = 0;
  let hardNote = "";
  let thrown = 0; // darts thrown at this number (hard rules)
  let visitHits = 0; // hits at this number (hard rules)
  if (rules === "easy") {
    pos = 0;
    for (const hit of log) {
      if (pos >= targets.length) break;
      if (hit) {
        pos += 1;
        hardStreak = 0;
        hardNote = "";
      } else {
        hardStreak += 1;
        if (hardStreak === 3) {
          const before = targets[pos];
          pos = Math.max(0, pos - 1);
          hardStreak = 0;
          hardNote =
            pos === 0 && before === targets[0]
              ? `3 misses on ${before}, stay on ${targets[0]}`
              : `3 misses on ${before}, back to ${targets[pos]}`;
        }
      }
    }
  } else if (rules === "hard") {
    pos = 0;
    for (const hit of log) {
      if (pos >= targets.length) break;
      thrown += 1;
      if (hit) visitHits += 1;
      if (visitHits === 2) {
        pos += 1;
        thrown = 0;
        visitHits = 0;
        hardNote = "";
      } else if (thrown === 3) {
        const before = targets[pos];
        pos = Math.max(0, pos - 1);
        hardNote =
          pos === 0 && before === targets[0]
            ? `Only ${visitHits} of 2 hits on ${before}, stay on ${targets[0]}`
            : `Only ${visitHits} of 2 hits on ${before}, back to ${targets[pos]}`;
        thrown = 0;
        visitHits = 0;
      }
    }
  }

  const done = pos === targets.length;
  const current = done ? null : targets[pos];

  // Darts used on each target, worked out from the log.
  const perTarget: number[] = [];
  {
    let index = 0;
    let count = 0;
    for (const hit of log) {
      count += 1;
      if (hit) {
        perTarget[index] = count;
        index += 1;
        count = 0;
      }
    }
  }

  const cardRef = useRef<HTMLDivElement>(null);

  // Make a miss (or hit) impossible to overlook: flash, shake and buzz.
  function feedback(hit: boolean) {
    try {
      navigator.vibrate?.(hit ? 40 : [90, 60, 90]);
    } catch {
      // Vibration is not supported everywhere; ignore.
    }

    const el = cardRef.current;
    if (!el || typeof el.animate !== "function") return;

    el.animate(
      [
        { backgroundColor: hit ? "#166534" : "#b91c1c" },
        { backgroundColor: "#1e293b" },
      ],
      { duration: 550, easing: "ease-out" },
    );

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) return;

    el.animate(
      hit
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
      { duration: hit ? 250 : 420, easing: "ease-in-out" },
    );
  }

  function throwDart(hit: boolean) {
    feedback(hit);
    setLog([...log, hit]);
  }

  // Misses in a row on the current target.
  let missStreak = 0;
  if (rules === "easy") {
    missStreak = hardStreak;
  } else if (hard) {
    missStreak = thrown - visitHits;
  } else {
    for (let i = log.length - 1; i >= 0 && !log[i]; i--) missStreak += 1;
  }

  // The darts of the visit in progress, for the Darts LEDs.
  const visitIndex = Math.floor(log.length / 3);
  const thisVisit = hard ? log.slice(log.length - thrown) : log.slice(visitIndex * 3);

  async function save() {
    setSaving(true);
    setError("");
    const message = await onSave(
      rules
        ? { drill: "around_the_clock", level: rules, rules: "v2", log: log.map((h) => (h ? 1 : 0)) }
        : { drill, details: perTarget },
    );
    if (message) setError(message);
    setSaving(false);
  }

  return (
    <section className="w-full max-w-lg rounded-3xl bg-slate-900 p-6 text-white shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-widest text-red-500">PRACTICE</p>
          <h1 className="mt-2 text-3xl font-bold">{title}</h1>
        </div>

        <BackButton started={log.length > 0} onQuit={onQuit} />
      </div>

      <Boxes
        labels={targets}
        states={targets.map((_, i) => (i < pos ? "p" : undefined))}
        current={done ? -1 : pos}
        columns={targets.length > 24 ? 12 : targets.length === 21 ? 7 : 10}
        small={targets.length > 24}
      />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Darts" value={String(darts)} />
        <Tile label="Hit %" value={darts > 0 ? `${hitPercent(hits, darts)}%` : "-"} />
      </div>

      {!done && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">
                {hard
                  ? `Dart ${thrown + 1} of 3 · hit it 2 times (${visitHits} of 2)`
                  : rules
                    ? `Try ${missStreak + 1} of 3 at this number`
                    : `Try ${missStreak + 1} at this target`}
              </p>
              <p className="mt-1 text-7xl font-bold leading-none">{current}</p>
            </div>
            <DartsCard column dart={hard ? thrown : darts % 3} results={thisVisit} />
          </div>

          {rules && hardNote && (
            <p className="mt-2 text-center text-sm font-semibold text-red-400">
              {hardNote}
            </p>
          )}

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

          <button
            type="button"
            disabled={log.length === 0}
            onClick={() => setLog(log.slice(0, -1))}
            className="mt-3 w-full rounded-xl border border-slate-600 bg-slate-800 p-3 font-semibold disabled:opacity-40"
          >
            Undo last dart
          </button>
        </>
      )}

      {done && (
        <div className="mt-5 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Finished!</p>
          <p className="mt-2 text-5xl font-bold">{darts}</p>
          <p className="mt-1 text-slate-300">
            darts to finish · {hitPercent(hits, darts)}% hit
          </p>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl bg-red-950 p-3 text-red-200">
          {error}
        </div>
      )}

      {done && (
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-4 w-full rounded-xl bg-red-600 p-4 text-lg font-bold disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Session"}
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Round the Board: D20 down to D1, hit each double to move on          */
/* ------------------------------------------------------------------ */

const ROUND_ORDERS: { order: RoundOrder; label: string }[] = [
  { order: "down", label: "20 to 1" },
  { order: "up", label: "1 to 20" },
  { order: "clock", label: "Clockwise" },
];

const ROUND_LEVELS: { level: BullLevel; label: string }[] = [
  { level: "easy", label: "Easy" },
  { level: "normal", label: "Normal" },
  { level: "hard", label: "Hard" },
];

export function RoundTheBoard({ onSave, onQuit }: DrillProps) {
  const [level, setLevel] = usePersisted<BullLevel | null>("round:level", null);
  const [chosen, setChosen] = usePersisted<BullLevel>("round:chosen", "easy");
  const [order, setOrder] = usePersisted<RoundOrder | null>("round:order", null);
  const [chosenOrder, setChosenOrder] = usePersisted<RoundOrder>("round:chosenOrder", "down");
  const [log, setLog] = usePersisted<boolean[]>("round:log", []);
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  if (level === null || order === null) {
    return (
      <Frame title="Round the Board">
        <div className="mt-4 flex gap-5" role="radiogroup" aria-label="Level">
          {ROUND_LEVELS.map(({ level: l, label }) => (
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

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2" role="radiogroup" aria-label="Order">
          {ROUND_ORDERS.map(({ order: o, label }) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={chosenOrder === o}
              onClick={() => setChosenOrder(o)}
              className="flex items-center gap-2 text-lg font-bold"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                  chosenOrder === o ? "border-red-500" : "border-slate-500"
                }`}
              >
                {chosenOrder === o && <span className="h-3 w-3 rounded-full bg-red-500" />}
              </span>
              {label}
            </button>
          ))}
        </div>

        <ul className="mt-4 list-disc space-y-1 pl-5 text-slate-300">
          <li>
            {chosenOrder === "clock"
              ? `Start on D20 and go clockwise round the board (${ROUND_BOARD_CLOCK.slice(0, 4).join(", ")}...), then finish on the Bull.`
              : chosenOrder === "up"
                ? "Start on D1, work up to D20, then finish on the Bull."
                : "Start on D20, work down to D1, then finish on the Bull."}
          </li>
          <li>
            You get {ROUND_BOARD_LIMITS[chosen]} darts at each target. Hit it once and you move on
            to the next one.
          </li>
          <li>Miss all {ROUND_BOARD_LIMITS[chosen]} darts and the game is over.</li>
          <li>Your score is how many targets you cleared, out of {ROUND_BOARD_DOUBLES}.</li>
        </ul>

        <button
          type="button"
          onClick={() => {
            setOrder(chosenOrder);
            setLevel(chosen);
          }}
          className="mt-6 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
        >
          Start
        </button>

        <QuitControls started={false} onQuit={onQuit} label="Back" />
      </Frame>
    );
  }

  const limit = ROUND_BOARD_LIMITS[level];
  const targets = Array.from({ length: ROUND_BOARD_DOUBLES }, (_, i) => roundBoardLabel(i, order));
  const state = roundBoardRun(log, limit);
  const { cleared, thrown, over, complete, finished } = state;
  const name = ROUND_LEVELS.find((x) => x.level === level)?.label ?? "";
  const hits = log.filter(Boolean).length;
  const current = finished ? -1 : cleared;
  // The darts of the visit in hand (3 darts at a time, whatever double you are on).
  const visit = log.slice(Math.floor(log.length / 3) * 3);

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit]);
  }

  function save() {
    run({ drill: "round_the_board", level: level as BullLevel, order: order as RoundOrder, log: log.map((h) => (h ? 1 : 0)) });
  }

  return (
    <Frame title={`Round the Board: ${name}${order === "down" ? "" : `, ${roundOrderText(order)}`}`} fitTitle>
      <Boxes
        labels={targets}
        states={targets.map((_, i) => (i < cleared ? "p" : over && i === cleared ? "f" : undefined))}
        current={current}
        columns={7}
      />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Cleared" value={`${cleared} / ${ROUND_BOARD_DOUBLES}`} />
        <Tile label="Darts" value={String(log.length)} />
      </div>

      {!finished && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">
                Dart {thrown + 1} of {limit} at this target
              </p>
              <p className="mt-1 text-7xl font-bold leading-none">{targets[cleared]}</p>
            </div>
            <DartsCard column dart={log.length % 3} results={visit} />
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
        </>
      )}

      {complete && (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">D20 to Bull!</p>
          <p className="mt-2 text-5xl font-bold">{log.length}</p>
          <p className="mt-1 text-slate-300">
            darts · {hitPercent(hits, log.length)}% hit · {name}
          </p>
        </div>
      )}

      {over && (
        <div className="mt-4 rounded-2xl border border-red-700 bg-red-950 p-6 text-center">
          <p className="text-xl font-bold">Game over on {targets[cleared]}</p>
          <p className="mt-2 text-5xl font-bold">
            {cleared} / {ROUND_BOARD_DOUBLES}
          </p>
          <p className="mt-1 text-slate-300">
            cleared · {log.length} darts · {name}
          </p>
        </div>
      )}

      <UndoButton
        disabled={log.length === 0}
        onClick={() => setLog(log.slice(0, -1))}
        label="Undo last dart"
      />

      <ErrorBox message={error} />
      {finished && <SaveButton saving={saving} onClick={save} />}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={finished ? "Discard and exit" : "Quit game"}
      />
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* 21 Dart Doubles: one dart at each of D20 to D1 and Bull, 1 point a hit */
/* ------------------------------------------------------------------ */

const DOUBLES_21_TARGETS = Array.from({ length: 21 }, (_, i) => roundBoardLabel(i, "down"));

export function Doubles21({ onSave, onQuit }: DrillProps) {
  // One entry per dart: true = hit. 21 darts, one at each target in order.
  const [log, setLog] = usePersisted<boolean[]>("doubles21:log", []);
  const cardRef = useRef<HTMLDivElement>(null);
  const { saving, error, run } = useSaver(onSave);

  const done = log.length >= 21;
  const points = log.filter(Boolean).length;
  const visit = log.slice(Math.floor(log.length / 3) * 3);

  function throwDart(hit: boolean) {
    giveFeedback(cardRef.current, hit);
    setLog([...log, hit]);
  }

  return (
    <Frame title="21 Dart Doubles" fitTitle>
      <Boxes
        labels={DOUBLES_21_TARGETS}
        states={DOUBLES_21_TARGETS.map((_, i) =>
          i < log.length ? (log[i] ? "p" : "f") : undefined,
        )}
        current={done ? -1 : log.length}
        columns={7}
      />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile label="Points" value={`${points} / 21`} />
        <Tile label="Dart" value={`${Math.min(log.length + 1, 21)} / 21`} />
      </div>

      {!done && (
        <>
          <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
            <div
              ref={cardRef}
              className="rounded-2xl border border-slate-700 bg-slate-800 p-5 text-center"
            >
              <p className="text-sm text-slate-400">Dart {log.length + 1} of 21</p>
              <p className="mt-1 text-7xl font-bold leading-none">
                {DOUBLES_21_TARGETS[log.length]}
              </p>
            </div>
            <DartsCard column dart={log.length % 3} results={visit} />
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
        </>
      )}

      {done && (
        <div className="mt-4 rounded-2xl border border-green-700 bg-green-950 p-6 text-center">
          <p className="text-xl font-bold">Finished</p>
          <p className="mt-2 text-5xl font-bold">{points} / 21</p>
          <p className="mt-1 text-slate-300">{hitPercent(points, 21)}% hit</p>
        </div>
      )}

      <UndoButton
        disabled={log.length === 0}
        onClick={() => setLog(log.slice(0, -1))}
        label="Undo last dart"
      />

      <ErrorBox message={error} />
      {done && (
        <SaveButton
          saving={saving}
          onClick={() => run({ drill: "doubles_21", hits: log.map((h) => (h ? 1 : 0)) })}
        />
      )}
      <QuitControls
        started={log.length > 0}
        onQuit={onQuit}
        label={done ? "Discard and exit" : "Quit game"}
      />
    </Frame>
  );
}
