import { relayRoom } from "./relay.js";
import { tools } from "./game.js?v=limits1";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const token = (n) =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(n)),
    (v) => alphabet[v % 32],
  ).join("");
const prefix = "deadrelay-v1-";
const names = ["Host", "Guest"];
const ids = ["one", "two"];
const items = [...tools, "Unstable Battery"];
export const validCode = (s) =>
  [8, 12].includes(s.length) && [...s].every((c) => alphabet.includes(c));

// Send only the guest's view. Never send pulse order or the host's hand or peek.
export function guestView(r) {
  const me = r.players[1];
  return {
    phase: r.phase,
    round: r.round,
    turn: r.turn,
    max: r.max,
    players: r.players.map((p) => ({
      hp: p.hp,
      shield: p.shield,
      count: p.hand.length,
    })),
    used: r.used,
    hand: me.hand,
    peek: me.peek,
    log: r.log,
    total: r.pulses.length,
    bad: r.pulses.filter(Boolean).length,
    last: r.last,
    mult: r.mult,
    inverted: r.inverted,
    skip: r.skip,
    itemLimit: Number.isFinite(r.itemLimit) ? r.itemLimit : 0,
    item: r.item || null,
    effect: r.effect || null,
  };
}
function check(ok) {
  if (!ok) throw Error("Invalid game message");
}
function number(n, max) {
  check(Number.isInteger(n) && n >= 0 && n <= max);
  return n;
}
function list(arr) {
  check(
    Array.isArray(arr) &&
      arr.length <= 9 &&
      arr.every((x) => items.includes(x)),
  );
  return arr;
}
export function readView(v) {
  check(ids.includes(v.turn) && ["play", "end"].includes(v.phase));
  check(Array.isArray(v.players) && v.players.length === 2);
  check(
    Array.isArray(v.log) &&
      v.log.length <= 6 &&
      v.log.every(
        (s) => typeof s === "string" && s.length <= 180 && !/[<>&]/.test(s),
      ),
  );
  const players = v.players.map((p, i) => ({
    id: ids[i],
    name: names[i],
    hp: number(p.hp, 12),
    shield: !!p.shield,
    count: number(p.count, 4),
  }));
  const item = v.item,
    e = v.effect;
  if (item) check(items.includes(item.name) && names.includes(item.actor));
  return {
    online: true,
    shared: false,
    you: "two",
    turn: v.turn,
    phase: v.phase,
    winner: players.find((p) => p.id === v.turn).name,
    round: number(v.round, 100000),
    max: number(v.max, 12),
    hand: list(v.hand),
    used: list(v.used),
    players,
    log: v.log,
    peek: typeof v.peek === "boolean" ? v.peek : null,
    total: number(v.total, 8),
    bad: number(v.bad, 8),
    mult: v.mult === 2 ? 2 : 1,
    skip: !!v.skip,
    inverted: !!v.inverted,
    last: ["Safe", "Dangerous"].includes(v.last) ? v.last : null,
    itemLimit: number(v.itemLimit, 3) || Infinity,
    item: item
      ? {
          name: item.name,
          actor: item.actor,
          change: Number.isInteger(item.change) ? item.change : null,
        }
      : null,
    effect: e
      ? {
          opponent: !!e.opponent,
          ownTurn: !!e.ownTurn,
          live: !!e.live,
          damage: number(e.damage, 2),
        }
      : null,
  };
}

export function room(code, callbacks, relay = false) {
  if (relay) return relayRoom(code || token(12), !code, callbacks);
  const host = !code;
  code ||= token(8);
  let peer,
    channel,
    timeout,
    heartbeat,
    closed = false,
    connected = false,
    lastSeen;
  const end = (reason) => {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    clearInterval(heartbeat);
    channel?.close();
    peer?.destroy();
    if (reason) callbacks.error(reason);
  };
  function send(msg) {
    if (!connected || closed) return false;
    try {
      channel.send(JSON.stringify(msg));
      return true;
    } catch {
      end("Connection lost. Create a new room to play again.");
      return false;
    }
  }
  function attach(c) {
    if (closed || channel || c.serialization !== "raw") {
      c.close();
      return;
    }
    channel = c;
    clearTimeout(timeout);
    timeout = setTimeout(
      () =>
        end(
          "Direct play timed out. Ask the host to choose Host with relay and share the new 12-character code.",
        ),
      22000,
    );
    c.on("close", () =>
      end("The direct connection closed. Try Host with relay for a new room."),
    );
    c.on("error", () =>
      end("Direct connection failed. Try Host with relay instead."),
    );
    c.on("data", (raw) => {
      if (closed) return;
      try {
        check(typeof raw === "string" && raw.length <= 8192);
        const msg = JSON.parse(raw);
        lastSeen = Date.now();
        if (msg.type === "ping") return;
        if (msg.type === "leave") return end("The other player left the room.");
        callbacks.message(msg);
      } catch {
        end("The game versions don’t match. Reload both devices.");
      }
    });
    c.on("open", () => {
      if (closed) return;
      clearTimeout(timeout);
      connected = true;
      lastSeen = Date.now();
      heartbeat = setInterval(() => {
        if (Date.now() - lastSeen > 35000)
          end("The other player stopped responding. Start a new room.");
        else send({ type: "ping" });
      }, 5000);
      callbacks.connected();
    });
  }
  async function open() {
    timeout = setTimeout(
      () => end("Room service unavailable. Check your internet and try again."),
      18000,
    );
    await import("./peerjs/peerjs.min.js");
    if (closed) return;
    if (!window.RTCPeerConnection)
      return end(
        "This browser lacks direct play. Try Host with relay instead.",
      );
    // Explicit STUN-only configuration. No paid TURN relay or API key.
    peer = new window.Peer(prefix + (host ? code : token(20)), {
      secure: true,
      config: {
        iceServers: [
          {
            urls: [
              "stun:stun.l.google.com:19302",
              "stun:stun.cloudflare.com:3478",
            ],
          },
        ],
      },
    });
    peer.on("open", () => {
      if (closed) return;
      clearTimeout(timeout);
      if (host) callbacks.ready(code);
      else
        attach(
          peer.connect(prefix + code, { serialization: "raw", reliable: true }),
        );
    });
    peer.on("connection", (c) => {
      if (host && !channel && c.peer.startsWith(prefix)) attach(c);
      else c.close();
    });
    peer.on("call", (c) => c.close());
    peer.on("disconnected", () => {
      if (!connected) end("Room service disconnected. Please try again.");
    });
    peer.on("error", (e) => {
      if (connected) return;
      end(
        e.type === "peer-unavailable"
          ? "Room not found. Check the code and make sure the host is waiting."
          : "Could not open the room. Check your connection and try again.",
      );
    });
  }
  open().catch(() =>
    end("Could not load online play. Reload the page and try again."),
  );
  return {
    host,
    send,
    close() {
      if (connected) send({ type: "leave" });
      end();
    },
  };
}
