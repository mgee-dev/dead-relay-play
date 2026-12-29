import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { start } from "../game.js";
import { ordinaryRules } from "../expansion-rules.js";
import { seededRandom } from "../workshop.js";

const [baseline = "../dead-relay-pre-expansion", countText = "5000"] =
  process.argv.slice(2);
const count = Number(countText);
if (!Number.isSafeInteger(count) || count < 100 || count > 100000)
  throw Error("Invalid setup sample count");
const original = (
  await import(pathToFileURL(resolve(baseline, "game.js")).href)
).start;

function time(startMatch, extras, seed, games) {
  const random = seededRandom(seed);
  const began = performance.now();
  for (let i = 0; i < games; i++) {
    const match = {
      ...ordinaryRules,
      firstTurn: "one",
      ...extras,
      players: [{ id: "one" }, { id: "two" }],
    };
    startMatch(match, { random, recentOpenings: {}, matchId: "0".repeat(32) });
  }
  return (1000 * (performance.now() - began)) / games;
}
const cases = [
  ["Original Classic", original, {}],
  ["Revised Classic", start, {}],
  [
    "Limited Stock",
    start,
    { expansion: { v: 1, variant: "stock", capacity: 4, weights: null } },
  ],
  [
    "Mirror",
    start,
    { expansion: { v: 1, variant: "mirror", capacity: 4, weights: null } },
  ],
];
for (const [, start, options] of cases) time(start, options, 6557, 2000);
const result = {};
for (let run = 0; run < 7; run++) {
  const ordered = run % 2 ? [...cases].reverse() : cases;
  for (const [label, start, options] of ordered)
    (result[label] ??= []).push(time(start, options, 44400 + run, count));
}
console.log(
  JSON.stringify({
    unit: "microseconds per match setup",
    count,
    median: Object.fromEntries(
      Object.entries(result).map(([name, values]) => [
        name,
        values.sort((a, b) => a - b)[3],
      ]),
    ),
  }),
);
