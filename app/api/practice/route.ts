import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { getSessionPlayerId } from "../../../lib/playerSession";
import {
  bobsLoss,
  bobsStart,
  bobsTargetValue,
  FINISH_DOUBLES,
  finishNumbers,
  finishVisit,
  halveScore,
  hardClockRun,
  twoHitClockRun,
  hardFinishRun,
  routineScore,
  BULL_LIMITS,
  BULL_START_SCORE,
  ROUND_BOARD_LIMITS,
  roundBoardRun,
  X01_MAX_ROUNDS,
  X01_STARTS,
  x01Run,
  type X01Dart,
  type RoutineDetails,
} from "../../practiceMeta";

// Targets in the "hit to advance" drills.
// Around the Clock: 1-20 then Bull. Doubles Ladder: the 34-target sequence.
// Doubles Ladder has a Hard (34-target) and an Easy (20-target) version.
const TARGET_COUNT: Record<string, number[]> = {
  around_the_clock: [21],
  around_the_world_doubles: [21],
  doubles_ladder: [34, 20],
};

const CHECKOUT_RANGES = ["easy", "medium", "hard", "all"];
const IMPOSSIBLE_FINISHES = new Set([159, 162, 163, 165, 166, 168, 169]);

function vancouverDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Vancouver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

const isInt = (n: unknown): n is number => Number.isInteger(n);

function isIntArray(
  list: unknown,
  min: number,
  max: number,
  minLen: number,
  maxLen: number,
): list is number[] {
  return (
    Array.isArray(list) &&
    list.length >= minLen &&
    list.length <= maxLen &&
    list.every((n) => isInt(n) && n >= min && n <= max)
  );
}

type Row = {
  darts: number;
  rounds: number | null;
  total_score: number | null;
  details: unknown;
};

const INVALID = "That practice session is not valid.";

// One dart: [multiplier 0-3, number 0-20 or 25]. No treble bull.
function isDart(d: unknown) {
  return (
    Array.isArray(d) &&
    d.length === 2 &&
    isInt(d[0]) &&
    d[0] >= 0 &&
    d[0] <= 3 &&
    isInt(d[1]) &&
    ((d[1] >= 0 && d[1] <= 20) || d[1] === 25) &&
    !(d[0] === 3 && d[1] === 25)
  );
}

// Each dart is [multiplier 0-3, number 0-20 or 25]; at most 9 per finish.
function isDartList(list: unknown) {
  return (
    Array.isArray(list) &&
    list.length >= 1 &&
    list.length <= 9 &&
    list.every(
      (d) =>
        Array.isArray(d) &&
        d.length === 2 &&
        isInt(d[0]) &&
        d[0] >= 0 &&
        d[0] <= 3 &&
        isInt(d[1]) &&
        ((d[1] >= 0 && d[1] <= 20) || d[1] === 25),
    )
  );
}

/** Works out the saved numbers from the raw results (never trusts totals from the browser). */
function buildRow(drill: string, body: Record<string, unknown>): Row | string {
  if (drill === "scoring") {
    // Dart by dart: a list of rounds, each with exactly 3 darts.
    if (body.visits !== undefined) {
      const visits = body.visits;
      if (
        !Array.isArray(visits) ||
        visits.length < 1 ||
        visits.length > 10 ||
        !visits.every(
          (v) => Array.isArray(v) && v.length === 3 && v.every(isDart),
        )
      ) {
        return INVALID;
      }

      const typed = visits as [number, number][][];
      const totals = typed.map((v) =>
        v.reduce((sum, [m, n]) => sum + (m === 0 ? 0 : m * n), 0),
      );

      return {
        darts: typed.length * 3,
        rounds: typed.length,
        total_score: totals.reduce((a, b) => a + b, 0),
        details: { rounds: totals, visits: typed },
      };
    }

    // Older version: just the 3-dart total of each round.
    if (!isIntArray(body.rounds, 0, 180, 1, 300)) {
      return "Each round must be a whole number from 0 to 180.";
    }
    const rounds = body.rounds;
    return {
      darts: rounds.length * 3,
      rounds: rounds.length,
      total_score: rounds.reduce((a, b) => a + b, 0),
      details: rounds,
    };
  }

  if (drill === "around_the_clock" && (body.level === "hard" || body.level === "easy")) {
    // Every dart (1 hit, 0 miss) is replayed. Rules "v2" are the 1 Hour Routine rules:
    // Easy = hit to move on, 3 misses in a row drop you back; Hard = 3 darts per number,
    // 2 hits to move on, fewer than 2 drops you back. Hard without "v2" is the older
    // 3-misses-in-a-row rule.
    const v2 = body.rules === "v2";
    if (body.level === "easy" && !v2) return INVALID;
    const run =
      v2 && body.level === "hard" ? twoHitClockRun(body.log, 21) : hardClockRun(body.log, 21);
    if (!run) return INVALID;
    return {
      darts: run.darts,
      rounds: null,
      total_score: null,
      details: { level: body.level, ...(v2 ? { rules: "v2" } : {}), log: body.log },
    };
  }

  if (drill in TARGET_COUNT) {
    const allowed = TARGET_COUNT[drill];
    const list = body.details;
    if (!isIntArray(list, 1, 300, Math.min(...allowed), Math.max(...allowed))) {
      return INVALID;
    }
    if (!allowed.includes(list.length)) return INVALID;
    return {
      darts: list.reduce((a, b) => a + b, 0),
      rounds: null,
      total_score: null,
      details: list,
    };
  }

  if (drill === "checkout_practice") {
    const attempts = body.attempts;
    const perFinish = body.dartsPerFinish ?? 3;
    if (
      !isInt(perFinish) ||
      ![3, 6, 9].includes(perFinish) ||
      typeof body.range !== "string" ||
      !CHECKOUT_RANGES.includes(body.range) ||
      !Array.isArray(attempts) ||
      attempts.length < 1 ||
      attempts.length > 50
    ) {
      return INVALID;
    }

    let hits = 0;
    for (const a of attempts) {
      if (
        !a ||
        typeof a !== "object" ||
        !isInt((a as { f?: unknown }).f) ||
        (a as { f: number }).f < 2 ||
        (a as { f: number }).f > 170 ||
        IMPOSSIBLE_FINISHES.has((a as { f: number }).f) ||
        typeof (a as { h?: unknown }).h !== "boolean" ||
        ((a as { d?: unknown }).d !== undefined &&
          !isDartList((a as { d?: unknown }).d))
      ) {
        return INVALID;
      }
      if ((a as { h: boolean }).h) hits += 1;
    }

    return {
      // Real darts thrown when recorded dart by dart, otherwise the nominal count.
      darts: Math.max(
        1,
        (attempts as { d?: unknown[] }[]).reduce(
          (sum, a) => sum + (a.d ? a.d.length : perFinish),
          0,
        ),
      ),
      rounds: attempts.length,
      total_score: hits,
      details: { range: body.range, dartsPerFinish: perFinish, attempts },
    };
  }

  if (drill === "bobs_27") {
    const hits = body.hits;
    const level = body.level ?? "hard";
    if (!isIntArray(hits, 0, 3, 1, 21) || (level !== "easy" && level !== "hard")) {
      return INVALID;
    }

    // Recalculate the score; a bust (score 0 or less) can only be the last target.
    let score = bobsStart(level);
    for (let i = 0; i < hits.length; i++) {
      score =
        hits[i] > 0
          ? score + hits[i] * bobsTargetValue(i)
          : score - bobsLoss(i, level);
      if (score <= 0 && i < hits.length - 1) return INVALID;
    }
    if (score > 0 && hits.length !== 21) return INVALID;

    return {
      darts: hits.length * 3,
      rounds: hits.length,
      total_score: score,
      details: { hits, level },
    };
  }

  if (drill === "treble_practice" && body.level === "hard") {
    // The treble ladder (T20 to T15): every dart is replayed, 3 misses drop you back a number.
    const run = hardClockRun(body.log, 6);
    if (!run) return INVALID;
    return {
      darts: run.darts,
      rounds: null,
      total_score: null,
      details: { level: "hard", log: body.log },
    };
  }

  if (drill === "treble_practice") {
    const hits = body.hits;
    if (
      !isInt(body.target) ||
      ![18, 19, 20].includes(body.target) ||
      !isIntArray(hits, 0, 3, 10, 10)
    ) {
      return INVALID;
    }
    return {
      darts: 30,
      rounds: 10,
      total_score: hits.reduce((a, b) => a + b, 0),
      details: { target: body.target, hits },
    };
  }

  if (drill === "bull_practice") {
    const { bullseyes, singles } = body;
    if (
      !isInt(bullseyes) ||
      !isInt(singles) ||
      bullseyes < 0 ||
      singles < 0 ||
      bullseyes + singles > 30
    ) {
      return INVALID;
    }
    return {
      darts: 30,
      rounds: null,
      total_score: bullseyes * 50 + singles * 25,
      details: { bullseyes, singles },
    };
  }

  if (drill === "big_doubles") {
    // 12 targets (D20 down to D10, then Bull): [code, darts used] each.
    // code 0 = not cleared (3 darts), 1 = cleared (finished within 3 darts).
    const visits = body.visits;
    if (!Array.isArray(visits) || visits.length !== 12) return INVALID;

    let darts = 0;
    let points = 0;
    for (let i = 0; i < 12; i++) {
      const v = visits[i];
      if (!isIntArray(v, 0, 3, 2, 2)) return INVALID;
      const [code, used] = v;
      if (code > 1 || used < 1) return INVALID;
      if (code === 0 && used !== 3) return INVALID;
      darts += used;
      if (code > 0) {
        const base = 4 - used;
        points += i === 11 ? base * 2 : base;
      }
    }

    return {
      darts,
      rounds: 12,
      total_score: points,
      details: { visits },
    };
  }

  if (drill === "checkout_41_50") {
    const visits = body.visits;
    const level = body.level ?? "easy";
    if (
      !isInt(body.target) ||
      !FINISH_DOUBLES.includes(body.target) ||
      (level !== "easy" && level !== "hard") ||
      !Array.isArray(visits)
    ) {
      return INVALID;
    }

    const count = finishNumbers(body.target).length;

    if (level === "hard") {
      // Move up only on a finish; a miss drops back a number. Must finish the top number.
      const run = hardFinishRun(visits, count);
      if (!run) return INVALID;
      return {
        darts: run.darts,
        rounds: visits.length,
        total_score: null,
        details: { target: body.target, level, visits },
      };
    }

    if (visits.length !== count) return INVALID;

    let darts = 0;
    let cleared = 0;
    for (const visit of visits) {
      const result = finishVisit(visit);
      if (!result) return INVALID;
      darts += (visit as number[]).length;
      if (result.cleared) cleared += 1;
    }

    return {
      darts,
      rounds: count,
      total_score: cleared,
      details: { target: body.target, level, visits },
    };
  }

  if (drill === "pick_a_number") {
    const marks = body.marks;
    if (
      !isInt(body.target) ||
      body.target < 1 ||
      body.target > 20 ||
      !isIntArray(marks, 0, 3, 30, 30)
    ) {
      return INVALID;
    }
    return {
      darts: 30,
      rounds: 10,
      total_score: marks.reduce((a, b) => a + b, 0),
      details: { target: body.target, marks },
    };
  }

  if (drill === "cricket_marks") {
    // 20, 19, 18, 17, 16, 15, Bull: 3 darts each. No treble bull.
    const marks = body.marks;
    if (!isIntArray(marks, 0, 3, 21, 21) || marks.slice(18).some((m) => m > 2)) {
      return INVALID;
    }
    return {
      darts: 21,
      rounds: 7,
      total_score: marks.reduce((a, b) => a + b, 0),
      details: { marks },
    };
  }

  if (drill === "pick_a_double") {
    const hits = body.hits;
    if (
      !isInt(body.target) ||
      !((body.target >= 1 && body.target <= 20) || body.target === 25) ||
      !isIntArray(hits, 0, 3, 10, 10)
    ) {
      return INVALID;
    }
    return {
      darts: 30,
      rounds: 10,
      total_score: hits.reduce((a, b) => a + b, 0),
      details: { target: body.target, hits },
    };
  }

  if (drill === "halve_it") {
    // 9 rounds of exactly 3 darts; the server recomputes the score.
    const visits = body.visits;
    if (
      !Array.isArray(visits) ||
      visits.length !== 9 ||
      !visits.every((v) => Array.isArray(v) && v.length === 3 && v.every(isDart))
    ) {
      return INVALID;
    }
    return {
      darts: 27,
      rounds: 9,
      total_score: halveScore(visits).score,
      details: { visits },
    };
  }

  if (drill === "hour_routine") {
    // Results of each part; the total is worked out here from the best of each.
    const d = body.details as Record<string, unknown> | undefined;
    if (!d || typeof d !== "object") return INVALID;
    const b1 = d.b1;
    const b2 = d.b2;
    const level = d.level ?? "hard";
    if (
      (level !== "easy" && level !== "hard") ||
      !isIntArray(d.s1, 0, 1000, 0, 200) ||
      !isIntArray(d.s2, 0, 1000, 0, 200) ||
      !isIntArray(d.s3, 0, 180, 0, 10) ||
      !isIntArray(d.g1, 0, 21, 0, 40) ||
      (d.s19 !== undefined && !isIntArray(d.s19, 0, 1000, 0, 200)) ||
      (d.g2 !== undefined && !isIntArray(d.g2, 0, 20, 0, 40)) ||
      !isIntArray(d.c, 0, 30, 0, 40) ||
      !Array.isArray(b1) ||
      b1.length > 40 ||
      !b1.every(
        (x) =>
          x &&
          typeof x === "object" &&
          isInt((x as { f?: unknown }).f) &&
          isInt((x as { b?: unknown }).b) &&
          (x as { f: number }).f >= 0 &&
          (x as { f: number }).f <= 15 &&
          (x as { b: number }).b >= 0 &&
          (x as { b: number }).b <= 15 &&
          (x as { f: number }).f <= (x as { b: number }).b,
      ) ||
      !isIntArray(b2, 0, 900, 3, 3) ||
      !isInt(d.darts) ||
      d.darts < 0 ||
      d.darts > 3000
    ) {
      return INVALID;
    }
    const details = {
      s1: d.s1,
      s19: d.s19 ?? [],
      s2: d.s2,
      s3: d.s3,
      g1: d.g1,
      // Only older app versions still send the removed 20 to 1 part.
      ...(d.g2 !== undefined ? { g2: d.g2 } : {}),
      c: d.c,
      b1,
      b2,
      darts: d.darts,
      level,
    } as unknown as RoutineDetails;
    return {
      darts: Math.max(1, details.darts),
      rounds: null,
      total_score: routineScore(details),
      details,
    };
  }

  if (drill === "x01") {
    // Every leg is replayed with the double-out and bust rules; the result is never trusted.
    const start = body.start;
    if (!isInt(start) || !X01_STARTS.includes(start)) return INVALID;
    const legs = Array.isArray(body.legs) ? body.legs : [body.darts];
    if (legs.length < 1 || legs.length > X01_MAX_ROUNDS) return INVALID;

    let total = 0;
    for (const leg of legs) {
      if (!Array.isArray(leg) || leg.length < 1 || leg.length > 300 || !leg.every(isDart)) {
        return INVALID;
      }
      const run = x01Run(start, leg as X01Dart[]);
      if (!run || !run.finished) return INVALID;
      total += run.used;
    }
    return {
      darts: total,
      rounds: legs.length,
      total_score: null,
      details: { start, rounds: legs.length, legs },
    };
  }

  if (drill === "doubles_21") {
    const hits = body.hits;
    if (!isIntArray(hits, 0, 1, 21, 21)) return INVALID;
    return {
      darts: 21,
      rounds: null,
      total_score: hits.reduce((a, b) => a + b, 0),
      details: { hits },
    };
  }

  if (drill === "round_the_board") {
    const log = body.log;
    const level = body.level;
    if (level !== "easy" && level !== "normal" && level !== "hard") return INVALID;
    const order = body.order ?? "down";
    if (order !== "down" && order !== "up" && order !== "clock") return INVALID;
    if (!isIntArray(log, 0, 1, 1, 400)) return INVALID;
    // Replayed here: the game must have ended, with no darts after the end.
    const run = roundBoardRun(log as number[], ROUND_BOARD_LIMITS[level]);
    if (run.extra || !run.finished) return INVALID;
    return {
      darts: (log as number[]).length,
      rounds: null,
      total_score: run.cleared,
      details: { level, order, log },
    };
  }

  if (drill === "bull_start") {
    const list = body.darts;
    if (!Array.isArray(list) || list.length < 1 || list.length > 300 || !list.every(isDart)) {
      return INVALID;
    }
    const darts = list as X01Dart[];

    const level = body.level;
    if (level !== "easy" && level !== "normal" && level !== "hard") return INVALID;
    const limit = BULL_LIMITS[level];
    const run = x01Run(BULL_START_SCORE, darts);
    // Played until you finish, or until the darts are used up.
    if (!run || (run.finished ? run.used > limit : run.used !== limit)) return INVALID;
    return {
      darts: run.used,
      rounds: null,
      total_score: run.finished ? 1 : 0,
      details: { level, darts },
    };
  }

  if (drill === "shanghai") {
    const visits = body.visits;
    if (
      !Array.isArray(visits) ||
      visits.length !== 20 ||
      !visits.every((v) => isIntArray(v, 0, 3, 3, 3))
    ) {
      return INVALID;
    }

    const typed = visits as number[][];
    const points = typed.reduce(
      (sum, visit, i) => sum + visit.reduce((a, b) => a + b, 0) * (i + 1),
      0,
    );

    return {
      darts: 60,
      rounds: 20,
      total_score: points,
      details: { visits: typed },
    };
  }

  return "Unknown drill.";
}

export async function GET() {
  try {
    const playerId = await getSessionPlayerId();
    if (!playerId) return fail("Please log in again.", 401);

    const { data, error } = await supabaseAdmin
      .from("practice_sessions")
      .select(
        "id, drill, session_date, darts, rounds, total_score, details, created_at",
      )
      .eq("player_id", playerId)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) return fail(error.message, 500);

    return NextResponse.json({ success: true, sessions: data || [] });
  } catch {
    return fail("Practice history could not be loaded.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const playerId = await getSessionPlayerId();
    if (!playerId) return fail("Please log in again.", 401);

    const body = (await request.json()) as Record<string, unknown>;
    const drill = String(body.drill);

    const row = buildRow(drill, body);
    if (typeof row === "string") return fail(row, 400);

    const { error } = await supabaseAdmin.from("practice_sessions").insert({
      player_id: playerId,
      session_date: vancouverDate(),
      drill,
      ...row,
    });

    if (error) return fail(error.message, 500);

    return NextResponse.json({ success: true, message: "Practice session saved." });
  } catch {
    return fail("The practice session could not be saved.", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const playerId = await getSessionPlayerId();
    if (!playerId) return fail("Please log in again.", 401);

    const body = await request.json();
    const id = Number(body.id);

    if (!Number.isInteger(id) || id <= 0) {
      return fail("Invalid practice session.", 400);
    }

    const { error } = await supabaseAdmin
      .from("practice_sessions")
      .delete()
      .eq("id", id)
      .eq("player_id", playerId);

    if (error) return fail(error.message, 500);

    return NextResponse.json({ success: true, message: "Practice session removed." });
  } catch {
    return fail("The practice session could not be removed.", 500);
  }
}
