export function encodeContent(prefix, record) {
  const bytes = new TextEncoder().encode(JSON.stringify(record));
  return (
    prefix +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}

export function decodeContent(prefix, input, limit = 6000) {
  if (typeof input !== "string" || input.length > limit) return null;
  const raw = input.trim();
  try {
    if (raw.startsWith("{")) return JSON.parse(raw);
    if (
      !raw.startsWith(prefix) ||
      !/^[A-Za-z0-9_-]+$/.test(raw.slice(prefix.length))
    )
      return null;
    const decoded = atob(
      raw.slice(prefix.length).replaceAll("-", "+").replaceAll("_", "/"),
    );
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(decoded, (char) => char.charCodeAt(0)),
      ),
    );
  } catch {
    return null;
  }
}

export function contentLibrary(storage, key, validate, limit = 24) {
  let entries = [];
  try {
    const value = JSON.parse(storage?.getItem(key) ?? "[]");
    if (Array.isArray(value))
      entries = value.slice(0, limit).map(validate).filter(Boolean);
  } catch {}
  const nameKey = (name) => name.toLowerCase();
  const matches = (a, b) => nameKey(a) === nameKey(b);
  function commit(next) {
    entries = next;
    try {
      if (!storage) return { ok: true, saved: false };
      storage.setItem(key, JSON.stringify(entries));
      return { ok: true, saved: true };
    } catch {
      return { ok: true, saved: false };
    }
  }
  return {
    list: () => structuredClone(entries),
    save(value, replacing) {
      const entry = validate(value);
      if (
        !entry ||
        entries.some(
          (row) =>
            matches(row.name, entry.name) &&
            (!replacing || !matches(row.name, replacing)),
        )
      )
        return { ok: false };
      const index = replacing
        ? entries.findIndex((row) => matches(row.name, replacing))
        : -1;
      if (index < 0 && entries.length >= limit) return { ok: false };
      const next = [...entries];
      if (index < 0) next.push(entry);
      else next[index] = entry;
      return commit(next);
    },
    remove(name) {
      const next = entries.filter((row) => !matches(row.name, name));
      return next.length !== entries.length ? commit(next) : { ok: false };
    },
  };
}

export function scenarioKeyFor(scenario) {
  const { name, description, collection, ...game } = scenario;
  return JSON.stringify(game);
}
