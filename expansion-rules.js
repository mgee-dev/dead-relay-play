import { validEnvironmentChoice } from "./environments.js?v=env1";

export const standardRefillWeights = Object.freeze({
  Spyglass: 12,
  Discard: 11,
  Jammer: 9,
  Inverter: 9,
  Steal: 10,
  Shield: 8,
  Amplifier: 11,
  "Repair Pack": 14,
  Equilibrium: 4,
  Generator: 2,
  Spectrum: 5,
});
export const defaultTickets = Object.freeze({
  ...standardRefillWeights,
  "Unstable Battery": 5,
});
export const activeItems = Object.freeze(Object.keys(defaultTickets));
export const openingItems = Object.freeze([
  "Spyglass",
  "Discard",
  "Jammer",
  "Inverter",
  "Shield",
  "Amplifier",
]);
export const maxInventoryCapacity = 6;
export const seriesFormats = [1, 3, 5, 7];
export const recoveryItems = Object.freeze(["Repair Pack", "Unstable Battery"]);

const duelModes = ["solo", "shared", "online"];
const humanModes = ["shared", "online"];
export const variants = Object.freeze({
  classic: {
    name: "Classic",
    modes: duelModes,
    description: "Ordinary relay rules and competitive opening deals.",
    replay: "match",
  },
  draft: {
    name: "Resource Draft",
    modes: humanModes,
    description:
      "Choose from a shared market in a snake draft. Opening picks are public.",
    replay: "match",
    prelude: "draft",
  },
  stock: {
    name: "Limited Stock",
    modes: duelModes,
    description:
      "Every delivery draws from a finite shared reserve. Play continues after it runs dry.",
    replay: "match",
    supply: "finite",
  },
  adaptive: {
    name: "Adaptive Grid",
    modes: duelModes,
    description:
      "A repeating, announced refill cycle rewards planning around lean and generous rounds.",
    replay: "match",
    supply: "adaptive",
  },
  mirror: {
    name: "Mirror",
    modes: duelModes,
    description: "Both grids start with the same randomly drawn kit.",
    replay: "match",
    opening: "mirror",
  },
  puzzle: {
    name: "Strategic Puzzle",
    modes: ["workshop"],
    description:
      "Two players solve identical challenges in turn. Reveal results together.",
    replay: "workshop",
  },
});
export const variantId = (id) => Object.hasOwn(variants, id);
export const integer = (n, low, high = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= low && n <= high;
const nullable = (n, low, high) => n === null || integer(n, low, high);
const plain = (value) =>
  value && typeof value === "object" && !Array.isArray(value);

export function effectiveTickets(settings) {
  const weights = settings.expansion?.weights ?? defaultTickets;
  return Object.fromEntries(
    activeItems.map((name) => [
      name,
      settings.max === 1 && recoveryItems.includes(name) ? 0 : weights[name],
    ]),
  );
}

export function openingPool(settings, draft = false) {
  const weights = effectiveTickets(settings);
  const source = settings.expansion?.weights
    ? activeItems.filter(
        (item) => item !== "Steal" && !recoveryItems.includes(item),
      )
    : openingItems;
  return source.filter(
    (item) => weights[item] > 0 && (!draft || item !== "Generator"),
  );
}

export function readExpansion(input) {
  if (
    !plain(input) ||
    input.v !== 1 ||
    !variantId(input.variant) ||
    input.variant === "puzzle" ||
    !integer(input.capacity, 1, maxInventoryCapacity) ||
    (input.name !== undefined && !validName(input.name))
  )
    return null;
  const weights = input.weights;
  if (
    weights !== null &&
    (!plain(weights) ||
      Object.keys(weights).length !== activeItems.length ||
      !activeItems.every(
        (item) =>
          Object.hasOwn(weights, item) && integer(weights[item], 0, 100),
      ))
  )
    return null;
  return {
    v: 1,
    variant: input.variant,
    capacity: input.capacity,
    weights:
      weights &&
      Object.fromEntries(activeItems.map((item) => [item, weights[item]])),
    ...(input.name ? { name: input.name } : {}),
  };
}

export const ordinaryRules = Object.freeze({
  max: 6,
  startItems: 2,
  refill: null,
  roundSize: null,
  itemLimit: 3,
  firstTurn: "random",
  pulseDistribution: "balanced",
  environmentChoice: "random",
  format: 1,
});
export const validName = (name) =>
  typeof name === "string" &&
  /^[A-Za-z0-9][A-Za-z0-9 _-]{0,29}$/.test(name) &&
  name === name.trim();

export function rulesError(input, mode) {
  if (
    !plain(input) ||
    !integer(input.max, 1, 12) ||
    !integer(input.startItems, 0, 4) ||
    !nullable(input.refill, 0, 4) ||
    !nullable(input.roundSize, 2, 8) ||
    !nullable(input.itemLimit, 1, 3) ||
    !["one", "two", "random", "alternate"].includes(input.firstTurn) ||
    !["balanced", "variable"].includes(input.pulseDistribution) ||
    !validEnvironmentChoice(input.environmentChoice) ||
    !seriesFormats.includes(input.format)
  )
    return "Check the match settings.";
  if (
    mode === "solo" &&
    (input.format !== 1 || input.firstTurn === "alternate")
  )
    return "Series and alternating starts require two people.";
  const expansion =
    input.expansion === undefined ? null : readExpansion(input.expansion);
  if (input.expansion !== undefined && !expansion)
    return "The advanced rules are invalid.";
  if (!expansion) return "";
  const { capacity, variant } = expansion;
  if (mode && !variants[variant].modes.includes(mode))
    return variants[variant].name + " is unavailable in this mode.";
  if (input.startItems > capacity)
    return "Opening items cannot exceed inventory capacity.";
  if (variant === "draft" && input.startItems === 0)
    return "Resource Draft requires at least one opening item.";
  const settings = { ...input, expansion };
  if (input.startItems > openingPool(settings, variant === "draft").length)
    return "Enable enough different opening modules.";
  if (
    ((input.refill ?? 2) > 0 || variant === "adaptive") &&
    !Object.values(effectiveTickets(settings)).some(Boolean)
  )
    return "Enable at least one module eligible for replenishment.";
  return "";
}

export function readRules(input, mode) {
  if (rulesError(input, mode)) return null;
  const {
    max,
    startItems,
    refill,
    roundSize,
    itemLimit,
    firstTurn,
    pulseDistribution,
    environmentChoice,
    format,
  } = input;
  return {
    max,
    startItems,
    refill,
    roundSize,
    itemLimit,
    firstTurn,
    pulseDistribution,
    environmentChoice,
    format,
    ...(input.expansion === undefined
      ? {}
      : { expansion: readExpansion(input.expansion) }),
  };
}

export function refillChances(settings) {
  const tickets = effectiveTickets(settings);
  const total = Object.values(tickets).reduce((sum, n) => sum + n, 0);
  return Object.fromEntries(
    activeItems.map((item) => [item, total ? tickets[item] / total : 0]),
  );
}

export function readRuleset(value) {
  if (
    !plain(value) ||
    value.v !== 1 ||
    !validName(value.name) ||
    typeof value.description !== "string" ||
    value.description.length > 240
  )
    return null;
  const rules = readRules(value.rules);
  return (
    rules && { v: 1, name: value.name, description: value.description, rules }
  );
}
