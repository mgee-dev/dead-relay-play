import { pathToFileURL } from "node:url";
import { resolve, join } from "node:path";

const [samples = "160", seedText = "87041", target = "."] =
  process.argv.slice(2);
const pairs = Number(samples),
  seed = Number(seedText);
if (!Number.isSafeInteger(pairs) || pairs < 1 || !Number.isSafeInteger(seed))
  throw Error("Supply a positive pair count and an integer seed");
const from = (file) => import(pathToFileURL(join(resolve(target), file)).href);
const { simulateMatch, settingsFor } = await from("ai/simulation.mjs");
const { historyItems } = await from("match-history.js");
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
  };

  for (let i = 0; i < pairs; i++) {
    const opponent = robots[i % robots.length];
    const options = [["Hard", "Hard"], tiers[i % tiers.length]];
    const gameSeed = (seed + Math.imul(i, 0x9e3779b1)) >>> 0;
    for (const [index, levels] of options.entries()) {
      const bots = levels.map((difficulty) => ({
        opponent,
        difficulty,
        engine: "2.0",
      }));
      for (const swap of [false, true]) {
        const result = simulateMatch(bots, settings, gameSeed, swap, {});
        output.rejected += result.invalid[0] + result.invalid[1];
        if (result.winner === null) {
          output.unfinished++;
          continue;
        }
        if (index) {
          const tier = output.difficulty[winnerNames[i % tiers.length]];
          tier.games++;
          tier.wins += Number(result.winner === 0);
          continue;
        }
        const { events, winner } = result.history;
        output.games++;
        output.firstWins += Number(result.winner === result.first);
        output.comebacks += Number(
          events.some(({ power }) => power[1 - winner] - power[winner] >= 2),
        );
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
