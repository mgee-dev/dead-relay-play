import { achievements, analytics } from "./expansion-insights.js?v=expansion1";
import {
  escapeText as escape,
  options,
} from "./expansion-editor.js?v=expansion1";
import { opponents } from "./opponents.js?v=robots1";
import { variants } from "./expansion-rules.js?v=expansion1";

function table(label, headings, rows) {
  return (
    '<div class="exp-table" tabindex="0" aria-label="' +
    label +
    '"><table><caption>' +
    label +
    "</caption><thead><tr>" +
    headings
      .map((heading) => '<th scope="col">' + escape(heading) + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([label, ...cells]) =>
          '<tr><th scope="row">' +
          escape(label) +
          "</th>" +
          cells.map((cell) => "<td>" + escape(cell) + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
const pct = (n, total) => (total ? ((n * 100) / total).toFixed(1) + "%" : "—");
const metric = (label, value) =>
  "<div><dt>" + escape(label) + "</dt><dd>" + escape(value) + "</dd></div>";
const meter = (n, total, label) =>
  '<meter min="0" max="' +
  Math.max(1, total) +
  '" value="' +
  n +
  '" aria-label="' +
  escape(label) +
  '"></meter>';

export function renderProgression(state, official, btn) {
  const marks = achievements(state, official);
  const fastest = state.workshop.length
    ? Math.min(...state.workshop.map((row) => row.duration))
    : null;
  const score = state.workshop.length
    ? Math.max(...state.workshop.map((row) => row.score))
    : null;
  const accent = (id, name, locked) =>
    btn(
      "accent",
      name + (state.accent === id ? " · Active" : ""),
      "",
      id,
      locked,
    );
  return (
    '<section class="panel terminal expansion-panel"><small class="terminal-label">Operator records</small><h2>Progression</h2>' +
    '<dl class="room-rules">' +
    metric("Campaign cleared", official.campaign) +
    metric("Official Mastery stars", official.stars) +
    metric("Competitive matches", state.competitive) +
    metric("Longest win streak", state.longest) +
    metric(
      "Best completed series",
      state.bestSeries ? "Best of " + state.bestSeries : "—",
    ) +
    metric("Workshop solutions", state.workshop.length) +
    metric("Best Workshop score", score ?? "—") +
    metric(
      "Fastest solution",
      fastest === null ? "—" : (fastest / 1000).toFixed(2) + " s",
    ) +
    "</dl>" +
    table(
      "Robot mastery",
      [
        "Opponent",
        "Matches",
        "Easy wins",
        "Medium wins",
        "Hard wins",
        "Expert wins",
        "Quickest win (turns)",
        "Recent wins",
      ],
      Object.entries(state.robots).map(([id, row]) => [
        opponents[id].name,
        row.matches,
        row.wins.Easy,
        row.wins.Medium,
        row.wins.Hard,
        row.wins.Expert,
        row.quickest ?? "—",
        row.recent.filter(Boolean).length + "/" + row.recent.length,
      ]),
    ) +
    "<p>Robot records start with retained match histories and accumulate from completed matches.</p>" +
    (state.workshop.length
      ? table(
          "Workshop personal bests",
          ["Challenge", "Best score", "Fewest actions", "Fastest solution"],
          state.workshop
            .slice(0, 8)
            .map((row) => [
              row.name,
              row.score,
              row.actions,
              (row.duration / 1000).toFixed(2) + " s",
            ]),
        )
      : "") +
    '<h3>Achievements</h3><ul class="exp-marks">' +
    marks
      .map(
        (mark) =>
          "<li><strong>" +
          escape(mark.name) +
          " · " +
          (mark.earned ? "Earned" : "Open") +
          "</strong><span>" +
          escape(mark.criterion) +
          "</span></li>",
      )
      .join("") +
    "</ul><h3>Terminal accents</h3><p>Oxide unlocks with Carrier literacy. Copper unlocks with Series operator or Relay restored.</p>" +
    '<div class="room-controls">' +
    accent("amber", "Amber", false) +
    accent("oxide", "Oxide", !marks.find(({ id }) => id === "carrier").earned) +
    accent(
      "copper",
      "Copper",
      !marks.some(
        ({ id, earned }) => earned && ["series", "campaign"].includes(id),
      ),
    ) +
    '</div><div class="room-controls">' +
    btn("workshop", "Workshop") +
    btn("cancel", "Main menu") +
    "</div></section>"
  );
}

export function renderAnalytics(records, filters, btn) {
  const result = analytics(records, filters);
  const durationNames = [
    "Under 1 min",
    "1–3 min",
    "3–6 min",
    "6 min or longer",
  ];
  const display = (rows) =>
    rows.map((row) => [
      row.label,
      row.played,
      row.wins + "/" + row.personal,
      pct(row.wins, row.personal),
      pct(row.first, row.played),
    ]);
  const templateOptions = (value, entries) =>
    options(entries).replace(
      'value="' + value + '"',
      'value="' + value + '" selected',
    );
  return (
    '<section class="panel terminal expansion-panel"><small class="terminal-label">Retained match records</small><h2>Match analytics</h2>' +
    '<div class="exp-grid"><label>Mode<select id="analytics-mode">' +
    templateOptions(filters.mode, [
      ["", "All modes"],
      ["solo", "Singleplayer"],
      ["online", "Online"],
      ["shared", "Pass & Play"],
    ]) +
    '</select></label><label>Variant<select id="analytics-variant">' +
    templateOptions(filters.variant, [
      ["", "All variants"],
      ...Object.entries(variants)
        .filter(([id]) => id !== "puzzle")
        .map(([id, row]) => [id, row.name]),
    ]) +
    "</select></label></div>" +
    "<p>" +
    result.count +
    " completed matches in the selected sample. Personal win rates exclude Pass &amp; Play.</p>" +
    '<dl class="room-rules">' +
    metric("Comeback wins", result.comebacks + "/" + result.count) +
    metric("Power restored", result.restored) +
    metric(
      "Inventory filled at round opening",
      pct(result.occupied, result.slots),
    ) +
    metric("Completed series", result.series.length) +
    "</dl>" +
    table(
      "Win rates by mode",
      ["Mode", "Matches", "Personal wins / matches", "Win rate", "Starter won"],
      display(result.modes),
    ) +
    table(
      "Ruleset comparison",
      [
        "Ruleset",
        "Matches",
        "Personal wins / matches",
        "Win rate",
        "Starter won",
      ],
      display(result.rules),
    ) +
    '<h3>Match durations</h3><ul class="exp-chart">' +
    result.durations
      .map(
        (n, i) =>
          "<li><span>" +
          durationNames[i] +
          "</span>" +
          meter(n, result.count, durationNames[i]) +
          "<b>" +
          n +
          "</b></li>",
      )
      .join("") +
    "</ul><h3>Recent personal results</h3>" +
    (result.latest.length
      ? '<ul class="exp-chart">' +
        result.latest
          .map(
            (row) =>
              "<li><span>" +
              new Date(row.date).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              }) +
              " · " +
              (row.won ? "Win" : "Loss") +
              "</span>" +
              meter(
                row.rate,
                100,
                "Cumulative recent win rate at match " + row.mark,
              ) +
              "<b>" +
              Math.round(row.rate) +
              "%</b></li>",
          )
          .join("") +
        "</ul>"
      : "<p>Personal results appear after a completed online or solo match.</p>") +
    table(
      "Modules",
      [
        "Module",
        "Recorded deals",
        "Uses",
        "Net own power at activation",
        "Mean next-route advantage (n)",
      ],
      Object.entries(result.items)
        .filter(([, row]) => row.used || row.dealt)
        .map(([item, row]) => [
          item,
          row.dealt,
          row.used,
          row.gain,
          row.routes
            ? (row.routeSwing / row.routes).toFixed(2) + " (" + row.routes + ")"
            : "—",
        ]),
    ) +
    "<p>Deal counts cover " +
    result.tracked +
    " matches with inventory telemetry. Activation measures direct power changes. Next-route advantage is rival power lost minus own power lost on the same turn, grouped by observed item use.</p>" +
    (result.rooms.length
      ? table(
          "Local head-to-head rooms",
          [
            "Room",
            "Matches",
            "Personal wins / matches",
            "Win rate",
            "Starter won",
          ],
          display(result.rooms),
        )
      : "") +
    (result.series.length
      ? table(
          "Completed series",
          ["Local series", "Format", "Final score", "Winner"],
          result.series.map((row) => [
            row.id.slice(-6).toUpperCase(),
            "Best of " + row.format,
            row.wins.join("–"),
            "Seat " + (row.winner + 1),
          ]),
        )
      : "") +
    '<div class="room-controls">' +
    btn("lifetime", "Lifetime statistics") +
    btn("match-history", "Match history") +
    btn("cancel", "Main menu") +
    "</div></section>"
  );
}
