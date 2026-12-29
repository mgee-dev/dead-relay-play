import { variants } from "./expansion-rules.js?v=expansion1";
import { missionById } from "./campaign-data.js?v=campaign1";
import { environmentId, environments } from "./environments.js?v=env1";
import { opponents, opponentId } from "./opponents.js?v=robots1";
import {
  analyzeHistory,
  detailedStats,
  filterEvents,
  filterHistory,
  historyItems,
  historyLimit,
  outcome,
} from "./match-history.js?v=competitive3";

const modeNames = {
  solo: "Singleplayer",
  campaign: "Campaign",
  online: "Online 1v1",
  shared: "Pass & Play",
};
const formatDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const signed = (n) => (n > 0 ? "+" + n : String(n).replace("-", "−"));
const duration = (ms) => {
  const seconds = Math.round(ms / 1000);
  return (
    Math.floor(seconds / 60) +
    "m " +
    String(seconds % 60).padStart(2, "0") +
    "s"
  );
};
const quantity = (n, one, many = one + "s") => n + " " + (n === 1 ? one : many);
const matchLength = (e) =>
  quantity(e.round, "round") + " · " + quantity(e.turn, "turn");
const resultNames = {
  victory: "Victory",
  defeat: "Defeat",
  first: "First player wins",
  second: "Second player wins",
};
const label = (record) =>
  record.mode === "shared"
    ? record.players[record.winner] + " wins"
    : resultNames[outcome(record)];
const select = (id, title, opts, selected = "") =>
  "<label>" +
  title +
  '<select id="' +
  id +
  '">' +
  opts
    .map(
      ([key, text]) =>
        '<option value="' +
        key +
        '"' +
        (key === selected ? " selected" : "") +
        ">" +
        escape(text) +
        "</option>",
    )
    .join("") +
  "</select></label>";

export function historyList(records, filters) {
  const rows = filterHistory(records, filters);
  const list = rows
    .map((r) => {
      const e = r.events.at(-1);
      return (
        '<li class="record-row"><div><strong class="outcome-' +
        outcome(r) +
        '">' +
        escape(label(r)) +
        '</strong><time datetime="' +
        new Date(r.endedAt).toISOString() +
        '">' +
        formatDate.format(r.endedAt) +
        "</time><small>" +
        (r.campaign ? "Campaign · " + escape(missionById.get(r.campaign.mission).title) : modeNames[r.mode]) +
        (r.difficulty
          ? " · " +
            opponents[opponentId(r.opponent)].name +
            " · " +
            r.difficulty
          : "") +
        " · " +
        duration(r.endedAt - r.startedAt) +
        " · " +
        matchLength(e) +
        '</small></div><div class="record-actions">' +
        '<button data-op="review-match" data-id="' +
        r.id +
        '">Match Log</button>' +
        '<button data-op="watch-replay" data-id="' +
        r.id +
        '">Watch Replay</button>' +
        '<button data-op="delete-match" data-id="' +
        r.id +
        '" class="danger-action">Delete</button></div></li>'
      );
    })
    .join("");
  return (
    '<div class="history-filters">' +
    select(
      "history-mode",
      "Mode",
      [["", "All modes"], ...Object.entries(modeNames)],
      filters.mode,
    ) +
    select(
      "history-difficulty",
      "Difficulty",
      [
        ["", "All difficulties"],
        ...["Easy", "Medium", "Hard", "Expert"].map((d) => [d, d]),
      ],
      filters.difficulty,
    ) +
    select(
      "history-opponent",
      "Opponent",
      [
        ["", "All opponents"],
        ...Object.entries(opponents).map(([id, row]) => [id, row.name]),
      ],
      filters.opponent,
    ) +
    select(
      "history-result",
      "Outcome",
      [["", "All outcomes"], ...Object.entries(resultNames)],
      filters.result,
    ) +
    select(
      "history-date",
      "Date",
      [
        ["newest", "Newest first"],
        ["oldest", "Oldest first"],
      ],
      filters.date,
    ) +
    '</div><p class="history-count" role="status">' +
    rows.length +
    " of " +
    records.length +
    " matches</p>" +
    (rows.length
      ? '<ul class="record-list">' + list + "</ul>"
      : "<p>" +
        (!records.length
          ? "Completed matches will appear here."
          : "No matches fit these filters.") +
        "</p>")
  );
}
export function historyNotice(temporary) {
  return temporary
    ? "Some matches could not be saved. Export them before closing this tab."
    : "This browser keeps up to " +
        historyLimit +
        " completed matches, within a 2 MiB history budget.";
}

export function eventText(e, r) {
  const name = (i) => escape(r.players[i]);
  switch (e.kind) {
    case "round":
      return (
        "Round opened with " +
        (e.total - e.surges) +
        " Clear and " +
        e.surges +
        " Surge pulses. " +
        name(e.actor) +
        " has control." +
        (e.variantState?.condition ? " " + e.variantState.condition +
          " · next " + e.variantState.nextCondition + "." : e.variantState?.reserve !== undefined ?
          " " + e.variantState.reserve + " modules remain in reserve." : "")
      );
    case "turn":
      return name(e.actor) + " starts the turn.";
    case "end":
      return name(e.actor) + " wins · " + e.power.join(" to ") + " power.";
    case "item":
      return (
        "Used " +
        e.item +
        (e.item === "Steal" ? " on " + name(e.target) : "") +
        (e.item === "Discard"
          ? " · removed a " + (e.discarded ? "Surge" : "Clear")
          : "") +
        (e.item === "Generator" || e.item === "Equilibrium"
          ? " · " + (e.total - e.surges) + " Clear / " + e.surges + " Surge remaining"
          : "") +
        (e.change ? " · " + signed(e.change) + " power" : "")
      );
    case "pulse":
      return (
        (e.amplified ? "Amplified " : "") +
        (e.surge
          ? '<b class="pulse-surge">Surge</b>'
          : '<b class="pulse-clear">Clear</b>') +
        " → " +
        name(e.target) +
        "’s grid" +
        (e.blocked
          ? " · Shield blocked"
          : e.loss
            ? " · " + signed(-e.loss) + " power"
            : " · No power lost") +
        (e.next === undefined
          ? ""
          : e.next === e.actor
            ? " · Kept control"
            : " · Control passed to " + name(e.next))
      );
  }
}

const chartData = new WeakMap();
const palette = ["#87d9bc", "#efb96d"];
function paintChart(canvas) {
  if (!canvas?.isConnected || !canvas.clientWidth) return;
  const data = chartData.get(canvas);
  if (!data) return;
  const width = canvas.clientWidth,
    height = 208,
    ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.scale(ratio, ratio);
  const left = 36,
    top = 15,
    right = width - 13,
    bottom = height - 34;
  c.font = "11px system-ui";
  c.fillStyle = "#abb5b2";
  c.strokeStyle = "#3a4648";
  c.textAlign = "right";
  const ticks =
    data.max === 100
      ? [0, 25, 50, 75, 100]
      : [
          ...new Set([
            0,
            Math.round(data.max / 3),
            Math.round((data.max * 2) / 3),
            data.max,
          ]),
        ];
  for (const value of ticks) {
    const y = bottom - ((bottom - top) * value) / data.max;
    c.fillText(value + (data.max === 100 ? "%" : ""), left - 5, y + 4);
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(right, y);
    c.stroke();
  }
  c.textAlign = "left";
  c.fillText(data.x0, left, height - 12);
  c.textAlign = "right";
  c.fillText(data.x1, right, height - 12);
  for (const [index, points] of data.series.entries()) {
    const point = (i) => [
      left + ((right - left) * i) / Math.max(1, points.length - 1),
      bottom - ((bottom - top) * points[i]) / data.max,
    ];
    c.strokeStyle = palette[data.guest ? 1 - index : index];
    c.fillStyle = palette[data.guest ? 1 - index : index];
    c.lineWidth = 2;
    c.setLineDash(index ? [5, 4] : []);
    c.beginPath();
    for (let i = 0; i < points.length; i++) {
      const [x, y] = point(i);
      if (!i) c.moveTo(x, y);
      else {
        if (data.stepped) c.lineTo(x, point(i - 1)[1]);
        c.lineTo(x, y);
      }
    }
    if (points.length === 1) {
      const [x, y] = point(0);
      c.arc(x, y, 3, 0, Math.PI * 2);
      c.fill();
    } else c.stroke();
  }
}
if (typeof window !== "undefined")
  window.addEventListener("resize", () => {
    for (const canvas of document.querySelectorAll(".history-chart"))
      paintChart(canvas);
  });

const analysisRows = (labels, players) =>
  labels
    .map(
      ([title, key]) =>
        '<tr><th scope="row">' +
        title +
        "</th><td>" +
        players[0][key] +
        "</td><td>" +
        players[1][key] +
        "</td></tr>",
    )
    .join("");
function table(r, rows) {
  return (
    '<table class="history-table"><thead><tr><th scope="col">Measure</th><th scope="col">' +
    escape(r.players[0]) +
    '</th><th scope="col">' +
    escape(r.players[1]) +
    "</th></tr></thead><tbody>" +
    rows +
    "</tbody></table>"
  );
}
function analysis(r) {
  const a = analyzeHistory(r);
  const s = r.settings;
  const settings = [
    ["Environment", environments[environmentId(r.environment)].name],
    ...(r.campaign ? [["Mission", missionById.get(r.campaign.mission).title]] : []),
    ["Grid power", s.max],
    ...(r.campaign?.startingKits
      ? r.campaign.startingKits.map((hand,id)=>[r.players[id]+" starting kit",hand.join(", ")||"None"])
      : [["Starting items", s.startItems]]),
    ["Refill per round", s.refill ?? "Auto"],
    ["Pulses per round", s.roundSize ?? "Auto"],
    ["Item limit", s.itemLimit ?? "Unlimited"],
    ...(s.expansion ? [
      ["Variant", variants[s.expansion.variant].name],
      ["Inventory capacity", s.expansion.capacity],
      ...(s.expansion.name ? [["Ruleset", s.expansion.name]] : []),
    ] : []),
    ...(r.draft ? [["Opening draft", r.draft.picks.map(({seat,item}) => r.players[seat] + " " + item).join(" · ")]] : []),
    [
      "First turn",
      s.firstTurn === "random"
        ? "Random"
        : (s.alternating ? "Alternating · " : "") + r.players[s.firstTurn === "two" ? 1 : 0],
    ],
    ["Distribution", s.distribution === "variable" ? "Variable" : "Balanced"],
  ];
  return (
    '<details class="detail-analysis"><summary>Match analysis and configuration</summary>' +
    "<h3>Power progression</h3><p>Power after each item or routed pulse. Start and final values are listed below.</p>" +
    '<div class="chart-legend' +
    (r.perspective === 1 ? " guest-chart" : "") +
    '"><span>' +
    escape(r.players[0]) +
    "</span><span>" +
    escape(r.players[1]) +
    "</span></div>" +
    '<canvas class="history-chart" id="power-chart" role="img" aria-label="Power by action. Start ' +
    r.initialPower.join(" and ") +
    ", final " +
    a.final.join(" and ") +
    '. The full timeline lists power after each action."></canvas>' +
    table(
      r,
      analysisRows(
        [
          ["Final power", "final"],
          ["Turns taken", "turns"],
          ["Clear received", "clear"],
          ["Surge received", "surge"],
          ["Power restored", "restored"],
          ["Power lost", "lost"],
          ["Shield blocks", "blocks"],
        ],
        a.players.map((p, i) => ({ ...p, final: a.final[i] })),
      ),
    ) +
    "<h3>Items used</h3>" +
    table(
      r,
      historyItems
        .map(
          (item) =>
            '<tr><th scope="row">' +
            item +
            "</th><td>" +
            (a.players[0].items[item] ?? 0) +
            "</td><td>" +
            (a.players[1].items[item] ?? 0) +
            "</td></tr>",
        )
        .join(""),
    ) +
    "<h3>Item combinations</h3><p>Two or more items used in the same turn, shown in play order.</p>" +
    a.players
      .map(
        (p, i) =>
          '<div class="combo-row"><strong>' +
          escape(r.players[i]) +
          "</strong><span>" +
          (Object.entries(p.combos)
            .map(([combo, count]) => escape(combo) + " ×" + count)
            .join("<br>") || "None") +
          "</span></div>",
      )
      .join("") +
    '<h3>Match configuration</h3><dl class="setting-list">' +
    settings
      .map(
        ([key, value]) =>
          "<div><dt>" + key + "</dt><dd>" + escape(value) + "</dd></div>",
      )
      .join("") +
    "</dl></details>"
  );
}

export function matchLogMarkup(r, temporary) {
  const e = r.events.at(-1);
  return (
    '<p><strong class="outcome-' +
    outcome(r) +
    '">' +
    escape(label(r)) +
    "</strong> · " +
    modeNames[r.mode] +
    (r.difficulty
      ? " · " + opponents[opponentId(r.opponent)].name + " · " + r.difficulty
      : "") +
    " · " +
    duration(r.endedAt - r.startedAt) +
    " · " +
    matchLength(e) +
    "</p><p>" +
    formatDate.format(r.endedAt) +
    (temporary ? " · Available in this tab. Export to keep a copy." : "") +
    "</p>" +
    '<div class="result-actions replay-log-actions"><button class="hot" data-op="watch-replay" data-id="' +
    r.id +
    '">Watch Replay</button></div>' +
    analysis(r) +
    '<div class="log-filters">' +
    (r.perspective === null
      ? select(
          "log-seat",
          "View as",
          r.players.map((name, i) => [String(i), name]),
          "0",
        )
      : "") +
    select(
      "log-filter",
      "Show",
      [
        ["all", "All actions"],
        ["yours", "Your actions"],
        ["rivals", "Opponent’s actions"],
        ["items", "Item usage"],
        ["pulses", "Pulse results"],
      ],
      "all",
    ) +
    "</div>" +
    '<p class="timeline-key">Power is shown as ' +
    escape(r.players[0]) +
    " / " +
    escape(r.players[1]) +
    ".</p>" +
    '<p id="log-count" role="status"></p><ol class="event-log"></ol><button type="button" id="log-more">Show more</button>'
  );
}

export function bindMatchLog(dialog, r, replayIndex = -1) {
  const a = analyzeHistory(r);
  const chart = dialog.querySelector("#power-chart");
  chartData.set(chart, {
    max: r.settings.max,
    x0: "Start",
    x1: a.progression.length - 1 + " actions",
    series: [a.progression.map((p) => p[0]), a.progression.map((p) => p[1])],
    stepped: true,
    guest: r.perspective === 1,
  });
  dialog
    .querySelector(".detail-analysis")
    .addEventListener("toggle", () => paintChart(chart));
  const filter = dialog.querySelector("#log-filter"),
    seat = dialog.querySelector("#log-seat");
  const list = dialog.querySelector(".event-log"),
    count = dialog.querySelector("#log-count"),
    more = dialog.querySelector("#log-more");
  let visible = Math.max(80, replayIndex + 1);
  function paint() {
    const view = r.perspective ?? Number(seat.value);
    const events = filterEvents(r, filter.value, view);
    list.innerHTML = events
      .slice(0, visible)
      .map((e, i) => {
        const selected = filter.value === "all" && i === replayIndex;
        const side = e.actor === view ? "local" : "rival";
        return (
          '<li class="event-row event-' +
          side +
          (selected ? " replay-log-selected" : "") +
          '"><small>R' +
          e.round +
          " · T" +
          e.turn +
          "</small><div><strong>" +
          escape(r.players[e.actor]) +
          (e.actor === view ? " · You" : "") +
          "</strong><span>" +
          eventText(e, r) +
          '</span></div><span class="event-power" title="Power in player order">' +
          e.power.join(" / ") +
          "</span></li>"
        );
      })
      .join("");
    count.textContent = events.length
      ? Math.min(visible, events.length) + " of " + events.length + " events"
      : "No matching events.";
    more.hidden = events.length <= visible;
  }
  filter.onchange = () => {
    visible = 80;
    paint();
  };
  if (seat)
    seat.onchange = () => {
      visible = 80;
      paint();
    };
  more.onclick = () => {
    const previous = list.children.length;
    visible += 80;
    paint();
    const row = list.children[previous];
    if (row) {
      row.tabIndex = -1;
      row.focus();
    }
  };
  paint();
  const selected = list.querySelector(".replay-log-selected");
  if (selected) {
    selected.tabIndex = -1;
    selected.focus();
  }
}

export function detailedMarkup(records) {
  const s = detailedStats(records);
  if (!s.count)
    return '<section class="history-stats"><h3>From match history</h3><p>New completed matches will add streaks, timing and win-rate progression. Earlier records remain in the lifetime totals above.</p></section>';
  const streak = s.personal
    ? s.streak > 0
      ? quantity(s.streak, "win")
      : quantity(-s.streak, "loss", "losses")
    : "—";
  const values = [
    ["Current streak", streak],
    ["Longest win streak", s.personal ? s.longestWin : "—"],
    ["Longest loss streak", s.personal ? s.longestLoss : "—"],
    ["Average duration", duration(s.duration)],
    ["Average rounds", s.rounds.toFixed(1)],
  ];
  return (
    '<section class="history-stats"><h3>From match history</h3><p>Based on ' +
    s.count +
    " retained matches. Streaks and win rates use " +
    s.personal +
    " personal results and exclude Pass &amp; Play. Deleting history changes these figures; lifetime totals are kept separately.</p>" +
    '<dl class="setting-list">' +
    values
      .map(
        ([key, value]) =>
          "<div><dt>" + key + "</dt><dd>" + value + "</dd></div>",
      )
      .join("") +
    "</dl>" +
    '<h3>Singleplayer timing by difficulty</h3><table><thead><tr><th scope="col">Difficulty</th><th scope="col">Matches</th><th scope="col">Avg. duration</th><th scope="col">Avg. rounds</th></tr></thead><tbody>' +
    s.byDifficulty
      .map(
        (row) =>
          '<tr><th scope="row">' +
          row.name +
          "</th><td>" +
          row.count +
          "</td><td>" +
          (row.count ? duration(row.duration) : "—") +
          "</td><td>" +
          (row.count ? row.rounds.toFixed(1) : "—") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>" +
    (s.rates.length
      ? "<h3>Win-rate progression</h3><p>Cumulative win rate from the oldest retained personal result to the latest.</p>" +
        '<canvas class="history-chart" id="win-chart" role="img" aria-label="Cumulative win rate: ' +
        s.rates[0] +
        " percent after the first retained match and " +
        s.rates.at(-1) +
        ' percent after the latest."></canvas>'
      : "") +
    '<h3>Recent matches</h3><ul class="recent-matches">' +
    s.recent
      .map(
        (r) =>
          '<li><span class="outcome-' +
          outcome(r) +
          '">' +
          escape(label(r)) +
          "</span><span>" +
          modeNames[r.mode] +
          (r.difficulty
            ? " · " +
              opponents[opponentId(r.opponent)].name +
              " · " +
              r.difficulty
            : "") +
          "</span><time>" +
          formatDate.format(r.endedAt) +
          "</time></li>",
      )
      .join("") +
    "</ul></section>"
  );
}

export function paintWinChart(root, records) {
  const chart = root.querySelector("#win-chart");
  if (!chart) return;
  const { rates } = detailedStats(records);
  chartData.set(chart, {
    max: 100,
    x0: "Oldest",
    x1: "Latest",
    series: [rates],
  });
  paintChart(chart);
}
