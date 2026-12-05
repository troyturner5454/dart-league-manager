export type DrillId =
  | "around_the_clock"
  | "around_the_world_doubles"
  | "scoring"
  | "doubles_ladder"
  | "big_doubles"
  | "pick_a_double"
  | "checkout_41_50"
  | "pick_a_number"
  | "cricket_marks"
  | "halve_it"
  | "checkout_practice"
  | "bobs_27"
  | "treble_practice"
  | "bull_practice"
  | "shanghai"
  | "hour_routine"
  | "x01"
  | "bull_start"
  | "round_the_board"
  | "doubles_21";

export type SavePayload =
  | {
      drill: "around_the_clock" | "doubles_ladder" | "around_the_world_doubles";
      details: number[];
    }
  | { drill: "scoring"; rounds?: number[]; visits?: [number, number][][] }
  | {
      drill: "checkout_practice";
      range: string;
      dartsPerFinish: number;
      attempts: { f: number; h: boolean; d?: [number, number][] }[];
    }
  | { drill: "big_doubles"; visits: [number, number][] }
  | { drill: "around_the_clock"; level: "easy" | "hard"; rules?: "v2"; log: number[] }
  | { drill: "pick_a_double"; target: number; hits: number[] }
  | { drill: "pick_a_number"; target: number; marks: number[] }
  | { drill: "checkout_41_50"; target: number; level?: "easy" | "hard"; visits: number[][] }
  | { drill: "cricket_marks"; marks: number[] }
  | { drill: "halve_it"; visits: [number, number][][] }
  | { drill: "bobs_27"; hits: number[]; level?: "easy" | "hard" }
  | { drill: "treble_practice"; target: number; hits: number[] }
  | { drill: "treble_practice"; level: "hard"; log: number[] }
  | { drill: "bull_practice"; bullseyes: number; singles: number }
  | { drill: "shanghai"; visits: number[][] }
  | { drill: "hour_routine"; details: RoutineDetails }
  | { drill: "x01"; start: number; legs: [number, number][][] }
  | { drill: "x01"; start: number; darts: [number, number][] }
  | { drill: "bull_start"; level: BullLevel; darts: [number, number][] }
  | { drill: "doubles_21"; hits: number[] }
  | { drill: "round_the_board"; level: BullLevel; order?: RoundOrder; log: number[] };

export type Session = {
  id: number;
  drill: DrillId;
  session_date: string;
  darts: number;
  rounds: number | null;
  total_score: number | null;
  details: unknown;
  created_at: string;
};

/**
 * Menu sections, each listed easiest first. Pick-a-Number, Bull Practice, Big Doubles,
 * Shanghai, Scoring and Pick-a-Double are hidden from the menu on purpose; their code and saved history stay.
 */
export const DRILL_SECTIONS: { title: string; note: string; drills: DrillId[] }[] = [
  {
    title: "1 Hour 10 min Routine",
    note: "A guided session with a timer for each drill",
    drills: ["hour_routine"],
  },
  {
    title: "Warm-ups",
    note: "Loosen up before you play",
    drills: ["around_the_clock"],
  },
  {
    title: "Doubles",
    note: "Doubles, easy to hard",
    drills: [
      "around_the_world_doubles",
      "doubles_ladder",
      "doubles_21",
      "round_the_board",
      "bobs_27",
    ],
  },
  {
    title: "Checkouts",
    note: "Finishing, easy to hard",
    drills: ["checkout_41_50", "checkout_practice"],
  },
  {
    title: "Scoring",
    note: "Trebles and big scores, easy to hard",
    drills: ["treble_practice", "cricket_marks", "halve_it"],
  },
  {
    title: "Practice Games",
    note: "Play it out and count your darts",
    drills: ["x01", "bull_start"],
  },
];

export const DRILL_ORDER: DrillId[] = DRILL_SECTIONS.flatMap((s) => s.drills);

export const DRILL_INFO: Record<DrillId, { title: string; blurb: string }> = {
  around_the_world_doubles: {
    title: "Around the Clock Doubles",
    blurb: "Count down D20 to D1, then Bull to finish.",
  },
  around_the_clock: {
    title: "Around the Clock Singles",
    blurb: "Hit 1 to 20, then Bull. Fewest darts wins.",
  },
  doubles_ladder: {
    title: "Doubles Ladder",
    blurb: "D20 down to D11 with the big-double transitions, Bull to finish.",
  },
  big_doubles: {
    title: "Big Doubles",
    blurb: "D20 down to D10, then Bull. 3 darts at each double, your own route if you miss. Quicker finishes score more (max 39).",
  },
  checkout_41_50: {
    title: "Single to Double",
    blurb: "Hit a single, then the double to finish. Climb from 41 on D16, D18 or D20. Easy: 3 darts each, then move on. Hard: a miss drops you back a number.",
  },
  pick_a_number: {
    title: "Pick-a-Number",
    blurb: "Choose a number and throw 30 darts at it. Single 1, double 2, treble 3. Max 90.",
  },
  cricket_marks: {
    title: "Cricket Marks",
    blurb: "20, 19, 18, 17, 16, 15 and Bull, 3 darts each.",
  },
  pick_a_double: {
    title: "Pick-a-Double",
    blurb: "Choose a double and throw 30 darts at it.",
  },
  halve_it: {
    title: "Halve-It",
    blurb: "9 rounds: 20 to 15, any double, any treble, Bull. Start on 40. No hit with your 3 darts and your score is halved.",
  },
  scoring: {
    title: "Scoring",
    blurb: "Throw rounds of 3 darts and log each round. Tracks your 3-dart average.",
  },
  checkout_practice: {
    title: "Checkout Practice",
    blurb: "10 random finishes, 3 darts each. Track your checkout success rate.",
  },
  bobs_27: {
    title: "Bob's 27",
    blurb: "Start on 27. Hit doubles D1 to D20 and Bull to build your score; miss and you lose points.",
  },
  treble_practice: {
    title: "Treble Practice",
    blurb: "10 visits at T20, T19 or T18. Count the trebles you hit out of 30 darts.",
  },
  bull_practice: {
    title: "Bull Practice",
    blurb: "30 darts at the bull. Count your Bull (50) and Bull (25).",
  },
  x01: {
    title: "X01",
    blurb: "Pick 101, 201 or 301 and play it out with a double out. Count the darts it takes to finish.",
  },
  doubles_21: {
    title: "21 Dart Doubles",
    blurb: "21 darts, one at each double from D20 down to D1, then the Bull. 1 point for every hit. Max 21.",
  },
  round_the_board: {
    title: "Round the Board",
    blurb: "Go D20 to D1, D1 to D20, or clockwise round the board (20, 1, 18...), then finish on the Bull. Hit the target within your darts and move on; miss them all and it is game over. Easy 9 darts, Normal 6, Hard 3.",
  },
  bull_start: {
    title: "Bull Start 101",
    blurb: "101 with your 1st dart at the Bull, then double out. Easy 9 darts, Normal 6, Hard 3.",
  },
  hour_routine: {
    title: "1 Hour 10 min Practice Routine",
    blurb: "Warm-up, around the clock, scoring, checkouts and bullseye, each with its own timer. 70 minutes.",
  },
  shanghai: {
    title: "Shanghai",
    blurb: "Work through 1 to 20. Each dart scores single, double or treble of that number.",
  },
};

export function bobsTargetValue(index: number) {
  return index < 20 ? 2 * (index + 1) : 50;
}

export function bobsTargetLabel(index: number) {
  return index < 20 ? `D${index + 1}` : "Bull";
}

/**
 * Bob's 27. Hard: start on 27 and a miss costs the full value of the double.
 * Easy: start on 50 and a miss costs half.
 */
export type BobsLevel = "easy" | "hard";

export function bobsStart(level: BobsLevel) {
  return level === "easy" ? 50 : 27;
}

export function bobsLoss(index: number, level: BobsLevel) {
  const value = bobsTargetValue(index);
  return level === "easy" ? value / 2 : value;
}

export function bobsScore(hits: number[], level: BobsLevel = "hard") {
  let score = bobsStart(level);
  for (let i = 0; i < hits.length; i++) {
    score =
      hits[i] > 0
        ? score + hits[i] * bobsTargetValue(i)
        : score - bobsLoss(i, level);
  }
  return score;
}

/** Bob's 27 sessions are Hard unless saved as Easy (the original rules are Hard). */
export function bobsLevel(session: Session): BobsLevel {
  return asObject(session.details).level === "easy" ? "easy" : "hard";
}

/** Treble Practice sessions are Easy unless saved as Hard (the treble ladder). */
export function trebleLevel(session: Session): "easy" | "hard" {
  return asObject(session.details).level === "hard" ? "hard" : "easy";
}

/**
 * X01 with a double out. Darts are [multiplier 0-3, number 0-20 or 25].
 * A bust (below 0, leaving 1, or 0 without a double) ends the visit and puts
 * the score back to where the visit started; the rest of that visit is lost
 * and counts as thrown. Returns null if darts follow the finish.
 */
export type X01Dart = [number, number];

export function x01Run(start: number, darts: X01Dart[]) {
  let remaining = start;
  let visitStart = start;
  let pos = 0; // darts thrown in the visit under way
  let used = 0; // darts counted so far (a bust visit counts as 3)
  let finished = false;
  let lastBust = false;

  for (const dart of darts) {
    if (finished) return null;
    const value = dart[0] === 0 ? 0 : dart[0] * dart[1];
    const after = remaining - value;
    lastBust = false;

    if (after === 0 && dart[0] === 2) {
      used += pos + 1;
      remaining = 0;
      pos = 0;
      finished = true;
      continue;
    }

    if (after <= 1) {
      used += 3;
      remaining = visitStart;
      pos = 0;
      lastBust = true;
      continue;
    }

    remaining = after;
    pos += 1;
    if (pos === 3) {
      used += 3;
      pos = 0;
      visitStart = remaining;
    }
  }

  return { remaining, finished, lastBust, pos, used: finished ? used : used + pos };
}

export const X01_STARTS = [101, 201, 301];

/** Rounds (legs) you can play in one X01 practice. */
export const X01_MAX_ROUNDS = 20;

/** Legs played in an X01 session; sessions saved before rounds existed were one leg. */
export function x01Rounds(session: Session) {
  return session.rounds && session.rounds > 1 ? session.rounds : 1;
}

/** Darts for one leg, or per leg when several were played. */
export function x01DartsText(value: number) {
  return Number.isInteger(value) ? `${value} darts` : `${value.toFixed(1)} darts per leg`;
}

/** Bull Start 101: the 1st dart is at the Bull; you have this many darts to double out. */
export type BullLevel = "easy" | "normal" | "hard";
export const BULL_LIMITS: Record<BullLevel, number> = { easy: 9, normal: 6, hard: 3 };
export const BULL_START_SCORE = 101;

/** Round the Board: D20 down to D1 then Bull, this many darts at each double (same as Bull Start). */
export const ROUND_BOARD_DOUBLES = 21; // D20 down to D1, then the Bull

export type RoundOrder = "down" | "up" | "clock";

/** Extra wording for the order; nothing for the standard 20 to 1. */
export function roundOrderText(order: RoundOrder) {
  return order === "clock" ? "clockwise" : order === "up" ? "1 to 20" : "";
}

/** The numbers in board order, clockwise from the top. */
export const ROUND_BOARD_CLOCK = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

/** Label of step i. down: D20 ... D1. up: D1 ... D20. clock: D20, D1, D18 ... D5. Then Bull. */
export function roundBoardLabel(i: number, order: RoundOrder = "down") {
  if (i >= 20) return "Bull";
  return `D${order === "clock" ? ROUND_BOARD_CLOCK[i] : order === "up" ? i + 1 : 20 - i}`;
}

export function roundBoardOrder(session: Session): RoundOrder {
  const order = asObject(session.details).order;
  return order === "clock" || order === "up" ? order : "down";
}

export function roundBoardName(session: Session) {
  const level = roundBoardLevel(session);
  const name = level === "easy" ? "Easy" : level === "normal" ? "Normal" : "Hard";
  const extra = roundOrderText(roundBoardOrder(session));
  return extra ? `${name}, ${extra}` : name;
}
export const ROUND_BOARD_LIMITS = BULL_LIMITS;

export function roundBoardLevel(session: Session): BullLevel {
  const level = asObject(session.details).level;
  return level === "easy" || level === "normal" ? level : "hard";
}

/**
 * Replay a Round the Board log (1 = hit the double, 0 = miss).
 * A hit moves you to the next double; missing every dart at a double ends the game.
 * extra is true if the log carries darts after the game was over.
 */
export function roundBoardRun(log: readonly (number | boolean)[], limit: number) {
  let cleared = 0;
  let thrown = 0;
  let over = false;
  let extra = false;
  for (const entry of log) {
    if (over || cleared >= ROUND_BOARD_DOUBLES) {
      extra = true;
      break;
    }
    thrown += 1;
    if (entry) {
      cleared += 1;
      thrown = 0;
    } else if (thrown >= limit) {
      over = true;
    }
  }
  const complete = cleared >= ROUND_BOARD_DOUBLES;
  return { cleared, thrown, over, complete, finished: over || complete, extra };
}

export function bullLevel(session: Session): BullLevel {
  const level = asObject(session.details).level;
  return level === "easy" || level === "normal" ? level : "hard";
}

export function x01Start(session: Session) {
  const start = Number(asObject(session.details).start);
  return X01_STARTS.includes(start) ? start : 0;
}

/** The 1 Hour 10 min Routine: results of each part, as saved. */
export type RoutineDetails = {
  s1: number[]; // Scoring 20s: points of each run
  s19?: number[]; // Scoring 19s: points of each run (not in older sessions)
  s2: number[]; // Switching 20, 19, 18: points of each run
  s3: number[]; // Scoring Part 3: total of each visit
  g1: number[]; // Around the Clock 1 to Bull: furthest step (1-21) of each attempt
  g2?: number[]; // Around the Clock 20 to Bull: furthest step (1-21) of each attempt (not in sessions saved while the part was removed)
  c: number[]; // Checkouts: finishes cleared in each run (of 30)
  b1: { f: number; b: number }[]; // Bullseye 66-80: finishes and bulls hit, per run
  b2: [number, number, number]; // Bullseye darts: Bull (50), Bull (25), miss
  b2v?: number; // 2 = Bull (50) scores 2 and Bull (25) scores 1; older sessions score 1 per Bull (50)
  darts: number;
  level?: "easy" | "hard"; // Saved sessions without a level are Hard (the original rules)
};

export type RoutineLevel = "easy" | "hard";

/** Scoring Part 3 counts a visit when it reaches this (Easy 55, Hard 65). */
export function routineTarget(level?: unknown) {
  return level === "easy" ? 55 : 65;
}

/** Routine sessions are Hard unless saved as Easy (the original rules are Hard). */
export function routineLevel(session: Session): RoutineLevel {
  return asObject(session.details).level === "easy" ? "easy" : "hard";
}

const best = (list: number[]) => (list.length > 0 ? Math.max(...list) : 0);

export function routineParts(d: RoutineDetails) {
  return {
    s1: best(d.s1),
    s19: best(d.s19 ?? []),
    s2: best(d.s2),
    s3: d.s3.filter((v) => v >= routineTarget(d.level)).length,
    g1: best(d.g1),
    g2: best(d.g2 ?? []),
    c: best(d.c),
    b1: best(d.b1.map((r) => r.f)),
    b2: d.b2v === 2 ? d.b2[0] * 2 + d.b2[1] : d.b2[0],
  };
}

/** Routine points: the best of each part added together. */
export function routineScore(d: RoutineDetails) {
  return Object.values(routineParts(d)).reduce((a, b) => a + b, 0);
}

function asRoutine(value: unknown): RoutineDetails | null {
  const o = asObject(value);
  const lists = ["s1", "s2", "s3", "g1", "c", "b1"] as const;
  if (!lists.every((k) => Array.isArray(o[k])) || !Array.isArray(o.b2)) return null;
  return o as unknown as RoutineDetails;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function shanghaiCount(visits: unknown) {
  if (!Array.isArray(visits)) return 0;
  return visits.filter(
    (v) =>
      Array.isArray(v) &&
      [...(v as number[])].sort().join(",") === "1,2,3",
  ).length;
}

/** Big Doubles: 3 / 2 / 1 points for clearing on dart 1 / 2 / 3, Bull counts double. Max 39. */
export const BIG_DOUBLES_MAX = 39;

export function bigDoublesPoints(visits: unknown) {
  if (!Array.isArray(visits)) return 0;
  let points = 0;
  visits.forEach((v, i) => {
    if (!Array.isArray(v) || !(v[0] > 0)) return;
    const base = Math.max(0, 4 - (Number(v[1]) || 3));
    points += i === 11 ? base * 2 : base;
  });
  return points;
}

/**
 * Single to Double: from 41 up to the highest number whose setup
 * single is still S20 (D16 to 52, D18 to 56, D20 to 60).
 */
export const FINISH_DOUBLES = [16, 18, 20];

export function finishNumbers(double: number) {
  const max = 40 + double;
  return Array.from({ length: max - 40 }, (_, i) => 41 + i).filter(
    (n) => n <= 2 * double + 20,
  );
}

/** The single to hit so the double is left: 41 with D16 leaves 32 after S9. */
export function finishSetup(number: number, double: number) {
  return number - 2 * double;
}

/**
 * One number's darts (1 = hit, 0 = miss): first the setup single, then the
 * double. Returns whether it was cleared, or null if the darts are not valid
 * (it ends on the finishing hit, or after 3 darts).
 */
export function finishVisit(visit: unknown): { cleared: boolean } | null {
  if (!Array.isArray(visit) || visit.length < 2 || visit.length > 3) return null;
  let stage = 0;
  for (let i = 0; i < visit.length; i++) {
    const dart = visit[i];
    if (dart !== 0 && dart !== 1) return null;
    if (stage === 0) {
      if (dart === 1) stage = 1;
    } else if (dart === 1) {
      return i === visit.length - 1 ? { cleared: true } : null;
    }
  }
  return visit.length === 3 ? { cleared: false } : null;
}

/**
 * Single to Double, Hard: you only move up a number when you finish it; a miss
 * sends you back one number (but never below 41). Valid only if the run ends
 * with the finish of 50. Returns the darts thrown, or null.
 */
export function hardFinishRun(
  visits: unknown,
  count: number,
): { darts: number } | null {
  if (!Array.isArray(visits) || visits.length < count || visits.length > 400) return null;
  let index = 0;
  let darts = 0;
  for (const visit of visits) {
    if (index >= count) return null;
    const result = finishVisit(visit);
    if (!result) return null;
    darts += (visit as number[]).length;
    index = result.cleared ? index + 1 : Math.max(0, index - 1);
  }
  return index === count ? { darts } : null;
}

export function finishLevel(session: Session): "easy" | "hard" {
  return asObject(session.details).level === "hard" ? "hard" : "easy";
}

/**
 * Around the Clock, Hard: every dart is 1 (hit) or 0 (miss). Hitting moves you
 * to the next number; 3 misses in a row drop you back one number (never below
 * the first). Valid only if the last dart hits the final target. Returns the
 * darts thrown, or null.
 */
export function hardClockRun(log: unknown, count: number): { darts: number } | null {
  if (!Array.isArray(log) || log.length < count || log.length > 600) return null;
  let pos = 0;
  let streak = 0;
  for (const dart of log) {
    if (pos >= count) return null;
    if (dart === 1) {
      pos += 1;
      streak = 0;
    } else if (dart === 0) {
      streak += 1;
      if (streak === 3) {
        pos = Math.max(0, pos - 1);
        streak = 0;
      }
    } else {
      return null;
    }
  }
  return pos === count ? { darts: log.length } : null;
}

/**
 * Around the Clock Hard (same rule as the 1 Hour Routine): 3 darts at each
 * target and you need 2 hits to move on. Fewer than 2 hits from the 3 darts and
 * you drop back one. Valid only if the last dart finishes the final target.
 */
export function twoHitClockRun(log: unknown, count: number): { darts: number } | null {
  if (!Array.isArray(log) || log.length < count * 2 || log.length > 900) return null;
  let pos = 0;
  let thrown = 0;
  let hits = 0;
  for (const dart of log) {
    if (pos >= count) return null;
    if (dart !== 0 && dart !== 1) return null;
    thrown += 1;
    if (dart === 1) hits += 1;
    if (hits === 2) {
      pos += 1;
      thrown = 0;
      hits = 0;
    } else if (thrown === 3) {
      pos = Math.max(0, pos - 1);
      thrown = 0;
      hits = 0;
    }
  }
  return pos === count ? { darts: log.length } : null;
}

/** Around the Clock sessions are Easy unless saved as Hard. */
export function clockLevel(session: Session): "easy" | "hard" {
  const details = session.details;
  return details &&
    typeof details === "object" &&
    !Array.isArray(details) &&
    (details as Record<string, unknown>).level === "hard"
    ? "hard"
    : "easy";
}

/** Halve-It: the 9 rounds, in order. */
export const HALVE_ROUNDS = [
  "20", "19", "18", "17", "16", "15", "Any double", "Any treble", "Bull",
];
export const HALVE_START = 40;

/** Points one round's darts score. A dart is [multiplier 0-3, number 0-20 or 25]. */
export function halveRoundPoints(round: number, darts: unknown[]) {
  let sum = 0;
  for (const d of darts) {
    if (!Array.isArray(d)) continue;
    const m = Number(d[0]);
    const n = Number(d[1]);
    if (round <= 5) {
      if (n === 20 - round && m >= 1 && m <= 3) sum += m * n;
    } else if (round === 6) {
      if (m === 2 && ((n >= 1 && n <= 20) || n === 25)) sum += 2 * n;
    } else if (round === 7) {
      if (m === 3 && n >= 1 && n <= 20) sum += 3 * n;
    } else if (round === 8) {
      if (n === 25 && (m === 1 || m === 2)) sum += m * 25;
    }
  }
  return sum;
}

export function halveScore(visits: unknown) {
  let score = HALVE_START;
  let halved = 0;
  if (!Array.isArray(visits)) return { score, halved };
  visits.forEach((v, round) => {
    const points = halveRoundPoints(round, Array.isArray(v) ? v : []);
    if (points === 0) {
      score = Math.floor(score / 2);
      halved += 1;
    } else {
      score += points;
    }
  });
  return { score, halved };
}

export function doubleLabel(target: number) {
  return target === 25 ? "Bull" : `D${target}`;
}

/** Which double a Pick-a-Double session used (0 if unknown). */
export function pickedDouble(session: Session) {
  const target = Number(asObject(session.details).target);
  return Number.isInteger(target) ? target : 0;
}

/** Hit % = hits out of darts thrown, as a whole number. */
export function hitPercent(hits: number, darts: number) {
  return darts > 0 ? Math.round((hits / darts) * 100) : 0;
}

/** The single number used for charts and personal bests. */
export function metric(session: Session): number {
  switch (session.drill) {
    case "scoring":
      return session.rounds ? (session.total_score ?? 0) / session.rounds : 0;
    case "checkout_practice":
      return session.rounds
        ? ((session.total_score ?? 0) / session.rounds) * 100
        : 0;
    case "big_doubles": {
      const visits = asObject(session.details).visits;
      return Array.isArray(visits)
        ? bigDoublesPoints(visits)
        : (session.total_score ?? 0);
    }
    case "halve_it": {
      const visits = asObject(session.details).visits;
      return Array.isArray(visits)
        ? halveScore(visits).score
        : (session.total_score ?? 0);
    }
    case "checkout_41_50":
      // Easy: numbers finished (higher is better). Hard: darts to finish 50 (lower is better).
      return finishLevel(session) === "hard"
        ? session.darts
        : (session.total_score ?? 0);
    case "treble_practice":
      // Easy: trebles hit (higher is better). Hard: darts to finish the ladder (lower is better).
      return trebleLevel(session) === "hard"
        ? session.darts
        : (session.total_score ?? 0);
    case "x01":
      // Darts per leg (lower is better), so 5 legs and 10 legs can be compared.
      return session.darts / x01Rounds(session);
    case "bull_start":
      // Darts to double out; no finish ranks behind any finish (lower is better).
      return session.total_score === 1
        ? session.darts
        : BULL_LIMITS[bullLevel(session)] + 3;
    case "hour_routine":
    case "pick_a_double":
    case "pick_a_number":
    case "cricket_marks":
    case "bobs_27":
    case "bull_practice":
    case "shanghai":
    case "round_the_board":
    case "doubles_21":
      return session.total_score ?? 0;
    default:
      return session.darts;
  }
}

export function higherIsBetter(drill: DrillId) {
  return (
    drill !== "around_the_clock" &&
    drill !== "doubles_ladder" &&
    drill !== "around_the_world_doubles" &&
    drill !== "x01" &&
    drill !== "bull_start"
  );
}

export function formatMetric(drill: DrillId, value: number) {
  switch (drill) {
    case "scoring":
      return `${value.toFixed(1)} avg`;
    case "checkout_practice":
      return `${Math.round(value)}%`;
    case "treble_practice":
      return `${value} / 30`;
    case "big_doubles":
      return `${value} / ${BIG_DOUBLES_MAX} pts`;
    case "pick_a_double":
      return `${value} / 30`;
    case "checkout_41_50":
      return `${value} finished`;
    case "pick_a_number":
      return `${value} / 90`;
    case "cricket_marks":
      return `${value} / 60 marks`;
    case "halve_it":
      return `${value} pts`;
    case "hour_routine":
      return `${value} routine pts`;
    case "bobs_27":
    case "bull_practice":
    case "shanghai":
      return `${value} pts`;
    case "round_the_board":
      return `${value} / ${ROUND_BOARD_DOUBLES}`;
    case "doubles_21":
      return `${value} / 21`;
    case "x01":
      return x01DartsText(value);
    case "around_the_clock":
    case "around_the_world_doubles":
      // 21 targets, so hit % = 21 / darts.
      return `${value} darts · ${hitPercent(21, value)}% hit`;
    default:
      return `${value} darts`;
  }
}

function baseResultText(session: Session) {
  const details = asObject(session.details);

  switch (session.drill) {
    case "scoring":
      return `${metric(session).toFixed(1)} avg · ${session.rounds ?? 0} rounds`;
    case "checkout_practice":
      return `${session.total_score ?? 0} of ${session.rounds ?? 0} · ${Math.round(metric(session))}% · ${details.dartsPerFinish ?? 3} darts each`;
    case "bobs_27": {
      const level = bobsLevel(session) === "easy" ? "Easy: " : "Hard: ";
      return (session.total_score ?? 0) <= 0
        ? `${level}bust on ${bobsTargetLabel(Math.max(0, (session.rounds ?? 1) - 1))}`
        : `${level}${session.total_score} pts`;
    }
    case "big_doubles": {
      {
        const visits = Array.isArray(details.visits) ? (details.visits as number[][]) : [];
        const cleared = visits.filter((v) => v[0] > 0).length;
        return `${metric(session)} / ${BIG_DOUBLES_MAX} pts · ${cleared} of 12 cleared`;
      }
    }
    case "pick_a_double":
      return `${session.total_score ?? 0} of 30 on ${doubleLabel(pickedDouble(session) || 20)}`;
    case "checkout_41_50": {
      const double = doubleLabel(pickedDouble(session) || 16);
      if (finishLevel(session) === "hard") {
        const visits = Array.isArray(details.visits) ? details.visits.length : 0;
        return `Hard: reached the top in ${session.darts} darts on ${double} · ${visits} visits`;
      }
      const numbers = Array.isArray(details.visits) ? details.visits.length : 10;
      return `Easy: ${session.total_score ?? 0} / ${numbers} finished on ${double}`;
    }
    case "pick_a_number":
      return `${session.total_score ?? 0} / 90 pts on ${pickedDouble(session) || 20}`;
    case "cricket_marks":
      return `${session.total_score ?? 0} / 60 marks`;
    case "halve_it": {
      const { score, halved } = halveScore(details.visits);
      return `${score} pts · halved ${halved} time${halved === 1 ? "" : "s"}`;
    }
    case "treble_practice":
      return trebleLevel(session) === "hard"
        ? `Hard: ${session.darts} darts · ${hitPercent(6, session.darts)}% hit`
        : `${session.total_score ?? 0} of 30 on T${details.target ?? 20}`;
    case "bull_practice":
      return `${details.bullseyes ?? 0} × Bull (50), ${details.singles ?? 0} × Bull (25)`;
    case "x01":
      return x01Rounds(session) > 1
        ? `${x01Start(session) || ""} × ${x01Rounds(session)} legs · ${x01DartsText(metric(session))} (${session.darts} total)`.trim()
        : `${x01Start(session) || ""} finished in ${session.darts} darts`.trim();
    case "doubles_21":
      return `${session.total_score ?? 0} / 21 pts`;
    case "round_the_board": {
      const name = roundBoardName(session);
      const order = roundBoardOrder(session);
      const cleared = session.total_score ?? 0;
      return cleared >= ROUND_BOARD_DOUBLES
        ? `${name}: all ${ROUND_BOARD_DOUBLES} in ${session.darts} darts`
        : `${name}: ${cleared} of ${ROUND_BOARD_DOUBLES} · out on ${roundBoardLabel(cleared, order)}`;
    }
    case "bull_start": {
      const level = bullLevel(session);
      const name = level === "easy" ? "Easy" : level === "normal" ? "Normal" : "Hard";
      return session.total_score === 1
        ? `${name}: finished in ${session.darts} of ${BULL_LIMITS[level]} darts`
        : `${name}: no finish in ${BULL_LIMITS[level]} darts`;
    }
    case "hour_routine": {
      const r = asRoutine(session.details);
      if (!r) return `${session.total_score ?? 0} routine pts`;
      const p = routineParts(r);
      const level = routineLevel(session) === "easy" ? "Easy" : "Hard";
      const scoring = [p.s1, ...(r.s19 ? [p.s19] : []), p.s2, p.s3].join("/");
      const clock = r.g2 ? `${p.g1}/${p.g2}` : `${p.g1}`;
      return `${level}: ${session.total_score ?? 0} pts · Scoring ${scoring} · Clock ${clock} · Checkouts ${p.c}/30 · Bull finishes ${p.b1}, Bull darts ${p.b2} ${r.b2v === 2 ? "pts" : "hit"}`;
    }
    case "shanghai": {
      const count = shanghaiCount(details.visits);
      return `${session.total_score ?? 0} pts${count > 0 ? ` · ${count} Shanghai` : ""}`;
    }
    case "around_the_clock":
    case "around_the_world_doubles":
    case "doubles_ladder": {
      // Every target is hit once, so hits = number of targets in the session.
      const targets = Array.isArray(session.details)
        ? session.details.length
        : Array.isArray(asObject(session.details).log)
          ? 21
          : 0;
      return targets > 0
        ? `${session.darts} darts · ${hitPercent(targets, session.darts)}% hit`
        : `${session.darts} darts`;
    }
    default:
      return `${session.darts} darts`;
  }
}

/** Easy Doubles Ladder sessions have 20 targets; Hard has 34. */
export function isEasyLadder(session: Session) {
  return (
    session.drill === "doubles_ladder" &&
    Array.isArray(session.details) &&
    session.details.length === 20
  );
}

export function sessionTitle(session: Session) {
  const base = DRILL_INFO[session.drill]?.title ?? session.drill;
  if (session.drill === "around_the_clock") {
    return `${base} (${clockLevel(session) === "hard" ? "Hard" : "Easy"})`;
  }
  if (session.drill === "pick_a_double") {
    const target = pickedDouble(session);
    return target ? `${base} (${doubleLabel(target)})` : base;
  }
  if (session.drill === "checkout_41_50") {
    const target = pickedDouble(session);
    const level = finishLevel(session) === "hard" ? "Hard" : "Easy";
    return target ? `${base} (${doubleLabel(target)} ${level})` : base;
  }
  if (session.drill === "pick_a_number") {
    const target = pickedDouble(session);
    return target ? `${base} (${target})` : base;
  }
  if (session.drill === "x01") {
    const start = x01Start(session);
    const legs = x01Rounds(session);
    return start ? `${base} (${start}${legs > 1 ? ` × ${legs}` : ""})` : base;
  }
  if (session.drill === "round_the_board") {
    return `${base} (${roundBoardName(session)})`;
  }
  if (session.drill === "bull_start") {
    const level = bullLevel(session);
    return `${base} (${level === "easy" ? "Easy" : level === "normal" ? "Normal" : "Hard"})`;
  }
  if (session.drill === "hour_routine") {
    return `${base} (${routineLevel(session) === "easy" ? "Easy" : "Hard"})`;
  }
  if (session.drill === "bobs_27") {
    return `${base} (${bobsLevel(session) === "easy" ? "Easy" : "Hard"})`;
  }
  if (session.drill === "treble_practice" && trebleLevel(session) === "hard") {
    return `${base} (Hard)`;
  }
  if (session.drill !== "doubles_ladder") return base;
  return `${base} (${isEasyLadder(session) ? "Easy" : "Hard"})`;
}

/** Darts that hit and darts thrown, for drills that have a Hit %. */
export function hitRate(session: Session): { hits: number; darts: number } | null {
  const details = asObject(session.details);

  switch (session.drill) {
    case "checkout_41_50": {
      const visits = Array.isArray(details.visits) ? (details.visits as number[][]) : [];
      const darts = visits.flat();
      return { hits: darts.filter((d) => d === 1).length, darts: darts.length };
    }
    case "pick_a_number":
    case "cricket_marks": {
      const marks = Array.isArray(details.marks) ? (details.marks as number[]) : [];
      return { hits: marks.filter((m) => m > 0).length, darts: marks.length };
    }
    case "treble_practice":
      return trebleLevel(session) === "hard"
        ? { hits: 6, darts: session.darts }
        : { hits: session.total_score ?? 0, darts: 30 };
    case "pick_a_double":
      return { hits: session.total_score ?? 0, darts: 30 };
    case "round_the_board":
      return { hits: session.total_score ?? 0, darts: session.darts };
    case "doubles_21":
      return { hits: session.total_score ?? 0, darts: 21 };
    case "bull_practice":
      return {
        hits: Number(details.bullseyes ?? 0) + Number(details.singles ?? 0),
        darts: 30,
      };
    case "big_doubles": {
      const visits = Array.isArray(details.visits) ? (details.visits as number[][]) : [];
      return { hits: visits.filter((v) => v[0] > 0).length, darts: session.darts };
    }
    case "halve_it": {
      const visits = Array.isArray(details.visits) ? (details.visits as number[][][]) : [];
      let hits = 0;
      visits.forEach((visit, round) => {
        for (const dart of visit) if (halveRoundPoints(round, [dart]) > 0) hits += 1;
      });
      return { hits, darts: 27 };
    }
    case "bobs_27": {
      const hits = Array.isArray(details.hits) ? (details.hits as number[]) : [];
      return { hits: hits.reduce((a, b) => a + b, 0), darts: hits.length * 3 };
    }
    case "shanghai": {
      const visits = Array.isArray(details.visits) ? (details.visits as number[][]) : [];
      const codes = visits.flat();
      return { hits: codes.filter((code) => code > 0).length, darts: codes.length };
    }
    default:
      return null;
  }
}

export function resultText(session: Session) {
  const text = baseResultText(session);
  const rate = hitRate(session);
  if (!rate || rate.darts <= 0) return text;
  return `${text} · ${hitPercent(rate.hits, rate.darts)}% hit`;
}
