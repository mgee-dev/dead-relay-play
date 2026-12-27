// Bit zero is the next pulse. Each private clue gives a count for a set of positions.
export const queueCapacity = 10;
export const spectrumMask = 0b111;
const masks = Array.from({ length: 1 << queueCapacity }, (_, mask) => mask);
const sizes = masks.map((mask) => mask.toString(2).replaceAll("0", "").length);
const populations = Array.from({ length: queueCapacity + 1 }, (_, total) =>
  Array.from({ length: total + 1 }, (_, surges) =>
    masks.slice(0, 1 << total).filter((mask) => sizes[mask] === surges),
  ),
);

function candidates({ total, surges, peek, clues }) {
  return populations[total][surges].filter(
    (mask) =>
      (peek == null || (mask & 1) === Number(peek)) &&
      (clues ?? []).every(
        ([positions, count]) => sizes[mask & positions] === count,
      ),
  );
}

export function privateChance(view) {
  if (view.peek != null) return Number(view.peek);
  if (!view.clues?.length) return view.surges / view.total;
  const possible = candidates(view);
  return possible.filter((mask) => mask & 1).length / possible.length;
}

export function spectrumOutcomes(view) {
  if (view.total < 3) return [];
  const possible = candidates(view);
  const counts = [0, 0, 0, 0];
  for (const mask of possible) counts[sizes[mask & spectrumMask]]++;
  return counts.flatMap((count, surges) =>
    count ? [{ surges, weight: count / possible.length }] : [],
  );
}

export function rotateClues({ total, peek, clues }) {
  const known =
    peek == null ? (clues ?? []) : [...(clues ?? []), [1, Number(peek)]];
  return known.map(([mask, surges]) => [
    (mask >> 1) | ((mask & 1) << (total - 1)),
    surges,
  ]);
}

export function consumeClues(clues, surge) {
  return (clues ?? []).flatMap(([mask, count]) =>
    mask > 1 ? [[mask >> 1, count - (mask & 1) * Number(surge)]] : [],
  );
}

export function parseClues(clues, view) {
  if (!Array.isArray(clues) || clues.length > 2) return [];
  const valid = clues.every(
    (clue) =>
      Array.isArray(clue) &&
      clue.length === 2 &&
      Number.isInteger(clue[0]) &&
      clue[0] > 0 &&
      clue[0] < (1 << view.total) &&
      Number.isInteger(clue[1]) &&
      clue[1] >= 0 &&
      clue[1] <= sizes[clue[0]],
  );
  return valid && candidates({ ...view, clues }).length ? clues : [];
}

export function clueText([mask, surges], total) {
  const positions = Array.from({ length: total }, (_, i) => i + 1).filter(
    (position) => mask & (1 << (position - 1)),
  );
  const where =
    mask === spectrumMask
      ? "Next three"
      : positions.length === 1 && positions[0] === total
        ? "Last pulse"
        : "Slots " + positions.join(", ");
  return (
    where +
    " · " +
    (positions.length - surges) +
    " Clear / " +
    surges +
    " Surge"
  );
}
