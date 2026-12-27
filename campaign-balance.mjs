import { missions } from "./campaign-data.js";
import { evaluateMission } from "./campaign-progress.js";
import { evaluate } from "./ai/evaluate.js";
import { simulateMatch } from "./ai/simulation.mjs";

function objectivePolicy(mission) {
  return (view, random, events) => {
    const local = events.filter((event) => event.actor === 0);
    const items = local.filter((event) => event.kind === "item");
    const names = new Set(items.map((event) => event.item));
    const routes = [0, 1].map(
      (id) =>
        local.filter((event) => event.kind === "pulse" && event.target === id)
          .length,
    );
    const bonus = ({ name, target }) =>
      mission.objectives.reduce((sum, goal) => {
        if (goal.kind === "use" && name === goal.item && !names.has(name))
          return sum + 1.3;
        if (
          goal.kind === "variety" &&
          names.size < goal.min &&
          name !== "Route" &&
          !names.has(name)
        )
          return sum + 0.36;
        if (
          goal.kind === "limit" &&
          name !== "Route" &&
          items.length >= goal.max
        )
          return sum - 0.4;
        if (
          goal.kind === "route" &&
          name === "Route" &&
          (target === "self" ? 0 : 1) === goal.target &&
          routes[goal.target] < goal.count
        )
          return sum + 0.34;
        if (goal.kind === "pair") {
          const [first, second] = goal.items;
          const paired = items.some(
            (entry) =>
              entry.item === first &&
              items.some(
                (other) =>
                  other.item === second &&
                  other.round === entry.round &&
                  other.turn === entry.turn,
              ),
          );
          if (
            !paired &&
            name === first &&
            view.hand.includes(second) &&
            !view.used.length
          )
            return sum + 1.9;
          if (!paired && name === second && view.used.includes(first))
            return sum + 2.3;
        }
        return sum;
      }, 0);
    let best,
      highest = -Infinity;
    for (const { action, score } of evaluate(view).scores) {
      const adjusted = score + bonus(action) + (random(256) / 256 - 0.5) * 0.12;
      if (adjusted > highest) {
        highest = adjusted;
        best = action;
      }
    }
    return best;
  };
}

const games = Number(process.argv[2] ?? 320),
  seed = Number(process.argv[3] ?? 27091);
if (
  !Number.isInteger(games) ||
  games < 1 ||
  !Number.isInteger(seed) ||
  seed < 0
)
  throw new Error("Use a positive sample count and a nonnegative seed");
const player = { opponent: "echo", difficulty: "Hard", engine: "2.0" };
const results = missions.map((mission) => {
  const rival = {
    opponent: mission.opponent,
    difficulty: mission.difficulty,
    engine: "2.0",
  };
  const variants = {};
  for (const strategy of ["standard", "objectives"]) {
    const row = {
      wins: 0,
      threeStars: 0,
      invalid: 0,
      unfinished: 0,
      rounds: 0,
    };
    const scenario = {
      initial: mission.initial,
      campaign: { chapter: mission.chapter, mission: mission.id },
      select: strategy === "objectives" ? objectivePolicy(mission) : undefined,
    };
    for (let i = 0; i < games; i++) {
      const result = simulateMatch(
        [player, rival],
        mission.config,
        (seed + Math.imul(i, 0x9e3779b1)) >>> 0,
        false,
        scenario,
      );
      row.rounds += result.rounds;
      row.invalid += result.invalid[0] + result.invalid[1];
      if (result.winner === null) row.unfinished++;
      if (result.winner === 0) {
        row.wins++;
        if (evaluateMission(mission, result.history).stars === 3)
          row.threeStars++;
      }
    }
    variants[strategy] = { ...row, averageRounds: row.rounds / games };
  }
  return { id: mission.id, chapter: mission.chapter, ...variants };
});
console.log(JSON.stringify({ games, seed, results }, null, 2));
