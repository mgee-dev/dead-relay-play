import { relayTimings, relayVersion } from "./relay.js?v=experience1";
import {
  secret,
  validSecret,
  validWire,
} from "./relay-wire.js?v=online2-review";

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

export const validTicket = id;

export function matchingSync(expected, message) {
  return (
    !!expected &&
    expected.ticket === message?.ticket &&
    expected.matchId === message.matchId &&
    expected.rev === message.rev
  );
}

export function guestRecovery(nextTicket = () => secret().slice(0, 32)) {
  let ticket = null;
  let snapshot = null;
  return {
    get ticket() {
      return ticket;
    },
    begin(renew = false) {
      if (!ticket || renew) {
        ticket = nextTicket();
        snapshot = null;
      }
      return ticket;
    },
    install(message, matchId) {
      if (!ticket || message.ticket !== ticket) return null;
      snapshot = { ticket, matchId, rev: message.rev };
      return snapshot;
    },
    finish(message) {
      if (!matchingSync(snapshot, message)) return false;
      ticket = snapshot = null;
      return true;
    },
  };
}

export function onlineControls(reachable, syncing, pending, animating) {
  const ready = reachable && !syncing;
  return {
    awaiting: !ready || !!pending,
    busy: !ready || !!pending || animating,
  };
}

export function reconcileMove(move, matchId, revision, ack) {
  if (!move) return null;
  if (validAck(ack) && ack.id === move.id)
    return ack.accepted ? "committed" : "rejected";
  if (move.matchId !== matchId || move.rev < revision) return "superseded";
  return "pending";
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
        relay?.version !== relayVersion ||
        !validSecret(relay.binding) ||
        typeof relay.host !== "boolean" ||
        !Number.isFinite(relay.seen) ||
        relay.seen > now() ||
        now() - relay.seen >= relayTimings.idle ||
        !validWire(relay.wire) ||
        relay.binding !== app?.binding ||
        !revisionNumber(app.revision) ||
        !(id(app.snapshot?.matchId) || (app.snapshot === null && id(app.experience?.id)))
      ) {
        clear();
        return null;
      }
      return { relay, app };
    },
  };
}
