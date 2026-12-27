import { relayTimings } from "./relay.js?v=online2";
import { secret, validSecret, validWire } from "./relay-wire.js?v=online2";

const relayKey = "dead-relay.online.transport.v2";
const matchKey = "dead-relay.online.match.v2";
const id = (value) => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
export const revisionNumber = (value) =>
  Number.isSafeInteger(value) && value >= 0;
export function moveCommand(matchId, rev, action, target) {
  return {
    type: "move",
    matchId,
    rev,
    id: secret().slice(0, 32),
    action,
    target,
  };
}
export function validMove(command) {
  return (
    id(command?.id) &&
    id(command.matchId) &&
    revisionNumber(command.rev) &&
    typeof command.action === "string" &&
    command.action.length <= 32 &&
    ["one", "two"].includes(command.target)
  );
}
export function applyGuestMove(match, revision, previous, command, apply) {
  if (!validMove(command)) return null;
  if (previous?.id === command.id) return previous;
  const accepted = Boolean(
    match &&
    command.matchId === match.matchId &&
    command.rev === revision &&
    match.turn === "two" &&
    match.phase === "play" &&
    apply(command.action, command.target),
  );
  return { id: command.id, accepted };
}
export function validAck(ack) {
  return id(ack?.id) && typeof ack.accepted === "boolean";
}

export function sessionStore(storage, now = Date.now) {
  function read(key) {
    try {
      return JSON.parse(storage?.getItem(key) ?? "null");
    } catch {
      return null;
    }
  }
  function write(key, value) {
    try {
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      try {
        storage?.removeItem(key);
      } catch {}
      return false;
    }
  }
  function clear() {
    for (const key of [relayKey, matchKey])
      try {
        storage?.removeItem(key);
      } catch {}
  }
  return {
    clear,
    expired() {
      const relay = read(relayKey);
      const app = read(matchKey);
      return (
        validSecret(relay?.binding) &&
        relay.binding === app?.binding &&
        Number.isFinite(relay.seen) &&
        now() - relay.seen >= relayTimings.idle
      );
    },
    relay: (checkpoint) => write(relayKey, checkpoint),
    match: (binding, checkpoint) => write(matchKey, { binding, ...checkpoint }),
    load() {
      const relay = read(relayKey);
      const app = read(matchKey);
      if (
        !validSecret(relay?.binding) ||
        typeof relay.host !== "boolean" ||
        !Number.isFinite(relay.seen) ||
        relay.seen > now() ||
        now() - relay.seen >= relayTimings.idle ||
        !validWire(relay.wire) ||
        relay.binding !== app?.binding ||
        !revisionNumber(app.revision) ||
        !id(app.snapshot?.matchId)
      ) {
        clear();
        return null;
      }
      return { relay, app };
    },
  };
}
