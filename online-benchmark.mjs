// Run against this checkout or an exported earlier checkout. Uses an in-memory
// rendezvous with a fixed delay, without requests to the public relay.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";

const target = process.argv[2] ?? ".";
const { relayRoom } = await import(pathToFileURL(resolve(target, "relay.js")));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const code = "ABCD2345EFGH";
const pipes = new Map();
let dropGuestWrite = false;
let http = 0,
  bytes = 0;
globalThis.fetch = (url, { method, signal, body }) => {
  http++;
  if (body) bytes += body.byteLength;
  const post = method === "POST";
  const id = url + post;
  return new Promise((accept, reject) => {
    const stop = () => {
      if (pipes.get(id) === entry) pipes.delete(id);
      reject(Error("Request stopped"));
    };
    const entry = {
      body,
      decide(response, failed) {
        signal.removeEventListener("abort", stop);
        if (failed) reject(Error("Response interrupted after delivery"));
        else accept(response);
      },
    };
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    const peer = pipes.get(url + !post);
    if (!peer) {
      pipes.set(id, entry);
      return;
    }
    pipes.delete(url + !post);
    const [writer, reader] = post ? [entry, peer] : [peer, entry];
    const drop = dropGuestWrite && /-g-(?:data-)?\d+$/.test(url);
    if (drop) dropGuestWrite = false;
    setTimeout(() => {
      reader.decide(new Response(writer.body), false);
      writer.decide(new Response(null), drop);
    }, 15);
  });
};

const timing = {
  read: 2000,
  write: 1000,
  tick: 100,
  heartbeat: 7000,
  quiet: 12_000,
  retry: 40,
  maxBackoff: 250,
  receiptRepeat: 1000,
  leave: 100,
};
const options = { timing };
const readyHost = Promise.withResolvers(),
  readyGuest = Promise.withResolvers();
const transitions = new Map();
const errors = [];
const start = performance.now();
const host = relayRoom(
  code,
  true,
  {
    ready() {},
    connected: readyHost.resolve,
    error: (reason) => errors.push(["host", reason]),
    message(message) {
      if (message.type === "move")
        host.send({ type: "state", rev: message.rev });
    },
  },
  options,
);
const guest = relayRoom(
  code,
  false,
  {
    connected: readyGuest.resolve,
    error: (reason) => errors.push(["guest", reason]),
    message(message) {
      if (message.type === "state") transitions.get(message.rev)?.();
    },
  },
  options,
);

async function action(rev) {
  const arrived = Promise.withResolvers();
  transitions.set(rev, arrived.resolve);
  const start = performance.now();
  const accepted = guest.send({ type: "move", rev });
  if (accepted === false) return null;
  return Promise.race([
    arrived.promise.then(() => performance.now() - start),
    pause(650).then(() => null),
  ]);
}

try {
  const joined = await Promise.race([
    Promise.all([readyHost.promise, readyGuest.promise]).then(() => true),
    pause(1800).then(() => false),
  ]);
  if (!joined) throw Error("Simulated players failed to join");
  const joinMs = performance.now() - start;
  const count = [];
  for (let i = 1; i <= 20; i++) count.push(await action(i));
  const steady = { http, ciphertextBytes: bytes };
  // The simulated peer receives the move but its writer loses the HTTP reply.
  dropGuestWrite = true;
  await action(21);
  const nextActionMs = await action(22);
  console.log(
    JSON.stringify(
      {
        joinMs,
        medianMoveMs: [...count].sort((a, b) => a - b)[10],
        completed: count.filter((time) => time != null).length,
        steady,
        nextActionMs,
        recovered: nextActionMs != null,
        errors,
      },
      null,
      2,
    ),
  );
} finally {
  (host.suspend ?? host.close)();
  (guest.suspend ?? guest.close)();
}
