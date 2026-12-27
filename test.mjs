import { chapters, missions } from "./campaign-data.js";
import { campaignKey, campaignStore, campaignSummary, unlocked, evaluateMission } from "./campaign-progress.js";
import { createEnvironment } from "./chambers.js";
import { environments, environmentId, selectEnvironment, rerollEnvironment } from "./environments.js";
import { loadPresets as loadEnvironmentPresets, savePresets as saveEnvironmentPresets } from "./presets.js";
import { roundCue, roundFrame, replayRound } from "./round-cues.js";
import { createRoundScene } from "./round-scene.js";
import { Group, PointLight } from "./three/three.module.min.js";
import { itemModel } from "./scene.js";
import { queueCapacity, spectrumOutcomes } from "./intel.js";
import { createItemScene } from "./item-scene.js";
import { itemCues, itemFrame, receivedItem, remainingItems } from "./item-cues.js";
import { itemPose, itemSignals } from "./item-kinetics.js";
import { graphicsPresets, graphicsQuality } from "./graphics-quality.js";
import { decide, evaluate, observe } from "./ai/evaluate.js";
import { legalActions, itemOutcomes } from "./ai/actions.js";
import { difficulties } from "./ai/difficulty.js";
import { rawSurgeChance } from "./ai/probability.js";
import {
  compare,
  pairings,
  settingsFor,
  simulateMatch,
  variants,
} from "./ai/simulation.mjs";
import { cleanPreset } from "./presets.js";
import {
  opponents,
  opponentId,
  selectOpponent,
  opponentName,
  rerollOpponent,
} from "./opponents.js";
import {preferredItems,routePreference} from "./ai/legacy.js";
import { buildReplay, replayController, replaySeats } from "./replay.js";
import {
  analyzeHistory,
  beginHistory,
  captureAction,
  detailedStats,
  filterEvents,
  filterHistory,
  historyKey,
  historyItems,
  historyLimit,
  historyPackets,
  historyReceiver,
  historyStore,
  outcome,
  validHistory,
} from "./match-history.js";
import test from "node:test";
import assert from "node:assert/strict";
import { start, act, bot, surgeCount, drawItem } from "./game.js";
import { guestView, readView, validCode } from "./online.js";
import { relayRoom } from "./relay.js";
import { pulseDistance, pulseFrame } from "./pulse.js";
import { emptyLifetime, loadLifetime, saveLifetime, recordLifetime, lifetimeReport } from "./lifetime.js";

function match(hand = [], pulses = [false, true]) {
  const r = {
    max: 6,
    firstTurn: "one",
    players: [
      { id: "one", name: "Host" },
      { id: "two", name: "Guest" },
    ],
  };
  start(r);
  r.players[0].hand = hand;
  r.pulses = pulses;
  return r;
}
const play = (r, action, target = "two") =>
  act(r, r.players[0], action, target);

test("clear buffer keeps control, remote route passes it and refills", () => {
  const r = match([], [true, false]);
  assert.equal(act(r, r.players[1], "Route", "one"), false);
  assert.equal(play(r, "Route", "unknown"), false);
  play(r, "Route", "one");
  assert.equal(r.turn, "one");
  play(r, "Route");
  assert.equal(r.turn, "two");
  assert.equal(r.players[1].hp, 5);
  assert.equal(r.round, 2);
  assert.equal(r.pulses.length, 5);
  assert.equal(r.players[0].hand.length, 2);
});
test("private scans, hidden inversion and amplification", () => {
  const r = match(["Spyglass", "Inverter", "Amplifier"], [true, false]);
  play(r, "Spyglass");
  assert.equal(r.players[0].peek, false);
  const view = guestView(r);
  assert.equal(view.peek, null);
  assert.equal(view.players[0].hand, undefined);
  assert.equal(view.pulses, undefined);
  assert.ok(play(r, "Inverter"));
  assert.equal(r.players[0].peek, null);
  assert.equal(guestView(r).bad, view.bad);
  assert.ok(play(r, "Amplifier"));
  play(r, "Route");
  assert.equal(r.players[1].hp, 4);
  assert.equal(r.mult, 1);
  assert.equal(r.inverted, false);
});
test("jammer locks combinations and shield blocks one surge", () => {
  const r = match(["Jammer", "Inverter", "Amplifier"], [true, false]);
  r.players[1].shield = true;
  assert.ok(play(r, "Jammer"));
  assert.ok(play(r, "Inverter"));
  assert.equal(play(r, "Amplifier"), false);
  play(r, "Route");
  assert.equal(r.turn, "one");
  assert.equal(r.players[1].shield, false);
  assert.equal(r.players[1].hp, 6);
  assert.ok(play(r, "Amplifier"));
  play(r, "Route");
  assert.equal(r.players[1].hp, 4);
});
test("last pulse ends both views and cannot be discarded or replayed", () => {
  const r = match(["Discard"], [true]);
  r.players[1].hp = 1;
  assert.equal(play(r, "Discard"), false);
  assert.ok(play(r, "Route"));
  const end = readView(guestView(r));
  assert.equal(end.winner, "Host");
  assert.equal(end.phase, "end");
  assert.equal(end.total, 0);
  assert.equal(play(r, "Route"), false);
  start(r);
  assert.equal(r.effect, null);
  assert.equal(r.players[1].hp, 6);
});
test("reject malformed room input", () => {
  assert.ok(validCode("ABCD2345EFGH"));
  assert.ok(!validCode("ABCD2345EFG0"));
  const v = guestView(match());
  for (const bad of [
    { log: ["<img>"] },
    { bad: 3 },
    { turn: "unknown" },
    { effect: { grid: "one", surge: true, loss: 9 } },
    { hand: ["unknown"] },
  ])
    assert.throws(() => readView({ ...v, ...bad }));
});
test("each computer level routes within its item budget", () => {
  for (const difficulty of ["Easy", "Medium", "Hard"]) {
    const r = match(["Spyglass", "Amplifier", "Shield", "Steal"]);
    r.difficulty = difficulty;
    for (let i = 0; i < 4 && !r.effect; i++) bot(r, r.players[0], () => 0);
    assert.ok(r.effect);
  }
});
test(
  "relay retries a failed read, exchanges moves and closes",
  { timeout: 6000 },
  async (t) => {
    const pipes = new Map(),
      status = [];
    let fail = true;
    t.mock.method(
      globalThis,
      "fetch",
      async (url, { method, signal, body }) => {
        if (!method && fail) {
          fail = false;
          throw Error("offline");
        }
        if (!pipes.has(url)) pipes.set(url, Promise.withResolvers());
        const pipe = pipes.get(url);
        if (method === "POST") {
          pipe.resolve(new Response(body));
          return new Response("ok");
        }
        signal.addEventListener("abort", () => pipe.reject(Error("closed")), {
          once: true,
        });
        return pipe.promise;
      },
    );
    const done = Promise.withResolvers();
    const error = (reason) => done.reject(Error(reason));
    const code = "ABCD2345EFGH";
    const host = relayRoom(code, true, {
      ready() {},
      status: (s) => status.push(s),
      error,
      connected() {
        host.send({ type: "state", rev: 1 });
      },
      message: (m) => done.resolve(m),
    });
    const left = Promise.withResolvers();
    const guest = relayRoom(code, false, {
      status: (s) => status.push(s),
      error(reason) {
        error(reason);
        left.resolve(reason);
      },
      connected() {},
      message: (m) => guest.send({ type: "move", rev: m.rev }),
    });
    t.after(() => {
      host.close();
      guest.close();
    });
    assert.deepEqual(await done.promise, { type: "move", rev: 1 });
    assert.equal(status.length, 2);
    host.close();
    assert.match(await left.promise, /left the room/);
  },
);

test(
  "stalled relay write aborts the room without replaying the handshake",
  { timeout: 3000 },
  async (t) => {
    const realTimeout = globalThis.setTimeout;
    let expire,
      listening = false,
      writes = 0;
    t.mock.method(globalThis, "setTimeout", (fn, ms, ...args) => {
      if (listening && ms === 30000) {
        expire = fn;
        return;
      }
      return realTimeout(fn, ms, ...args);
    });
    const done = Promise.withResolvers();
    t.mock.method(globalThis, "fetch", async (url, { method, signal }) => {
      if (!method) listening = true;
      if (method === "POST") {
        writes++;
        queueMicrotask(expire);
      }
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("closed")), {
          once: true,
        }),
      );
    });
    const guest = relayRoom("ABCD2345EFGH", false, { error: done.resolve });
    t.after(() => guest.close());
    assert.match(await done.promise, /stopped responding/);
    assert.equal(writes, 1);
    assert.equal(guest.send({ type: "move" }), false);
  },
);

test("Jammer pairs either way with exactly one support item, even on unlimited turns", () => {
  for (const support of [
    "Shield",
    "Repair Pack",
    "Unstable Battery",
    "Inverter",
  ]) {
    for (const pair of [
      ["Jammer", support],
      [support, "Jammer"],
    ]) {
      const r = match([...pair, "Amplifier", "Spyglass"]);
      r.itemLimit = Infinity;
      r.players[0].hp = 4;
      for (const item of pair)
        assert.ok(act(r, r.players[0], item, "two", () => 1));
      assert.equal(play(r, "Amplifier"), false);
      assert.equal(play(r, "Spyglass"), false);
      play(r, "Route");
      assert.equal(r.turn, "one");
      assert.equal(r.skip, false);
    }
  }
  const r = match(["Shield", "Jammer"]);
  r.itemLimit = 1;
  assert.ok(play(r, "Shield"));
  assert.equal(play(r, "Jammer"), false);
});

test("discard privately scans the replacement and permits a tactical follow-up", () => {
  const r = match(["Discard", "Spyglass", "Amplifier"], [false, true, false]);
  assert.ok(play(r, "Discard"));
  assert.equal(r.players[0].peek, true);
  assert.equal(readView(guestView(r)).peek, null);
  assert.equal(play(r, "Spyglass"), false);
  assert.ok(play(r, "Amplifier"));
  play(r, "Route");
  assert.equal(r.players[1].hp, 4);
  assert.equal(r.players[0].peek, null);
  r.players[1].hand = ["Discard"];
  r.pulses = [true, false, true];
  assert.ok(act(r, r.players[1], "Discard"));
  assert.equal(readView(guestView(r)).peek, false);
});

test("opening sets stay varied and free of refill-only items across presets", () => {
  const r = match();
  for (let n = 0; n <= 4; n++) {
    r.startItems = n;
    let last;
    for (let i = 0; i < 20; i++) {
      start(r);
      const sets = r.players.map((p) => p.hand.slice().sort().join("|"));
      if (n) {
        assert.notEqual(...sets);
        assert.notEqual(sets[0], last);
      }
      last = sets[0];
      for (const { hand } of r.players) {
        assert.equal(new Set(hand).size, n);
        assert.ok(
          !hand.some((x) =>
            ["Steal", "Repair Pack", "Unstable Battery"].includes(x),
          ),
        );
        if (n === 2)
          assert.ok(!(hand.includes("Discard") && hand.includes("Spyglass")));
      }
    }
  }
});

test("refills respect capacity, carry-over, one-power games and the automatic rate", () => {
  const r = match();
  r.max = 1;
  r.startItems = 0;
  r.refill = 4;
  for (let i = 0; i < 20; i++) {
    start(r);
    r.pulses = [false];
    play(r, "Route");
    for (const p of r.players) {
      assert.equal(new Set(p.hand).size, 4);
      assert.ok(
        !p.hand.includes("Repair Pack") && !p.hand.includes("Unstable Battery"),
      );
    }
  }
  r.refill = null;
  start(r);
  for (let round = 2; round <= 6; round++) {
    r.pulses = [false];
    r.players[0].hand = ["Shield"];
    play(r, "Route", "one");
    assert.equal(r.players[0].hand.length, 3);
    assert.equal(r.players[0].hand[0], "Shield");
    assert.equal(r.players[1].hand.length, Math.min(4, (round - 1) * 2));
  }
});

test("battery has two positive outcomes and a real downside, capped at grid maximum", () => {
  for (const roll of [0, 1, 2]) {
    const r = match(["Unstable Battery", "Repair Pack"]);
    const p = r.players[0];
    p.hp = 5;
    assert.ok(
      act(r, p, "Unstable Battery", null, (n) => {
        assert.equal(n, 3);
        return roll;
      }),
    );
    assert.equal(p.hp, roll === 0 ? 4 : 6);
    assert.equal(play(r, "Repair Pack"), false);
  }
});

test("Hard can close out a clear queue using the public counts and a two-item combo", () => {
  const r = match(["Inverter", "Amplifier"], [false, false]);
  r.difficulty = "Hard";
  r.players[1].hp = 2;
  for (let i = 0; i < 3; i++) bot(r, r.players[0]);
  assert.equal(r.phase, "end");
  assert.equal(r.winner, "Host");
});

test("committed routing preserves visual strength through the guest view", () => {
  for (const [pulse, amplified, shield, hp, loss] of [
    [false, true, false, 6, 0],
    [true, false, false, 6, 1],
    [true, true, false, 1, 1],
    [true, true, true, 6, 0],
    [true, true, false, 6, 2],
  ]) {
    const r = match(["Amplifier"], [false, pulse]);
    r.players[1].hp = hp;
    r.players[1].shield = shield;
    if (amplified) assert.ok(play(r, "Amplifier"));
    assert.equal(guestView(r).effect, null);
    assert.ok(play(r, "Route"));
    assert.equal(r.mult, 1);
    assert.deepEqual(readView(guestView(r)).effect, {
      grid: "two",
      surge: pulse,
      amplified,
      loss,
    });
  }
});

test("the pulse clock reaches impact at the end of flight", () => {
  assert.deepEqual(pulseFrame(0, 145, 405, 445), { phase: "charge", t: 0 });
  assert.deepEqual(pulseFrame(145, 145, 405, 445), { phase: "flight", t: 0 });
  assert.deepEqual(pulseFrame(550, 145, 405, 445), { phase: "impact", t: 0 });
  assert.deepEqual(pulseFrame(0, 0, 0, 600), { phase: "impact", t: 0 });
  assert.deepEqual(pulseFrame(1100, 145, 405, 445), { phase: "impact", t: 1 });
  assert.equal(pulseDistance(0), 0);
  assert.equal(pulseDistance(1), 1);
  assert.ok(pulseDistance(0.5) < 0.5);
});


test("match item statistics count deals and successful uses, then reset", () => {
  const r = match(["Spyglass", "Repair Pack"], [false, true]);
  assert.equal(Object.values(r.stats).reduce((sum, entry) => sum + entry.dealt, 0), 4);
  assert.equal(play(r, "Repair Pack"), false);
  assert.deepEqual(r.stats["Repair Pack"].used, [0, 0]);
  assert.ok(play(r, "Spyglass"));
  assert.equal(play(r, "Spyglass"), false);
  assert.deepEqual(r.stats.Spyglass.used, [1, 0]);
  assert.equal(guestView(r).stats, null);
  r.players[1].hp = 1;
  assert.ok(play(r, "Route"));
  assert.deepEqual(readView(guestView(r)).stats.Spyglass.used, [1, 0]);
  start(r);
  assert.deepEqual(r.stats.Spyglass.used, [0, 0]);
});

test("refill items are counted and guest use is attributed to seat two", () => {
  const r = match([], [false]);
  r.players[1].hand = [];
  const before = Object.values(r.stats).reduce((sum, entry) => sum + entry.dealt, 0);
  assert.ok(play(r, "Route"));
  const after = Object.values(r.stats).reduce((sum, entry) => sum + entry.dealt, 0);
  assert.equal(after - before, 4);
  r.players[1].hand = ["Shield"];
  assert.ok(act(r, r.players[1], "Shield"));
  assert.deepEqual(r.stats.Shield.used, [0, 1]);
});

test("lifetime totals persist, deduplicate completed matches and separate shared games", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const r = match();
  r.difficulty = "Hard";
  let data = emptyLifetime();
  assert.equal(recordLifetime(data, r, "one"), data);
  r.phase = "end";
  r.turn = "one";
  r.stats.Spyglass = { dealt: 3, used: [1, 1] };
  data = recordLifetime(data, r, "one");
  assert.deepEqual(data.modes.Hard, { played: 1, wins: 1, losses: 0 });
  assert.deepEqual(data.items.Spyglass, { dealt: 3, used: 2 });
  assert.ok(saveLifetime(storage, data));
  data = loadLifetime(storage);
  assert.equal(recordLifetime(data, r, "one"), data);
  const guest = readView(guestView(r));
  assert.equal(guest.matchId, r.matchId);
  const guestData = recordLifetime(emptyLifetime(), guest, "two");
  assert.deepEqual(guestData.modes.Online, { played: 1, wins: 0, losses: 1 });
  start(r);
  r.shared = true;
  r.phase = "end";
  data = recordLifetime(data, r, "one");
  assert.deepEqual(data.modes["Pass & Play"], { played: 1, wins: 0, losses: 0 });
  assert.deepEqual(lifetimeReport(data).totals, { played: 2, wins: 1, losses: 0 });
  assert.equal(lifetimeReport(data).seen, undefined);
  assert.ok(saveLifetime(storage, emptyLifetime()));
  assert.equal(lifetimeReport(loadLifetime(storage)).totals.played, 0);
});


test("custom presets persist all match settings, validate names and reject invalid storage", async () => {
  const { presetKey, loadPresets, savePresets, validPresetName } = await import("./presets.js");
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const preset = { name: "My custom match", settings: { health: "7", initial: "3", refill: "auto", size: "8", limit: "all", starter: "two", distribution: "variable", difficulty: "Hard" } };
  assert.ok(savePresets(storage, [preset]));
  assert.deepEqual(loadPresets(storage), [preset]);
  assert.equal(validPresetName("classic"), false);
  assert.equal(validPresetName("<img>"), false);
  assert.equal(savePresets(storage, [preset, {...preset, name: "MY CUSTOM MATCH"}]), false);
  assert.equal(savePresets(storage, [{...preset, settings: {...preset.settings, health: "99"}}]), false);
  assert.deepEqual(loadPresets(storage), [preset]);
  assert.ok(savePresets(storage, [{...preset, settings: {...preset.settings, limit: "1"}}]));
  assert.equal(loadPresets(storage)[0].settings.limit, "1");
  assert.ok(savePresets(storage, []));
  assert.deepEqual(loadPresets(storage), []);
  data.set(presetKey, "{broken");
  assert.deepEqual(loadPresets(storage), []);
  assert.equal(savePresets(undefined, [preset]), false);
});


test("variable round compositions preserve both pulse types while balanced is unchanged", () => {
  for (let n = 2; n <= 8; n++) {
    assert.equal(surgeCount(n, "balanced", () => { throw Error("unexpected random draw"); }), Math.ceil(n / 2));
    assert.equal(surgeCount(n), Math.ceil(n / 2));
    let tickets;
    surgeCount(n, "variable", bound => { tickets = bound; return 0; });
    const counts = Array(n + 1).fill(0);
    for (let roll = 0; roll < tickets; roll++) {
      counts[surgeCount(n, "variable", () => roll)]++;
    }
    assert.equal(counts[0], 0);
    assert.equal(counts[n], 0);
    for (let k = 1; k < n; k++) {
      assert.ok(counts[k] > 0);
      assert.equal(counts[k], counts[n - k]);
    }
    if (n === 6) assert.deepEqual(counts, [0, 1, 4, 4, 4, 1, 0]);
  }
  const r = match();
  r.roundSize = 6;
  r.pulseDistribution = "variable";
  r.startItems = r.refill = 0;
  start(r);
  for (let i = 0; i < 12; i++) {
    const view = readView(guestView(r));
    assert.equal(view.pulseDistribution, "variable");
    assert.equal(view.total, 6);
    assert.ok(view.bad >= 1 && view.bad <= 5);
    assert.equal(view.bad, r.pulses.filter(Boolean).length);
    assert.equal(guestView(r).pulses, undefined);
    r.pulses = [false];
    assert.ok(act(r, r.players[0], "Route", "one"));
  }
  r.pulseDistribution = "balanced";
  start(r);
  assert.equal(r.pulses.filter(Boolean).length, 3);
});

test("old saved presets load with balanced distribution", async () => {
  const { cleanPreset, loadPresets } = await import("./presets.js");
  const legacy = { name: "Old preset", settings: {
    health: "6", initial: "2", refill: "auto", size: "auto", limit: "3", starter: "one",
  }};
  assert.equal(cleanPreset(legacy).settings.distribution, "balanced");
  assert.equal(loadPresets({getItem: () => JSON.stringify([legacy])})[0].settings.distribution, "balanced");
  assert.equal(cleanPreset({...legacy, settings: {...legacy.settings, distribution: "unknown"}}), null);
});


test("weighted refills preserve the battery roll and inventory constraints", () => {
  const expected = { Spyglass: 12, Discard: 11, Jammer: 9, Inverter: 9, Steal: 10, Shield: 8, Amplifier: 11, "Repair Pack": 11, Equilibrium: 4, Generator: 2, Spectrum: 5, Delay: 3 };
  const counts = {};
  for (let i = 0; i < 285; i++) {
    const item = drawItem(n => { assert.ok(n === 20 || n === 285); return n === 20 ? 1 : i; });
    counts[item] = (counts[item] ?? 0) + 1;
  }
  for (const [item, weight] of Object.entries(expected)) assert.equal(counts[item], weight * 3);
  assert.equal(drawItem(() => 0), "Unstable Battery");
  let size;
  drawItem(n => { size = n; return 0; }, ["Shield", "Unstable Battery"], ["Spyglass"], []);
  assert.equal(size, 285 - 16 - 12);
  for (let i = 0; i < 1; i++) {
    const item = drawItem(n => n - 1, ["Shield", "Shield", "Unstable Battery"], [], ["Repair Pack"], 1);
    assert.ok(!["Shield", "Unstable Battery", "Repair Pack"].includes(item));
  }
});


test("host waiting room expires after thirty minutes, not five", { timeout: 3000 }, async (t) => {
  const realTimeout = globalThis.setTimeout;
  let expire;
  t.mock.method(globalThis, "setTimeout", (fn, ms, ...args) => {
    if (ms === 30 * 60 * 1000) {
      expire = fn;
      return realTimeout(() => {}, ms);
    }
    return realTimeout(fn, ms, ...args);
  });
  t.mock.method(globalThis, "fetch", async (url, { signal }) =>
    new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(Error("closed")), { once: true }),
    ),
  );
  const ready = Promise.withResolvers(), ended = Promise.withResolvers();
  const host = relayRoom("ABCD2345EFGH", true, {
    ready: ready.resolve,
    error: ended.resolve,
  });
  t.after(() => host.close());
  await ready.promise;
  assert.equal(typeof expire, "function");
  expire();
  assert.match(await ended.promise, /30 minutes/);
  assert.equal(host.send({ type: "ping" }), false);
});

test("completed timeline records rounds, repeated control, shields, item power and combinations", () => {
  const r = match([], [true, true, false, true]);
  r.max = 3;
  r.difficulty = "Hard";
  start(r);
  r.pulses = [true, false, true, true];
  r.players[0].hand = ["Shield", "Repair Pack", "Spyglass"];
  r.players[1].hand = ["Amplifier"];
  beginHistory(r, 0);
  const one = r.players[0],
    two = r.players[1];
  assert.equal(act(r, two, "Amplifier"), false);
  assert.ok(act(r, one, "Shield"));
  assert.ok(act(r, one, "Route", "one"));
  assert.ok(act(r, two, "Amplifier"));
  assert.ok(act(r, two, "Route", "one"));
  assert.ok(act(r, one, "Repair Pack"));
  assert.ok(act(r, one, "Spyglass"));
  assert.ok(act(r, one, "Route", "two"));
  assert.ok(act(r, two, "Route", "one"));
  assert.deepEqual(
    r.history.events.filter((e) => e.kind === "round").map((e) => e.round),
    [1, 2],
  );
  r.pulses = [false, true];
  assert.ok(act(r, one, "Route", "one"));
  const record = r.history;
  assert.ok(validHistory(record));
  assert.deepEqual(
    record.events
      .filter((e) => e.kind === "pulse")
      .map((e) => [e.turn, e.actor, e.target, e.surge, e.blocked, e.loss]),
    [
      [1, 0, 0, true, true, 0],
      [2, 1, 0, true, false, 2],
      [3, 0, 1, false, false, 0],
      [4, 1, 0, true, false, 1],
      [5, 0, 0, true, false, 1],
    ],
  );
  const result = analyzeHistory(record);
  assert.equal(result.turns, 5);
  assert.equal(result.rounds, 2);
  assert.deepEqual(result.final, [0, 3]);
  assert.deepEqual(result.players[0], {
    items: { Shield: 1, "Repair Pack": 1, Spyglass: 1 },
    clear: 0,
    surge: 4,
    restored: 1,
    lost: 4,
    blocks: 1,
    turns: 3,
    combos: { "Repair Pack → Spyglass": 1 },
  });
  assert.equal(result.players[1].clear, 1);
  assert.deepEqual(result.progression[0], [3, 3]);
  assert.deepEqual(result.progression.at(-1), [0, 3]);
  assert.equal(filterEvents(record, "yours", 1).length, 3);
  assert.equal(filterEvents(record, "items", 0).length, 4);
  assert.equal(outcome(record), "defeat");
  assert.ok(!JSON.stringify(record).includes('"peek"'));
});

test("retrospective records include discarded results and retained control without exposing scans", () => {
  const r = match();
  r.difficulty = "Medium";
  r.max = 2;
  start(r);
  r.pulses = [true, true, false, false];
  r.players[0].hand = ["Discard", "Spyglass"];
  beginHistory(r, 0);
  assert.ok(play(r, "Discard"));
  assert.equal(r.history.events[1].discarded, false);
  assert.equal(r.players[0].peek, false);
  assert.ok(play(r, "Route", "one"));
  assert.equal(r.history.events[2].next, 0);
  assert.equal(r.history.events[3].kind, "turn");
  assert.ok(play(r, "Route", "two"));
  assert.ok(act(r, r.players[1], "Route", "two"));
  assert.ok(validHistory(r.history));
  assert.equal(filterEvents(r.history, "pulses", 0).length, 4);
  const view = guestView(r);
  assert.equal(view.history, undefined);
  assert.equal(view.pulses, undefined);
});

function completed({
  mode = "solo",
  difficulty = "Easy",
  winner = 0,
  id = 1,
  at = 1000,
} = {}) {
  const r = match();
  Object.assign(r, {
    max: 1,
    difficulty,
    shared: mode === "shared",
    online: mode === "online",
    firstTurn: "one",
  });
  start(r);
  r.matchId = id.toString(16).padStart(32, "0");
  r.pulses = [false, true];
  beginHistory(r, at);
  assert.ok(
    captureAction(
      r,
      r.players[0],
      "Route",
      winner === 0 ? "two" : "one",
      () => {
        r.players[1 - winner].hp = 0;
        r.effect = {
          grid: winner === 0 ? "two" : "one",
          surge: true,
          amplified: false,
          loss: 1,
        };
        r.phase = "end";
        r.turn = winner === 0 ? "one" : "two";
        return true;
      },
      () => at + 1100,
    ),
  );
  assert.ok(validHistory(r.history));
  return r.history;
}

function historyStorage() {
  const entries = new Map();
  return {
    getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v),
    removeItem: (k) => entries.delete(k),
  };
}

test("detailed storage survives reload, deduplicates, caps history, and preserves other storage", () => {
  const store = historyStorage();
  store.setItem("dead-relay.lifetime.v1", "legacy statistics");
  store.setItem("dead-relay.presets.v1", "legacy presets");
  const h = historyStore(store);
  for (let i = 1; i <= historyLimit + 5; i++)
    assert.ok(h.add(completed({ id: i, at: i })));
  assert.ok(h.add(completed({ id: historyLimit + 5, at: 1000 })));
  const reloaded = historyStore(store);
  assert.equal(reloaded.list().length, historyLimit);
  assert.equal(
    reloaded.list()[0].id,
    (historyLimit + 5).toString(16).padStart(32, "0"),
  );
  assert.equal(reloaded.list().at(-1).startedAt, 6);
  assert.ok(reloaded.remove(reloaded.list()[0].id));
  assert.equal(historyStore(store).list().length, historyLimit - 1);
  assert.ok(reloaded.clear());
  assert.deepEqual(historyStore(store).list(), []);
  assert.equal(store.getItem("dead-relay.lifetime.v1"), "legacy statistics");
  assert.equal(store.getItem("dead-relay.presets.v1"), "legacy presets");
});

test("blocked, full or corrupt storage leaves verified session records available", () => {
  const storage = historyStorage();
  storage.setItem(historyKey, "{bad json");
  assert.deepEqual(historyStore(storage).list(), []);
  for (const backing of [
    null,
    {
      ...storage,
      setItem() {
        throw Error("full");
      },
    },
  ]) {
    const h = historyStore(backing);
    const record = completed();
    assert.equal(h.add(record), false);
    assert.equal(h.add(record), false);
    assert.ok(h.temporary(record.id));
    assert.deepEqual(h.list(), [record]);
    assert.ok(h.remove(record.id));
    assert.deepEqual(h.list(), []);
  }
});

test("filters and streaks derive from retained matches, with Pass & Play outside personal results", () => {
  const records = [
    completed({ id: 1, at: 1, winner: 0 }),
    completed({ id: 2, at: 2, winner: 0, difficulty: "Hard" }),
    completed({ id: 3, at: 3, winner: 1, mode: "online" }),
    completed({ id: 4, at: 4, winner: 0, mode: "shared" }),
    completed({ id: 5, at: 5, winner: 1 }),
  ];
  assert.deepEqual(
    filterHistory(records, {
      mode: "solo",
      difficulty: "Easy",
      result: "defeat",
    }).map((r) => r.startedAt),
    [5],
  );
  assert.deepEqual(
    filterHistory(records, { result: "victory", date: "oldest" }).map(
      (r) => r.startedAt,
    ),
    [1, 2],
  );
  const s = detailedStats(records);
  assert.deepEqual(
    [s.personal, s.streak, s.longestWin, s.longestLoss, s.duration, s.rounds],
    [4, -2, 2, 2, 1100, 1],
  );
  assert.deepEqual(s.rates, [100, 100, 67, 50]);
  assert.deepEqual(s.byDifficulty.map(row => [row.name, row.count, row.rounds]),
    [["Easy", 2, 1], ["Medium", 0, null], ["Hard", 1, 1]]);
});

test("online history packets require the matching completed state and validate the guest perspective", () => {
  const record = completed({ mode: "online", winner: 1 });
  const packets = historyPackets(record);
  assert.ok(packets.length);
  const onlineEnd = {
    phase: "end",
    matchId: record.id,
    turn: "two",
    players: [{ hp: 0 }, { hp: 1 }],
  };
  const receiver = historyReceiver();
  receiver.expect({ ...onlineEnd, phase: "play" }, packets.length);
  assert.equal(receiver.accept(packets[0]), null);
  receiver.expect({ ...onlineEnd, matchId: "f".repeat(32) }, packets.length);
  assert.equal(receiver.accept(packets[0]), null);
  receiver.expect(onlineEnd, packets.length);
  assert.equal(receiver.accept({ ...packets[0], part: 2 }), null);
  assert.deepEqual(
    packets.reduce((result, p) => receiver.accept(p) ?? result, null),
    { ...record, perspective: 1 },
  );
  assert.equal(receiver.accept(packets[0]), null);
  receiver.expect({ ...onlineEnd, turn: "one" }, packets.length);
  assert.equal(
    packets.reduce((result, p) => receiver.accept(p) ?? result, null),
    null,
  );
  assert.deepEqual(historyPackets({ ...record, endedAt: null }), []);
  assert.equal(validHistory({ ...record, players: ["<img>", "Guest"] }), false);
});

test("long completed matches use bounded relay packets and store after a rematch without duplicates", () => {
  const r = match();
  r.difficulty = "Hard";
  r.online = true;
  r.max = 12;
  start(r);
  r.pulses = [true, true, true, false, false, false, false, false];
  beginHistory(r);
  for (let i = 0; i < 120 && r.phase === "play"; i++) {
    const p = r.players.find((p) => p.id === r.turn);
    if (i % 5 === 0 && r.pulses.length > 1 && !r.used.includes("Discard")) {
      p.hand.push("Discard");
      act(r, p, "Discard");
    }
    act(r, p, "Route", r.turn === "one" ? "two" : "one");
  }
  assert.ok(validHistory(r.history));
  const first = r.history;
  const store = historyStore(historyStorage());
  assert.ok(store.add(first));
  assert.ok(store.add(first));
  const parts = historyPackets(first);
  assert.ok(parts.length > 1);
  assert.ok(
    parts.every(
      (packet) =>
        new TextEncoder().encode(JSON.stringify(packet)).length < 8272,
    ),
  );
  const receiver = historyReceiver();
  receiver.expect(
    { phase: "end", matchId: r.matchId, turn: r.turn, players: r.players },
    parts.length,
  );
  assert.deepEqual(
    parts.reduce((last, part) => receiver.accept(part) ?? last, null),
    { ...first, perspective: 1 },
  );
  start(r);
  beginHistory(r);
  assert.notEqual(r.history.id, first.id);
  assert.equal(r.history.events.length, 1);
  assert.equal(store.list().length, 1);
});

test("the byte budget evicts an older large record without truncating newer events", () => {
  const r = match();
  Object.assign(r, { max: 1, difficulty: "Hard", roundSize: 4, refill: 0 });
  start(r);
  r.pulses = [true, false, true, false];
  beginHistory(r, 1000);
  for (let i = 0; i < 730; i++) {
    for (const p of r.players) {
      assert.ok(act(r, p, "Route", p.id));
      p.hand = ["Shield"];
      assert.ok(act(r, p, "Shield"));
      assert.ok(act(r, p, "Route", p.id));
    }
    r.pulses = [true, false, true, false];
  }
  r.pulses = [false, true, false, true];
  assert.ok(play(r, "Route", "two"));
  assert.ok(validHistory(r.history));
  const newer = { ...r.history, id: "f".repeat(32), endedAt: r.history.endedAt + 1 };
  const disk = historyStorage();
  const store = historyStore(disk);
  assert.ok(store.add(r.history));
  assert.ok(store.add(newer));
  assert.deepEqual(store.list().map(row => row.id), [newer.id]);
  assert.equal(store.list()[0].events.length, newer.events.length);
  assert.ok(disk.getItem(historyKey).length <= 1_000_000);
});

test("replay reconstructs shield, items, combinations, power, rounds and final result from version-one history", () => {
  const r = match();
  Object.assign(r, { max: 3, difficulty: "Hard", firstTurn: "one" });
  start(r);
  r.pulses = [true, false, true, true];
  r.players[0].hand = ["Shield", "Repair Pack", "Spyglass"];
  r.players[1].hand = ["Amplifier"];
  beginHistory(r, 0);
  const [host, guest] = r.players;
  assert.ok(act(r, host, "Shield"));
  assert.ok(act(r, host, "Route", "one"));
  assert.ok(act(r, guest, "Amplifier"));
  assert.ok(act(r, guest, "Route", "one"));
  assert.ok(act(r, host, "Repair Pack"));
  assert.ok(act(r, host, "Spyglass"));
  assert.ok(act(r, host, "Route", "two"));
  assert.ok(act(r, guest, "Route", "one"));
  r.pulses = [false, true];
  assert.ok(act(r, host, "Route", "one"));
  const recorded = JSON.parse(JSON.stringify(r.history));
  assert.ok(validHistory(recorded));
  const t = buildReplay(recorded);
  assert.equal(t.frames.length, recorded.events.length + 1);
  assert.deepEqual(t.frames[0].power, [3, 3]);
  assert.deepEqual(t.frames[0].shields, [false, false]);
  assert.deepEqual(t.frames[2].shields, [true, false]);
  assert.ok(t.frames[3].event.blocked);
  assert.deepEqual(t.frames[3].shields, [false, false]);
  assert.equal(t.frames[5].mult, 2);
  assert.ok(t.frames[6].event.amplified);
  assert.deepEqual(t.frames[6].power, [1, 3]);
  const combo = t.frames.find((row) => row.combo.length === 2);
  assert.deepEqual(combo.combo, ["Repair Pack", "Spyglass"]);
  assert.deepEqual(combo.power, [2, 3]);
  assert.deepEqual(
    t.rounds.map((i) => t.frames[i].round),
    [1, 1, 2],
  );
  assert.equal(t.frames.at(-1).winner, 1);
  assert.deepEqual(t.frames.at(-1).power, [0, 3]);
  assert.deepEqual(t.frames.at(-1).power, recorded.events.at(-1).power);
  assert.deepEqual(recorded, r.history);
  assert.equal(replaySeats(recorded, combo, 0)[0].power, 2);
  assert.deepEqual(
    replaySeats(recorded, combo, 1).map((p) => [p.id, p.near, p.power]),
    [
      [1, true, 3],
      [0, false, 2],
    ],
  );
});

test("replay seeks immediately in both directions, including action and round boundaries", () => {
  const track = buildReplay(completed());
  const paints = [];
  const p = replayController(track, {
    paint: (_, state) => paints.push(state.index),
    animate: () => assert.fail("Seeking must not animate"),
  });
  p.show();
  p.seek(1000);
  assert.equal(p.index, track.frames.length - 1);
  p.step(-1);
  assert.equal(track.frames[p.index].event.kind, "pulse");
  p.seek(-100);
  assert.equal(p.index, 0);
  p.step(1, true);
  assert.equal(p.index, 0);
  p.step(1);
  assert.equal(track.frames[p.index].event.kind, "pulse");
  p.seek(1);
  assert.deepEqual(paints, [0, 3, 2, 0, 2, 1]);
  p.dispose();
});

const flushReplay = () => new Promise(setImmediate);

test("rapid seek, pause, speed changes and disposal cancel old effects without advancing twice", async () => {
  const track = buildReplay(completed());
  const pending = [];
  let running = 0,
    peak = 0;
  const p = replayController(track, {
    paint() {},
    animate(frame, speed, signal, arrive) {
      running++;
      peak = Math.max(peak, running);
      return new Promise((resolve) => {
        signal.addEventListener("abort", () => running--, { once: true });
        pending.push({
          speed,
          signal,
          arrive,
          finish: () => {
            if (!signal.aborted) running--;
            resolve();
          },
        });
      });
    },
  });
  p.play();
  p.seek(2);
  p.seek(0);
  p.play();
  await flushReplay();
  assert.deepEqual(
    pending.map((x) => x.speed),
    [1],
  );
  p.setSpeed(0.5);
  p.setSpeed(2);
  await flushReplay();
  assert.deepEqual(
    pending.map((x) => x.speed),
    [1, 2],
  );
  assert.ok(pending[0].signal.aborted);
  pending[0].arrive();
  pending[0].finish();
  assert.equal(p.index, 0);
  p.setSpeed(4);
  await flushReplay();
  assert.equal(pending[2].speed, 4);
  pending[2].arrive();
  pending[2].arrive();
  assert.equal(p.index, 1);
  p.pause();
  assert.ok(!p.playing);
  assert.ok(pending[2].signal.aborted);
  p.seek(3);
  pending[2].finish();
  await flushReplay();
  assert.equal(p.index, 3);
  assert.equal(peak, 1);
  p.play();
  await flushReplay();
  assert.equal(p.index, 0);
  p.dispose();
  assert.ok(pending.at(-1).signal.aborted);
  pending.at(-1).arrive();
  assert.equal(p.index, 0);
});

test("replay completes and restarts from existing history without updating any record or lifetime totals", async () => {
  const storage = historyStorage();
  storage.setItem("dead-relay.lifetime.v1", "earlier statistics");
  const stored = historyStore(storage);
  assert.ok(stored.add(completed({ mode: "online" })));
  const before = storage.getItem(historyKey);
  const record = stored.list()[0];
  const t = buildReplay(record);
  const visited = [];
  const p = replayController(t, {
    paint() {},
    animate(frame, _, __, arrive) {
      visited.push(frame.event.kind);
      arrive();
    },
  });
  p.play();
  await flushReplay();
  assert.equal(p.index, t.frames.length - 1);
  assert.equal(p.playing, false);
  assert.deepEqual(visited, ["round", "pulse", "end"]);
  p.restart();
  assert.equal(p.index, 0);
  await flushReplay();
  assert.deepEqual(visited, ["round", "pulse", "end", "round", "pulse", "end"]);
  assert.equal(storage.getItem(historyKey), before);
  assert.equal(storage.getItem("dead-relay.lifetime.v1"), "earlier statistics");
  p.dispose();
});

test("opponent selection, personalities and presets preserve defaults and legal choices", () => {
  assert.equal(opponentId(undefined), "echo");
  assert.equal(
    selectOpponent("random", (n) => n - 1),
    "apex",
  );
  assert.equal(selectOpponent("unrecognised"), "echo");
  const settings = {
    health: "6",
    initial: "2",
    refill: "auto",
    size: "auto",
    limit: "3",
    starter: "one",
    distribution: "balanced",
  };
  assert.deepEqual(cleanPreset({ name: "Earlier", settings }), {
    name: "Earlier",
    settings,
  });
  assert.equal(
    cleanPreset({
      name: "Random selection",
      settings: { ...settings, opponent: "random" },
    }).settings.opponent,
    "random",
  );
  assert.equal(
    cleanPreset({
      name: "Cipher trials",
      settings: { ...settings, opponent: "cipher" },
    }).settings.opponent,
    "cipher",
  );
  const state = {
    risk: 0.5,
    uncertain: true,
    known: false,
    shield: false,
    missing: 1,
    used: 0,
    rivalShield: false,
    mult: 1,
    power: 3,
    difficulty: "Medium",
  };
  assert.deepEqual(preferredItems("echo", state), []);
  assert.deepEqual(preferredItems("bastion", state), ["Shield", "Repair Pack"]);
  assert.deepEqual(preferredItems("flux", state), ["Inverter"]);
  assert.deepEqual(preferredItems("cipher", state), ["Spyglass", "Discard"]);
  assert.deepEqual(preferredItems("cipher", { ...state, risk: 0.65 }), [
    "Discard",
    "Spyglass",
  ]);
  assert.deepEqual(preferredItems("apex", { ...state, risk: 1 }), [
    "Amplifier",
    "Jammer",
  ]);
  assert.equal(
    routePreference("bastion", state, () => 0),
    true,
  );
  assert.equal(
    routePreference("flux", state, () => 0),
    false,
  );
  assert.equal(
    routePreference("flux", { ...state, uncertain: false, risk: 1 }, () => 0),
    null,
  );
});

test("each opponent plays all three difficulties using the ordinary action engine", () => {
  for (const id of Object.keys(opponents))
    for (const difficulty of ["Easy", "Medium", "Hard"]) {
      for (let run = 0; run < 5; run++) {
        const r = match();
        Object.assign(r, {
          max: 3,
          difficulty,
          opponent: id,
          firstTurn: "one",
        });
        start(r);
        beginHistory(r);
        for (let i = 0; i < 600 && r.phase === "play"; i++) {
          const p = r.players.find((x) => x.id === r.turn);
          bot(r, p);
        }
        assert.equal(r.phase, "end", id + " " + difficulty);
        assert.ok(
          validHistory(r.history),
          id + " " + difficulty + " generated invalid actions",
        );
        assert.equal(r.history.opponent, id);
        const usage = new Map();
        for (const e of r.history.events.filter((e) => e.kind === "item")) {
          const names = usage.get(e.turn) ?? new Set();
          assert.equal(names.has(e.item), false);
          names.add(e.item);
          usage.set(e.turn, names);
          assert.ok(
            names.size <= (difficulty === "Easy" ? 1 : 3),
            id + " exceeded the difficulty or item limit",
          );
        }
      }
    }
});

test("personalities use public composition and their own scan, never hidden pulse order", () => {
  for (const id of Object.keys(opponents))
    for (const difficulty of ["Easy", "Medium", "Hard"]) {
      function opening(pulses) {
        const r = match();
        Object.assign(r, {
          max: 4,
          difficulty,
          opponent: id,
          firstTurn: "one",
        });
        start(r);
        r.pulses = pulses;
        r.players[0].hand = ["Inverter", "Shield", "Spyglass", "Amplifier"];
        r.players[1].hand = ["Repair Pack"];
        r.players[1].peek = !pulses.at(-1);
        bot(r, r.players[0], () => 0);
        return [r.item?.name, r.effect?.grid];
      }
      assert.deepEqual(
        opening([true, false, true, false]),
        opening([false, true, false, true]),
        id + " " + difficulty,
      );
    }
});

test("lifetime opponent rows migrate pre-roster solo totals and stay in sync without duplicates", () => {
  const backing = historyStorage();
  backing.setItem(
    "dead-relay.lifetime.v1",
    JSON.stringify({
      version: 1,
      modes: {
        Easy: { played: 3, wins: 2 },
        Hard: { played: 2, wins: 0 },
        Online: { played: 6, wins: 1 },
      },
      items: {},
      seen: [],
    }),
  );
  const migrated = loadLifetime(backing);
  assert.deepEqual(migrated.opponents.echo, { played: 5, wins: 2, losses: 3 });
  assert.equal(migrated.opponents.cipher.played, 0);
  const r = match();
  Object.assign(r, { max: 1, difficulty: "Hard", opponent: "cipher" });
  start(r);
  r.pulses = [false, true];
  assert.ok(play(r, "Route", "two"));
  const added = recordLifetime(migrated, r, "one");
  assert.deepEqual(added.opponents.cipher, { played: 1, wins: 1, losses: 0 });
  assert.deepEqual(added.opponents.echo, migrated.opponents.echo);
  assert.equal(added.modes.Hard.wins, 1);
  assert.equal(recordLifetime(added, r, "one"), added);
  assert.ok(saveLifetime(backing, added));
  assert.deepEqual(loadLifetime(backing).opponents, added.opponents);
});

test("opponent history filters include legacy Echo and replay keeps the resolved identity", () => {
  const older = completed();
  delete older.opponent;
  const apex = { ...completed({ id: 2 }), opponent: "apex" };
  const online = completed({ mode: "online", id: 3 });
  assert.ok(validHistory(older));
  assert.ok(validHistory(apex));
  assert.equal(validHistory({ ...apex, opponent: "unknown" }), false);
  assert.equal(validHistory({ ...online, opponent: "apex" }), false);
  assert.deepEqual(filterHistory([older, apex, online], { opponent: "echo" }), [
    older,
  ]);
  assert.deepEqual(filterHistory([older, apex, online], { opponent: "apex" }), [
    apex,
  ]);
  assert.equal(opponentId(apex.opponent), "apex");
  assert.deepEqual(
    buildReplay(apex).frames.at(-1).power,
    apex.events.at(-1).power,
  );
});


test("random rematches draw again while fixed and non-solo matches keep their opponent", () => {
  const r = {
    phase: "end", opponentChoice: "random", opponent: "echo",
    difficulty: "Hard",
    players: [{ name: "Cipher" }, { name: "Echo" }],
  };
  rerollOpponent(r, () => 3);
  assert.equal(r.opponent, "cipher");
  assert.equal(r.players[1].name, "Cipher Unit");
  assert.equal(r.difficulty, "Hard");
  rerollOpponent(r, () => 3);
  assert.equal(r.opponent, "cipher");
  rerollOpponent(r, () => 4);
  assert.equal(r.players[1].name, "Apex");
  for (const settings of [
    { opponentChoice: "apex" }, { shared: true }, { online: true },
    { phase: "play" }, { phase: undefined },
  ]) {
    const fixed = { ...r, ...settings, players: r.players.map(p => ({ ...p })) };
    const before = JSON.stringify(fixed);
    rerollOpponent(fixed, () => assert.fail("Unexpected reroll"));
    assert.equal(JSON.stringify(fixed), before);
  }
  assert.equal(opponentName("echo", "ECHO"), "Static");
});

test("AI observation is independent of hidden queue order, rival items and rival scans", () => {
  const a = match(["Shield", "Spyglass"], [true, false, true, false]);
  const b = match(["Shield", "Spyglass"], [false, true, false, true]);
  a.players[1].hand = ["Amplifier", "Repair Pack"];
  b.players[1].hand = ["Discard", "Steal"];
  a.players[1].peek = true;
  b.players[1].peek = false;
  const own = observe(a, a.players[0]),
    other = observe(b, b.players[0]);
  assert.deepEqual(own, other);
  assert.deepEqual(evaluate(own), evaluate(other));
  a.players[0].peek = false;
  assert.equal(rawSurgeChance(observe(a, a.players[0])), 0);
  assert.equal(rawSurgeChance(other), 0.5);
  own.hand.pop();
  own.used.push("Jammer");
  assert.equal(a.players[0].hand.length, 2);
  assert.deepEqual(a.used, []);
});

test("item forecasts preserve conditional counts and recovery probabilities", () => {
  const r = match(["Discard", "Unstable Battery"], [true, true, false]);
  const actor = r.players[0];
  actor.hp = 3;
  const state = observe(r, actor);
  const discard = itemOutcomes(state, "Discard");
  assert.equal(discard.length, 3);
  assert.ok(
    discard.every(
      ({ next }) => next.total === 2 && typeof next.peek === "boolean",
    ),
  );
  assert.ok(
    Math.abs(
      discard.reduce(
        (sum, row) => sum + row.weight * Number(row.next.peek),
        0,
      ) -
        2 / 3,
    ) < 1e-12,
  );
  assert.deepEqual(
    itemOutcomes(state, "Unstable Battery").map(({ next, weight }) => [
      next.hp,
      weight,
    ]),
    [
      [5, 2 / 3],
      [2, 1 / 3],
    ],
  );
  actor.peek = false;
  const known = itemOutcomes(observe(r, actor), "Discard");
  assert.deepEqual(
    known.map(({ next, weight }) => [next.surges, next.peek, weight]),
    [[2, true, 1]],
  );
});

test("AI enumerates only actions accepted by the game, subject to its difficulty limit", () => {
  const hands = [
    ["Jammer", "Inverter", "Amplifier", "Shield"],
    ["Steal", "Spyglass", "Discard", "Unstable Battery"],
    ["Repair Pack", "Amplifier", "Shield", "Jammer"],
  ];
  for (const opponent of Object.keys(opponents))
    for (const difficulty of Object.keys(difficulties)) {
      for (const hand of hands)
        for (const used of [[], ["Jammer"], ["Shield"], ["Repair Pack"]]) {
          const r = match([...hand], [false, true, true, false]);
          const actor = r.players[0];
          actor.hp = 3;
          r.players[1].hand = ["Spyglass"];
          Object.assign(r, { opponent, difficulty, used, itemLimit: 3 });
          const view = observe(r, actor);
          const allowed = legalActions(view, difficulties[difficulty]);
          for (const action of allowed) {
            const copy = structuredClone(r);
            assert.equal(
              act(
                copy,
                copy.players[0],
                action.name,
                action.target === "self" ? "one" : "two",
                () => 1,
              ),
              true,
            );
          }
          const choice = decide(view, () => 512);
          assert.ok(
            allowed.some(
              (action) =>
                action.name === choice.name && action.target === choice.target,
            ),
          );
          assert.ok(evaluate(view).nodes <= (difficulties[difficulty].planningNodes ?? difficulties[difficulty].nodes));
        }
    }
});

test("resource evaluation saves redundant items and uses guaranteed recovery", () => {
  const m = match(["Amplifier", "Repair Pack", "Shield"], [false, false]);
  const actor = m.players[0];
  m.difficulty = "Hard";
  actor.shield = true;
  actor.peek = false;
  assert.deepEqual(
    decide(observe(m, actor), () => 512),
    { name: "Route", target: "self" },
  );
  actor.hp = 1;
  assert.equal(decide(observe(m, actor), () => 512).name, "Repair Pack");
  const risk = match([], [true, true]);
  risk.players[0].hp = 1;
  assert.deepEqual(
    decide(observe(risk, risk.players[0]), () => 512),
    { name: "Route", target: "rival" },
  );
});

test("personality tuning is independent of difficulty and affects decisions", () => {
  const m = match(
    ["Shield", "Spyglass", "Jammer", "Inverter"],
    [false, false, true, true],
  );
  m.players[0].hp = 2;
  const scores = Object.keys(opponents).map((opponent) => {
    Object.assign(m, { opponent, difficulty: "Medium" });
    const { scores, nodes } = evaluate(observe(m, m.players[0]));
    assert.ok(nodes <= difficulties.Medium.planningNodes);
    assert.ok(scores.every((row) => Number.isFinite(row.score)));
    return JSON.stringify(scores);
  });
  assert.equal(new Set(scores).size, 5);
});

test("seeded simulation is reproducible and leaves browser state alone", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const touched = [];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem(key) {
        touched.push(key);
      },
      setItem(key) {
        touched.push(key);
      },
    },
  });
  try {
    const settings = settingsFor("full", {
      pulseDistribution: "variable",
      itemLimit: "unlimited",
      firstTurn: "random",
    });
    const competitors = [variants[2], variants[11]];
    const withoutTiming = ({ times, ...rest }) => rest;
    for (let seed = 0; seed < 30; seed++) {
      const a = withoutTiming(simulateMatch(competitors, settings, seed));
      const b = withoutTiming(simulateMatch(competitors, settings, seed));
      assert.deepEqual(a, b);
      assert.ok(a.winner === 0 || a.winner === 1);
      assert.deepEqual(a.invalid, [0, 0]);
      assert.equal(
        a.actions,
        a.turns +
          Object.values(a.items[0]).reduce((x, y) => x + y, 0) +
          Object.values(a.items[1]).reduce((x, y) => x + y, 0),
      );
    }
    assert.deepEqual(touched, []);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  }
});

test("seat-swapped benchmarks account for each result and separate the difficulty tiers", () => {
  const settings = settingsFor("classic");
  assert.equal(pairings("round-robin").length, 105);
  assert.equal(pairings("baseline").length, 15);
  assert.throws(() => settingsFor("quick", { max: 0 }));
  // Use enough seat-swapped games to measure difficulty with the wider refill pool.
  const args = { pairs: 260, seed: 85579, settings };
  let mediumWins = 0,
    hardWins = 0;
  for (let index = 0; index < variants.length; index += 3) {
    const [easy, medium, hard] = variants.slice(index, index + 3);
    const a = compare(medium, easy, args),
      b = compare(hard, medium, args);
    for (const result of [a, b]) {
      assert.equal(result.wins + result.losses + result.draws, result.games);
      assert.deepEqual(result.starts, [args.pairs, args.pairs]);
      assert.deepEqual(result.invalid, [0, 0]);
      assert.ok(
        result.winRate >= result.confidence95[0] &&
          result.winRate <= result.confidence95[1],
      );
      assert.equal(result.startWins + result.followWins, result.wins);
      assert.ok(result.averageActions >= result.averageTurns);
      assert.equal(Object.keys(result.items[0]).length, historyItems.length);
    }
    mediumWins += a.winRate;
    hardWins += b.winRate;
  }
  assert.ok(mediumWins / 5 > 0.54);
  assert.ok(hardWins / 5 > 0.51);
});

test("graphics preferences migrate without enabling Ultra and keep explicit choices", () => {
  assert.equal(graphicsQuality(), "High");
  assert.equal(graphicsQuality({ Graphics: false }), "Low");
  assert.equal(graphicsQuality({ Graphics: true, "Low performance": true }), "Low");
  assert.equal(graphicsQuality({ "Graphics quality": "High", "Low performance": true }), "High");
  assert.equal(graphicsQuality({ "Graphics quality": "Ultra" }), "Ultra");
  assert.equal(graphicsQuality({ "Graphics quality": "constructor" }), "High");
  assert.equal(graphicsQuality({ "Graphics quality": { toString: "invalid" } }), "High");
  assert.equal(graphicsPresets.Low.shadow, 0);
  assert.ok(graphicsPresets.Ultra.texture > graphicsPresets.High.texture);
});

test("item cues keep outcomes and stolen identities out of pre-commit frames", () => {
  for (const [name, cue] of Object.entries(itemCues)) {
    assert.ok(cue.ms >= 600 && cue.ms <= 1200);
    const actor = { name, near: true, actor: "Host" };
    const success = { change: 2, stolen: "Shield", detail: "Scan · Surge" };
    const failure = { change: -1, stolen: "Amplifier", detail: "Scan · Clear" };
    assert.deepEqual(
      itemFrame(actor, cue.commit - 0.01, success),
      itemFrame(actor, cue.commit - 0.01, failure),
    );
    assert.equal(
      itemFrame(actor, cue.commit - 0.01, success).outcome,
      undefined,
    );
    assert.equal(itemFrame(actor, cue.commit, success).outcome, success);
  }
  assert.equal(
    receivedItem(["Steal", "Shield"], ["Shield", "Shield"]),
    "Shield",
  );
  assert.equal(receivedItem(["Steal"], ["Steal"]), "Steal");
  assert.equal(receivedItem(["Shield"], ["Shield", "Amplifier"]), undefined);
});

test("item trajectories and signal buffers are finite on both sides at all quality tiers", () => {
  for (const [name, { commit }] of Object.entries(itemCues)) {
    for (const near of [true, false])
      for (const tier of ["Low", "High", "Ultra"]) {
        for (const t of [0, 0.25, 0.5, commit, 0.85, 0.98, 1]) {
          const frame = itemFrame({ name, near }, t, { change: -1 });
          const pose = itemPose(frame, [2, 0, 1], tier === "Low");
          assert.ok(pose.position.every(Number.isFinite));
          let size = 0;
          itemSignals(frame, pose, tier, (a, b, opacity) => {
            size++;
            assert.ok([...a, ...b, opacity].every(Number.isFinite));
          });
          assert.ok(size <= 112);
        }
      }
  }
  for (const near of [true, false]) {
    const start = itemPose(
      itemFrame({ name: "Steal", near }, 0.06, {}),
      [],
      false,
    ).position;
    const end = itemPose(
      itemFrame({ name: "Steal", near }, 0.8, {}),
      [],
      false,
    ).position;
    assert.equal(Math.sign(end[2]), near ? 1 : -1);
    assert.equal(Math.sign(start[2]), -Math.sign(end[2]));
  }
});

test("persistent effects follow the current perspective and replay turn boundaries", () => {
  const view = {
    phase: "play",
    you: "one",
    turn: "two",
    skip: true,
    mult: 2,
    inverted: true,
    players: [
      { id: "one", shield: false },
      { id: "two", shield: true },
    ],
  };
  assert.deepEqual(remainingItems(view), {
    near: false,
    far: true,
    amp: true,
    invert: true,
    jammer: "near",
  });
  assert.deepEqual(remainingItems({ ...view, you: "two" }), {
    near: true,
    far: false,
    amp: true,
    invert: true,
    jammer: "far",
  });
  assert.deepEqual(remainingItems({ ...view, phase: "end" }), {
    near: false,
    far: false,
    amp: false,
    invert: false,
    jammer: null,
  });
  const r = match(["Shield", "Jammer"], [false, true]);
  r.players[1].hp = 1;
  beginHistory(r, 10);
  assert.equal(play(r, "Jammer"), true);
  assert.equal(play(r, "Shield"), true);
  assert.equal(play(r, "Route"), true);
  const replay = buildReplay(r.history);
  assert.equal(
    replay.frames.find((f) => f.event?.item === "Jammer").skip,
    true,
  );
  assert.equal(
    replay.frames.find((f) => f.event?.item === "Shield").skip,
    true,
  );
  assert.equal(
    replay.frames.find((f) => f.event?.kind === "pulse").skip,
    false,
  );
});

test("cached item transforms survive 60 replay activations per item, including seeks and cancellations", async () => {
  const hub = new Group();
  const names = ["Spyglass", "Discard"];
  const models = Object.fromEntries(
    names.map((name) => {
      const body = new Group();
      body.name = name;
      body.position.set(1, 2, 3);
      body.rotation.y = 0.15;
      body.visible = false;
      for (let i = 0; i < 4; i++) {
        const part = new Group();
        part.position.set(i, i + 0.3, -i);
        part.rotation.set(0.2, i * 0.1, -0.3, "ZXY");
        part.scale.set(1, 0.5, 2);
        body.add(part);
      }
      return [name, body];
    }),
  );
  const scene = createItemScene(hub, models, new PointLight());
  const transforms = (body) =>
    [body, ...body.children].map((part) => [
      part.position.toArray(),
      part.rotation.toArray(),
      part.scale.toArray(),
    ]);
  for (const name of names) {
    const initial = transforms(models[name].clone());
    const cue = { name, near: true };
    const track = {
      frames: [{}, { event: { kind: "item", item: name } }],
      actions: [1],
      rounds: [0],
    };
    let finish, animated;
    const replay = replayController(track, {
      paint() {},
      animate(_frame, _speed, signal, arrive) {
        scene.draw(itemFrame(cue, 0.56, {}), "High");
        return new Promise((resolve) => {
          signal.addEventListener(
            "abort",
            () => {
              scene.reset();
              resolve();
            },
            { once: true },
          );
          finish = () => {
            scene.draw(itemFrame(cue, 1, {}), "High");
            scene.draw(null);
            arrive();
            resolve();
          };
        });
      },
    });
    for (let n = 0; n < 60; n++) {
      replay.play();
      await flushReplay();
      const body = hub.getObjectByName(name);
      const pose = transforms(body);
      assert.notDeepEqual(pose.slice(1), initial.slice(1));
      if (n === 0) animated = pose;
      else assert.deepEqual(pose, animated);
      if (n % 3 === 0) replay.seek(1);
      else if (n % 3 === 1) replay.pause();
      else finish();
      await flushReplay();
      assert.equal(replay.playing, false);
      assert.equal(body.visible, false);
      assert.deepEqual(transforms(body), initial);
    }
    replay.dispose();
  }
});

test("round presentation uses public counts and only the visible receiving hand", () => {
  const previous = {
    matchId: "test",
    you: "one",
    hand: ["Shield", "Discard"],
    players: [
      { id: "one", count: 2 },
      { id: "two", count: 3 },
    ],
  };
  const next = {
    ...previous,
    round: 2,
    total: 5,
    bad: 3,
    pulses: [true, false, true, true, false],
    hand: ["Shield", "Discard", "Shield", "Jammer"],
    players: [
      { id: "one", count: 4 },
      { id: "two", count: 4 },
    ],
  };
  assert.deepEqual(roundCue(previous, next), {
    round: 2,
    opening: false,
    clear: 2,
    surge: 3,
    carried: ["Shield", "Discard"],
    deliveries: [
      { name: "Jammer", slot: 2, near: true },
      { slot: 0, near: true },
      { slot: 0, near: false },
    ],
  });
  assert.ok(
    roundCue(previous, { ...next, covered: true }).deliveries.every(
      (item) => !item.name,
    ),
  );
  assert.deepEqual(
    roundCue(previous, {
      ...next,
      players: previous.players,
      hand: previous.hand,
    }).deliveries,
    [],
  );
  assert.equal(roundCue(null, { ...next, round: 1 }).opening, true);
  assert.deepEqual(replayRound({ round: 3, total: 4, surges: 2 }), {
    round: 3,
    opening: false,
    clear: 2,
    surge: 2,
    carried: [],
    deliveries: [],
  });
});

test("round scene reuses and restores presentation meshes across 120 transitions", () => {
  const hub = new Group(),
    part = new Group();
  part.position.set(3, 2, 1);
  const renderer = createRoundScene(hub, { Shield: part });
  const cue = {
    deliveries: [
      { name: "Shield", near: true, slot: 1 },
      { near: false, slot: 1 },
    ],
  };
  const inspect = () => {
    const nodes = [];
    hub.traverse((node) =>
      nodes.push([
        node.uuid,
        node.position.toArray(),
        node.rotation.toArray(),
        node.scale.toArray(),
      ]),
    );
    return nodes;
  };
  renderer.draw(roundFrame(0.72, true), cue, "Ultra");
  const warm = inspect();
  assert.equal(renderer.draw(null), true);
  const rest = inspect();
  assert.notDeepEqual(warm, rest);
  assert.equal(renderer.draw(null), false);
  for (let i = 0; i < 120; i++) {
    renderer.draw(roundFrame(0.72, true), { ...cue }, "Ultra");
    assert.deepEqual(inspect(), warm);
    renderer.draw(null);
    assert.deepEqual(inspect(), rest);
  }
  assert.deepEqual(part.position.toArray(), [3, 2, 1]);
});

test("Random Environment selects all five chambers evenly, can repeat, and leaves explicit choices fixed", () => {
  const ids = Object.keys(environments);
  const counts = Object.fromEntries(ids.map((id) => [id, 0]));
  const randomMatch = { environmentChoice: "random" };
  for (let i = 0; i < 100; i++) {
    const id = rerollEnvironment(randomMatch, (n) => {
      assert.equal(n, 5);
      return i % n;
    });
    counts[id]++;
  }
  assert.deepEqual(Object.values(counts), [20, 20, 20, 20, 20]);
  for (const n of [2, 2, 4, 0])
    assert.equal(
      rerollEnvironment(randomMatch, () => n),
      ids[n],
    );
  assert.equal(
    rerollEnvironment({}, () => 1),
    ids[1],
  );
  for (const id of ids) {
    const fixed = { environmentChoice: id };
    assert.equal(
      rerollEnvironment(fixed, () =>
        assert.fail("Fixed environment consumed a random draw"),
      ),
      id,
    );
    assert.equal(selectEnvironment(id), id);
  }
});

test("environment presets persist without changing older presets", () => {
  const settings = {
    health: "6",
    initial: "2",
    refill: "auto",
    size: "auto",
    limit: "3",
    starter: "one",
    distribution: "balanced",
  };
  const older = { name: "Earlier", settings };
  assert.deepEqual(cleanPreset(older), older);
  const store = historyStorage();
  for (const environment of ["random", ...Object.keys(environments)]) {
    const preset = {
      name: "New preset",
      settings: { ...settings, environment },
    };
    assert.equal(saveEnvironmentPresets(store, [older, preset]), true);
    assert.deepEqual(loadEnvironmentPresets(store), [older, preset]);
  }
  assert.equal(
    cleanPreset({
      ...older,
      settings: { ...settings, environment: "missing" },
    }),
    null,
  );
});

test("the relay and history keep the resolved environment and default omitted data to DR / 07", () => {
  const r = match([], [false, true]);
  r.players[1].hp = 1;
  r.difficulty = "Medium";
  for (const environment of Object.keys(environments)) {
    r.environment = environment;
    assert.equal(readView(guestView(r)).environment, environment);
  }
  const { environment, ...legacyView } = guestView(r);
  assert.equal(readView(legacyView).environment, "dr07");
  assert.throws(
    () => readView({ ...legacyView, environment: "random" }),
    /Invalid game message/,
  );
  beginHistory(r, 1);
  assert.ok(play(r, "Route"));
  assert.equal(r.history.environment, environment);
  assert.ok(validHistory(JSON.parse(JSON.stringify(r.history))));
  const { environment: old, ...legacy } = r.history;
  assert.equal(environmentId(legacy.environment), "dr07");
  assert.ok(validHistory(legacy));
  assert.equal(validHistory({ ...r.history, environment: "unknown" }), false);
});

test("orbital shutters stay attached and restore their parked transforms when the intro ends or is cancelled", (t) => {
  const context = Object.fromEntries(
    "fillRect fillText save restore translate rotate beginPath ellipse stroke arc clip moveTo bezierCurveTo lineTo closePath fill"
      .split(" ")
      .map((method) => [method, () => {}]),
  );
  context.createLinearGradient = context.createRadialGradient = () => ({
    addColorStop() {},
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else delete globalThis.document;
  });
  const scene = new Group();
  const orbital = createEnvironment(scene, "orbital", {
    metal(material) { return material; },
    release() {},
  });
  const rig = scene.getObjectByName("orbital-shutters");
  assert.ok(rig);
  assert.equal(rig.parent, scene.children[0]);
  const shutters = [...rig.children];
  assert.equal(shutters.length, 2);
  const state = () =>
    shutters.map((panel) => [panel.visible, panel.position.toArray()]);
  const parked = [
    [false, [-5.13, 2.78, -9.1]],
    [false, [5.13, 2.78, -9.1]],
  ];
  const starting = { opening: true, chamber: 0.42 };
  const opening = { opening: true, chamber: 0.82 };
  assert.deepEqual(state(), parked);
  orbital.pose(0, "High", starting);
  assert.deepEqual(
    state(),
    [-1, 1].map((side) => [true, [side * (3.55 + 1.58 * 0.42), 2.78, -9.1]]),
  );
  orbital.pose(900, "Ultra", opening);
  assert.deepEqual(
    state(),
    [-1, 1].map((side) => [true, [side * (3.55 + 1.58 * 0.82), 2.78, -9.1]]),
  );
  for (const panel of shutters) {
    assert.equal(panel.parent, rig);
    assert.ok(panel.isMesh && !panel.isInstancedMesh);
  }
  orbital.pose(2400, "High", { opening: true, chamber: 1 });
  assert.deepEqual(state(), parked);
  orbital.pose(30, "High", starting);
  orbital.pose(50, "High", null);
  assert.deepEqual(state(), parked);
  orbital.pose(30, "High", starting, true);
  assert.deepEqual(state(), parked);
  orbital.pose(30, "Low", starting);
  assert.ok(shutters.every((panel) => !panel.visible));
  orbital.pose(30, "High", { opening: false, chamber: 1 });
  assert.deepEqual(state(), parked);
  orbital.dispose();
  assert.equal(scene.children.length, 0);
});

test("all 20 campaign missions use valid independent starting conditions and finish in seeded play", () => {
  assert.equal(chapters.length, 5);
  assert.equal(missions.length, 20);
  assert.equal(new Set(missions.map(mission=>mission.id)).size,20);
  const player={opponent:"echo",difficulty:"Hard",engine:"2.0"};
  for(const mission of missions){
    assert.equal(mission.objectives.length,2);
    assert.ok(mission.initial.power.every(power=>power>0&&power<=mission.config.max));
    assert.ok(mission.initial.hands.every(hand=>hand.length<=4 && hand.every(name=>historyItems.includes(name))));
    const r={...mission.config,players:[{id:"one",name:"Host"},{id:"two",name:"Guest"}]};
    start(r,{random:()=>0,recentOpenings:{},initial:mission.initial,matchId:"1".repeat(32)});
    assert.deepEqual(r.players.map(p=>p.hp),mission.initial.power);
    assert.deepEqual(r.players.map(p=>p.hand),mission.initial.hands);
    assert.equal(r.pulses.length,mission.config.roundSize);
    const result=simulateMatch([player,{opponent:mission.opponent,difficulty:mission.difficulty,engine:"2.0"}],mission.config,11886,false,{initial:mission.initial});
    assert.notEqual(result.winner,null,mission.id);
    assert.deepEqual(result.invalid,[0,0],mission.id);
    assert.ok(validHistory(result.history),mission.id);
  }
  const r=match();
  start(r,{random:()=>0,recentOpenings:{},matchId:"2".repeat(32)});
  assert.deepEqual(r.players.map(p=>[p.hp,p.hand.length]),[[6,2],[6,2]]);
});

test("campaign progression survives reload, validates import and preserves best ratings on retries", () => {
  const storage=historyStorage(), store=campaignStore(storage);
  const failed={stars:0,power:0,rounds:2,routes:3,met:[true,true]};
  const best={stars:3,power:3,rounds:2,routes:3,met:[true,true]};
  assert.equal(store.attempt(missions[1].id),false);
  assert.equal(store.attempt(missions[0].id),true);
  store.finish(missions[0].id,failed);
  assert.equal(unlocked(store.progress,missions[1].id),false);
  for(const mission of missions){
    assert.equal(store.attempt(mission.id),true);
    store.finish(mission.id,{...best,power:Math.min(best.power,mission.config.max)});
  }
  store.attempt(missions[0].id);
  store.finish(missions[0].id,{...best,stars:1,power:4});
  assert.equal(store.progress.results[missions[0].id].attempts,3);
  assert.equal(store.progress.results[missions[0].id].best.stars,3);
  const finished=JSON.parse(JSON.stringify(store.progress));
  assert.deepEqual(campaignStore(storage).progress,finished);
  assert.equal(campaignSummary(finished).stars,60);
  assert.equal(campaignSummary(finished).records.length,5);
  store.reset();
  assert.equal(campaignSummary(store.progress).completed,0);
  assert.equal(store.import({...finished,results:{[missions[5].id]:finished.results[missions[5].id]}}),false);
  assert.equal(store.import({...finished,version:12}),false);
  assert.equal(store.import(finished),true);
  assert.deepEqual(store.progress,finished);
  storage.setItem(campaignKey,"{corrupt");
  assert.equal(campaignSummary(campaignStore(storage).progress).completed,0);
  const blocked=campaignStore({getItem(){throw Error("blocked");},setItem(){throw Error("full");}});
  blocked.attempt(missions[0].id);
  assert.equal(blocked.progress.results[missions[0].id].attempts,1);
  assert.match(blocked.status,/this tab/);
});

test("campaign stars only reward completed objectives and leave ordinary statistics alone", () => {
  const mission=missions.find(entry=>entry.id==="interlock");
  const events=[
    {kind:"item",item:"Shield",actor:0,turn:1,round:1,power:[5,5]},
    {kind:"item",item:"Jammer",actor:0,turn:1,round:1,power:[5,5]},
    {kind:"pulse",actor:0,target:1,turn:1,round:1,power:[5,4]},
    {kind:"pulse",actor:0,target:1,turn:2,round:1,power:[5,3]},
    {kind:"end",actor:0,turn:4,round:2,power:[3,0]},
  ];
  assert.equal(evaluateMission(mission,{winner:0,events}).stars,3);
  assert.equal(evaluateMission(mission,{winner:0,events:events.slice(1)}).stars,2);
  assert.equal(evaluateMission(mission,{winner:0,events:events.slice(3)}).stars,1);
  assert.equal(evaluateMission(mission,{winner:1,events}).stars,0);
  const r=match([], [false,true]);
  r.difficulty=mission.difficulty;
  r.opponent=mission.opponent;
  r.environment=mission.environment;
  r.campaign={chapter:mission.chapter,mission:mission.id};
  r.players[1].hp=1;
  beginHistory(r,1);
  act(r,r.players[0],"Route","two");
  const record=r.history;
  assert.ok(validHistory(record));
  assert.deepEqual(buildReplay(record).frames[0].power,[6,1]);
  assert.equal(record.opponent,"bastion");
  assert.equal(record.environment,"reactor");
  assert.deepEqual(record.campaign.startingKits,[r.players[0].hand,r.players[1].hand]);
  assert.equal(validHistory({...record,campaign:{...record.campaign,startingKits:[["Invalid"],[]]}}),false);
  assert.equal(validHistory({...record,campaign:{...record.campaign,chapter:"invalid"}}),false);
  assert.equal(filterHistory([record],{mode:"campaign"}).length,1);
  assert.equal(filterHistory([record],{mode:"solo"}).length,0);
  assert.equal(detailedStats([record]).count,0);
  const lifetime=emptyLifetime();
  assert.equal(recordLifetime(lifetime,r,"one"),lifetime);
});

test("Equilibrium balances odd and even queues and clears scans without refilling", () => {
  for (const [size, choice, expected] of [[1, 1, null], [2, 0, 1], [5, 0, 2], [5, 1, 3], [10, 1, 5]]) {
    const state = match(["Equilibrium"], Array(size).fill(true));
    state.players[0].peek = true;
    state.players[0].clues = [[1, 1]];
    const used = act(state, state.players[0], "Equilibrium", "two", (n) => choice % n);
    assert.equal(used, expected !== null);
    assert.equal(state.pulses.length, size);
    assert.equal(state.round, 1);
    if (used) {
      assert.equal(state.pulses.filter(Boolean).length, expected);
      assert.equal(state.players[0].peek, null);
      assert.deepEqual(state.players[0].clues, []);
    }
  }
});

test("Generator inserts distinct positions, preserves order and enforces capacity", () => {
  const original = [true, false, false, true, false, true, true, false];
  const state = match(["Generator", "Delay"], [...original]);
  state.players[0].peek = false;
  const choices = [2, 5];
  assert.equal(act(state, state.players[0], "Generator", "two", () => choices.shift()), true);
  assert.equal(state.pulses.length, queueCapacity);
  assert.equal(state.pulses[2], false);
  assert.equal(state.pulses[6], true);
  assert.deepEqual(state.pulses.filter((_, index) => index !== 2 && index !== 6), original);
  assert.equal(state.players[0].peek, null);
  assert.equal(play(state, "Delay"), true);
  assert.equal(state.round, 1);
  assert.equal(state.turn, "one");
  assert.equal(play(match(["Generator"], Array(9).fill(false)), "Generator"), false);

  const paired = match(["Equilibrium", "Generator", "Amplifier"], [true, true]);
  assert.equal(play(paired, "Equilibrium"), true);
  assert.equal(play(paired, "Generator"), true);
  assert.equal(play(paired, "Amplifier"), true);
  assert.equal(paired.pulses.filter(Boolean).length, 2);
});

test("Spectrum and Delay preserve private evidence by position through Spyglass and Discard", () => {
  const current = [true, false, false, true, true];
  const state = match(["Spectrum", "Spyglass", "Delay", "Discard"], [...current]);
  state.itemLimit = Infinity;
  const host = state.players[0];
  assert.equal(play(state, "Spectrum"), true);
  assert.deepEqual(host.clues, [[7, 2]]);
  assert.equal(play(state, "Spyglass"), true);
  assert.equal(play(state, "Delay"), true);
  assert.deepEqual(state.pulses, [true, true, false, false, true]);
  assert.equal(host.peek, null);
  assert.deepEqual(host.clues, [[19, 2], [16, 1]]);
  assert.equal(rawSurgeChance(observe(state, host)), 0.5);
  assert.equal(play(state, "Discard"), true);
  assert.equal(host.peek, false);
  assert.deepEqual(host.clues, [[9, 1], [8, 1]]);
  assert.equal(play(state, "Route", "one"), true);
  assert.deepEqual(host.clues, []);

  for (const pulses of [[true, false], [true, false, true], [true, true, true, true]]) {
    assert.equal(play(match(["Spectrum"], pulses), "Spectrum"), false);
  }
  const replaced = match(["Spyglass", "Spectrum", "Equilibrium"], current);
  assert.equal(play(replaced, "Spyglass"), true);
  assert.equal(play(replaced, "Spectrum"), true);
  assert.equal(play(replaced, "Equilibrium"), true);
  assert.deepEqual(replaced.players[0].clues, []);

  for (const before of ["Inverter", "Amplifier", "Jammer"]) {
    const restrained = match([before, "Delay", "Generator", "Equilibrium"], [...current]);
    assert.equal(play(restrained, before), true);
    for (const after of ["Delay", "Generator", "Equilibrium"]) assert.equal(play(restrained, after), false);
  }
});

test("private Spectrum stays with its owner and public changes survive guest and replay reconstruction", () => {
  const state = match(["Generator"], [false, true, false, true, false]);
  state.online = true;
  state.turn = "two";
  beginHistory(state, 10);
  const [host, guest] = state.players;
  guest.hand = ["Spectrum", "Delay", "Generator"];
  assert.equal(act(state, guest, "Spectrum", "one"), true);
  assert.deepEqual(readView(guestView(state)).clues, [[7, 1]]);
  assert.equal(act(state, guest, "Delay", "one"), true);
  assert.deepEqual(readView(guestView(state)).clues, [[19, 1]]);
  assert.equal(act(state, guest, "Generator", "one", () => 0), true);
  const view = readView(guestView(state));
  assert.deepEqual(view.clues, []);
  assert.equal(view.total, 7);
  assert.equal(view.bad, 3);
  assert.equal("pulses" in guestView(state), false);
  assert.equal(act(state, guest, "Route", "one"), true);
  host.hand = ["Spectrum"];
  assert.equal(play(state, "Spectrum"), true);
  assert.equal("clues" in guestView(state), false);
  assert.equal(guestView(state).peek, null);
  assert.ok(state.history.events.every((event) => !("clues" in event) && !("peek" in event)));
  const frames = buildReplay(state.history).frames;
  assert.equal(frames.find((frame) => frame.event?.item === "Generator").total, 7);
  assert.equal(frames.find((frame) => frame.event?.item === "Generator").surges, 3);
  assert.equal(frames.at(-1).total, 6);
  assert.deepEqual(readView({ ...guestView(state), turn: "two", clues: [[1024, 2]] }).clues, []);
});

test("AI uses legitimate Spectrum probabilities and can redirect a known Clear with Delay", () => {
  const state = match(["Delay", "Spectrum"], [true, true, false]);
  state.players[1].hp = 1;
  const host = state.players[0];
  host.peek = false;
  state.difficulty = "Hard";
  state.opponent = "echo";
  assert.deepEqual(decide(observe(state, host), () => 0), { name: "Delay", target: null });

  const a = match(["Spectrum", "Spyglass"], [true, false, true, false, false]);
  const b = match(["Spectrum", "Spyglass"], [false, true, false, true, false]);
  for (const r of [a, b]) {
    r.players[0].clues = [[7, 1]];
    r.difficulty = "Hard";
  }
  assert.deepEqual(observe(a, a.players[0]), observe(b, b.players[0]));
  const view = observe(a, a.players[0]);
  assert.equal(rawSurgeChance(view), 1 / 3);
  assert.equal(spectrumOutcomes(view).length, 1);
  assert.ok(!legalActions(view, { items: 3 }).some(({ name }) => name === "Spectrum"));
  assert.equal(itemOutcomes(view, "Spyglass").find(({ next }) => next.peek).weight, 1 / 3);
});

test("campaign refills keep the original pool while all new models reset repeated transforms", () => {
  for (const mission of missions) {
    const state = match([], [true]);
    const initial = { campaign: { chapter: mission.chapter, mission: mission.id }, refill: 4 };
    Object.assign(state, initial);
    state.players[0].hand = [];
    state.players[1].hand = [];
    assert.equal(act(state, state.players[0], "Route", "two", (n) => n - 1), true);
    assert.ok(state.players.every((player) => player.hand.every((name) => historyItems.indexOf(name) < 9)));
  }
  const hub = new Group();
  const names = ["Equilibrium", "Generator", "Spectrum", "Delay"];
  const models = Object.fromEntries(names.map((name) => [name, itemModel(name)]));
  for (const [name, model] of Object.entries(models)) model.name = name;
  const scene = createItemScene(hub, models, new PointLight());
  const transforms = (model) => model.children.map((part) =>
    [part.position.toArray(), part.rotation.toArray(), part.scale.toArray()],
  );
  for (const name of names) {
    assert.ok(models[name].children.length >= 6);
    const original = transforms(models[name].clone());
    for (let i = 0; i < 60; i++) {
      const frame = itemFrame({ name, near: i % 2 === 0 }, 0.58, {});
      scene.draw(frame, ["Low", "High", "Ultra"][i % 3]);
      const animated = hub.getObjectByName(name);
      assert.notDeepEqual(transforms(animated), original);
      if (i % 2) scene.draw(itemFrame({ name, near: false }, 1, {}), "High");
      scene.reset();
      assert.equal(animated.visible, false);
      assert.deepEqual(transforms(animated), original);
    }
  }
});

test("ordinary planning compares all covered scan outcomes independent of hand order", () => {
  for (const difficulty of ["Medium", "Hard"]) {
    const state = match(["Spectrum", "Discard", "Delay", "Amplifier"],
      [true, false, true, false, true, false]);
    state.players[1].hp = 3;
    state.difficulty = difficulty;
    const view = observe(state, state.players[0]);
    const first = evaluate(view);
    const reverse = evaluate({ ...view, hand: [...view.hand].reverse() });
    assert.ok(first.nodes <= difficulties[difficulty].planningNodes);
    assert.equal(first.nodes, reverse.nodes);
    assert.ok(first.scores.some(({ action }) => action.name === "Spectrum"));
    assert.ok(!first.scores.some(({ action }) => action.name === "Delay"));
    for (const { action, score } of first.scores) {
      const mirrored = reverse.scores.find((row) =>
        row.action.name === action.name && row.action.target === action.target,
      );
      assert.ok(Math.abs(score - mirrored.score) < 1e-9);
    }
  }
});

test("campaign observations retain the original bounded planning policy", () => {
  const state = match(["Spyglass", "Discard", "Amplifier", "Shield"],
    [true, false, true, true, false]);
  state.difficulty = "Hard";
  state.campaign = { chapter: "reconnection", mission: "dead-carrier" };
  const view = observe(state, state.players[0]);
  assert.equal(view.campaign, true);
  assert.ok(evaluate(view).nodes <= difficulties.Hard.nodes);
  assert.equal(observe({ ...state, campaign: undefined }, state.players[0]).campaign, undefined);
});
