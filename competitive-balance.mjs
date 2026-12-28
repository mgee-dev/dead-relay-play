import { availableParallelism } from "node:os";
import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { settingsFor, simulateMatch, variants } from "./ai/simulation.mjs";
import { historyItems } from "./match-history.js";

const profiles = {
  "Classic Balanced": settingsFor("classic"),
  "Classic Variable": settingsFor("classic", { pulseDistribution: "variable" }),
  "Full Balanced": settingsFor("full", { itemLimit: "unlimited" }),
  "Full Variable": settingsFor("full", {
    pulseDistribution: "variable",
    itemLimit: "unlimited",
  }),
  "Quick Variable": settingsFor("quick", {
    pulseDistribution: "variable",
    itemLimit: 1,
  }),
  "Lean Balanced": settingsFor("classic", {
    max: 10,
    startItems: 3,
    refill: 1,
    roundSize: 5,
    itemLimit: 2,
  }),
  "Low power Variable": settingsFor("classic", {
    max: 1,
    startItems: 0,
    refill: 3,
    roundSize: 3,
  }),
  "Stock only Balanced": settingsFor("classic", {
    max: 4,
    startItems: 2,
    refill: 0,
    roundSize: 6,
  }),
};

const robots = [...new Set(variants.map(({ opponent }) => opponent))];
const tiers = [
  ["Easy", "Easy"],
  ["Medium", "Medium"],
  ["Hard", "Hard"],
  ["Medium", "Easy"],
  ["Hard", "Medium"],
  ["Hard", "Easy"],
];
const active = historyItems.filter((item) => item !== "Delay");
const blank = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
function tally(table, key, counters) {
  const row = (table[key] ??= {});
  for (const [name, value] of Object.entries(counters))
    row[name] = (row[name] ?? 0) + value;
}

function auditFor(row, equal) {
  let opening, trailed, pending, priorRefill, sawOptions, roundReached;
  return {
    start(match) {
      opening = match.players.map(
        (player) => [...player.hand].sort().join(" + ") || "Empty",
      );
      trailed = [false, false];
      pending = [];
      priorRefill = match.players.map((player) => [...player.hand]);
      sawOptions = false;
      roundReached = match.round;
    },
    decision(scores) {
      if (scores.length < 2) return;
      let best = -Infinity;
      let next = -Infinity;
      for (const { score } of scores) {
        if (score >= best) [best, next] = [score, best];
        else if (score > next) next = score;
      }
      sawOptions ||= best - next <= 0.15;
      for (const { action, score } of scores) {
        if (action.name === "Route") continue;
        tally(row.itemOptions, action.name, {
          scored: 1,
          nearBest: Number(best - score <= 0.15),
          clearBest: Number(score === best && best - next > 0.15),
        });
      }
    },
    before(match, actor, rival) {
      return [
        actor.hp,
        rival.hp,
        match.round,
        actor.hand.length,
        rival.hand.length,
      ];
    },
    after(
      match,
      actor,
      rival,
      action,
      [hp, rivalHp, round, ownCount, rivalCount],
    ) {
      const index = Number(actor.id === "two");
      const powerChange = rivalHp - rival.hp - hp + actor.hp;
      if (actor.hp && rival.hp) {
        if (rival.hp - actor.hp >= 2) trailed[index] = true;
        if (actor.hp - rival.hp >= 2) trailed[1 - index] = true;
      }
      if (action.name === "Route") {
        row.nearTies += Number(sawOptions);
        row.shieldBlocks += Number(
          match.effect?.surge === true && match.effect.loss === 0,
        );
        sawOptions = false;
        if (pending.length > 1)
          tally(row.combinations, pending.map(({ name }) => name).join(" → "), {
            turns: 1,
            netPower:
              powerChange +
              pending.reduce((sum, item) => sum + item.powerChange, 0),
            retained: Number(match.turn === actor.id && match.phase === "play"),
          });
        for (const { name, powerChange: itemChange } of pending)
          tally(row.effects, name, {
            routed: 1,
            ownItemNetPower: itemChange,
            routeNetPower: powerChange,
          });
        pending = [];
      } else {
        pending.push({ name: action.name, powerChange });
        tally(row.effects, action.name, {
          immediateNetPower: powerChange,
          terminal: Number(match.phase === "end"),
        });
      }
      if (match.round !== round) {
        const ownRefill = actor.hand.length - ownCount;
        const rivalRefill = rival.hand.length - rivalCount;
        row.refillTransitions++;
        row.unevenRefills += Number(ownRefill !== rivalRefill);
        row.refillGap += Math.abs(ownRefill - rivalRefill);
        for (const [i, oldCount] of [ownCount, rivalCount].entries()) {
          const seat = i ? 1 - index : index;
          const hand = match.players[seat].hand;
          const delivered = hand.slice(oldCount);
          row.refills++;
          row.fullAtRefill += Number(oldCount === 4);
          row.fullAfterRefill += Number(hand.length === 4);
          row.refillItems += delivered.length;
          row.recentRepeats += delivered.filter((item) =>
            priorRefill[seat].includes(item),
          ).length;
          if (delivered.length) priorRefill[seat] = delivered;
        }
        roundReached = match.round;
      }
      if (match.phase === "end") {
        const winner = Number(match.turn === "two");
        row.comebacks += Number(trailed[winner]);
        row.twoBehind += trailed.filter(Boolean).length;
        row.reachedFive += Number(roundReached >= 5);
        if (equal) {
          for (const [i, hand] of opening.entries()) {
            const starts = i === 0;
            tally(row.opening, hand, {
              deals: 1,
              wins: Number(i === winner),
              starts: Number(starts),
              startingWins: Number(starts && i === winner),
            });
          }
        }
      }
    },
  };
}

function measurement() {
  return {
    games: 0,
    invalid: 0,
    unfinished: 0,
    firstWins: 0,
    firstPairSquares: 0,
    equalGames: 0,
    equalFirstWins: 0,
    equalPairSquares: 0,
    comebacks: 0,
    twoBehind: 0,
    reachedFive: 0,
    turns: 0,
    rounds: 0,
    nearTies: 0,
    refills: 0,
    refillTransitions: 0,
    unevenRefills: 0,
    refillGap: 0,
    shieldBlocks: 0,
    fullAtRefill: 0,
    fullAfterRefill: 0,
    refillItems: 0,
    recentRepeats: 0,
    actionMs: 0,
    decisions: 0,
    lengths: {},
    ladder: {},
    robots: {},
    cellFirst: {},
    dealt: blank(active),
    used: blank(active),
    combinations: {},
    effects: {},
    itemOptions: {},
    opening: {},
  };
}

function summarizeGames({ offset, count, seed }, engine) {
  const results = Object.fromEntries(
    Object.keys(profiles).map((name) => [name, measurement()]),
  );
  const entries = Object.entries(profiles);
  for (let i = offset; i < offset + count; i++) {
    const [profile, config] = entries[i % entries.length];
    const sample = Math.floor(i / entries.length);
    const opponent = robots[sample % robots.length];
    const levels = tiers[Math.floor(sample / robots.length) % tiers.length];
    const bots = levels.map((difficulty) => ({
      opponent,
      difficulty,
      engine: "2.0",
    }));
    const settings = { ...config, firstTurn: "one" };
    const row = results[profile];
    const equal = levels[0] === levels[1];
    const audit = auditFor(row, equal);
    const pairSeed = (seed + Math.imul(i, 0x9e3779b1)) >>> 0;
    let firstWins = 0;
    let strongerWins = 0;
    for (const swapped of [false, true]) {
      const result = simulateMatch(
        bots,
        settings,
        pairSeed,
        swapped,
        undefined,
        audit,
        engine,
      );
      row.games++;
      row.equalGames += Number(equal);
      row.invalid += result.invalid[0] + result.invalid[1];
      row.unfinished += Number(result.winner === null);
      row.turns += result.turns;
      row.rounds += result.rounds;
      row.lengths[result.turns] = (row.lengths[result.turns] ?? 0) + 1;
      for (const values of result.times) {
        row.actionMs += values.reduce((sum, elapsed) => sum + elapsed, 0);
        row.decisions += values.length;
      }
      for (const item of active) {
        row.dealt[item] += result.dealt[item];
        row.used[item] += result.items[0][item] + result.items[1][item];
      }
      const firstWin = Number(result.winner === result.first);
      const strongerWin = Number(result.winner === 0);
      firstWins += firstWin;
      strongerWins += strongerWin;
      row.firstWins += firstWin;
      tally(row.ladder, levels.join(" / "), { games: 1, wins: strongerWin });
      tally(row.robots, opponent + " / " + levels.join(" / "), {
        games: 1,
        wins: strongerWin,
        firstWins: firstWin,
      });
      if (equal) {
        row.equalFirstWins += firstWin;
        tally(row.cellFirst, levels[0], { games: 1, wins: firstWin });
      }
    }
    row.firstPairSquares += (firstWins / 2) ** 2;
    tally(row.ladder, levels.join(" / "), {
      pairSquares: (strongerWins / 2) ** 2,
    });
    if (equal) row.equalPairSquares += (firstWins / 2) ** 2;
  }
  return results;
}

function merge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "number") target[key] = (target[key] ?? 0) + value;
    else merge((target[key] ??= {}), value);
  }
  return target;
}

export async function benchmark(
  pairs,
  seed,
  workers = Math.min(availableParallelism(), 8),
  enginePath,
) {
  if (
    !Number.isSafeInteger(pairs) ||
    pairs < 1 ||
    pairs > 1000000 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    !Number.isInteger(workers) ||
    workers < 1 ||
    workers > 32
  )
    throw new Error(
      "Expected a positive pair count, a uint32 seed and 1 to 32 workers.",
    );
  const chunks = Array.from({ length: Math.min(pairs, workers) }, (_, i) => i);
  const jobs = chunks.map((i) => {
    const offset = Math.floor((i * pairs) / chunks.length);
    const count = Math.floor(((i + 1) * pairs) / chunks.length) - offset;
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData: { offset, count, seed, enginePath },
      });
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", (code) => {
        if (code) reject(new Error("Balance worker exited " + code));
      });
    });
  });
  const results = (await Promise.all(jobs)).reduce(merge, {});
  return { pairs, seed, profiles, results };
}

if (!isMainThread) {
  const engine = workerData.enginePath
    ? await import(
        pathToFileURL(resolve(workerData.enginePath, "game.js")).href
      )
    : undefined;
  parentPort.postMessage(summarizeGames(workerData, engine));
} else if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [pairs = 25000, seed = 20301018, workers] = process.argv
    .slice(2, 5)
    .map(Number);
  console.log(
    JSON.stringify(await benchmark(pairs, seed, workers, process.argv[5])),
  );
}
