import { activeItems, refillChances, variants } from "./expansion-rules.js?v=expansion1";
import { environments } from "./environments.js?v=env1";
import { historyItems } from "./match-history.js?v=experience1";
import {
  formatName,
  seriesScore,
  seriesWinner,
  winsNeeded,
} from "./multiplayer-experience.js?v=expansion1";

export function roomPreview(settings, names) {
  const starter = {
    one: names[0],
    two: names[1],
    random: "Random",
    alternate: "Alternating",
  };
  return [
    ["Format", formatName(settings.format)],
    ...(settings.expansion ? [
      ["Variant", variants[settings.expansion.variant].name],
      ["Inventory", settings.expansion.capacity + " slots"],
      ...(settings.expansion.name ? [["Ruleset", settings.expansion.name]] : []),
    ] : []),
    ["Grid power", settings.max],
    ["Opening items", settings.startItems],
    ["Refill", settings.refill ?? "Auto · 2"],
    ["Pulses", settings.roundSize ?? "Auto · 4–8"],
    ["Item limit", settings.itemLimit ?? "Unlimited"],
    [
      "Pulse mix",
      settings.pulseDistribution === "variable" ? "Variable" : "Balanced",
    ],
    ["Environment", environments[settings.environmentChoice]?.name ?? "Random"],
    ["First turn", starter[settings.firstTurn]],
  ]
    .map(
      ([label, value]) =>
        "<div><dt>" + label + "</dt><dd>" + value + "</dd></div>",
    )
    .join("");
}

const seconds = (ms) => {
  const total = Math.floor(ms / 1000);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
};

export function scoreLine(room, names) {
  if (!room || room.settings.format === 1) return "";
  const score = seriesScore(room);
  const winner = seriesWinner(room);
  const line =
    winner === null
      ? formatName(room.settings.format) +
        " · Match " +
        (room.phase === "result"
          ? room.results.length
          : room.results.length + 1) +
        " · First to " +
        winsNeeded(room)
      : names[winner] + " wins the series";
  return (
    '<section class="series-strip" aria-label="Series score"><strong>' +
    line +
    "</strong><span>" +
    names[0] +
    " " +
    score[0] +
    "–" +
    score[1] +
    " " +
    names[1] +
    "</span></section>"
  );
}

export function seriesReport(room, names) {
  if (!room || room.settings.format === 1 || !room.results.length) return "";
  const total = (key, player) =>
    room.results.reduce((sum, result) => sum + result[key][player], 0);
  const used = [0, 1].map((side) => room.results.reduce((sum, result) =>
    sum + result.items.reduce((count, row) => count + row[side], 0), 0));
  const duration = room.results.reduce((sum, result) => sum + result.duration, 0);
  const score = seriesScore(room);
  const complete = seriesWinner(room) !== null && room.phase !== "lobby";
  return (
    '<details class="room-report"' +
    (complete ? " open" : "") +
    "><summary>" +
    (complete ? "Series results" : "Series matches") +
    "</summary><p>" +
    (seriesWinner(room) === null
      ? "Up to " +
        (room.settings.format - room.results.length) +
        " matches remain."
      : "Final score " + score.join("–") + ".") +
    "</p><ol>" +
    room.results
      .map(
        (result) =>
          "<li>" +
          names[result.winner] +
          " · " +
          result.turns +
          (result.turns === 1 ? " route · " : " routes · ") +
          seconds(result.duration) +
          "</li>",
      )
      .join("") +
    "</ol><p>Power restored · " +
    total("restored", 0) +
    "–" +
    total("restored", 1) +
    " · Items used " + used.join("–") +
    " · Average match " + seconds(duration / room.results.length) +
    "</p></details>"
  );
}

export function matchReport(room) {
  const result = room?.results.at(-1);
  if (!result) return "";
  const swing = result.swing;
  return (
    '<p class="match-metrics">' +
    seconds(result.duration) +
    " · " +
    result.turns +
    (result.turns === 1 ? " routed pulse" : " routed pulses") +
    (swing
      ? " · Largest swing in round " +
        swing.round +
        ", turn " +
        swing.turn +
        " (" +
        swing.power.join("–") +
        " power)"
      : "") +
    "</p>"
  );
}

export function sessionReport(room, names) {
  const stats = room?.session;
  if (!stats?.played) return "";
  const rows = [
    ["Wins", stats.wins],
    ["Losses", [...stats.wins].reverse()],
    ["Current streak", stats.streak],
    ["Longest win streak", stats.best],
    ["Power restored", stats.restored],
    ["Items used", stats.used],
    [
      "Wins when starting",
      stats.startingWins.map((wins, i) => wins + "/" + stats.starts[i]),
    ],
    ...historyItems
      .filter((name) => name !== "Delay")
      .flatMap((name, i) =>
        stats.items[i].some(Boolean) ? [[name, stats.items[i]]] : [],
      ),
  ];
  return (
    '<details class="room-report"><summary>Session statistics</summary><p>' +
    stats.played +
    " played · Average " +
    (stats.turns / stats.played).toFixed(1) +
    " routes / " +
    seconds(stats.duration / stats.played) +
    " · " +
    Math.round((100 * stats.comebacks) / stats.played) +
    "% comeback wins</p>" +
    '<table><thead><tr><th scope="col">Measure</th>' +
    names.map((name) => '<th scope="col">' + name + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([name, values]) =>
          '<tr><th scope="row">' +
          name +
          "</th>" +
          values.map((value) => "<td>" + value + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></details>"
  );
}

export function roomPool(settings) {
  if (!settings.expansion?.weights) return "";
  const shares = refillChances(settings);
  return '<details class="room-report"><summary>Base refill shares</summary>' +
    '<dl class="room-rules">' + activeItems.filter((item) => shares[item] > 0)
      .map((item) => '<div><dt>' + item + '</dt><dd>' +
        (shares[item] * 100).toFixed(1) + '%</dd></div>').join("") + "</dl></details>";
}
