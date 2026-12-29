import { maxInventoryCapacity } from "./expansion-rules.js?v=expansion1-review";
import { parseClues, queueCapacity } from "./intel.js?v=item-engine";
import { historyItems } from "./match-history.js?v=item-engine";

export const decisionsKey = "dead-relay.decisions.v1";
export const decisionLimits = Object.freeze({
  matches: 24,
  actions: 240,
  characters: 300_000,
});
const validId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);
const integer = (n, min, max) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const knownItems = (list, max) =>
  Array.isArray(list) &&
  list.length <= max &&
  list.every((item) => historyItems.includes(item));

export function validateObservation(raw) {
  if (
    !raw ||
    !integer(raw.total, 1, queueCapacity) ||
    !integer(raw.surges, 0, raw.total) ||
    !integer(raw.max, 1, 12) ||
    !integer(raw.hp, 1, raw.max) ||
    !integer(raw.rivalHp, 1, raw.max) ||
    !integer(raw.rivalCount, 0, maxInventoryCapacity) ||
    !knownItems(raw.hand, maxInventoryCapacity) ||
    !knownItems(raw.used, historyItems.length) ||
    !(raw.itemLimit === null || integer(raw.itemLimit, 1, 3)) ||
    ![1, 2].includes(raw.mult) ||
    ![null, true, false].includes(raw.peek) ||
    ![raw.shield, raw.rivalShield, raw.inverted, raw.skip].every(
      (value) => typeof value === "boolean",
    ) ||
    !Array.isArray(raw.clues) ||
    (raw.peek === true && !raw.surges) ||
    (raw.peek === false && raw.surges === raw.total)
  )
    return null;
  const { total, surges, peek } = raw;
  const clues = raw.clues.length
    ? parseClues(raw.clues, { total, surges, peek })
    : [];
  if (clues.length !== raw.clues.length) return null;
  const {
    max,
    hp,
    rivalHp,
    rivalCount,
    hand,
    used,
    itemLimit,
    mult,
    shield,
    rivalShield,
    inverted,
    skip,
  } = raw;
  return {
    total,
    surges,
    max,
    hp,
    rivalHp,
    rivalCount,
    hand: [...hand],
    used: [...used],
    itemLimit,
    mult,
    shield,
    rivalShield,
    inverted,
    skip,
    peek,
    clues: clues.map((clue) => [...clue]),
  };
}

// Accept a sanitized match-view shape and copy only the actor's own evidence.
export function observeDecision(view) {
  if (
    !view ||
    view.phase !== "play" ||
    view.turn !== view.you ||
    view.shared ||
    view.mastery
  )
    return null;
  const me = view.players.find((player) => player.id === view.you);
  const rival = view.players.find((player) => player.id !== view.you);
  if (!me || !rival) return null;
  return validateObservation({
    total: view.total,
    surges: view.bad,
    peek: view.peek ?? null,
    clues: view.clues ?? [],
    max: view.max,
    hp: me.hp,
    rivalHp: rival.hp,
    rivalCount: rival.count,
    hand: view.hand,
    used: view.used,
    itemLimit: Number.isFinite(view.itemLimit) ? view.itemLimit : null,
    mult: view.mult,
    shield: !!me.shield,
    rivalShield: !!rival.shield,
    skip: !!view.skip,
    inverted: !!view.inverted,
  });
}

export function decisionNotebook(storage) {
  let activeId,
    active = {},
    count = 0,
    temporary;
  const wrap = (matches) => JSON.stringify({ version: 1, matches });
  function read() {
    try {
      const json = storage?.getItem(decisionsKey);
      if (!json || json.length > decisionLimits.characters) return [];
      const data = JSON.parse(json);
      return data?.version === 1 && Array.isArray(data.matches)
        ? data.matches
            .filter(
              (row) =>
                validId(row?.id) &&
                [0, 1].includes(row.seat) &&
                row.actions &&
                typeof row.actions === "object",
            )
            .slice(0, decisionLimits.matches)
        : [];
    } catch {
      return [];
    }
  }
  function write(matches) {
    try {
      if (!storage) return false;
      storage.setItem(decisionsKey, wrap(matches));
      return true;
    } catch {
      return false;
    }
  }
  function record(id, index, raw) {
    if (!validId(id) || !integer(index, 0, 100_000)) return;
    const note = validateObservation(raw);
    if (!note) return;
    if (activeId !== id) {
      activeId = id;
      active = {};
      count = 0;
    }
    if (!Object.hasOwn(active, index) && count < decisionLimits.actions) {
      active[index] = note;
      count++;
    }
  }
  return {
    record,
    // Active notes go only into the local tab checkpoint for this match.
    checkpoint(id) {
      return id === activeId ? active : undefined;
    },
    restore(id, actions) {
      for (const [index, raw] of Object.entries(actions ?? {}).slice(0, decisionLimits.actions)) {
        if (/^(0|[1-9]\d*)$/.test(index)) record(id, Number(index), raw);
      }
    },
    finish(id, seat) {
      if (
        id !== activeId ||
        ![0, 1].includes(seat) ||
        !Object.keys(active).length
      )
        return;
      const rows = read();
      const previous =
        rows.find((row) => row.id === id && row.seat === seat) ??
        (temporary?.id === id && temporary.seat === seat ? temporary : null);
      const actions = Object.fromEntries(
        Object.entries({ ...active, ...previous?.actions }).slice(
          0,
          decisionLimits.actions,
        ),
      );
      const entry = { id, seat, actions };
      activeId = undefined;
      active = {};
      const kept = [entry, ...rows.filter((row) => row.id !== id)].slice(
        0,
        decisionLimits.matches,
      );
      while (kept.length > 1 && wrap(kept).length > decisionLimits.characters)
        kept.pop();
      if (!write(kept)) temporary = entry;
      else if (temporary?.id === id) temporary = null;
    },
    forRecord(record) {
      if (
        !validId(record?.id) ||
        ![0, 1].includes(record.perspective) ||
        record.endedAt == null
      )
        return {};
      const entry = [temporary, ...read()].find(
        (row) => row?.id === record.id && row.seat === record.perspective,
      );
      return entry
        ? Object.fromEntries(
            Object.entries(entry.actions)
              .slice(0, decisionLimits.actions)
              .flatMap(([index, raw]) => {
                const note = validateObservation(raw);
                return note &&
                  /^\d+$/.test(index) &&
                  integer(Number(index), 0, record.events.length - 1) &&
                  record.events[index]?.actor === record.perspective
                  ? [[index, note]]
                  : [];
              }),
          )
        : {};
    },
    remove(id) {
      if (temporary?.id === id) temporary = null;
      if (activeId === id) {
        activeId = undefined;
        active = {};
      }
      const rows = read();
      if (rows.some((row) => row.id === id))
        write(rows.filter((row) => row.id !== id));
    },
    clear() {
      activeId = undefined;
      active = {};
      temporary = null;
      try {
        storage?.removeItem(decisionsKey);
      } catch {}
    },
  };
}
