import { start, act } from "../game.js";
import { allowsItem } from "../rules.js";
import { beginHistory, historyItems } from "../match-history.js";
import { opponents } from "../opponents.js";
import { decide, observe } from "./evaluate.js";
import { difficulties } from "./difficulty.js";
import { legacyBot } from "./legacy.js";

export const configurations = {
  classic: { max: 6 },
  quick: { max: 3, startItems: 1, refill: 1, roundSize: 4 },
  full: { max: 8, startItems: 4, refill: 4, roundSize: 8 },
  "no-items": { max: 6, startItems: 0, refill: 0 },
};

export function settingsFor(preset = "classic", overrides = {}) {
  if (!Object.hasOwn(configurations, preset)) throw new Error("Unknown preset");
  const options = {
    itemLimit: 3,
    firstTurn: "one",
    pulseDistribution: "balanced",
    ...configurations[preset],
    ...overrides,
  };
  const validators = {
    max: (value) => Number.isInteger(value) && value >= 1 && value <= 12,
    startItems: (value) => Number.isInteger(value) && value >= 0 && value <= 4,
    refill: (value) =>
      value === null || (Number.isInteger(value) && value >= 0 && value <= 4),
    roundSize: (value) =>
      value === null || (Number.isInteger(value) && value >= 2 && value <= 8),
    firstTurn: (value) => ["one", "two", "random"].includes(value),
    pulseDistribution: (value) => ["balanced", "variable"].includes(value),
    itemLimit: (value) => [1, 2, 3, "unlimited"].includes(value),
  };
  for (const [name, value] of Object.entries(options)) {
    if (!Object.hasOwn(validators, name) || !validators[name](value))
      throw new Error("Invalid match setting " + name);
  }
  return options;
}

export const variants = Object.keys(opponents).flatMap((opponent) =>
  Object.keys(difficulties).map((difficulty) => ({
    opponent,
    difficulty,
    engine: "2.0",
  })),
);
const sameRobot = (a, b) => a.opponent === b.opponent;
const legacy = (variant) => ({ ...variant, engine: "legacy" });
const unordered = (options) =>
  options.flatMap((a, index) => options.slice(index + 1).map((b) => [a, b]));

export function pairings(suite) {
  if (suite === "original")
    return unordered(variants)
      .filter(([a, b]) => sameRobot(a, b))
      .map((pair) => pair.map(legacy));
  if (suite === "baseline")
    return variants.map((variant) => [variant, legacy(variant)]);
  if (suite === "ladder")
    return unordered(variants).filter(([a, b]) => sameRobot(a, b));
  if (suite === "round-robin") return unordered(variants);
  throw new Error("Unknown tournament suite");
}

// Fixed sequence for offline experiments. No runtime RNG or browser storage is patched.
function rng(seed) {
  return (n) => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 2 ** 32) * n);
  };
}

const blankItems = () =>
  Object.fromEntries(historyItems.map((name) => [name, 0]));

export function simulateMatch(
  competitors,
  settings,
  seed,
  swapped = false,
  scenario,
  audit,
  rulesEngine = { start, act },
) {
  const seat = swapped ? [1, 0] : [0, 1];
  const random = rng(seed);
  const decisionRandom = [rng(seed ^ 0x237dc96b), rng(seed ^ 0x14a6c795)];
  const match = {
    ...settings,
    ...(scenario?.campaign ? { campaign: scenario.campaign } : {}),
    itemLimit:
      settings.itemLimit === "unlimited" ? Infinity : settings.itemLimit,
    players: [
      { id: "one", name: "A" },
      { id: "two", name: "B" },
    ],
  };
  rulesEngine.start(match, {
    random,
    recentOpenings: {},
    matchId: "0".repeat(32),
    initial: scenario?.initial,
  });
  if (scenario) {
    Object.assign(match, competitors[seat[1]]);
    beginHistory(match, 0);
  }
  const first = seat[Number(match.turn === "two")];
  audit?.start(match, seat);
  const items = [blankItems(), blankItems()];
  const times = [[], []];
  const invalid = [0, 0],
    rejectedProbes = [0, 0];
  let scored;
  const inspect = audit && ((scores) => {
    scored = scores;
  });
  let actions = 0,
    turns = 0;
  for (; match.phase === "play" && actions < 1000; actions++) {
    const index = Number(match.turn === "two");
    const variant = seat[index];
    const [actor, rival] = [match.players[index], match.players[1 - index]];
    const { difficulty, opponent, engine, choose = decide } = competitors[variant];
    Object.assign(match, { difficulty, opponent });
    const before = audit?.before(match, actor, rival);
    const began = performance.now();
    let action;
    if (engine === "legacy") {
      // The old policy probes candidates until one succeeds, then returns
      // immediately. Check eligibility against the same validator as act().
      const grid = {
        peek: actor.peek,
        hp: actor.hp,
        max: match.max,
        shield: actor.shield,
        total: match.pulses.length,
        rivalCount: rival.hand.length,
      };
      legacyBot(
        match,
        actor,
        decisionRandom[variant],
        (_match, _actor, name, id) => {
          if (
            name === "Route" ||
            (actor.hand.includes(name) && allowsItem(match, grid, name))
          ) {
            action = { name, target: id === actor.id ? "self" : "rival" };
            return true;
          }
          rejectedProbes[variant]++;
          return false;
        },
      );
    } else {
      const view = observe(match, actor);
      action =
        scenario?.select && index === 0
          ? scenario.select(view, decisionRandom[variant], match.history.events)
          : choose(view, decisionRandom[variant], inspect);
    }
    times[variant].push(performance.now() - began);
    if (scored) {
      audit.decision(scored);
      scored = null;
    }
    if (
      !action ||
      !rulesEngine.act(
        match,
        actor,
        action.name,
        action.target === "self" ? actor.id : rival.id,
        random,
      )
    ) {
      invalid[variant]++;
      break;
    }
    audit?.after(match, actor, rival, action, before);
    if (action.name === "Route") turns++;
    else items[variant][action.name]++;
  }
  const winner =
    match.phase === "end" ? seat[Number(match.turn === "two")] : null;
  return {
    winner,
    first,
    actions,
    turns,
    rounds: match.round,
    items,
    dealt: Object.fromEntries(historyItems.map((name) => [name, match.stats[name].dealt])),
    times,
    invalid,
    rejectedProbes,
    ...(scenario ? { history: match.history } : {}),
  };
}

// Treat the two legs as one clustered observation. Wilson limits (using
// the pair count) keep small samples and all-win or all-loss rows honest.
function interval(mean, pairSquares, pairs) {
  const z = 1.96,
    z2 = z * z;
  const denominator = 1 + z2 / pairs;
  const center = (mean + z2 / (2 * pairs)) / denominator;
  const half =
    (z * Math.sqrt((mean * (1 - mean) + z2 / (4 * pairs)) / pairs)) /
    denominator;
  const spread =
    pairs > 1
      ? z *
        Math.sqrt(Math.max(0, pairSquares / pairs - mean * mean) / (pairs - 1))
      : 0;
  return [
    Math.max(0, Math.min(center - half, mean - spread)),
    Math.min(1, Math.max(center + half, mean + spread)),
  ];
}

export function compare(left, right, { pairs, seed, settings }) {
  const wins = [0, 0],
    starts = [0, 0],
    invalid = [0, 0],
    rejectedProbes = [0, 0];
  const items = [blankItems(), blankItems()],
    times = [[], []];
  let draws = 0,
    firstWins = 0,
    turns = 0,
    rounds = 0,
    actions = 0,
    pairSquares = 0;
  let startWins = 0,
    followWins = 0;
  for (let index = 0; index < pairs; index++) {
    const pairSeed = (seed + Math.imul(index, 0x9e3779b1)) >>> 0;
    let pairWins = 0;
    for (const swapped of [false, true]) {
      const game = simulateMatch([left, right], settings, pairSeed, swapped);
      if (game.winner === null) draws++;
      else {
        wins[game.winner]++;
        firstWins += Number(game.first === game.winner);
        if (game.winner === 0) {
          pairWins++;
          if (game.first === 0) startWins++;
          else followWins++;
        }
      }
      starts[game.first]++;
      turns += game.turns;
      actions += game.actions;
      rounds += game.rounds;
      for (const side of [0, 1]) {
        invalid[side] += game.invalid[side];
        rejectedProbes[side] += game.rejectedProbes[side];
        for (const name of historyItems)
          items[side][name] += game.items[side][name];
        for (const time of game.times[side]) times[side].push(time);
      }
    }
    pairSquares += (pairWins / 2) ** 2;
  }
  const games = pairs * 2;
  const winRate = wins[0] / games;
  const decisionMs = times.map((values) => {
    values.sort((a, b) => a - b);
    return {
      mean: values.reduce((sum, n) => sum + n, 0) / values.length,
      p95: values[Math.ceil(values.length * 0.95) - 1],
      max: values.at(-1),
    };
  });
  return {
    left,
    right,
    games,
    wins: wins[0],
    losses: wins[1],
    draws,
    winRate,
    confidence95: interval(winRate, pairSquares, pairs),
    starts,
    startWins,
    followWins,
    firstWins,
    firstWinRate: games === draws ? null : firstWins / (games - draws),
    averageTurns: turns / games,
    averageActions: actions / games,
    averageRounds: rounds / games,
    items,
    invalid,
    rejectedProbes,
    decisionMs,
  };
}
