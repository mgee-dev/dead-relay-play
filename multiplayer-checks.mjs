import assert from "node:assert/strict";
import test from "node:test";
import {
  beginExperienceMatch,
  createExperience,
  finishExperienceMatch,
  formats,
  reactionGate,
  reactionCooldown,
  readExperience,
  resetSeries,
  returnToRoom,
  roomCommand,
  rulesLocked,
  seriesScore,
  seriesWinner,
  setReady,
  setRules,
  summarizeMatch,
} from "./multiplayer-experience.js";
import {
  canSubmit,
  initialPresentationPace,
  presentationPace,
  presentationQueue,
} from "./gameplay-presentation.js";
import { guestRecovery, matchingSync, sessionStore } from "./online-session.js";
import { relayTimings, relayVersion } from "./relay.js";
import { start, act } from "./game.js";
import { beginHistory, validHistory } from "./match-history.js";

const settings = {
  max: 3,
  startItems: 2,
  refill: 1,
  roundSize: 4,
  itemLimit: null,
  firstTurn: "alternate",
  pulseDistribution: "variable",
  environmentChoice: "random",
  format: 3,
};
const identifier = (n) => n.toString(16).padStart(32, "0");
const read = (state) => readExperience(JSON.parse(JSON.stringify(state)));
const ready = (room) => {
  setReady(room, 0, true, room.epoch);
  setReady(room, 1, true, room.epoch);
};
const actionTick = () => new Promise((resolve) => setImmediate(resolve));

function played(winner, starter, n) {
  return {
    id: identifier(n),
    winner,
    players: ["Host", "Guest"],
    initialPower: [3, 3],
    startedAt: 0,
    endedAt: 2800,
    events: [
      { kind: "round", actor: starter, power: [3, 3], round: 1, turn: 1 },
      { kind: "pulse", actor: 0, power: [3, 1], round: 1, turn: 1 },
      {
        kind: "item",
        actor: 1,
        item: "Repair Pack",
        power: [3, 2],
        round: 1,
        turn: 2,
      },
      {
        kind: "pulse",
        actor: winner,
        power: winner ? [0, 2] : [3, 0],
        round: 2,
        turn: 3,
      },
    ],
  };
}

test("room readiness requires both seats and changes invalidate old acknowledgements", () => {
  const room = createExperience(settings, identifier(10));
  assert.equal(setReady(room, 0, true, 0), true);
  assert.equal(setReady(room, 0, true, 0), false);
  assert.equal(beginExperienceMatch(room, identifier(1)), false);
  assert.equal(setRules(room, { ...settings, max: 0 }), false);
  assert.equal(setRules(room, settings), false);
  assert.equal(setRules(room, { ...settings, max: 4 }), true);
  assert.equal(setReady(room, 1, true, 0), false);
  assert.deepEqual(room.ready, [false, false]);
  ready(room);
  assert.equal(beginExperienceMatch(room, identifier(1)), true);
  assert.equal(beginExperienceMatch(room, identifier(2)), false);
  assert.equal(setRules(room, { ...settings, max: 5 }), false);
});

test("every supported series completes at its required score and counts results once after refresh", () => {
  for (const format of formats) {
    let room = createExperience({ ...settings, format }, identifier(12));
    const goal = (format + 1) / 2;
    for (let i = 1; i <= format; i++) {
      const winner = i % 2;
      ready(room);
      assert.equal(beginExperienceMatch(room, identifier(i)), true);
      assert.equal(
        finishExperienceMatch(
          room,
          summarizeMatch(played(winner, 1 - winner, i + 1)),
        ),
        false,
      );
      assert.deepEqual(read(room), room);
      const accepted = summarizeMatch(played(winner, 1 - winner, i));
      assert.equal(finishExperienceMatch(room, accepted), true);
      room = read(room);
      assert.equal(finishExperienceMatch(room, accepted), false);
      assert.equal(room.session.played, i);
      assert.equal(room.session.used[1], i);
      assert.equal(room.session.restored[1], i);
      assert.equal(room.session.turns, 2 * i);
      assert.equal(room.session.comebacks, Math.ceil(i / 2));
      assert.equal(room.session.duration, 2800 * i);
      assert.equal(room.previousStarter, 1 - winner);
      assert.equal(returnToRoom(room), true);
      assert.deepEqual(room.ready, [false, false]);
      if (format !== 1 && i < format) {
        assert.equal(seriesWinner(room), null);
        assert.equal(rulesLocked(room), true);
        assert.equal(setRules(room, { ...settings, max: 4 }), false);
      }
    }
    if (format !== 1) {
      assert.equal(seriesWinner(room), 1);
      assert.deepEqual(seriesScore(room), [goal - 1, goal]);
      ready(room);
      assert.equal(beginExperienceMatch(room, identifier(50)), false);
      assert.equal(resetSeries(room), true);
      assert.equal(room.session.played, format);
      assert.deepEqual(room.ready, [false, false]);
      assert.equal(room.previousStarter, null);
    }
  }
});

test("35 consecutive matches retain bounded series results and accurate session streaks", () => {
  let room = createExperience({ ...settings, format: 7 }, identifier(1));
  for (let i = 2; i < 37; i++) {
    if (seriesWinner(room) !== null) resetSeries(room);
    ready(room);
    assert.equal(beginExperienceMatch(room, identifier(i)), true);
    assert.equal(
      finishExperienceMatch(room, summarizeMatch(played(0, 0, i))),
      true,
    );
    room = read(room);
    returnToRoom(room);
  }
  assert.deepEqual(room.session.wins, [35, 0]);
  assert.deepEqual(room.session.best, [35, 0]);
  assert.deepEqual(room.session.startingWins, [35, 0]);
  assert.ok(room.results.length <= 4);
  assert.ok(JSON.stringify(room).length < 2500);
});

test("public room validation strips private fields and rejects incompatible state", () => {
  const room = createExperience(settings, identifier(12));
  const privateRoom = {
    ...room,
    queue: [true],
    peek: true,
    hand: ["Shield"],
    settings: { ...room.settings, hand: ["Amplifier"] },
    session: { ...room.session, observations: [true] },
  };
  assert.deepEqual(readExperience(privateRoom), room);
  assert.equal(readExperience({ ...room, phase: "match" }), null);
  assert.equal(readExperience({ ...room, ready: ["true", false] }), null);
  assert.equal(
    readExperience({ ...room, settings: { ...room.settings, format: 2 } }),
    null,
  );
  assert.equal(readExperience({ ...room, epoch: -1 }), null);
  assert.equal(
    readExperience({ ...room, phase: "result", current: identifier(1) }),
    null,
  );
});

test("saved room state reconnects from lobby, match and result using the authoritative ticket", () => {
  const rows = new Map();
  const store = sessionStore(
    {
      getItem: (key) => rows.get(key),
      setItem: (key, value) => rows.set(key, value),
      removeItem: (key) => rows.delete(key),
    },
    () => 2000,
  );
  const binding = "a".repeat(64);
  const relay = {
    version: relayVersion,
    binding,
    host: true,
    seen: 1000,
    wire: { incoming: 0, outgoing: 0, active: null },
  };
  let room = createExperience(settings, identifier(12));
  const restore = (snapshot, rev) => {
    assert.equal(store.relay(relay), true);
    assert.equal(
      store.match(binding, { snapshot, revision: rev, experience: room }),
      true,
    );
    room = readExperience(store.load().app.experience);
    const recovery = guestRecovery(() => identifier(99));
    recovery.begin();
    const current = snapshot?.matchId ?? room.id;
    const msg = { ticket: recovery.ticket, rev, matchId: current };
    const stamp = recovery.install(msg, current);
    assert.equal(matchingSync(stamp, msg), true);
    assert.equal(recovery.finish({ ...msg, rev: rev + 1 }), false);
    assert.equal(recovery.finish(msg), true);
  };
  restore(null, 0);
  ready(room);
  restore(null, 1);
  beginExperienceMatch(room, identifier(3));
  restore({ matchId: identifier(3) }, 2);
  finishExperienceMatch(room, summarizeMatch(played(0, 1, 3)));
  restore({ matchId: identifier(3) }, 3);
  returnToRoom(room);
  restore(null, 4);
  store.relay({ ...relay, version: relayVersion - 1 });
  assert.equal(store.load(), null);
  store.relay({ ...relay, seen: 2000 - relayTimings.idle - 1 });
  store.match(binding, { snapshot: null, revision: 4, experience: room });
  assert.equal(store.load(), null);
});

test("presentation queue keeps current and two recent frames, then clears on interruption", async () => {
  const shown = [],
    releases = [];
  const queue = presentationQueue((frame, signal) => {
    shown.push(frame);
    return new Promise((resolve) => {
      signal.addEventListener("abort", resolve, { once: true });
      releases.push(resolve);
    });
  });
  queue.push(1);
  await actionTick();
  queue.push(2);
  queue.push(3);
  queue.push(4);
  assert.equal(queue.busy, true);
  releases.shift()();
  await actionTick();
  assert.deepEqual(shown, [1, 3]);
  queue.clear();
  await actionTick();
  assert.equal(queue.busy, false);
  queue.push(5);
  await actionTick();
  assert.deepEqual(shown, [1, 3, 5]);
  queue.clear();
});

test("original cinematic pacing is restored once and respects later preferences", () => {
  assert.equal(initialPresentationPace({}), "Cinematic");
  assert.equal(initialPresentationPace({ "Gameplay pacing": "Standard" }), "Cinematic");
  assert.equal(initialPresentationPace({ "Gameplay pacing": "Standard", cinematicPresentationRevision: 1 }), "Standard");
  assert.equal(initialPresentationPace({ "Gameplay pacing": "Rapid" }), "Rapid");
  assert.equal(initialPresentationPace({ "Gameplay pacing": "Cinematic" }), "Cinematic");
  assert.equal(initialPresentationPace({ "Gameplay pacing": "invalid" }), "Cinematic");
});

test("cinematic presentation retains a complete ordinary action sequence in order", async () => {
  const shown = [], releases = [];
  const queue = presentationQueue((frame, signal) => {
    shown.push(frame);
    return new Promise(resolve => {
      signal.addEventListener("abort", resolve, { once: true });
      releases.push(resolve);
    });
  }, () => {}, () => 8);
  queue.push(0);
  await actionTick();
  for (let i = 1; i <= 8; i++) queue.push(i);
  for (let i = 0; i < 9; i++) {
    releases.shift()();
    await actionTick();
  }
  assert.deepEqual(shown, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(queue.busy, false);
  queue.clear();
});

test("action gate rejects rapid duplicate input, wrong turns and interrupted states", () => {
  const good = {
    ownTurn: true,
    inPlay: true,
    covered: false,
    ready: true,
    presenting: false,
    pending: false,
  };
  assert.equal(canSubmit(good), true);
  for (const [key, value] of Object.entries(good))
    assert.equal(canSubmit({ ...good, [key]: !value }), false, key);
  assert.equal(presentationPace("Cinematic", true).speed, 1);
  assert.ok(
    presentationPace("Cinematic", true).settle >
      presentationPace("Standard", true).settle,
  );
  assert.ok(
    presentationPace("Rapid", true).speed >
      presentationPace("Standard", true).speed,
  );
  assert.deepEqual(
    presentationPace("Rapid", false),
    presentationPace("Cinematic", false),
  );
});

test("local presentation settings yield identical authoritative gameplay with the same RNG", () => {
  function play(pace) {
    let seed = 3497;
    const random = (bound) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * bound);
    };
    const match = {
      max: 4,
      startItems: 0,
      refill: 0,
      firstTurn: "one",
      pulseDistribution: "variable",
      shared: true,
      players: [
        { id: "one", name: "Host" },
        { id: "two", name: "Guest" },
      ],
    };
    start(match, { random, recentOpenings: {}, matchId: identifier(4) });
    beginHistory(match, 0);
    for (let i = 0; i < 150 && match.phase === "play"; i++) {
      const index = Number(match.turn === "two");
      presentationPace(pace, true);
      assert.equal(
        act(
          match,
          match.players[index],
          "Route",
          match.players[1 - index].id,
          random,
        ),
        true,
      );
    }
    match.history.endedAt = 10000;
    assert.equal(validHistory(match.history), true);
    return match.history;
  }
  assert.deepEqual(play("Cinematic"), play("Rapid"));
});

test("preset reactions use a fixed vocabulary and a four-second interval", () => {
  let now = 0;
  const allow = reactionGate(() => now);
  assert.equal(allow("custom text"), false);
  assert.equal(allow("Good game"), true);
  assert.equal(allow("Well played"), false);
  now += reactionCooldown;
  assert.equal(allow("Nice move"), true);
});

test("an interrupted lobby intent can be retried only for the same authoritative room epoch", () => {
  const room = createExperience(settings, identifier(12));
  const intent = { type: "room-ready", epoch: room.epoch, ready: true };
  assert.deepEqual(roomCommand(intent, read(room)), intent);
  setReady(room, 1, true, room.epoch);
  assert.equal(roomCommand(intent, read(room)), null);
  setRules(room, { ...settings, max: 4 });
  assert.equal(roomCommand(intent, read(room)), null);
  ready(room);
  beginExperienceMatch(room, identifier(2));
  finishExperienceMatch(room, summarizeMatch(played(1, 0, 2)));
  const leave = {
    type: "room-return",
    epoch: room.epoch,
    matchId: room.current,
  };
  assert.deepEqual(roomCommand(leave, read(room)), leave);
  returnToRoom(room);
  assert.equal(roomCommand(leave, read(room)), null);
});
