import { compare, pairings, settingsFor, variants } from "./ai/simulation.mjs";

const available = new Set([
  "suite",
  "preset",
  "settings",
  "pairs",
  "seed",
  "format",
  "left",
  "right",
]);
function argumentsFrom(args) {
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].slice(2);
    if (
      !args[i].startsWith("--") ||
      !available.has(key) ||
      args[i + 1] === undefined
    )
      throw new Error("Unknown or incomplete option " + args[i]);
    options[key] = args[i + 1];
  }
  return options;
}

function parseVariant(text) {
  const [robot, level, engine = "2.0", extra] = text.split(":");
  const variant = variants.find(
    ({ opponent, difficulty }) =>
      opponent === robot && difficulty.toLowerCase() === level?.toLowerCase(),
  );
  if (!variant || extra !== undefined || !["legacy", "2.0"].includes(engine))
    throw new Error("Invalid variant " + text);
  return { ...variant, engine };
}

function csv(meta, results) {
  const cell = (value) =>
    typeof value === "string"
      ? JSON.stringify(value)
      : typeof value === "object"
        ? '"' + JSON.stringify(value).replaceAll('"', '""') + '"'
        : value;
  const header = Object.keys({ ...meta, ...results[0] }).join(",");
  const lines = results.map((result) =>
    Object.values({ ...meta, ...result })
      .map(cell)
      .join(","),
  );
  return [header, ...lines].join("\n");
}

try {
  const input = argumentsFrom(process.argv.slice(2));
  const pairs = Number(input.pairs ?? 100),
    seed = Number(input.seed ?? 20261223);
  const format = input.format ?? "json",
    preset = input.preset ?? "classic";
  if (
    !Number.isSafeInteger(pairs) ||
    pairs < 1 ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw new Error(
      "Use a positive integer pair count and an unsigned 32-bit seed",
    );
  if (!["json", "csv"].includes(format)) throw new Error("Choose JSON or CSV");
  if (Boolean(input.left) !== Boolean(input.right))
    throw new Error("Supply both --left and --right");
  const overrides = input.settings ? JSON.parse(input.settings) : {};
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
    throw new Error("Settings must be a JSON object");
  const settings = settingsFor(preset, overrides);
  const suite = input.left ? "head-to-head" : (input.suite ?? "baseline");
  const matches = input.left
    ? [[parseVariant(input.left), parseVariant(input.right)]]
    : pairings(suite);
  const results = matches.map(([left, right]) =>
    compare(left, right, { pairs, seed, settings }),
  );
  const meta = { suite, preset, pairs, seed, settings };
  console.log(
    format === "csv"
      ? csv(meta, results)
      : JSON.stringify({ ...meta, results }, null, 2),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
