// A relay pipe pairs one HTTP reader and writer. A successful HTTP write alone
// does not prove delivery. Each direction therefore has a separate receipt lane.
const bytes = new TextEncoder();
const text = new TextDecoder();
const base = "https://ppng.io/dr-";
const options = {
  cache: "no-store",
  credentials: "omit",
  referrerPolicy: "no-referrer",
  redirect: "error",
};
const packetLimit = 8300;
const queueLimit = 16;
const backgroundLimit = 12;
const gameplayLimit = 15;
const hex = (values) =>
  Array.from(values, (n) => n.toString(16).padStart(2, "0")).join("");
export const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const validSecret = (value) =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const cursor = (value) => Number.isSafeInteger(value) && value >= 0;
export function validWire(state) {
  return (
    state &&
    cursor(state.incoming) &&
    cursor(state.outgoing) &&
    (state.active === null ||
      (typeof state.active === "string" && state.active.length <= packetLimit))
  );
}

async function keys(material) {
  const seed = await crypto.subtle.importKey(
    "raw",
    bytes.encode(material),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: bytes.encode("dead-relay-online-v2"),
        hash: "SHA-256",
        iterations: 200000,
      },
      seed,
      384,
    ),
  );
  const key = await crypto.subtle.importKey(
    "raw",
    bits.subarray(16),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  return { channel: hex(bits.subarray(0, 16)), key };
}

function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

async function packetBytes(response) {
  if (!response.body) throw Error("Missing relay frame");
  const reader = response.body.getReader();
  const buffer = new Uint8Array(packetLimit);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return buffer.subarray(0, size);
      if (size + value.byteLength > packetLimit) {
        await reader.cancel();
        throw Error("Oversized relay frame");
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

function follow(source, controller) {
  const abort = () => controller.abort();
  if (source.aborted) abort();
  else source.addEventListener("abort", abort, { once: true });
  return () => source.removeEventListener("abort", abort);
}

export function wire(material, host, callbacks, timings, checkpoint) {
  const life = new AbortController();
  const state = validWire(checkpoint)
    ? { ...checkpoint }
    : { incoming: 0, outgoing: 0, active: null };
  const queue = [];
  let receipt,
    activeEntry,
    sending = false,
    path,
    key;
  const signal = life.signal;
  const persist = () => callbacks.save?.({ ...state });
  const backoff = (failures) =>
    Math.min(timings.maxBackoff, timings.retry * 2 ** Math.min(failures, 6)) *
    (0.85 + Math.random() * 0.3);
  function close() {
    life.abort();
    receipt?.abort();
    activeEntry?.resolve(false);
    activeEntry = null;
    for (const entry of queue.splice(0)) entry.resolve(false);
  }

  async function request(id, body, scope, timeout) {
    const request = new AbortController();
    const detach = follow(scope, request);
    const timer = setTimeout(() => request.abort(), timeout);
    try {
      const response = await fetch(base + id, {
        ...options,
        ...(body ? { method: "POST", body } : {}),
        signal: request.signal,
      });
      if (!response.ok) throw Error("Relay request failed");
      if (body) {
        await response.body?.cancel();
        return;
      }
      if (Number(response.headers.get("content-length")) > packetLimit) {
        await response.body?.cancel();
        throw Error("Oversized relay frame");
      }
      const packet = await packetBytes(response);
      if (packet.length < 28 || packet.length > packetLimit)
        throw Error("Invalid relay frame");
      const plain = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: packet.subarray(0, 12),
          additionalData: bytes.encode(id),
        },
        key,
        packet.subarray(12),
      );
      return JSON.parse(text.decode(plain));
    } finally {
      clearTimeout(timer);
      detach();
    }
  }

  async function seal(id, payload) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: bytes.encode(id) },
      key,
      bytes.encode(payload),
    );
    const packet = new Uint8Array(iv.length + ciphertext.byteLength);
    packet.set(iv);
    packet.set(new Uint8Array(ciphertext), iv.length);
    return packet;
  }

  async function read(id, scope, handle, timeout) {
    let failure = 0;
    while (!scope.aborted) {
      try {
        const packet = await request(id, null, scope, timeout);
        if (!scope.aborted && (await handle(packet))) return true;
      } catch {
        // Unauthenticated or interrupted requests cannot advance the sequence.
      }
      await delay(backoff(failure++), scope);
    }
    return false;
  }

  async function post(id, payload, scope, repeat) {
    const body = await seal(id, payload);
    let failure = 0;
    while (!scope.aborted) {
      try {
        await request(id, body, scope, timings.write);
        failure = 0;
        await delay(repeat, scope);
      } catch {
        await delay(backoff(failure++), scope);
      }
    }
  }

  function acknowledge(n) {
    receipt?.abort();
    receipt = new AbortController();
    void post(
      path(false, "ack", n),
      JSON.stringify({ receipt: n }),
      receipt.signal,
      timings.receiptRepeat,
    ).catch(() => callbacks.fatal());
  }

  async function receive() {
    if (state.incoming) acknowledge(state.incoming - 1);
    while (!signal.aborted) {
      const n = state.incoming;
      await read(
        path(false, "data", n),
        signal,
        async (message) => {
          if (!message || typeof message.type !== "string") return false;
          try {
            await callbacks.message(message);
          } catch {
            callbacks.fatal();
            return false;
          }
          if (signal.aborted) return false;
          state.incoming++;
          persist();
          callbacks.seen?.();
          acknowledge(n);
          return true;
        },
        timings.read,
      );
    }
  }

  async function drain() {
    if (!path || sending || signal.aborted) return;
    sending = true;
    try {
      while (!signal.aborted && (state.active !== null || queue.length)) {
        // One numbered frame survives refresh. Later queued work has no number
        // yet. The application requests a fresh snapshot after a refresh.
        if (state.active === null) {
          activeEntry = queue.shift();
          state.active = activeEntry.payload;
          persist();
        }
        const n = state.outgoing;
        const transfer = new AbortController();
        const detach = follow(signal, transfer);
        const scope = transfer.signal;
        const writes = post(
          path(true, "data", n),
          state.active,
          scope,
          timings.dataRepeat,
        ).catch(() => {
          transfer.abort();
          callbacks.fatal();
        });
        const receipt = await read(
          path(true, "ack", n),
          scope,
          (packet) => packet?.receipt === n,
          timings.write,
        );
        transfer.abort();
        detach();
        await writes;
        if (!receipt || signal.aborted) break;
        state.active = null;
        state.outgoing++;
        persist();
        activeEntry?.resolve(true);
        activeEntry = null;
        callbacks.seen?.();
      }
    } catch {
      if (!signal.aborted) callbacks.fatal();
    } finally {
      sending = false;
    }
  }

  keys(material)
    .then((derived) => {
      if (signal.aborted) return;
      key = derived.key;
      path = (sending, lane, n) =>
        derived.channel +
        "-" +
        (sending === host ? "h" : "g") +
        "-" +
        lane +
        "-" +
        n;
      void receive();
      void drain();
    })
    .catch(() => callbacks.fatal());

  return {
    close,
    busy: () => sending || queue.length > 0,
    send(message, { background = false, control = false } = {}) {
      if (signal.aborted) return Promise.resolve(false);
      const payload = JSON.stringify(message);
      if (
        typeof payload !== "string" ||
        bytes.encode(payload).length + 28 > packetLimit
      )
        return Promise.resolve(false);
      const duplicate =
        activeEntry?.payload === payload
          ? activeEntry
          : queue.find((entry) => entry.payload === payload);
      if (duplicate) return duplicate.promise;
      const size = queue.length + Number(state.active !== null);
      // Leave room for commands, snapshots and recovery even when optional
      // history or heartbeat traffic has filled its share of the queue.
      const limit = background
        ? backgroundLimit
        : control
          ? queueLimit
          : gameplayLimit;
      if (state.active !== payload && size >= limit)
        return Promise.resolve(false);
      let resolve;
      const promise = new Promise((done) => {
        resolve = done;
      });
      const entry = { payload, promise, resolve };
      if (state.active === payload) activeEntry = entry;
      else queue.push(entry);
      void drain();
      return promise;
    },
  };
}
