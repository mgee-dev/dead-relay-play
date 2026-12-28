import assert from "node:assert/strict";
import test from "node:test";
import { benchmark } from "./competitive-balance.mjs";
import { act, start, surgeCount } from "./game.js";
import { beginHistory, validHistory } from "./match-history.js";
import { guestView, readView } from "./online.js";
import { cleanPreset } from "./presets.js";
import { buildReplay } from "./replay.js";

const match = (options) => ({
  max: 6,
  firstTurn: "one",
  players: [
    { id: "one", name: "Host" },
    { id: "two", name: "Guest" },
  ],
  ...options,
});
const rand = (seed) => (bound) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * bound);
};

const weights = {
  2: [5],
  3: [5, 5],
  4: [4, 5, 4],
  5: [1, 5, 5, 1],
  6: [1, 4, 5, 4, 1],
  7: [1, 4, 5, 5, 4, 1],
  8: [1, 1, 4, 5, 4, 1, 1],
  9: [1, 1, 4, 5, 5, 4, 1, 1],
  10: [1, 1, 4, 1, 5, 1, 4, 1, 1],
};
for (const [key, expected] of Object.entries(weights)) {
  const size = Number(key);
  test("exact Variable weights at queue size " + size, () => {
    const count = (campaign) => {
      let tickets;
      surgeCount(
        size,
        "variable",
        (n) => {
          tickets = n;
          return 0;
        },
        campaign,
      );
      const counts = Array(size - 1).fill(0);
      for (let i = 0; i < tickets; i++)
        counts[surgeCount(size, "variable", () => i, campaign) - 1]++;
      return counts;
    };
    assert.deepEqual(count(false), expected);
    assert.deepEqual(
      count(true),
      expected.map((value) => (value === 5 ? 4 : value)),
    );
    assert.equal(surgeCount(size, "balanced"), Math.ceil(size / 2));
  });
}

test("opening deals reduce uneven access while keeping legal and varied kits", () => {
  for (let count = 2; count <= 4; count++) {
    const compare = (campaign) => {
      const random = rand(827065 + count);
      const unique = new Set();
      const powerTools = [0, 0];
      const recentOpenings = {};
      let gaps = 0;
      for (let i = 0; i < 800; i++) {
        const state = match({
          startItems: count,
          ...(campaign ? { campaign: {} } : {}),
        });
        const recent = Object.values(recentOpenings).map((sets) => [...sets]);
        start(state, { random, recentOpenings, matchId: "0".repeat(32) });
        const hands = state.players.map(({ hand }) => hand);
        const availability = hands.map(
          (hand) => hand.includes("Amplifier") || hand.includes("Shield"),
        );
        for (const [seat, hand] of hands.entries()) {
          assert.equal(new Set(hand).size, count);
          assert.ok(
            hand.every((item) =>
              [
                "Spyglass",
                "Discard",
                "Jammer",
                "Inverter",
                "Shield",
                "Amplifier",
              ].includes(item),
            ),
          );
          if (count === 2)
            assert.ok(!(hand.includes("Spyglass") && hand.includes("Discard")));
          const kit = [...hand].sort().join("|");
          assert.ok(!recent[seat]?.includes(kit));
          unique.add(kit);
          powerTools[seat] += Number(availability[seat]);
        }
        assert.notDeepEqual(hands[0], hands[1]);
        gaps += Number(availability[0] !== availability[1]);
      }
      assert.ok(unique.size >= 10);
      assert.ok(Math.abs(powerTools[0] - powerTools[1]) < 65);
      return gaps;
    };
    const smoothed = compare(false);
    assert.ok(smoothed < compare(true), count + " starting items");
    assert.ok(smoothed > 0, "An uneven deal should remain possible.");
  }
});

test("shared and online alternation uses the prior starter through recovery and records the actual seat", () => {
  for (const mode of ["shared", "online"]) {
    let state = match({
      [mode]: true,
      firstTurn: "alternate",
      max: 1,
      startItems: 0,
      roundSize: 2,
      pulseDistribution: "variable",
    });
    const rng = (n) => n - 1;
    let chosen = "two";
    for (let game = 0; game < 3; game++) {
      start(state, { random: rng });
      assert.equal(state.turn, chosen);
      // Reload an in-progress checkpoint. A restart can only consume a seat
      // after a match has been completed.
      state = JSON.parse(JSON.stringify(state));
      start(state, { random: rng });
      assert.equal(state.turn, chosen);
      assert.equal(state.startingSeat, chosen);
      beginHistory(state, 0);
      const [actor, rival] =
        chosen === "one" ? state.players : [...state.players].reverse();
      if (state.online) {
        const guest = readView(guestView(state));
        assert.equal(guest.turn, state.turn);
        assert.equal(guest.bad, state.pulses.filter(Boolean).length);
        assert.equal(guestView(state).startingSeat, undefined);
        assert.equal(guestView(state).pulses, undefined);
      }
      state.pulses = [false, true];
      assert.equal(act(state, rival, "Route", actor.id, rng), false);
      assert.equal(act(state, actor, "Route", rival.id, rng), true);
      assert.equal(state.phase, "end");
      assert.equal(act(state, actor, "Route", rival.id, rng), false);
      assert.equal(validHistory(state.history), true);
      assert.equal(state.history.settings.firstTurn, chosen);
      assert.equal(state.history.settings.alternating, true);
      assert.ok(buildReplay(state.history).frames.length > 0);
      const legacy = structuredClone(state.history);
      delete legacy.settings.alternating;
      assert.equal(validHistory(legacy), true);
      state = JSON.parse(JSON.stringify(state));
      chosen = chosen === "one" ? "two" : "one";
    }
  }
});

test("shared starter presets accept alternation and keep manual and random options", () => {
  const settings = {
    health: "6",
    initial: "2",
    refill: "auto",
    size: "auto",
    limit: "3",
  };
  for (const starter of ["one", "two", "random", "alternate"]) {
    assert.equal(
      cleanPreset({ name: "Match kit", settings: { ...settings, starter } })
        .settings.starter,
      starter,
    );
    if (starter === "alternate") continue;
    const state = match({ shared: true, firstTurn: starter });
    start(state, { random: () => 0 });
    assert.equal(state.turn, starter === "random" ? "one" : starter);
  }
});

test("competitive simulation aggregates deterministically regardless of worker count", async () => {
  const results = await Promise.all([
    benchmark(96, 54864, 1),
    benchmark(96, 54864, 2),
  ]);
  for (const { results: profiles } of results) {
    for (const row of Object.values(profiles)) {
      assert.equal(row.invalid, 0);
      assert.equal(row.unfinished, 0);
      assert.ok(row.actionMs >= 0);
      delete row.actionMs;
    }
  }
  assert.deepEqual(results[0], results[1]);
});
