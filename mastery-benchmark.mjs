import { performance } from "node:perf_hooks";
import { analyzeDecision } from "./decision-analysis.js";
import {
  decisionNotebook,
  decisionLimits,
  decisionsKey,
  observeDecision,
} from "./decision-notes.js";

const view = {
  phase: "play",
  you: "one",
  turn: "one",
  total: 10,
  bad: 5,
  max: 6,
  peek: null,
  clues: [[7, 2]],
  hand: ["Shield", "Amplifier", "Discard", "Inverter"],
  used: [],
  mult: 1,
  itemLimit: 3,
  skip: false,
  inverted: false,
  players: [
    { id: "one", hp: 3, count: 4 },
    { id: "two", hp: 4, count: 3 },
  ],
};
const action = { kind: "pulse", actor: 0, target: 1 };
const sample = observeDecision(view);
const runs = 2500;
function benchmark(fn) {
  for (let i = 0; i < 100; i++) fn();
  const times = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    fn();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return {
    meanMs: times.reduce((sum, n) => sum + n, 0) / runs,
    p95Ms: times[Math.ceil(runs * 0.95) - 1],
  };
}
const capture = benchmark(() => observeDecision(view));
const replayAnalysis = benchmark(() => analyzeDecision(sample, action));
const generatorSample = observeDecision({
  ...view,
  total: 8,
  bad: 4,
  hand: ["Generator", "Discard", "Spectrum", "Amplifier"],
});
const generatorReview = benchmark(() =>
  analyzeDecision(generatorSample, action),
);
let saved;
const notebook = decisionNotebook({
  getItem: (key) => (key === decisionsKey ? saved : null),
  setItem: (key, value) => {
    if (key === decisionsKey) saved = value;
  },
});
const bytesPerMatch = [];
for (let m = 0; m < decisionLimits.matches; m++) {
  const id = m.toString(16).padStart(32, "0");
  for (let i = 0; i < 60; i++) notebook.record(id, i, sample);
  notebook.finish(id, 0);
  bytesPerMatch.push(saved.length * 2);
}
console.log(
  JSON.stringify(
    {
      runs,
      capture,
      replayAnalysis,
      generatorReview,
      sampleNoteCharacters: JSON.stringify(sample).length,
      firstMatchUtf16Bytes: bytesPerMatch[0],
      finalUtf16Bytes: bytesPerMatch.at(-1),
      storedMatches: JSON.parse(saved).matches.length,
      limits: decisionLimits,
    },
    null,
    2,
  ),
);
