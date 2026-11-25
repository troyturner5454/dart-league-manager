"use client";

import { useEffect, useState } from "react";
import { leagueConfig } from "../lib/leagueConfig";
import { AroundTheClock, AroundTheWorldDoubles, DoublesLadder, RoundTheBoard, Doubles21 } from "./PracticeDrills";
import { HourRoutine } from "./Routine";
import { BullStart, X01Game } from "./PracticeGames";
import { endPractice, getActivePractice, setActivePractice } from "./practiceState";
import {
  Bobs27,
  BigDoubles,
  BullPractice,
  CheckoutPractice,
  CheckoutFinish,
  CricketMarks,
  HalveIt,
  PickADouble,
  PickANumber,
  ScoringDrill,
  Shanghai,
  TreblePractice,
} from "./PracticeMore";
import {
  DRILL_INFO,
  DRILL_SECTIONS,
  DrillId,
  SavePayload,
  Session,
  formatMetric,
  higherIsBetter,
  BULL_LIMITS,
  bobsLevel,
  routineLevel,
  bullLevel,
  roundBoardLevel,
  roundBoardOrder,
  roundOrderText,
  clockLevel,
  doubleLabel,
  finishLevel,
  finishNumbers,
  FINISH_DOUBLES,
  isEasyLadder,
  metric,
  pickedDouble,
  resultText,
  sessionTitle,
  trebleLevel,
  X01_STARTS,
  x01DartsText,
  x01Start,
} from "./practiceMeta";

type Group = {
  label: string;
  match: (s: Session) => boolean;
  better?: boolean;
  format?: (value: number) => string;
};

type PracticeProps = {
  playerId: number;
  playerName: string;
  onBack: () => void;
};

function formatDate(dateValue: string) {
  const date = new Date(`${dateValue}T12:00:00`);
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
}

function Sparkline({
  values,
  higherBetter,
}: {
  values: number[];
  higherBetter: boolean;
}) {
  if (values.length < 2) return null;

  const width = 280;
  const height = 44;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const points = values.map((value, i) => ({
    x: pad + (i * (width - pad * 2)) / (values.length - 1),
    y: height - pad - ((value - min) / span) * (height - pad * 2),
  }));

  const bestValue = higherBetter ? max : min;
  const bestIndex = values.lastIndexOf(bestValue);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-3 w-full text-slate-500"
      role="img"
      aria-label="Progress over your last sessions"
    >
      <polyline
        points={points.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {points.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={i === bestIndex ? 4.5 : 3}
          fill={i === bestIndex ? "#ef4444" : "#e2e8f0"}
        />
      ))}
    </svg>
  );
}

export default function Practice({ playerId, playerName, onBack }: PracticeProps) {
  // An unfinished practice (after a reload or a lock screen) opens again where you left it.
  const [mode, setMode] = useState<"menu" | DrillId>(() => {
    const active = getActivePractice(playerId);
    return active && active in DRILL_INFO ? active : "menu";
  });
  const [showAll, setShowAll] = useState(false);
  // The drill whose page (records and recent sessions) is open, or null for the menu.
  const [detail, setDetail] = useState<DrillId | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removingId, setRemovingId] = useState<number | null>(null);

  async function load() {
    try {
      const response = await fetch("/api/practice", { cache: "no-store" });
      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.message || "Practice history could not be loaded.");
        return;
      }

      setSessions(result.sessions || []);
    } catch {
      setError("Could not connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  // Opening a drill page or the menu always starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [mode, detail]);

  // Returns an error message, or null on success.
  async function saveSession(payload: SavePayload): Promise<string | null> {
    try {
      const response = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        return result.message || "The session could not be saved.";
      }

      setNotice("Practice session saved.");
      setError("");
      endPractice();
      setMode("menu");
      await load();
      return null;
    } catch {
      return "Could not connect to the server.";
    }
  }

  async function removeSession(id: number) {
    try {
      const response = await fetch("/api/practice", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.message || "The session could not be removed.");
        return;
      }

      setNotice("Practice session removed.");
      await load();
    } catch {
      setError("Could not connect to the server.");
    } finally {
      setRemovingId(null);
    }
  }

  function quitDrill() {
    endPractice();
    setMode("menu");
  }

  const drillProps = { onSave: saveSession, onQuit: quitDrill };

  if (mode === "around_the_clock") return <AroundTheClock {...drillProps} />;
  if (mode === "around_the_world_doubles") return <AroundTheWorldDoubles {...drillProps} />;
  if (mode === "doubles_ladder") return <DoublesLadder {...drillProps} />;
  if (mode === "big_doubles") return <BigDoubles {...drillProps} />;
  if (mode === "checkout_41_50") return <CheckoutFinish {...drillProps} />;
  if (mode === "pick_a_number") return <PickANumber {...drillProps} />;
  if (mode === "cricket_marks") return <CricketMarks {...drillProps} />;
  if (mode === "pick_a_double") return <PickADouble {...drillProps} />;
  if (mode === "halve_it") return <HalveIt {...drillProps} />;
  if (mode === "scoring") return <ScoringDrill {...drillProps} />;
  if (mode === "checkout_practice") return <CheckoutPractice {...drillProps} />;
  if (mode === "bobs_27") return <Bobs27 {...drillProps} />;
  if (mode === "treble_practice") return <TreblePractice {...drillProps} />;
  if (mode === "bull_practice") return <BullPractice {...drillProps} />;
  if (mode === "shanghai") return <Shanghai {...drillProps} />;
  if (mode === "hour_routine") return <HourRoutine {...drillProps} />;
  if (mode === "x01") return <X01Game {...drillProps} />;
  if (mode === "bull_start") return <BullStart {...drillProps} />;
  if (mode === "round_the_board") return <RoundTheBoard {...drillProps} />;
  if (mode === "doubles_21") return <Doubles21 {...drillProps} />;

  function groupsFor(drill: DrillId): Group[] {
    const groups: Group[] =
      drill === "around_the_clock"
        ? [
            { label: "Easy", match: (s) => s.drill === drill && clockLevel(s) === "easy" },
            { label: "Hard", match: (s) => s.drill === drill && clockLevel(s) === "hard" },
          ]
        : drill === "x01"
        ? X01_STARTS.map((start) => ({
            label: String(start),
            better: false,
            format: x01DartsText,
            match: (s: Session) => s.drill === drill && x01Start(s) === start,
          }))
        : drill === "bull_start"
        ? (["easy", "normal", "hard"] as const).map((level) => ({
            label: level === "easy" ? "Easy" : level === "normal" ? "Normal" : "Hard",
            better: false,
            // No finish is stored as the dart limit plus 3.
            format: (value: number) =>
              value > BULL_LIMITS[level] ? "No finish" : `${value} darts`,
            match: (s: Session) => s.drill === drill && bullLevel(s) === level,
          }))
        : drill === "round_the_board"
        ? (["down", "up", "clock"] as const).flatMap((order) =>
            (["easy", "normal", "hard"] as const).map((level) => ({
              label:
                (level === "easy" ? "Easy" : level === "normal" ? "Normal" : "Hard") +
                (order === "down" ? "" : ` ${roundOrderText(order)}`),
              match: (s: Session) =>
                s.drill === drill && roundBoardLevel(s) === level && roundBoardOrder(s) === order,
            })),
          )
        : drill === "hour_routine"
        ? [
            { label: "Easy", match: (s) => s.drill === drill && routineLevel(s) === "easy" },
            { label: "Hard", match: (s) => s.drill === drill && routineLevel(s) === "hard" },
          ]
        : drill === "bobs_27"
        ? [
            { label: "Easy", match: (s) => s.drill === drill && bobsLevel(s) === "easy" },
            { label: "Hard", match: (s) => s.drill === drill && bobsLevel(s) === "hard" },
          ]
        : drill === "treble_practice"
        ? [
            {
              label: "Easy",
              format: (value: number) => `${value} / 30`,
              match: (s: Session) => s.drill === drill && trebleLevel(s) === "easy",
            },
            {
              label: "Hard",
              // Hard: darts to climb T20 to T15 (lower is better).
              better: false,
              format: (value: number) => `${value} darts`,
              match: (s: Session) => s.drill === drill && trebleLevel(s) === "hard",
            },
          ]
        : drill === "doubles_ladder"
        ? [
            { label: "Easy", match: (s) => s.drill === drill && isEasyLadder(s) },
            { label: "Hard", match: (s) => s.drill === drill && !isEasyLadder(s) },
          ]
        : drill === "checkout_41_50"
          ? // Sections for each finishing double, Easy and Hard.
            FINISH_DOUBLES.flatMap((target) =>
              (["easy", "hard"] as const).map((level) => ({
                label: `${doubleLabel(target)} ${level === "easy" ? "Easy" : "Hard"}`,
                // Easy: finishes out of the numbers (higher is better). Hard: darts to reach the top (lower is better).
                better: level === "easy",
                format: (value: number) =>
                  level === "easy"
                    ? `${value} / ${finishNumbers(target).length}`
                    : `${value} darts`,
                match: (s: Session) =>
                  s.drill === drill &&
                  pickedDouble(s) === target &&
                  finishLevel(s) === level,
              })),
            )
        : (drill === "pick_a_double" || drill === "pick_a_number") &&
            sessions.some((s) => s.drill === drill)
          ? // Separate records for each double or number you have practised (latest 4).
            [
              ...new Set(
                sessions.filter((s) => s.drill === drill).map(pickedDouble),
              ),
            ]
              .slice(0, 4)
              .map((target) => ({
                label: target
                  ? drill === "pick_a_number"
                    ? String(target)
                    : doubleLabel(target)
                  : "Other",
                match: (s: Session) =>
                  s.drill === drill && pickedDouble(s) === target,
              }))
          : [{ label: "", match: (s) => s.drill === drill }];
    return groups;
  }

  // A small back button under the dartboard icon, so you never scroll to go back.
  const renderHeader = (backLabel: string, onBackClick: () => void) => (
    <div className="flex items-start justify-between">
      <div>
        <p className="text-sm font-bold tracking-widest text-red-500">
          {leagueConfig.name.toUpperCase()}
        </p>

        <h1 className="mt-2 text-3xl font-bold">Practice</h1>

        <p className="mt-1 text-slate-400">Player: {playerName}</p>
      </div>

      <div className="flex flex-col items-end gap-2">
        <div className="text-5xl">🎯</div>
        <button
          type="button"
          onClick={onBackClick}
          className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-3 text-base font-semibold"
        >
          ← {backLabel}
        </button>
      </div>
    </div>
  );

  const messages = (
    <>
      {notice && (
        <div className="mt-5 rounded-xl bg-green-950 p-3 text-green-200">
          {notice}
        </div>
      )}

      {error && (
        <div className="mt-5 rounded-xl bg-red-950 p-3 text-red-200">
          {error}
        </div>
      )}
    </>
  );

  // One drill's page: start button, records and recent sessions.
  if (detail !== null) {
    const drillSessions = sessions.filter((s) => s.drill === detail);
    const better = higherIsBetter(detail);

    return (
      <section className="w-full max-w-lg rounded-3xl bg-slate-900 p-6 text-white shadow-2xl">
        {renderHeader("Back", () => {
          setNotice("");
          setRemovingId(null);
          setDetail(null);
        })}
        {messages}

        <h2 className="mt-8 text-2xl font-bold">{DRILL_INFO[detail].title}</h2>
        <p className="mt-1 text-sm text-slate-400">{DRILL_INFO[detail].blurb}</p>

        <button
          type="button"
          onClick={() => {
            setNotice("");
            endPractice();
            setActivePractice(playerId, detail);
            setMode(detail);
          }}
          className="mt-5 w-full rounded-xl bg-red-600 p-4 text-lg font-bold"
        >
          Start practice
        </button>

        <h3 className="mt-8 text-lg font-bold">My records</h3>

        {groupsFor(detail).map((group) => {
          // Sessions arrive newest first; the chart wants oldest to newest.
          const list = sessions.filter(group.match);
          const groupBetter = group.better ?? better;
          const values = list.slice(0, 10).reverse().map(metric);
          const best =
            list.length > 0
              ? groupBetter
                ? Math.max(...list.map(metric))
                : Math.min(...list.map(metric))
              : null;

          return (
            <div
              key={group.label}
              className="mt-3 rounded-2xl border border-slate-700 bg-slate-800 p-4"
            >
              <p className="text-sm text-slate-300">
                {group.label ? `${group.label}: ` : ""}
                {list.length} session{list.length === 1 ? "" : "s"}
                {best !== null
                  ? ` · personal best ${group.format ? group.format(best) : formatMetric(detail, best)}`
                  : ""}
              </p>

              <Sparkline values={values} higherBetter={groupBetter} />

              {values.length >= 2 && (
                <p className="text-xs text-slate-500">
                  Last {values.length} sessions · red dot = your best
                </p>
              )}
            </div>
          );
        })}

        <h3 className="mt-8 text-lg font-bold">Recent sessions</h3>

        {loading && (
          <div className="mt-3 rounded-xl bg-slate-800 p-5 text-center text-slate-300">
            Loading...
          </div>
        )}

        {!loading && drillSessions.length === 0 && (
          <div className="mt-3 rounded-xl bg-slate-800 p-5 text-center text-slate-300">
            No sessions yet. Tap Start practice.
          </div>
        )}

        {!loading && drillSessions.length > 0 && (
          <div className="mt-3 space-y-2">
            {drillSessions.slice(0, showAll ? 30 : 5).map((session) => (
              <div
                key={session.id}
                className="rounded-xl border border-slate-700 bg-slate-800 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{sessionTitle(session)}</p>
                    <p className="text-sm text-slate-400">
                      {formatDate(session.session_date)} · {resultText(session)}
                    </p>
                  </div>

                  {removingId !== session.id && (
                    <button
                      type="button"
                      onClick={() => setRemovingId(session.id)}
                      className="text-sm text-slate-400 underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {removingId === session.id && (
                  <div className="mt-3 flex items-center gap-3">
                    <span className="flex-1 text-sm text-slate-300">
                      Remove this session?
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSession(session.id)}
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemovingId(null)}
                      className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm"
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            ))}

            {!showAll && drillSessions.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="w-full rounded-xl border border-slate-600 bg-slate-800 p-3 font-semibold"
              >
                Show more
              </button>
            )}
          </div>
        )}

      </section>
    );
  }

  // The menu: just the drill names, grouped.
  return (
    <section className="w-full max-w-lg rounded-3xl bg-slate-900 p-6 text-white shadow-2xl">
      {renderHeader("Back", onBack)}
      {messages}

      {DRILL_SECTIONS.map((section) => (
        <div key={section.title} className="mt-8">
          <h2 className="text-2xl font-bold">{section.title}</h2>
          <p className="text-sm text-slate-400">{section.note}</p>

          <div className="mt-3 space-y-3">
            {section.drills.map((drill) => (
              <button
                key={drill}
                type="button"
                onClick={() => {
                  setNotice("");
                  setShowAll(false);
                  setDetail(drill);
                }}
                className="w-full rounded-2xl border border-slate-700 bg-slate-800 p-5 text-left"
              >
                <p className="text-xl font-bold">{DRILL_INFO[drill].title}</p>
                <p className="mt-1 text-sm text-slate-400">
                  {DRILL_INFO[drill].blurb}
                </p>
              </button>
            ))}
          </div>
        </div>
      ))}

    </section>
  );
}
