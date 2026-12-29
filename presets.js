import { validEnvironmentChoice } from "./environments.js?v=env1";
import { validOpponent } from "./opponents.js?v=robots1";
export const presetKey = "dead-relay.presets.v1";
export const maxPresets = 20;
const reserved = ["classic", "quick match", "full kit", "no items", "custom"];
export const presetFields = [
  "health",
  "initial",
  "refill",
  "size",
  "limit",
  "starter",
  "distribution",
  "environment",
];
const allowed = {
  health: Array.from({ length: 12 }, (_, i) => String(i + 1)),
  initial: ["0", "1", "2", "3", "4"],
  refill: ["auto", "0", "1", "2", "3", "4"],
  size: ["auto", "2", "3", "4", "5", "6", "7", "8"],
  limit: ["1", "2", "3", "all"],
  starter: ["random", "one", "two", "alternate"],
  distribution: ["balanced", "variable"],
  difficulty: ["Easy", "Medium", "Hard", "Expert"],
};
export function validPresetName(name) {
  return (
    typeof name === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9 _-]{0,29}$/.test(name) &&
    name === name.trim() &&
    !reserved.includes(name.toLowerCase())
  );
}
export function cleanPreset(value) {
  if (!value || !validPresetName(value.name)) return null;
  const settings = {};
  for (const field of presetFields) {
    const v =
      field === "distribution" && value.settings?.[field] === undefined
        ? "balanced"
        : value.settings?.[field];
    if (field === "environment") {
      if (v === undefined) continue;
      if (!validEnvironmentChoice(v)) return null;
      settings.environment = v;
      continue;
    }
    if (!allowed[field].includes(v)) return null;
    settings[field] = v;
  }
  if (allowed.difficulty.includes(value.settings?.difficulty))
    settings.difficulty = value.settings.difficulty;
  if (
    value.settings?.opponent === "random" ||
    validOpponent(value.settings?.opponent)
  )
    settings.opponent = value.settings.opponent;
  return { name: value.name, settings };
}
export function loadPresets(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(presetKey) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw
      .map(cleanPreset)
      .filter((p) => {
        if (!p || seen.has(p.name.toLowerCase())) return false;
        seen.add(p.name.toLowerCase());
        return true;
      })
      .slice(0, maxPresets);
  } catch {
    return [];
  }
}
export function savePresets(storage, entries) {
  if (!storage || !Array.isArray(entries) || entries.length > maxPresets)
    return false;
  const clean = entries.map(cleanPreset);
  if (
    clean.some((p) => !p) ||
    new Set(clean.map((p) => p.name.toLowerCase())).size !== clean.length
  )
    return false;
  try {
    storage.setItem(presetKey, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
