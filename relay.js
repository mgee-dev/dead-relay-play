// Relay-only transport for two browsers.
// One encrypted packet per ephemeral pipe. No room code in URLs or message bodies.
const version = 3;
const bytes = new TextEncoder();
const text = new TextDecoder();
const base = "https://ppng.io/dr-";
const options = {
  cache: "no-store",
  credentials: "omit",
  referrerPolicy: "no-referrer",
  redirect: "error",
};
export function relayRoom(code, host, callbacks) {
  const stop = new AbortController();
  let closed = false,
    connected = false,
    heartbeat,
    timer,
    replyTimer,
    key,
    channel,
    incoming = 0,
    outgoing = 0;
  let queue = Promise.resolve(),
    lastSeen = Date.now(),
    lastSent = Date.now();
  function end(reason) {
    if (closed) return;
    closed = true;
    stop.abort();
    clearInterval(heartbeat);
    clearTimeout(replyTimer);
    clearTimeout(timer);
    if (reason) callbacks.error(reason);
  }
  function failed() {
    end(
      "The HTTPS relay stopped responding. Keep both tabs open and create a new relay room.",
    );
  }
  function expectState() {
    clearTimeout(replyTimer);
    replyTimer = setTimeout(failed, 30000);
  }
  function path(sending, n) {
    return channel + "-" + (sending === host ? "h" : "g") + "-" + n;
  }
  async function transmit(payload) {
    if (closed) return;
    const id = path(true, outgoing++);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: bytes.encode(id) },
      key,
      bytes.encode(payload),
    );
    const packet = new Uint8Array(12 + encrypted.byteLength);
    packet.set(iv);
    packet.set(new Uint8Array(encrypted), 12);
    if (closed) return;
    // A timed-out write may already have arrived. Never replay it.
    const timeout = setTimeout(failed, 30000);
    try {
      const response = await fetch(base + id, {
        ...options,
        method: "POST",
        body: packet,
        signal: stop.signal,
      });
      if (!response.ok) throw Error();
      await response.text();
    } finally {
      clearTimeout(timeout);
    }
  }
  function send(msg) {
    if (closed) return false;
    if (!host && msg.type === "move") expectState();
    lastSent = Date.now();
    const payload = JSON.stringify(msg);
    queue = queue.then(() => transmit(payload)).catch(failed);
    return true;
  }
  async function listen() {
    let failures = 0;
    while (!closed) {
      const id = path(false, incoming);
      let response;
      try {
        response = await fetch(base + id, { ...options, signal: stop.signal });
        if (!response.ok) throw Error();
      } catch {
        if (closed) return;
        // A waiting host can retry transient relay failures until its lobby expires.
        if (++failures > 3 && (!host || connected)) throw Error();
        if (failures === 1) callbacks.status?.("Relay interrupted · retrying…");
        await new Promise((resolve) => setTimeout(resolve, Math.min(10000, 1000 * failures)));
        continue;
      }
      if (Number(response.headers.get("content-length")) > 8300) throw Error();
      const packet = new Uint8Array(await response.arrayBuffer());
      if (packet.length > 8300 || packet.length < 28) throw Error();
      const plain = await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: packet.subarray(0, 12),
          additionalData: bytes.encode(id),
        },
        key,
        packet.subarray(12),
      );
      const msg = JSON.parse(text.decode(plain));
      if (closed) return;
      if (failures) callbacks.status?.("Relay restored");
      failures = 0;
      incoming++;
      lastSeen = Date.now();
      if (!connected) {
        if (msg.type !== (host ? "hello" : "ready")) throw Error();
        if (msg.version !== version)
          return end(
            "Game versions differ. Refresh both tabs and create a new room.",
          );
        clearTimeout(timer);
        connected = true;
        if (host) send({ type: "ready", version });
        else expectState();
        heartbeat = setInterval(() => {
          if (Date.now() - lastSeen > 65000) failed();
          else if (Date.now() - lastSent >= 20000) send({ type: "ping" });
        }, 10000);
        callbacks.connected();
      } else if (msg.type === "leave")
        return end("The other player left the room.");
      else if (msg.type !== "ping") {
        if (!host && msg.type === "state") clearTimeout(replyTimer);
        callbacks.message(msg);
      }
    }
  }
  async function open() {
    const material = await crypto.subtle.importKey(
      "raw",
      bytes.encode(code),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt: bytes.encode("dead-relay-https-v1"),
          hash: "SHA-256",
          iterations: 200000,
        },
        material,
        384,
      ),
    );
    channel = Array.from(bits.subarray(0, 16), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    key = await crypto.subtle.importKey(
      "raw",
      bits.subarray(16),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    );
    if (closed) return;
    timer = setTimeout(
      () =>
        end(
          host
            ? "No one joined within 30 minutes. Create a new room."
            : "No reply. Check the 12-character code and keep the host tab open.",
        ),
      host ? 30 * 60 * 1000 : 30000,
    );
    if (host) callbacks.ready(code);
    else send({ type: "hello", version });
    await listen();
  }
  open().catch(failed);
  return {
    host,
    send,
    close() {
      if (!connected || closed) return end();
      send({ type: "leave" });
      queue.finally(() => end());
      timer = setTimeout(() => end(), 1800);
    },
  };
}
