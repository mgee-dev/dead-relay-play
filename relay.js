import { wire, secret, validSecret } from "./relay-wire.js?v=online2";

// Bootstrap and live sessions have independently derived keys and pipes.
const version = 5;
export const relayTimings = Object.freeze({
  lobby: 30 * 60_000,
  join: 45_000,
  idle: 10 * 60_000,
  quiet: 42_000,
  heartbeat: 18_000,
  tick: 2_000,
  read: 24_000,
  write: 8_000,
  retry: 450,
  maxBackoff: 8_000,
  dataRepeat: 3_000,
  receiptRepeat: 8_000,
  leave: 1600,
});

export function relayRoom(code, host, callbacks, { resume, timing = {} } = {}) {
  const timings = { ...relayTimings, ...timing };
  let bootstrap,
    live,
    binding,
    savedWire,
    monitor,
    openTimer,
    closingTimer,
    unlock;
  const locking = new AbortController();
  let closed = false,
    leaving = false,
    hasPeer = false,
    health = "";
  let lastSeen = resume?.seen ?? Date.now(),
    lastSent = 0;
  let transportSeen = false;
  const openingDeadline = Date.now() + (host ? timings.lobby : timings.join);

  function state(next) {
    if (health === next || closed) return;
    health = next;
    callbacks.status?.(next);
  }
  function save() {
    if (binding)
      callbacks.save?.({ host, binding, seen: lastSeen, wire: savedWire });
  }
  function stop(reason, forget = true) {
    if (closed) return;
    closed = true;
    clearTimeout(openTimer);
    clearTimeout(closingTimer);
    clearInterval(monitor);
    locking.abort();
    unlock?.();
    bootstrap?.close();
    live?.close();
    if (forget) callbacks.clear?.();
    if (reason) callbacks.error?.(reason);
  }
  function expired() {
    return Date.now() - lastSeen >= timings.idle;
  }
  function lost() {
    stop("The recovery window expired. Start a new relay room.");
  }
  function fatal() {
    stop("This relay session could not continue. Start a new room.");
  }
  function activity() {
    if (closed || leaving) return;
    if (expired()) return lost();
    const recovering = health === "Reconnecting";
    lastSeen = Date.now();
    transportSeen = true;
    save();
    if (!hasPeer) {
      hasPeer = true;
      clearTimeout(openTimer);
      bootstrap?.close();
      callbacks.connected?.();
    }
    state("Connected");
    if (recovering && hasPeer) void send({ type: "sync" });
  }
  function startLive(key, checkpoint) {
    if (closed || binding) return;
    binding = key;
    savedWire = checkpoint ?? { incoming: 0, outgoing: 0, active: null };
    if (!resume) lastSeen = Date.now();
    function activate() {
      if (closed) return;
      save();
      live = wire(
        binding,
        host,
        {
          save(progress) {
            savedWire = progress;
            save();
          },
          seen: activity,
          fatal,
          async message(message) {
            if (leaving) return;
            if (expired()) return lost();
            // Register the peer before delivering an initial sync request so the
            // lobby can prepare an authoritative snapshot.
            activity();
            if (message.type === "leave") {
              // The wire may acknowledge before the room closes.
              closingTimer = setTimeout(
                () => stop("The other player left the room."),
                timings.leave,
              );
              leaving = true;
              return;
            }
            if (message.type !== "heartbeat" && message.type !== "establish")
              await callbacks.message?.(message);
          },
        },
        timings,
        savedWire,
      );
      monitor = setInterval(tick, timings.tick);
      void send({ type: resume ? "sync" : "establish" });
    }
    const locks = globalThis.navigator?.locks;
    if (!locks) return activate();
    // Only one copy of a tab can consume a seat's saved relay cursors.
    void (async () => {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(binding),
      );
      const label =
        "dead-relay:" +
        (host ? "host:" : "guest:") +
        Array.from(new Uint8Array(digest)).join(".");
      const timer = setTimeout(() => locking.abort(), 3000);
      try {
        await locks.request(label, { signal: locking.signal }, () => {
          clearTimeout(timer);
          if (closed) return;
          return new Promise((release) => {
            unlock = release;
            activate();
          });
        });
      } catch {
        if (!closed)
          stop(
            "This seat is already open in another tab. Return to that tab or start a new room.",
          );
      } finally {
        clearTimeout(timer);
      }
    })().catch(fatal);
  }
  function tick() {
    if (!live || closed || leaving) return;
    if (expired()) return lost();
    if (Date.now() - lastSeen >= timings.quiet) state("Reconnecting");
    if (!live.busy() && Date.now() - lastSent >= timings.heartbeat)
      void send({ type: transportSeen ? "heartbeat" : "establish" });
  }
  function send(message) {
    if (closed || leaving || !live) return Promise.resolve(false);
    lastSent = Date.now();
    return live.send(message);
  }
  function open() {
    if (resume) {
      if (!validSecret(resume.binding) || resume.host !== host || expired())
        return lost();
      state("Reconnecting");
      startLive(resume.binding, resume.wire);
      return;
    }
    state(host ? "Waiting for opponent" : "Connecting");
    const nonce = host ? null : secret();
    bootstrap = wire(
      code,
      host,
      {
        fatal,
        message(message) {
          if (message.version !== version) return;
          if (
            host &&
            message.type === "hello" &&
            validSecret(message.nonce) &&
            !binding
          ) {
            const key = secret();
            void bootstrap.send({
              type: "ready",
              version,
              nonce: message.nonce,
              key,
            });
            startLive(key);
          } else if (
            !host &&
            message.type === "ready" &&
            message.nonce === nonce &&
            validSecret(message.key)
          ) {
            startLive(message.key);
          }
        },
      },
      timings,
    );
    if (host) callbacks.ready?.(code);
    else void bootstrap.send({ type: "hello", version, nonce });
    openTimer = setTimeout(
      () =>
        stop(
          host
            ? "No opponent joined within 30 minutes. Start a new room."
            : "No reply. Check the room code, ask the host to keep the room open, and refresh both games if needed.",
        ),
      openingDeadline - Date.now(),
    );
  }
  // The owner receives its room handle before any callbacks run.
  queueMicrotask(() => {
    if (!closed) open();
  });
  return {
    host,
    send,
    wake(offline = false) {
      if (!live || closed || leaving) return;
      if (expired()) return lost();
      if (offline) state("Reconnecting");
      else {
        tick();
        if (!live.busy() && Date.now() - lastSent >= timings.tick)
          void send({ type: "sync" });
      }
    },
    close() {
      if (closed || leaving) return;
      if (!hasPeer) return stop();
      const delivery = send({ type: "leave" });
      leaving = true;
      closingTimer = setTimeout(() => stop(), timings.leave);
      void delivery.then((sent) => {
        if (sent) stop();
      });
    },
    suspend() {
      stop(undefined, false);
    },
  };
}
