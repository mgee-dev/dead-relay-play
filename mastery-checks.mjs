import { forecastSequence } from "./decision-forecast.js";
import {
  analyzeDecision,
  inverterObservation,
  routeMetrics,
  surgeRisk,
  turningPoints,
} from "./decision-analysis.js";
import {
  decisionNotebook,
  observeDecision,
  validateObservation,
  decisionsKey,
} from "./decision-notes.js";
import { buildReplay } from "./replay.js";
import { itemReference } from "./mastery-reference.js";
import test from "node:test";
import assert from "node:assert/strict";
import { categories, challenges, tutorials } from "./mastery-data.js";
import { startLab, isDrill, labAction, quizResult } from "./mastery-lab.js";
import {
  earnedMilestones,
  masteryStore,
  milestones,
  validateMastery,
} from "./mastery-progress.js";
import { historyItems } from "./match-history.js";

test("each challenge is unique, solvable, and can reach its three-star target", () => {
  assert.equal(challenges.length, 30);
  assert.equal(new Set(challenges.map(({ id }) => id)).size, 30);
  for (const [id] of categories)
    assert.equal(
      challenges.filter(({ category }) => id === category).length,
      5,
    );
  for (const challenge of [...challenges, ...tutorials]) {
    if (!isDrill(challenge)) {
      assert.equal(challenge.questions.length, 3, challenge.id);
      for (const q of challenge.questions)
        assert.equal(new Set(q.options).size, 3, challenge.id);
      assert.deepEqual(quizResult(challenge, [0, 0, 0]).stars, 3, challenge.id);
      assert.equal(quizResult(challenge, [1, 0, 0]).stars, 0, challenge.id);
      continue;
    }
    for (const random of [() => 0, (n) => n - 1]) {
      const lab = startLab(challenge, random);
      const hand = lab.state.players.flatMap((p) => p.hand);
      assert.ok(
        hand.every((item) => item !== "Delay" && historyItems.includes(item)),
        challenge.id,
      );
      assert.equal(lab.state.history, null);
      const { queue, peek, clues } = challenge.setup;
      if (peek != null) assert.equal(queue[0] === "S", peek, challenge.id);
      for (const [mask, count] of clues ?? [])
        assert.equal(
          [...queue].filter((pulse, i) => pulse === "S" && mask & (1 << i))
            .length,
          count,
          challenge.id,
        );
      for (const action of challenge.answer) {
        const route = ["self", "rival"].includes(action);
        assert.equal(
          labAction(
            lab,
            route ? "Route" : action,
            action === "self" ? "one" : "two",
            random,
          ),
          true,
          challenge.id + " / " + action,
        );
      }
      assert.equal(lab.result?.stars, 3, challenge.id);
      assert.equal(labAction(lab, "Route", "two", random), false, challenge.id);
    }
  }
});

test("drill scores follow information and cost before the random route result", () => {
  const drill = challenges.find(({ id }) => id === "reshape-then-read");
  const results = [];
  for (const random of [() => 0, (n) => n - 1]) {
    const lab = startLab(drill, random);
    labAction(lab, "Equilibrium", "two", random);
    labAction(lab, "Spyglass", "two", random);
    labAction(lab, "Route", "two", random);
    results.push([lab.state.last, lab.result.stars]);
  }
  assert.notEqual(results[0][0], results[1][0]);
  assert.deepEqual(
    results.map(([, stars]) => stars),
    [3, 3],
  );
});

test("mastery saves preserve best ratings, deduplicate lessons and validate imports", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key),
    setItem: (key, data) => memory.set(key, data),
  };
  let save = masteryStore(storage);
  const [challenge] = challenges;
  const [lesson] = tutorials;
  assert.equal(save.finish(challenge, 3), true);
  assert.equal(save.finish(challenge, 1), false);
  assert.equal(save.finish(lesson, 1), true);
  assert.equal(save.finish(lesson, 3), false);
  save = masteryStore(storage);
  assert.deepEqual(save.progress, {
    version: 1,
    best: { [challenge.id]: 3 },
    lessons: [lesson.id],
  });
  const exported = JSON.parse(save.export());
  assert.equal(save.import({ ...exported, best: { hacked: 3 } }), false);
  assert.equal(validateMastery({ ...exported, lessons: ["missing"] }), null);
  assert.equal(
    validateMastery({ ...exported, best: { [challenge.id]: 4 } }),
    null,
  );
  for (const challenge of challenges) save.finish(challenge, 3);
  assert.equal(earnedMilestones(save.progress).length, milestones.length);
  save.reset();
  assert.deepEqual(save.progress.best, {});
  assert.equal(save.import(exported), true);
  assert.deepEqual(save.progress, exported);
  const blocked = masteryStore({
    getItem() {
      throw Error();
    },
    setItem() {
      throw Error();
    },
  });
  assert.equal(blocked.finish(challenge, 1), true);
  assert.equal(blocked.saved, false);
});

test("the reference mirrors all actual refill rates, rarities and ordering", () => {
  const shares = Object.fromEntries(
    itemReference.map(({ name, chance }) => [name, chance]),
  );
  assert.deepEqual(shares, {
    Spyglass: 12,
    Discard: 11,
    Amplifier: 11,
    "Repair Pack": 14,
    Steal: 10,
    Jammer: 9,
    Inverter: 9,
    Shield: 8,
    Spectrum: 5,
    "Unstable Battery": 5,
    Equilibrium: 4,
    Generator: 2,
  });
  const entries = Object.fromEntries(
    itemReference.map((entry) => [entry.name, entry]),
  );
  assert.equal(entries.Generator.rarity, "Epic");
  assert.equal(entries.Delay, undefined);
  assert.equal(entries.Shield.rarity, "Uncommon");
  assert.ok(entries.Inverter.after.includes("Amplifier"));
  assert.ok(!entries.Amplifier.after.includes("Inverter"));
  assert.ok(!entries.Discard.after.includes("Spyglass"));
  assert.deepEqual(entries.Jammer.after.sort(), [
    "Inverter",
    "Repair Pack",
    "Shield",
    "Unstable Battery",
  ]);
});

const testView = {
  phase: "play",
  you: "one",
  turn: "one",
  total: 5,
  bad: 2,
  max: 4,
  peek: null,
  clues: [[7, 2]],
  hand: ["Spectrum", "Shield"],
  used: [],
  mult: 1,
  itemLimit: 3,
  inverted: false,
  skip: false,
  players: [
    { id: "one", hp: 2, count: 2 },
    { id: "two", hp: 3, count: 1, hand: ["Delay"], peek: true },
  ],
  pulses: [true, true, false, false, false],
  secret: "rival scan",
};

test("decision capture takes only the local legal view and conditions odds on private scans", () => {
  const note = observeDecision(testView);
  assert.equal(surgeRisk(note), 2 / 3);
  assert.equal(surgeRisk({ ...note, inverted: true }), 1 - 2 / 3);
  assert.equal(routeMetrics({ ...note, mult: 2 }, true).shutdown, 2 / 3);
  assert.equal(routeMetrics({ ...note, mult: 2, shield: true }, true).loss, 0);
  assert.equal(note.rivalCount, 1);
  assert.equal(JSON.stringify(note).includes("Delay"), false);
  for (const field of ["pulses", "players", "secret"])
    assert.ok(!(field in note));
  assert.equal(observeDecision({ ...testView, shared: true }), null);
  assert.equal(observeDecision({ ...testView, mastery: true }), null);
  assert.equal(observeDecision({ ...testView, turn: "two" }), null);
  assert.equal(validateObservation({ ...note, clues: [[7, 3]] }), null);
});

test("probability and efficient alternatives are independent of the action outcome", () => {
  const note = observeDecision({
    ...testView,
    total: 4,
    bad: 0,
    clues: [],
    hand: ["Inverter", "Amplifier"],
  });
  const event = { kind: "pulse", actor: 0, target: 1, surge: true, loss: 2 };
  const review = analyzeDecision(note, event);
  assert.deepEqual(
    review,
    analyzeDecision(note, { ...event, surge: false, loss: 0 }),
  );
  assert.equal(review.risk, 0);
  assert.equal(review.local.retain, 1);
  assert.deepEqual(review.alternatives[0], {
    items: ["Inverter", "Amplifier"],
    gain: 2,
  });
  const battery = observeDecision({
    ...testView,
    hand: ["Unstable Battery"],
    players: [{ ...testView.players[0], hp: 1 }, testView.players[1]],
  });
  const item = { kind: "item", actor: 0, item: "Unstable Battery" };
  const low = analyzeDecision(battery, { ...item, change: -1 });
  const high = analyzeDecision(battery, { ...item, change: 2 });
  assert.deepEqual(low, high);
  assert.match(low.observations[0], /33\.3%/);
  assert.equal(analyzeDecision(null, event), null);
});

test("decision notes are attached only to their completed local seat and can be deleted", () => {
  const memory = new Map();
  const storage = {
    getItem: (key) => memory.get(key),
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  };
  const id = "c".repeat(32),
    events = [{ actor: 0 }, { actor: 1 }];
  const record = { id, perspective: 0, endedAt: 10, events };
  const note = observeDecision(testView);
  const notes = decisionNotebook(storage);
  notes.record(id, 0, note);
  notes.record(id, 1, note);
  assert.deepEqual(notes.forRecord(record), {});
  notes.finish(id, 0);
  assert.deepEqual(decisionNotebook(storage).forRecord(record), { 0: note });
  assert.deepEqual(notes.forRecord({ ...record, perspective: 1 }), {});
  assert.deepEqual(notes.forRecord({ ...record, endedAt: null }), {});
  assert.equal(memory.get(decisionsKey).includes("secret"), false);
  notes.remove(id);
  assert.deepEqual(notes.forRecord(record), {});
});

test("turning points and before/after frames require no private decision notes", () => {
  const replay = buildReplay({
    initialPower: [3, 3],
    winner: 0,
    events: [
      {
        kind: "round",
        total: 4,
        surges: 2,
        round: 1,
        turn: 1,
        actor: 0,
        power: [3, 3],
      },
      {
        kind: "item",
        item: "Shield",
        round: 1,
        turn: 1,
        actor: 0,
        power: [3, 3],
      },
      {
        kind: "item",
        item: "Amplifier",
        round: 1,
        turn: 1,
        actor: 0,
        power: [3, 3],
      },
      {
        kind: "pulse",
        target: 1,
        surge: true,
        loss: 2,
        round: 1,
        turn: 1,
        actor: 0,
        power: [3, 1],
      },
    ],
  });
  assert.match(turningPoints(replay.frames).get(3), /Combination/);
  assert.match(turningPoints(replay.frames).get(4), /Heavy Surge/);
  assert.deepEqual(replay.frames[3].power, [3, 3]);
  assert.deepEqual(replay.frames[4].power, [3, 1]);
});

const closeTo = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-12, actual + " != " + expected);
function foresight(patch = {}) {
  return observeDecision({
    ...testView,
    total: 4,
    bad: 3,
    clues: [],
    peek: false,
    hand: ["Inverter", "Amplifier"],
    ...patch,
  });
}

test("Inverter preserves a known Clear for Amplifier without using it for eligibility", () => {
  const note = foresight();
  const viewBefore = structuredClone(note);
  const event = { kind: "pulse", actor: 0, target: 1, surge: false, loss: 0 };
  assert.deepEqual(forecastSequence(note, ["Inverter", "Amplifier"]), {
    loss: 2,
    shutdown: 0,
    selfShutdown: 0,
    selfPowerChange: 0,
  });
  assert.equal(forecastSequence(note, ["Inverter"]).loss, 1);
  assert.equal(forecastSequence(note, ["Amplifier"]), null);
  assert.deepEqual(analyzeDecision(note, event).alternatives[0], {
    items: ["Inverter", "Amplifier"],
    gain: 2,
  });
  assert.deepEqual(
    analyzeDecision(note, event),
    analyzeDecision(note, { ...event, surge: true, loss: 2 }),
  );
  assert.deepEqual(note, viewBefore);
});

test("inversion preserves known Surge and conditional Spectrum evidence", () => {
  const surge = foresight({ peek: true });
  assert.equal(forecastSequence(surge, ["Inverter"]).loss, 0);
  assert.equal(forecastSequence(surge, ["Inverter", "Amplifier"]).loss, 0);

  const spectrum = foresight({
    total: 5,
    bad: 3,
    peek: null,
    clues: [[7, 2]],
    hand: ["Spectrum", "Inverter", "Amplifier"],
  });
  closeTo(forecastSequence(spectrum, ["Inverter"]).loss, 1 / 3);
  closeTo(forecastSequence(spectrum, ["Inverter", "Amplifier"]).loss, 2 / 3);
  assert.equal(forecastSequence(spectrum, ["Inverter", "Spectrum"]), null);
  assert.equal(forecastSequence(spectrum, ["Spectrum"]), null); // Same count is already displayed.
  const scannedDuringSequence = foresight({
    total: 5,
    bad: 3,
    peek: null,
    hand: ["Spectrum", "Inverter", "Amplifier"],
  });
  closeTo(
    forecastSequence(scannedDuringSequence, [
      "Spectrum",
      "Inverter",
      "Amplifier",
    ]).loss,
    4 / 5,
  );
});

test("Delay rotates evidence and Discard conditions on both the removed and replacement pulses", () => {
  const known = foresight({ hand: ["Delay", "Discard", "Amplifier"] });
  assert.equal(forecastSequence(known, ["Delay", "Amplifier"]).loss, 2);
  assert.equal(forecastSequence(known, ["Discard", "Amplifier"]).loss, 2);

  const unknown = foresight({
    total: 3,
    bad: 2,
    peek: null,
    hand: ["Spyglass", "Delay", "Amplifier"],
  });
  closeTo(
    forecastSequence(unknown, ["Spyglass", "Delay", "Amplifier"]).loss,
    4 / 3,
  );
  assert.equal(forecastSequence(unknown, ["Amplifier", "Delay"]), null);

  const window = foresight({
    total: 5,
    bad: 3,
    peek: null,
    clues: [[7, 2]],
    hand: ["Discard", "Inverter", "Amplifier"],
  });
  closeTo(forecastSequence(window, ["Discard"]).loss, 2 / 3);
  assert.equal(forecastSequence(window, ["Discard", "Amplifier"]), null); // Confirmed Clear branches block it.
  closeTo(
    forecastSequence(window, ["Discard", "Inverter", "Amplifier"]).loss,
    2 / 3,
  );
});

test("Generator retains residual order evidence and Equilibrium replaces it", () => {
  const view = foresight({
    hand: ["Generator", "Delay", "Amplifier", "Equilibrium"],
  });
  closeTo(forecastSequence(view, ["Generator", "Amplifier"]).loss, 1 / 3);
  closeTo(
    forecastSequence(view, ["Generator", "Delay", "Amplifier"]).loss,
    17 / 15,
  );
  assert.equal(forecastSequence(view, ["Equilibrium", "Amplifier"]).loss, 1);
  closeTo(
    forecastSequence(view, ["Generator", "Equilibrium", "Amplifier"]).loss,
    1,
  );
  const invertedAfterRead = foresight({
    hand: ["Generator", "Spectrum", "Inverter"],
  });
  closeTo(
    forecastSequence(invertedAfterRead, ["Generator", "Spectrum", "Inverter"])
      .loss,
    5 / 6,
  );
  const odd = foresight({
    total: 5,
    bad: 3,
    hand: ["Equilibrium", "Amplifier"],
  });
  closeTo(forecastSequence(odd, ["Equilibrium", "Amplifier"]).loss, 1);
  const capacity = foresight({ total: 9, hand: ["Generator", "Amplifier"] });
  assert.equal(forecastSequence(capacity, ["Generator"]), null);
});

test("multi-item expected losses account for terminal branches, power caps and Shield", () => {
  const note = foresight({
    peek: true,
    hand: ["Unstable Battery", "Amplifier"],
  });
  const onePower = { ...note, hp: 1 };
  const forecast = forecastSequence(onePower, [
    "Unstable Battery",
    "Amplifier",
  ]);
  closeTo(forecast.loss, 4 / 3);
  closeTo(forecast.selfShutdown, 1 / 3);
  closeTo(forecast.selfPowerChange, 1);
  const weakRival = forecastSequence({ ...onePower, rivalHp: 1 }, [
    "Unstable Battery",
    "Amplifier",
  ]);
  closeTo(weakRival.loss, 2 / 3);
  closeTo(weakRival.shutdown, 2 / 3);
  const shielded = forecastSequence({ ...onePower, rivalShield: true }, [
    "Unstable Battery",
    "Amplifier",
  ]);
  assert.equal(shielded.loss, 0);
  assert.equal(shielded.shutdown, 0);
  assert.equal(
    forecastSequence({ ...onePower, itemLimit: 1 }, [
      "Unstable Battery",
      "Amplifier",
    ]),
    null,
  );
});

test("hypothetical forecasts cannot depend on hidden queue order or rival scan", () => {
  const first = foresight({ pulses: [false, true, true, true] });
  const second = foresight({
    pulses: [true, true, true, false],
    players: [
      testView.players[0],
      { ...testView.players[1], peek: false, hand: ["Generator"] },
    ],
  });
  assert.deepEqual(first, second);
  assert.deepEqual(
    forecastSequence(first, ["Inverter", "Amplifier"]),
    forecastSequence(second, ["Inverter", "Amplifier"]),
  );
});

test("review carries an owned pre-inversion note into later decisions in the same turn", () => {
  const before = foresight();
  const after = {
    ...before,
    inverted: true,
    peek: null,
    clues: [],
    mult: 2,
    hand: [],
    used: ["Inverter", "Amplifier"],
  };
  const address = { actor: 0, turn: 3, round: 2 };
  const events = [
    { ...address, kind: "item", item: "Inverter" },
    { ...address, kind: "item", item: "Amplifier" },
    { ...address, kind: "pulse", target: 1 },
  ];
  const notes = { 0: before, 2: after };
  assert.equal(analyzeDecision(after, events[2]).rival.loss, 0.5);
  const remembered = inverterObservation(events, notes, 2);
  assert.equal(analyzeDecision(after, events[2], remembered).rival.loss, 2);
  assert.equal(inverterObservation(events, { 2: after }, 2), null);
  assert.equal(
    inverterObservation(
      [events[0], { ...events[1], item: "Delay" }, events[2]],
      notes,
      2,
    ),
    null,
  );
  assert.equal(
    inverterObservation(
      [events[0], events[1], { ...events[2], actor: 1 }],
      notes,
      2,
    ),
    null,
  );
  assert.equal(
    inverterObservation(
      [events[0], events[1], { ...events[2], turn: 4 }],
      notes,
      2,
    ),
    null,
  );
});
