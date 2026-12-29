import test from "node:test";
import assert from "node:assert/strict";
import { relayRoom, relayTimings, relayVersion } from "./relay.js";
import { secret } from "./relay-wire.js";
import {
  applyGuestMove,
  guestRecovery,
  matchingSync,
  moveCommand,
  onlineControls,
  reconcileMove,
  sessionStore,
} from "./online-session.js";

const code = "ABCD2345EFGH";
const timing = {
  lobby: 2800,
  join: 2500,
  idle: 2200,
  quiet: 110,
  heartbeat: 55,
  tick: 15,
  read: 130,
  write: 90,
  retry: 12,
  maxBackoff: 55,
  dataRepeat: 60,
  receiptRepeat: 75,
  leave: 65,
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(
  check,
  message = "relay did not reach the expected state",
) {
  for (let i = 0; i < 240; i++) {
    if (check()) return;
    await wait(10);
  }
  assert.fail(message);
}

// Unbuffered one-reader/one-writer pipes. The two HTTP results can fail
// independently after bytes have already crossed the relay.
function fixture(t) {
  const offline = new Set(),
    mutedReceipts = new Set();
  const pending = new Map();
  const counts = { reads: 0, writes: 0, bytes: 0 };
  let discardReply = false,
    oversized = false;
  let interrupted = 0;
  function cancel(entry) {
    if (pending.get(entry.key) === entry) pending.delete(entry.key);
    entry.cleanup();
    entry.reject(Error("request interrupted"));
  }
  t.mock.method(globalThis, "fetch", (url, init) => {
    const write = init.method === "POST";
    const [, laneOwner, lane] = /-([hg])-(data|ack)-\d+$/.exec(url) ?? [];
    const role =
      write === (lane === "data") ? laneOwner : laneOwner === "h" ? "g" : "h";
    counts[write ? "writes" : "reads"]++;
    if (write) counts.bytes += init.body.byteLength;
    if (
      offline.has(role) ||
      (write && lane === "ack" && mutedReceipts.has(role)) ||
      init.signal.aborted
    )
      return Promise.reject(Error("offline"));
    const own = url + ":" + write,
      other = url + ":" + !write;
    return new Promise((resolve, reject) => {
      const entry = { key: own, role, write, body: init.body, resolve, reject };
      const abort = () => cancel(entry);
      entry.cleanup = () => init.signal.removeEventListener("abort", abort);
      init.signal.addEventListener("abort", abort, { once: true });
      const peer = pending.get(other);
      if (peer) {
        pending.delete(other);
        peer.cleanup();
        entry.cleanup();
        const [writer, reader] = write ? [entry, peer] : [peer, entry];
        const corrupt = oversized && lane === "data";
        if (corrupt) oversized = false;
        reader.resolve(
          new Response(corrupt ? new Uint8Array(9000) : writer.body),
        );
        if (discardReply && lane === "data") {
          discardReply = false;
          interrupted++;
          writer.reject(Error("write status lost after delivery"));
        } else writer.resolve(new Response(null));
      } else {
        if (pending.has(own)) cancel(pending.get(own));
        pending.set(own, entry);
      }
    });
  });
  return {
    counts,
    pending,
    oversize() {
      oversized = true;
    },
    interrupted: () => interrupted,
    dropReply() {
      discardReply = true;
    },
    mute(role, blocked) {
      if (blocked) mutedReceipts.add(role);
      else mutedReceipts.delete(role);
    },
    set(role, down) {
      if (down) {
        offline.add(role);
        for (const entry of [...pending.values()])
          if (entry.role === role) cancel(entry);
      } else offline.delete(role);
    },
  };
}

function seat(t, host, hooks = {}, resume, override = {}) {
  const log = {
    states: [],
    inbox: [],
    checkpoint: resume,
    outcome: null,
    connected: 0,
  };
  const room = relayRoom(
    resume ? null : code,
    host,
    {
      save(value) {
        log.checkpoint = structuredClone(value);
      },
      connected() {
        log.connected++;
        hooks.connected?.();
      },
      status(value) {
        log.states.push(value);
      },
      error(reason) {
        log.outcome = reason;
      },
      message(message) {
        log.inbox.push(message);
        return hooks.message?.(message);
      },
    },
    { resume, timing: { ...timing, ...override } },
  );
  t.after(() => room.suspend());
  return { ...room, log };
}
const messages = (seat, type) =>
  seat.log.inbox.filter((message) => message.type === type);

test(
  "relay joins, confirms ambiguous delivery once, and closes deliberately",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    const host = seat(t, true);
    const guest = seat(t, false);
    await until(() => host.log.connected && guest.log.connected);
    assert.equal(host.log.checkpoint.binding, guest.log.checkpoint.binding);
    assert.match(host.log.checkpoint.binding, /^[a-f0-9]{64}$/);
    relay.dropReply();
    const state = { type: "state", rev: 1 };
    assert.equal(await host.send(state), true);
    const move = { type: "move", rev: 1 };
    assert.equal(await guest.send(move), true);
    assert.deepEqual(messages(guest, "state"), [state]);
    assert.deepEqual(messages(host, "move"), [move]);
    assert.equal(relay.interrupted(), 1);
    host.close();
    await until(() => guest.log.outcome);
    assert.match(guest.log.outcome, /left the room/);
    await until(() => relay.pending.size === 0);
  },
);

test(
  "independent host and guest interruptions recover ordered actions without leaking pipes",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    const host = seat(t, true);
    const guest = seat(t, false);
    await until(() => host.log.connected && guest.log.connected);
    for (const [n, role] of ["g", "h", "g"].entries()) {
      relay.set(role, true);
      await until(
        () =>
          host.log.states.at(-1) === "Reconnecting" &&
          guest.log.states.at(-1) === "Reconnecting",
      );
      const action = { type: "move", rev: n };
      const waiting = guest.send(action);
      relay.set(role, false);
      guest.wake();
      host.wake();
      assert.equal(await waiting, true);
      await until(
        () =>
          host.log.states.at(-1) === "Connected" &&
          guest.log.states.at(-1) === "Connected",
      );
      assert.deepEqual(
        messages(host, "move").map((msg) => msg.rev),
        Array.from({ length: n + 1 }, (_, i) => i),
      );
      assert.ok(relay.pending.size <= 12);
    }
    host.suspend();
    guest.suspend();
    await until(() => relay.pending.size === 0);
  },
);

test(
  "saved cursors resume an interrupted command across both tab refreshes",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    let commits = 0,
      last,
      revision = 4;
    const match = { matchId: "a".repeat(32), turn: "two", phase: "play" };
    const command = moveCommand(match.matchId, revision, "Spectrum", "one");
    const apply = (message) => {
      if (message.type !== "move") return;
      const ack = applyGuestMove(
        match,
        revision,
        last,
        message,
        () => (++commits, true),
      );
      if (ack?.accepted && ack !== last) revision++;
      last = ack;
    };
    const clocks = { heartbeat: 8000, idle: 10000 };
    let host = seat(t, true, { message: apply }, undefined, clocks);
    let guest = seat(t, false, {}, undefined, clocks);
    await until(() => host.log.connected && guest.log.connected &&
      host.log.checkpoint?.wire.outgoing === 1 && guest.log.checkpoint?.wire.outgoing === 1);
    relay.set("g", true);
    const first = guest.send(command);
    await until(() => guest.log.checkpoint.wire.active?.includes(command.id));
    const g = guest.log.checkpoint,
      h = host.log.checkpoint;
    host.suspend();
    guest.suspend();
    assert.equal(await first, false);
    relay.set("g", false);
    host = seat(t, true, { message: apply }, h, clocks);
    guest = seat(t, false, {}, g, clocks);
    await until(() => commits === 1);
    assert.equal(await guest.send(command), true);
    assert.equal(commits, 1);
    assert.equal(revision, 5);
    assert.equal(last.id, command.id);
    assert.equal(last.accepted, true);
    assert.equal(
      await guest.send({
        ...command,
        id: "d".repeat(32),
        matchId: "b".repeat(32),
        rev: 5,
      }),
      true,
    );
    assert.equal(last.accepted, false);
    assert.equal(commits, 1);
  },
);

test(
  "invalid and expired recovery credentials fail before contacting the relay",
  { timeout: 3200 },
  async (t) => {
    const relay = fixture(t);
    const wire = { incoming: 0, outgoing: 0, active: null };
    const expired = seat(
      t,
      true,
      {},
      { binding: secret(), host: true, wire, seen: Date.now() - 3000 },
    );
    const invalid = seat(
      t,
      false,
      {},
      { binding: "bad", host: false, wire, seen: Date.now() },
    );
    await until(() => expired.log.outcome && invalid.log.outcome);
    assert.equal(relay.counts.reads + relay.counts.writes, 0);
    assert.equal(relayTimings.lobby, 30 * 60_000);
    const values = new Map();
    let now = 10_000;
    const storage = {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
      removeItem: (k) => values.delete(k),
    };
    const save = sessionStore(storage, () => now);
    const binding = secret();
    save.relay({ version: relayVersion, host: true, binding, wire, seen: now });
    save.match(binding, { revision: 7, snapshot: { matchId: "2".repeat(32) } });
    assert.equal(save.load().app.revision, 7);
    now += relayTimings.idle;
    assert.equal(save.load(), null);
    assert.equal(values.size, 0);
  },
);

test(
  "a different well-formed recovery key cannot join the active seat",
  { timeout: 5200 },
  async (t) => {
    fixture(t);
    const host = seat(t, true);
    const guest = seat(t, false);
    await until(() => host.log.connected && guest.log.connected);
    const other = seat(
      t,
      false,
      {},
      { ...guest.log.checkpoint, binding: secret() },
      { idle: 420 },
    );
    await until(() => other.log.outcome);
    assert.match(other.log.outcome, /window expired/);
    assert.equal(other.log.connected, 0);
    assert.equal(await host.send({ type: "state", rev: 2 }), true);
    assert.deepEqual(messages(guest, "state"), [{ type: "state", rev: 2 }]);
  },
);

test(
  "a refreshed host acknowledges a move already applied before its receipt",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    let applied = 0;
    const apply = (message) => {
      if (message.type === "move") applied++;
    };
    // Let the establish envelopes finish before muting receipts. Otherwise
    // the fixture can block its own first move behind an unfinished probe.
    const clocks = { heartbeat: 8000 };
    let host = seat(t, true, { message: apply }, undefined, clocks);
    let guest = seat(t, false, {}, undefined, clocks);
    await until(() => host.log.connected && guest.log.connected &&
      host.log.checkpoint?.wire.outgoing === 1 && guest.log.checkpoint?.wire.outgoing === 1);
    relay.mute("h", true);
    const message = { type: "move", rev: 8 };
    const previous = guest.send(message);
    await until(
      () =>
        applied === 1 && guest.log.checkpoint.wire.active?.includes('"rev":8'),
    );
    const g = guest.log.checkpoint,
      h = host.log.checkpoint;
    host.suspend();
    guest.suspend();
    assert.equal(await previous, false);
    relay.mute("h", false);
    host = seat(t, true, { message: apply }, h, clocks);
    guest = seat(t, false, {}, g, clocks);
    await until(() => guest.log.checkpoint.wire.outgoing > g.wire.outgoing);
    assert.equal(applied, 1);
    assert.equal(await guest.send({ type: "move", rev: 9 }), true);
    assert.equal(applied, 2);
  },
);

test(
  "an oversized relay response cannot advance the receive cursor",
  { timeout: 5000 },
  async (t) => {
    const relay = fixture(t);
    const host = seat(t, true);
    const guest = seat(t, false);
    await until(() => host.log.connected && guest.log.connected);
    relay.oversize();
    const state = { type: "state", rev: 12 };
    assert.equal(await host.send(state), true);
    assert.deepEqual(messages(guest, "state"), [state]);
  },
);

test(
  "a saturated background queue reserves space for gameplay and recovery in FIFO order",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    const host = seat(t, true, {}, undefined, { heartbeat: 8000 }),
      guest = seat(t, false, {}, undefined, { heartbeat: 8000 });
    await until(
      () =>
        host.log.connected &&
        guest.log.connected &&
        host.log.checkpoint?.wire.outgoing === 1 &&
        guest.log.checkpoint?.wire.outgoing === 1,
    );
    relay.set("g", true);
    const background = Array.from({ length: 12 }, (_, part) =>
      host.send({ type: "match-history", part }, { background: true }),
    );
    assert.equal(
      await host.send(
        { type: "match-history", part: 12 },
        { background: true },
      ),
      false,
    );
    const state = { type: "state", rev: 21 };
    const first = host.send(state);
    assert.equal(host.send(state), first);
    const required = [
      first,
      host.send({ type: "state", rev: 22 }),
      host.send({ type: "state", rev: 23 }),
    ];
    assert.equal(await host.send({ type: "state", rev: 24 }), false);
    const recover = host.send({ type: "sync-needed" });
    assert.equal(
      await host.send({ type: "sync-ready", ticket: "a".repeat(32) }),
      false,
    );
    relay.set("g", false);
    assert.deepEqual(
      await Promise.all([...background, ...required, recover]),
      Array(16).fill(true),
    );
    assert.deepEqual(
      guest.log.inbox.slice(-16).map((msg) => msg.part ?? msg.rev ?? msg.type),
      [...Array.from({ length: 12 }, (_, n) => n), 21, 22, 23, "sync-needed"],
    );
  },
);

test(
  "a failed admission leaves no frame to execute and interrupted sends settle",
  { timeout: 6500 },
  async (t) => {
    const relay = fixture(t);
    const host = seat(t, true),
      guest = seat(t, false);
    await until(() => host.log.connected && guest.log.connected);
    assert.equal(
      await guest.send({ type: "move", payload: "x".repeat(8500) }),
      false,
    );
    assert.equal(await guest.send({ type: "move", rev: 6 }), true);
    relay.set("h", true);
    const waiting = guest.send({ type: "move", rev: 7 });
    guest.suspend();
    assert.equal(await waiting, false);
    assert.deepEqual(messages(host, "move"), [{ type: "move", rev: 6 }]);
  },
);

test("transport recovery and obsolete snapshots cannot release an interrupted guest barrier", () => {
  let next = 0;
  const gate = guestRecovery(() => String(++next));
  gate.begin();
  assert.equal(gate.install({ rev: 12 }, "room"), null);
  const old = gate.install({ ticket: gate.ticket, rev: 12 }, "room");
  assert.equal(onlineControls(true, !!gate.ticket, false, false).busy, true);
  gate.begin(true);
  assert.equal(gate.finish(old), false);
  assert.equal(gate.install(old, "room"), null);
  const current = gate.install({ ticket: gate.ticket, rev: 13 }, "room");
  assert.equal(gate.finish({ ...current, rev: 12 }), false);
  assert.equal(
    matchingSync(current, { ...current, matchId: "previous" }),
    false,
  );
  assert.equal(gate.finish(current), true);
  assert.equal(onlineControls(true, !!gate.ticket, false, false).busy, false);
});

test("pending-action reconciliation releases busy only after resolution and animation", () => {
  const matchId = "b".repeat(32);
  const pending = moveCommand(matchId, 5, "Spectrum", "one");
  for (const [revision, ack, expected] of [
    [5, null, "pending"],
    [5, { id: pending.id, accepted: false }, "rejected"],
    [6, { id: pending.id, accepted: true }, "committed"],
    [6, null, "superseded"],
  ]) {
    assert.equal(reconcileMove(pending, matchId, revision, ack), expected);
    assert.equal(
      onlineControls(true, false, expected === "pending", false).busy,
      expected === "pending",
    );
    assert.equal(
      onlineControls(true, false, expected === "pending", true).busy,
      true,
    );
  }
  assert.equal(reconcileMove(pending, "c".repeat(32), 6, null), "superseded");
  assert.equal(onlineControls(false, false, false, false).busy, true);
});
