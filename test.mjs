import test from "node:test";
import assert from "node:assert/strict";
import { start, act, bot } from "./game.js";
import { guestView, readView, validCode } from "./online.js";
import { relayRoom } from "./relay.js";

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
