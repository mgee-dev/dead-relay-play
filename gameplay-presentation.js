// Commit order belongs to the caller. Faster modes keep a short backlog;
// Cinematic preserves more of the original action sequence without an unbounded queue.
export function presentationQueue(present, changed = () => {}, waitingLimit = () => 2) {
  let active = null;
  const waiting = [];
  function next() {
    if (active || !waiting.length) return;
    const frame = waiting.shift();
    const controller = new AbortController();
    active = controller;
    changed();
    void Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted)
          return present(frame, controller.signal);
      })
      .catch(() => changed(frame))
      .finally(() => {
        if (active !== controller) return;
        active = null;
        next();
        changed();
      });
  }
  return {
    get busy() {
      return !!active || waiting.length > 0;
    },
    push(frame) {
      waiting.push(frame);
      const limit = waitingLimit() === 8 ? 8 : 2;
      while (waiting.length > limit) waiting.shift();
      next();
    },
    clear() {
      waiting.length = 0;
      active?.abort();
      active = null;
      changed();
    },
  };
}

// Standard was the original automatically saved default. Restore the full
// presentation once, while retaining an explicitly selected Rapid preference.
export function initialPresentationPace(saved) {
  const name = saved?.["Gameplay pacing"];
  if (name === "Rapid" || name === "Cinematic") return name;
  return name === "Standard" && saved?.cinematicPresentationRevision === 1
    ? "Standard" : "Cinematic";
}

export function presentationPace(name, multiplayer) {
  if (!multiplayer || name === "Cinematic") return { speed: 1, settle: 300 };
  return name === "Rapid"
    ? { speed: 3.2, settle: 24 }
    : { speed: 1.6, settle: 75 };
}

// A commitment can be retried at the transport layer with its original ID.
// Presentation can overshoot or be cancelled without reopening input.
export function canSubmit({
  inPlay,
  ownTurn,
  covered,
  ready,
  pending,
  presenting,
}) {
  return inPlay && ownTurn && !covered && ready && !pending && !presenting;
}

function key(node) {
  if (node.nodeType !== 1) return String(node.nodeType);
  const { op, id, grid } = node.dataset;
  return op || grid
    ? node.tagName + ":" + [op, id, grid].join("/")
    : node.tagName + ":" + (node.getAttribute("class")?.split(" ")[0] ?? "");
}

function updateNode(current, next) {
  if (current.nodeType !== 1) {
    if (current.nodeValue !== next.nodeValue)
      current.nodeValue = next.nodeValue;
    return;
  }
  for (const { name } of [...current.attributes])
    if (!next.hasAttribute(name) && name !== "tabindex")
      current.removeAttribute(name);
  for (const { name, value } of next.attributes)
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  patchChildren(current, next);
}

// Match within a section by its stable role, item or route key. Moving a
// focused node is rare because the HUD maintains its section and seat order.
export function patchChildren(current, next) {
  let cursor = current.firstChild;
  for (const wanted of [...next.childNodes]) {
    const id = key(wanted);
    let found = cursor;
    while (found && key(found) !== id) found = found.nextSibling;
    if (!found) {
      current.insertBefore(wanted, cursor);
      continue;
    }
    while (cursor !== found) {
      const stale = cursor;
      cursor = cursor.nextSibling;
      stale.remove();
    }
    updateNode(found, wanted);
    cursor = found.nextSibling;
  }
  while (cursor) {
    const stale = cursor;
    cursor = cursor.nextSibling;
    stale.remove();
  }
}
