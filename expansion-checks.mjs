import assert from "node:assert/strict";
import test from "node:test";
import { act, start } from "./game.js";
import {
  activeItems,
  defaultTickets,
  ordinaryRules,
  readRules,
  readRuleset,
  refillChances,
  rulesError,
} from "./expansion-rules.js";
import {
  consumeSupply,
  createDraft,
  draftAvailability,
  draftHands,
  draftTurn,
  gridCondition,
  readDraft,
} from "./expansion-variants.js";
import {
  contentLibrary,
  decodeContent,
  encodeContent,
} from "./expansion-content.js";
import {
  actScenario,
  exampleScenario,
  readScenario,
  seededRandom,
  startScenario,
} from "./workshop.js";
import {
  applyDraftPick,
  beginExperienceMatch,
  createExperience,
  finishDraft,
  readExperience,
  roomCommand,
  setReady,
  setRules,
} from "./multiplayer-experience.js";
import { applyGuestMove, reconcileMove, sessionStore } from "./online-session.js";
import { analyzeDecision } from "./decision-analysis.js";
import {
  decisionNotebook, decisionsKey, observeDecision, validateObservation,
} from "./decision-notes.js";
import { relayVersion } from "./relay.js";
import { guestView, readView } from "./online.js";
import { decide, evaluate, observe } from "./ai/evaluate.js";
import { itemOutcomes } from "./ai/actions.js";
import { rawSurgeChance } from "./ai/probability.js";
import {
  analytics,
  achievements,
  progressionStore,
} from "./expansion-insights.js";
import { beginHistory, validHistory } from "./match-history.js";
import { buildReplay } from "./replay.js";

const id = (n) => n.toString(16).padStart(32, "0");
const extras = (variant = "classic", capacity = 4, weights = null) => ({
  v: 1,
  variant,
  capacity,
  weights,
});
const rules = (extra = {}) => ({ ...ordinaryRules, ...extra });
const storage = () => {
  const rows = new Map();
  return {
    getItem: (k) => rows.get(k) ?? null,
    setItem: (k, v) => rows.set(k, v),
    removeItem: (k) => rows.delete(k),
  };
};
const engineMatch = (settings, seed = 77, initial) => {
  const r = {
    ...settings,
    firstTurn: settings.firstTurn ?? "one",
    players: [
      { id: "one", name: "Host" },
      { id: "two", name: "Guest" },
    ],
  };
  const random = seededRandom(seed);
  start(r, { random, recentOpenings: {}, matchId: id(seed), initial });
  return { match: r, random };
};
const nextRound = (match, random) => {
  const player = match.players.find(({ id }) => id === match.turn);
  match.pulses = [false];
  assert.equal(act(match, player, "Route", player.id, random), true);
};

test("rulesets validate combinations and normalise only eligible weights", () => {
  const chosen = rules({
    max: 1,
    startItems: 2,
    expansion: extras("stock", 3, { ...defaultTickets, Shield: 0 }),
  });
  assert.ok(readRules(chosen, "online"));
  const rates = refillChances(chosen);
  assert.equal(rates.Shield, 0);
  assert.equal(rates["Repair Pack"], 0);
  assert.equal(rates["Unstable Battery"], 0);
  assert.ok(
    Math.abs(Object.values(rates).reduce((sum, n) => sum + n, 0) - 1) < 1e-12,
  );
  assert.match(rulesError({ ...chosen, startItems: 4 }), /capacity/i);
  assert.match(
    rulesError(rules({ expansion: extras("draft") }), "solo"),
    /unavailable/i,
  );
  assert.match(
    rulesError(rules({ startItems: 0, expansion: extras("draft") })),
    /at least one/i,
  );
  const empty = Object.fromEntries(activeItems.map((item) => [item, 0]));
  assert.equal(
    readRules(rules({ startItems: 0, expansion: extras("classic", 4, empty) })),
    null,
  );
  assert.ok(
    readRules(
      rules({
        startItems: 0,
        refill: 0,
        expansion: extras("classic", 4, empty),
      }),
    ),
  );
  assert.equal(readRules(rules({ expansion: { ...extras(), v: 2 } })), null);
});

test("ruleset and workshop codes are bounded data only and the library supports replacement and deletion", () => {
  const raw = {
    v: 1,
    name: "Test match",
    description: "Compound loss · Δ",
    rules: rules(),
  };
  const code = encodeContent("DRR1.", raw);
  assert.deepEqual(readRuleset(decodeContent("DRR1.", code)), raw);
  assert.deepEqual(
    readScenario(
      decodeContent("DRS1.", encodeContent("DRS1.", exampleScenario)),
    ),
    exampleScenario,
  );
  assert.equal(decodeContent("DRR1.", "DRR1." + "a".repeat(7000)), null);
  assert.equal(decodeContent("DRR1.", "DRR1.<script>"), null);
  assert.equal(decodeContent("DRS1.", "DRR1.YWJj"), null);
  const lib = contentLibrary(storage(), "lib", readRuleset, 1);
  assert.equal(lib.save(raw).ok, true);
  assert.equal(lib.save(raw).ok, false);
  assert.equal(lib.save({ ...raw, name: "Renamed" }, raw.name).ok, true);
  assert.equal(lib.list()[0].name, "Renamed");
  assert.equal(lib.remove("Renamed").ok, true);
  assert.equal(lib.list().length, 0);
});

test("custom capacity and disabled modules govern real opening and refill draws", () => {
  const enabled = [
    "Spyglass",
    "Amplifier",
    "Shield",
    "Inverter",
    "Jammer",
    "Discard",
  ];
  const weights = Object.fromEntries(
    activeItems.map((name) => [name, enabled.includes(name) ? 10 : 0]),
  );
  const { match, random } = engineMatch(
    rules({
      expansion: extras("classic", 6, weights),
      startItems: 4,
      refill: 4,
    }),
  );
  nextRound(match, random);
  assert.ok(
    match.players.every(
      ({ hand }) =>
        hand.length === 6 && hand.every((item) => enabled.includes(item)),
    ),
  );
  assert.ok(
    match.players.every(({ hand }) =>
      enabled.every((name) => hand.filter((item) => item === name).length <= 2),
    ),
  );
  const malformed = { ...guestView(match), capacity: 7 };
  assert.throws(() => readView(malformed));
  assert.equal(readView(guestView(match)).hand.length, 6);
});

test("finite stock is public only as an aggregate and exhaustion keeps matches playable", () => {
  const { match, random } = engineMatch(
    rules({ expansion: extras("stock"), startItems: 2, refill: 4 }),
  );
  const view = guestView(match);
  assert.equal(view.supply, undefined);
  assert.equal(view.variantState.reserve, match.reserve);
  assert.equal(readView(view).variantState.reserve, match.reserve);
  for (const [name, count] of Object.entries(match.supply))
    for (let i = 0; i < count; i++) consumeSupply(match, name);
  assert.equal(match.reserve, 0);
  const before = match.players.map(({ hand }) => [...hand]);
  nextRound(match, random);
  assert.equal(match.round, 2);
  assert.deepEqual(
    match.players.map(({ hand }) => hand),
    before,
  );
  assert.equal(readView(guestView(match)).variantState.reserve, 0);
});

test("Adaptive changes refill only at the announced round boundary, Mirror varies between matches", () => {
  const { match, random } = engineMatch(
    rules({ expansion: extras("adaptive"), startItems: 0, refill: 2 }),
  );
  assert.equal(gridCondition(2), "Lean supply");
  assert.equal(guestView(match).variantState.nextRefill, 1);
  nextRound(match, random);
  assert.ok(match.players.every((p) => p.hand.length === 1));
  assert.equal(guestView(match).variantState.nextRefill, 3);
  nextRound(match, random);
  assert.ok(match.players.every((p) => p.hand.length === 4));
  const hands = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const { match: mirrored } = engineMatch(
      rules({ expansion: extras("mirror") }),
      seed,
    );
    assert.deepEqual(mirrored.players[0].hand, mirrored.players[1].hand);
    assert.notEqual(mirrored.players[0].hand, mirrored.players[1].hand);
    hands.add(mirrored.players[0].hand.join("|"));
  }
  assert.ok(hands.size > 6);
});

test("draft snake order is balanced and interrupted picks recover without duplicates", () => {
  let room = createExperience(
    rules({ startItems: 4, expansion: extras("draft") }),
    id(1),
  );
  setReady(room, 0, true, 0);
  setReady(room, 1, true, 0);
  assert.equal(beginExperienceMatch(room, id(2), 0), true);
  assert.equal(room.phase, "draft");
  const sequence = [],
    save = sessionStore(storage(), () => 1000),
    binding = "a".repeat(64);
  save.relay({
    version: relayVersion,
    binding,
    host: false,
    seen: 900,
    wire: { incoming: 0, outgoing: 0, active: null },
  });
  for (let step = 0; step < 8; step++) {
    const seat = draftTurn(room.draft);
    sequence.push(seat);
    const item = room.draft.market.find(
      (name) =>
        draftAvailability(room.draft, name) > 0 &&
        !draftHands(room.draft)[seat].includes(name),
    );
    const cmd = {
      type: "draft-pick",
      epoch: room.epoch,
      matchId: room.current,
      step,
      item,
    };
    if (seat === 1) assert.deepEqual(roomCommand(cmd, room), cmd);
    assert.equal(applyDraftPick(room, 1 - seat, cmd), false);
    assert.equal(applyDraftPick(room, seat, cmd), true);
    assert.equal(applyDraftPick(room, seat, cmd), false);
    if (step < 7) {
      save.match(binding, { snapshot: null, experience: room, revision: step });
      room = readExperience(save.load().app.experience);
      assert.equal(room.draft.picks.length, step + 1);
    }
  }
  assert.deepEqual(sequence, [0, 1, 1, 0, 0, 1, 1, 0]);
  assert.equal(setRules(room, rules()), false);
  assert.ok(finishDraft(room).every((hand) => new Set(hand).size === 4));
  assert.equal(room.phase, "match");
  const invalid = createDraft(rules(), 0);
  invalid.picks.push({ seat: 1, item: "Shield" });
  assert.equal(readDraft(invalid, rules()), null);
});


test("decision reviews round-trip inventories at capacities 1–6 across both online seats", () => {
  const memory = storage();
  const legacyId = id(101);
  const legacyStored = {
    total: 3, surges: 1, max: 6, hp: 6, rivalHp: 4, rivalCount: 4,
    hand: ["Delay", "Shield", "Discard", "Spyglass"], used: [],
    itemLimit: 3, mult: 1, shield: false, rivalShield: false,
    inverted: false, skip: false, peek: null, clues: [],
  };
  const legacyRecord = {
    id: legacyId, perspective: 0, endedAt: 1, events: [{ actor: 0 }],
  };
  const expanded = validateObservation({
    ...legacyStored,
    rivalCount: 6,
    rivalHp: 4,
    total: 3,
    surges: 0,
    hand: ["Shield", "Spyglass", "Repair Pack", "Steal", "Inverter", "Amplifier"],
  });
  const route = { kind: "pulse", actor: 0, target: 1 };
  assert.deepEqual(analyzeDecision(expanded, route).alternatives[0], {
    items: ["Inverter", "Amplifier"], gain: 2,
  });
  memory.setItem(decisionsKey, JSON.stringify({
    version: 1, matches: [{ id: legacyId, seat: 0, actions: { 0: legacyStored } }],
  }));
  for (let capacity = 1; capacity <= 6; capacity++) {
    for (const seat of [0, 1]) {
      const who = seat ? "two" : "one";
      const outside = seat ? "one" : "two";
      const hand = ["Spyglass", "Amplifier", "Discard", "Inverter", "Shield", "Jammer"].slice(0, capacity);
      const concealed = Array(capacity).fill("Equilibrium");
      const { match, random } = engineMatch(
        rules({ online: true, firstTurn: who, startItems: Math.min(capacity, 4), expansion: extras("classic", capacity) }),
        200 + 2 * capacity + seat,
      );
      match.players[seat].hand = [...hand];
      match.players[1 - seat].hand = concealed;
      match.players[1 - seat].hp = 1;
      match.players[1 - seat].peek = false;
      match.players[1 - seat].clues = [[7, 2]];
      match.pulses = [false, true, false, true];
      beginHistory(match, 1);
      const readLocal = () => seat
        ? readView(guestView(match))
        : {
            ...match,
            you: who, hand: match.players[0].hand, peek: match.players[0].peek,
            clues: match.players[0].clues, total: match.pulses.length,
            bad: match.pulses.filter(Boolean).length,
            players: match.players.map((p) => ({ ...p, count: p.hand.length })),
          };
      const actor = match.players[seat];
      const before = match.history.events.length;
      const scanned = observeDecision(readLocal());
      assert.deepEqual(scanned.hand, hand);
      assert.equal(scanned.rivalCount, capacity);
      assert.equal(scanned.peek, null);
      assert.deepEqual(scanned.clues, []);
      assert.ok(!JSON.stringify(scanned).includes("Equilibrium"));
      assert.equal(act(match, actor, "Spyglass", outside, random), true);
      const index = match.history.events.length;
      const pending = observeDecision(readLocal());
      assert.equal(pending.peek, true);

      const notes = decisionNotebook(memory);
      notes.record(match.matchId, before, { ...scanned, opponentHand: concealed });
      assert.deepEqual(notes.forRecord({ ...match.history, perspective: seat }), {});
      const save = sessionStore(storage(), () => 1000);
      const binding = "a".repeat(64);
      save.relay({
        version: relayVersion, binding, host: !seat, seen: 900,
        wire: { incoming: 0, outgoing: 0, active: null },
      });
      const guestMove = seat
        ? { id: id(1), matchId: match.matchId, rev: 1, action: "Route", target: outside }
        : null;
      save.match(binding, {
        revision: 1,
        snapshot: seat ? guestView(match) : match,
        guestMove, guestAudit: seat ? pending : null,
        decisionNotes: notes.checkpoint(match.matchId),
      });
      const saved = save.load().app;
      const restored = decisionNotebook(memory);
      restored.restore(saved.snapshot.matchId, saved.decisionNotes);
      if (seat) {
        const ack = applyGuestMove(match, saved.revision, null, saved.guestMove,
          (action, target) => act(match, actor, action, target, random));
        assert.equal(reconcileMove(saved.guestMove, match.matchId, 2, ack), "committed");
        restored.record(match.matchId, index, validateObservation(saved.guestAudit));
      } else {
        assert.equal(act(match, actor, "Route", outside, random), true);
        restored.record(match.matchId, index, pending);
      }
      assert.equal(match.phase, "end");
      restored.finish(match.matchId, seat);
      const record = { ...match.history, perspective: seat };
      const rows = decisionNotebook(memory).forRecord(record);
      assert.deepEqual(rows, { [before]: scanned, [index]: pending });
      assert.deepEqual(restored.forRecord({ ...record, perspective: 1 - seat }), {});
      assert.equal(analyzeDecision(rows[index], record.events[index]).rival.loss, 1);
      assert.ok(analyzeDecision(rows[before], record.events[before]));
    }
  }
  assert.deepEqual(decisionNotebook(memory).forRecord(legacyRecord), { 0: legacyStored });
  assert.equal(validateObservation({ ...legacyStored, rivalCount: 7 }), null);
  assert.equal(validateObservation({ ...legacyStored, hand: Array(7).fill("Shield") }), null);
});

test("Expert keeps its own conditional inference after inversion without seeing hidden order", () => {
  const { match, random } = engineMatch(rules({ firstTurn: "one" }), 31, {
    power: [4, 4],
    hands: [["Spyglass", "Inverter", "Amplifier"], ["Shield"]],
  });
  match.difficulty = "Expert";
  match.opponent = "cipher";
  match.pulses = [true, true, true, false];
  assert.ok(act(match, match.players[0], "Spyglass", "two", random));
  const view = observe(match, match.players[0]);
  const forecast = itemOutcomes(view, "Inverter")[0].next;
  assert.equal(rawSurgeChance(forecast), 0);
  assert.ok(act(match, match.players[0], "Inverter", "two", random));
  const known = observe(match, match.players[0]);
  assert.equal(known.peek, null);
  assert.equal(rawSurgeChance(known), 0);
  match.players[1].hand = ["Discard"];
  match.pulses.reverse();
  assert.deepEqual(observe(match, match.players[0]), known);
  assert.ok(evaluate(known).nodes <= 440);
  assert.ok(decide(known, () => 0));
});

test("both Workshop seats receive the same deterministic scenario and scores stay outside match history", () => {
  const runs = [];
  for (let i = 0; i < 2; i++) {
    const attempt = startScenario(exampleScenario, () => 400);
    assert.equal(attempt.match.history, null);
    assert.ok(actScenario(attempt, "Spyglass"));
    assert.ok(actScenario(attempt, "Amplifier"));
    assert.ok(actScenario(attempt, "Route", "two"));
    assert.ok(attempt.result.success);
    assert.equal(attempt.result.actions, 3);
    runs.push(attempt.result);
    assert.equal(actScenario(attempt, "Route", "two"), false);
  }
  assert.deepEqual(runs[0], runs[1]);
  assert.equal(readScenario({ ...exampleScenario, queue: "CCCC" }), null);
  assert.equal(
    readScenario({
      ...exampleScenario,
      goal: { ...exampleScenario.goal, actions: 25 },
    }),
    null,
  );
});

test("new history carries public edition data and analytics deduplicates mastery and sessions", () => {
  const { match, random } = engineMatch(
    rules({
      max: 1,
      startItems: 1,
      expansion: extras("stock"),
      firstTurn: "one",
    }),
    4,
    { power: [1, 1], hands: [["Shield"], ["Amplifier"]] },
  );
  match.online = true;
  match.analyticsEnabled = true;
  match.competition = { room: id(55), series: id(56), leg: 1, format: 1 };
  match.pulses = [false, true];
  beginHistory(match, 0);
  assert.ok(act(match, match.players[0], "Shield", "two", random));
  assert.ok(act(match, match.players[0], "Route", "two", random));
  const history = match.history;
  assert.ok(validHistory(history));
  assert.ok(buildReplay(history).frames.length);
  const progression = progressionStore(storage());
  progression.ingest([history, history]);
  assert.equal(progression.read().competitive, 1);
  assert.deepEqual(progression.read().modes, ["stock"]);
  const report = analytics([history]);
  assert.equal(report.count, 1);
  assert.equal(report.tracked, 1);
  assert.equal(report.slots, 8);
  assert.equal(report.modes[0].wins, 1);
  assert.equal(report.rooms[0].played, 1);
  assert.equal(report.items.Shield.routes, 1);
  assert.equal(report.items.Shield.routeSwing, 1);
  const marks = achievements(progression.read(), { stars: 6 });
  assert.equal(marks.find((mark) => mark.id === "carrier").earned, true);
  assert.equal(progression.selectAccent("oxide", marks), true);
  assert.equal(progression.selectAccent("copper", marks), false);
});

test("small drafts have contested public copies and Workshop solutions survive refresh", () => {
  const draft = createDraft(rules({ expansion: extras("draft") }), 0);
  assert.equal(draftAvailability(draft, "Shield"), 1);
  const room = createExperience(rules({ expansion: extras("draft") }), id(5));
  setReady(room, 0, true, 0);
  setReady(room, 1, true, 0);
  beginExperienceMatch(room, id(6));
  assert.ok(
    applyDraftPick(room, 0, {
      matchId: id(6),
      epoch: 0,
      step: 0,
      item: "Shield",
    }),
  );
  assert.equal(
    applyDraftPick(room, 1, {
      matchId: id(6),
      epoch: 0,
      step: 1,
      item: "Shield",
    }),
    false,
  );
  const storageArea = storage();
  const attempt = startScenario(exampleScenario, () => 1);
  for (const action of ["Spyglass", "Amplifier", "Route"])
    assert.ok(actScenario(attempt, action));
  assert.ok(progressionStore(storageArea).workshop(attempt));
  const solution = progressionStore(storageArea).solution(exampleScenario);
  assert.equal(solution.steps.at(-1).label, "Routed to rival");
  assert.equal(solution.steps.at(-1).power[1], 0);
});
