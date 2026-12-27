import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";

const [samples = "160", seedText = "87041", target = ".", comparison] =
  process.argv.slice(2);
const pairs = Number(samples),
  seed = Number(seedText);
if (!Number.isSafeInteger(pairs) || pairs < 1 || !Number.isSafeInteger(seed))
  throw Error("Supply a positive pair count and an integer seed");
const from = (file) => import(pathToFileURL(join(resolve(target), file)).href);
const { simulateMatch, settingsFor } = await from("ai/simulation.mjs");
const { historyItems } = await from("match-history.js");
const reference = comparison
  ? (
      await import(
        pathToFileURL(join(resolve(comparison), "ai/evaluate.js")).href
      )
    ).decide
  : undefined;
const robots = ["echo", "bastion", "cipher", "flux", "apex"];
const modules = ["Equilibrium", "Generator", "Spectrum", "Delay"];
const winnerNames = ["Hard over Easy", "Medium over Easy", "Hard over Medium"];
const tiers = [
  ["Hard", "Easy"],
  ["Medium", "Easy"],
  ["Hard", "Medium"],
];
const zero = () => Object.fromEntries(historyItems.map((name) => [name, 0]));

function run(preset, overrides) {
  const settings = settingsFor(preset, overrides);
  const output = {
    games: 0,
    firstWins: 0,
    comebacks: 0,
    trailingSeats: 0,
    openingRoundComebacks: 0,
    turns: 0,
    rounds: 0,
    rejected: 0,
    unfinished: 0,
    dealt: zero(),
    used: zero(),
    difficulty: Object.fromEntries(
      winnerNames.map((label) => [label, { wins: 0, games: 0 }]),
    ),
    linked: {},
    mixed: {},
    personalities: {},
  };

  const timings = { Easy: [], Medium: [], Hard: [] };
  for (let i = 0; i < pairs; i++) {
    const opponent = robots[i % robots.length];
    const options = [["Hard", "Hard"], tiers[i % tiers.length]];
    if (reference) options.push(["Hard", "Hard"], ["Medium", "Medium"]);
    const gameSeed = (seed + Math.imul(i, 0x9e3779b1)) >>> 0;
    for (const [index, levels] of options.entries()) {
      const bots = levels.map((difficulty, seat) => ({
        opponent,
        difficulty,
        engine: "2.0",
        choose: index >= 2 && seat === 1 ? reference : undefined,
      }));
      for (const swap of [false, true]) {
        const result = simulateMatch(bots, settings, gameSeed, swap, {});
        output.rejected += result.invalid[0] + result.invalid[1];
        if (result.winner === null) {
          output.unfinished++;
          continue;
        }
        if (index < 2)
          for (const [bot, times] of result.times.entries()) {
            for (const ms of times) timings[levels[bot]].push(ms);
          }
        if (index >= 2) {
          const row = (output.mixed[levels[0]] ??= { wins: 0, games: 0 });
          row.games++;
          row.wins += Number(result.winner === 0);
          continue;
        }
        if (index) {
          const tier = output.difficulty[winnerNames[i % tiers.length]];
          tier.games++;
          tier.wins += Number(result.winner === 0);
          const byRobot = (output.personalities[opponent] ??= {});
          const row = (byRobot[winnerNames[i % tiers.length]] ??= {
            wins: 0,
            games: 0,
          });
          row.games++;
          row.wins += Number(result.winner === 0);
          continue;
        }
        const { events, winner } = result.history;
        output.games++;
        output.firstWins += Number(result.winner === result.first);
        const trailed = (seat, firstOnly = false) =>
          events.some(
            ({ power, round }) =>
              (!firstOnly || round === 1) && power[1 - seat] - power[seat] >= 2,
          );
        output.comebacks += Number(trailed(winner));
        output.openingRoundComebacks += Number(trailed(winner, true));
        output.trailingSeats += Number(trailed(0)) + Number(trailed(1));
        output.turns += result.turns;
        output.rounds += result.rounds;
        for (const name of historyItems) {
          output.dealt[name] += result.dealt[name];
          output.used[name] += result.items[0][name] + result.items[1][name];
        }
        const byTurn = new Map();
        for (const event of events) {
          if (event.kind === "item") {
            if (!byTurn.has(event.turn)) byTurn.set(event.turn, []);
            byTurn.get(event.turn).push(event.item);
          }
          if (event.kind !== "pulse") continue;
          const used = byTurn.get(event.turn) ?? [];
          const loss = event.target === event.actor ? -event.loss : event.loss;
          for (const name of used.filter((item) => modules.includes(item))) {
            const counts = (output.linked[name] ??= {
              solo: { uses: 0, opposingPowerLost: 0 },
              paired: { uses: 0, opposingPowerLost: 0 },
              partners: {},
            });
            const row = used.length > 1 ? counts.paired : counts.solo;
            row.uses++;
            row.opposingPowerLost += loss;
            for (const partner of used.filter((item) => name !== item))
              counts.partners[partner] = (counts.partners[partner] ?? 0) + 1;
          }
        }
      }
    }
  }
  output.latencyMs = Object.fromEntries(
    Object.entries(timings).map(([level, values]) => {
      values.sort((a, b) => a - b);
      return [
        level,
        {
          mean: values.reduce((sum, value) => sum + value, 0) / values.length,
          p95: values[Math.ceil(values.length * 0.95) - 1],
          p99: values[Math.ceil(values.length * 0.99) - 1],
        },
      ];
    }),
  );
  return output;
}

console.log(
  JSON.stringify(
    {
      pairs,
      seed,
      classic: run("classic", {}),
      fullVariable: run("full", { pulseDistribution: "variable" }),
    },
    null,
    2,
  ),
);
