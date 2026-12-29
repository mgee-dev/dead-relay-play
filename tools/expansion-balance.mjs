import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { simulateMatch } from "../ai/simulation.mjs";
import {
  activeItems,
  defaultTickets,
  ordinaryRules,
} from "../expansion-rules.js";
import {
  createDraft,
  draftAvailability,
  draftHands,
  draftTurn,
  pickDraft,
} from "../expansion-variants.js";
import {
  actScenario,
  exampleScenario,
  seededRandom,
  startScenario,
} from "../workshop.js";

const config = (variant, capacity, weights, rules) => ({
  ...ordinaryRules,
  firstTurn: "one",
  ...rules,
  expansion: { v: 1, variant, capacity, weights },
});
const restricted = Object.fromEntries(
  activeItems.map((item) => [
    item,
    [
      "Amplifier",
      "Shield",
      "Inverter",
      "Spyglass",
      "Repair Pack",
      "Spectrum",
    ].includes(item)
      ? defaultTickets[item]
      : 0,
  ]),
);
const profiles = [
  ["Stock", config("stock", 4, null, {})],
  ["Adaptive", config("adaptive", 4, null, { pulseDistribution: "variable" })],
  ["Mirror", config("mirror", 4, null, { pulseDistribution: "variable" })],
  ["Draft", config("draft", 4, null, { max: 5 })],
  [
    "Custom",
    config("classic", 6, restricted, {
      max: 7,
      refill: 3,
      roundSize: 6,
      itemLimit: "unlimited",
    }),
  ],
  ["Puzzle", null],
];
const robots = ["echo", "bastion", "cipher", "flux", "apex"];
const tiers = [
  ["Easy", "Easy"],
  ["Medium", "Medium"],
  ["Hard", "Hard"],
  ["Expert", "Expert"],
  ["Expert", "Hard"],
  ["Expert", "Medium"],
  ["Hard", "Medium"],
  ["Medium", "Easy"],
];
const add = (table, name, fields) => {
  const row = (table[name] ??= {});
  for (const [key, value] of Object.entries(fields))
    row[key] = (row[key] ?? 0) + value;
};

function draft(settings, seed) {
  const random = seededRandom(seed ^ 0xd339b577);
  const state = createDraft(settings, random(2));
  while (draftTurn(state) !== null) {
    const seat = draftTurn(state);
    const choices = state.market.filter(
      (item) =>
        draftAvailability(state, item) > 0 &&
        !state.picks.some((pick) => pick.seat === seat && pick.item === item),
    );
    pickDraft(state, seat, choices[random(choices.length)], state.picks.length);
  }
  return {
    initial: { power: [settings.max, settings.max], hands: draftHands(state) },
  };
}

function puzzle(seed, row) {
  const scenario = {
    ...exampleScenario,
    seed,
    queueMode: "seeded",
    queue: "SCSC",
    power: [4, 2],
    goal: { kind: "target", actions: 4, keep: 2, target: 1 },
  };
  const scores = [];
  for (let seat = 0; seat < 2; seat++) {
    const attempt = startScenario(scenario, () => 0);
    // Both seats use the same fixed policy on the exact same scenario.
    if (!attempt.result) actScenario(attempt, "Spyglass");
    if (!attempt.result) actScenario(attempt, "Route", "two");
    while (!attempt.result) {
      if (!actScenario(attempt, "Route", "two")) break;
    }
    row.games++;
    scores.push(attempt.result?.score);
    if (attempt.result?.success) row.solved++;
    if (!attempt.result) row.unfinished++;
    else row.completed++;
  }
  if (scores[0] !== scores[1]) row.invalid++;
}

function run({ start, count, seed }) {
  const result = {};
  for (let i = start; i < start + count; i++) {
    const [key, settings] = profiles[i % profiles.length];
    const slice = Math.floor(i / profiles.length);
    const [left, right] =
      tiers[Math.floor(slice / robots.length) % tiers.length];
    const opponent = robots[slice % robots.length];
    const gameSeed = (seed + Math.imul(i, 0x9e3779b1)) >>> 0;
    const row = (result[key] ??= {
      games: 0,
      completed: 0,
      invalid: 0,
      unfinished: 0,
      first: 0,
      equal: 0,
      equalFirst: 0,
      duration: {},
      dealt: {},
      used: {},
      matches: {},
      milliseconds: {},
      optionTurns: 0,
      possible: 0,
      solved: 0,
      max: 0,
      byRobot: {},
      exhausted: 0,
      reserve: 0,
    });
    if (!settings) {
      puzzle(gameSeed, row);
      continue;
    }
    const scenario = key === "Draft" ? draft(settings, gameSeed) : undefined;
    const variants = [left, right].map((difficulty) => ({
      difficulty,
      opponent,
      engine: "2.0",
    }));
    for (const swap of [false, true]) {
      let options = 0,
        decisions = 0,
        reserve;
      const game = simulateMatch(variants, settings, gameSeed, swap, scenario, {
        start(match) {
          reserve = match.reserve;
        },
        before() {},
        after(match) {
          reserve = match.reserve;
        },
        decision(scores) {
          decisions++;
          if (scores.length >= 3) options++;
        },
      });
      row.games++;
      row.completed += Number(game.winner !== null);
      row.unfinished += Number(game.winner === null);
      row.invalid += game.invalid[0] + game.invalid[1];
      row.first += Number(game.winner === game.first);
      row.equal += Number(left === right);
      row.equalFirst += Number(left === right && game.winner === game.first);
      if (reserve !== undefined) {
        row.exhausted += Number(reserve === 0);
        row.reserve += reserve;
      }
      row.optionTurns += options;
      row.possible += decisions;
      row.max = Math.max(row.max, game.turns);
      add(row.matches, left + "/" + right, {
        games: 1,
        wins: Number(game.winner === 0),
      });
      add(row.byRobot, opponent + " " + left + "/" + right, {
        games: 1,
        wins: Number(game.winner === 0),
      });
      row.duration[game.turns] = (row.duration[game.turns] ?? 0) + 1;
      for (const item of activeItems) {
        row.dealt[item] = (row.dealt[item] ?? 0) + game.dealt[item];
        row.used[item] =
          (row.used[item] ?? 0) + game.items[0][item] + game.items[1][item];
      }
      for (const [seat, values] of game.times.entries()) {
        const difficulty = variants[seat].difficulty;
        add(row.milliseconds, difficulty, {
          ms: values.reduce((sum, v) => sum + v, 0),
          decisions: values.length,
        });
        for (const value of values) {
          const bin = Math.min(200, Math.floor(value * 10));
          add(row.milliseconds, difficulty, { ["bin" + bin]: 1 });
        }
      }
    }
  }
  return result;
}

function merge(dest, source) {
  for (const [key, value] of Object.entries(source))
    if (key === "max") dest[key] = Math.max(dest[key] ?? 0, value);
    else if (typeof value === "number") dest[key] = (dest[key] ?? 0) + value;
    else merge((dest[key] ??= {}), value);
  return dest;
}

if (!isMainThread) parentPort.postMessage(run(workerData));
else {
  const [pairs = 25000, seed = 3171732571, workers = 6] = process.argv
    .slice(2)
    .map(Number);
  if (
    !Number.isSafeInteger(pairs) ||
    pairs < 1 ||
    pairs > 1000000 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isInteger(workers) ||
    workers < 1 ||
    workers > 16
  )
    throw Error("Invalid simulation arguments");
  const results = await Promise.all(
    Array.from({ length: workers }, (_, index) => {
      const start = Math.floor((pairs * index) / workers);
      const count = Math.floor((pairs * (index + 1)) / workers) - start;
      return new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { start, count, seed },
        });
        worker.once("message", resolve);
        worker.once("error", reject);
        worker.once("exit", (code) => {
          if (code) reject(Error("Worker exited " + code));
        });
      });
    }),
  );
  console.log(
    JSON.stringify({
      pairs,
      seed,
      profiles: Object.fromEntries(profiles),
      results: results.reduce(merge, {}),
    }),
  );
}
