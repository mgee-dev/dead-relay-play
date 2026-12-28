import {
  analyzeDecision,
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
        hand.every((item) => historyItems.includes(item)),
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
    "Repair Pack": 11,
    Steal: 10,
    Jammer: 9,
    Inverter: 9,
    Shield: 8,
    Spectrum: 5,
    "Unstable Battery": 5,
    Equilibrium: 4,
    Delay: 3,
    Generator: 2,
  });
  const entries = Object.fromEntries(
    itemReference.map((entry) => [entry.name, entry]),
  );
  assert.equal(entries.Generator.rarity, "Epic");
  assert.equal(entries.Delay.rarity, "Rare");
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
