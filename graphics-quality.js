export const graphicsPresets = {
  Low: {
    ratio: 0.52,
    mobile: 0.56,
    min: 0.42,
    interval: 55,
    texture: 64,
    shadow: 0,
    exposure: 1.12,
  },
  High: {
    ratio: 0.84,
    mobile: 0.9,
    min: 0.58,
    interval: 30,
    texture: 256,
    shadow: 1024,
    exposure: 1.12,
  },
  Ultra: {
    ratio: 1,
    mobile: 1,
    min: 0.67,
    interval: 22,
    texture: 512,
    shadow: 1536,
    exposure: 1.1,
  },
};

export function graphicsQuality(options) {
  const saved = options?.["Graphics quality"];
  if (typeof saved === "string" && Object.hasOwn(graphicsPresets, saved))
    return saved;
  return options?.["Low performance"] === true || options?.Graphics === false
    ? "Low"
    : "High";
}
