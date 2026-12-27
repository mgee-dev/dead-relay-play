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
  const expected = { Spyglass: 14, Discard: 12, Jammer: 11, Inverter: 12, Steal: 12, Shield: 9, Amplifier: 12, "Repair Pack": 13 };
  const counts = {};
  for (let i = 0; i < 285; i++) {
    const item = drawItem(n => { assert.ok(n === 20 || n === 285); return n === 20 ? 1 : i; });
    counts[item] = (counts[item] ?? 0) + 1;
  }
  for (const [item, weight] of Object.entries(expected)) assert.equal(counts[item], weight * 3);
  assert.equal(drawItem(() => 0), "Unstable Battery");
  let size;
  drawItem(n => { size = n; return 0; }, ["Shield", "Unstable Battery"], ["Spyglass"], []);
  assert.equal(size, 285 - 18 - 14);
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
