import { activeItems } from "./expansion-rules.js?v=expansion1";
import { environments } from "./environments.js?v=env1";
import {
  decodeContent,
  encodeContent,
  contentLibrary,
} from "./expansion-content.js?v=expansion1";
import { escapeText, options } from "./expansion-editor.js?v=expansion1";
import {
  actScenario,
  exampleScenario,
  goalNames,
  readScenario,
  scenarioKey,
  scenarioView,
  startScenario,
} from "./workshop.js?v=expansion1";

const btn = (action, label, value = "") =>
  '<button type="button" data-work="' +
  action +
  '" data-value="' +
  escapeText(value) +
  '">' +
  escapeText(label) +
  "</button>";
const choose = (current, choices) =>
  options(choices).replace(
    'value="' + escapeText(current) + '"',
    'value="' + escapeText(current) + '" selected',
  );
const keyButton = '<button type="button" data-op="cancel">Main menu</button>';
const number = (label, name, value, min, max) =>
  "<label>" +
  label +
  '<input name="' +
  name +
  '" type="number" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  value +
  '" required></label>';
const toggle = (label, name, value) =>
  '<label class="exp-check"><input type="checkbox" name="' +
  name +
  '"' +
  (value ? " checked" : "") +
  "> " +
  label +
  "</label>";

export function createWorkshopPanel(
  root,
  storage,
  { focus, scene, saveResult, getSolution, download },
) {
  const library = contentLibrary(storage, scenarioKey, readScenario);
  let selected = null,
    config = structuredClone(exampleScenario),
    attempt = null,
    versus = null,
    view = "edit",
    frame = 0;
  let actor = 0;
  const $ = (selector) => root.querySelector(selector);
  const note = (message) => {
    if ($(".workshop-note")) $(".workshop-note").textContent = message;
  };
  function paint(content, heading = "Workshop") {
    root.innerHTML =
      '<section class="panel terminal workshop"><small class="terminal-label">Scenario terminal</small>' +
      "<h2>" +
      heading +
      "</h2>" +
      content +
      '<p class="workshop-note" role="status"></p></section>';
    focus();
  }
  function hands(hand, side) {
    return Array.from(
      { length: 4 },
      (_, i) =>
        "<label>Slot " +
        (i + 1) +
        '<select name="' +
        side +
        i +
        '">' +
        choose(hand[i] ?? "", [
          ["", "Empty"],
          ...activeItems.map((item) => [item, item]),
        ]) +
        "</select></label>",
    ).join("");
  }
  function edit(message = "") {
    view = "edit";
    attempt = versus = null;
    const s = config;
    scene({ environment: s.environment, phase: "preview" });
    paint(
      "<p>Author a known queue or shuffle the published composition from a seed. Workshop records are separate from official Mastery and match statistics.</p>" +
        '<label>Saved challenge<select id="workshop-library">' +
        choose(selected ?? "", [
          ["", "Choose saved challenge"],
          ...library
            .list()
            .map((row) => [row.name, row.collection + " / " + row.name]),
        ]) +
        "</select></label>" +
        '<div class="room-controls">' +
        btn("load", "Load") +
        btn("duplicate", "Duplicate") +
        btn("delete", "Delete") +
        btn("example", "Example") +
        btn("seeded", "Seeded drill") +
        "</div>" +
        '<form id="scenario-form"><div class="exp-grid">' +
        '<label>Name<input name="name" maxlength="30" required value="' +
        escapeText(s.name) +
        '"></label>' +
        '<label>Collection<input name="collection" maxlength="30" required value="' +
        escapeText(s.collection) +
        '"></label>' +
        '<label class="exp-wide">Description<textarea name="description" maxlength="300" rows="2">' +
        escapeText(s.description) +
        "</textarea></label>" +
        number("Maximum power", "max", s.max, 1, 12) +
        number("Your starting power", "own", s.power[0], 1, 12) +
        number("Rival starting power", "rival", s.power[1], 1, 12) +
        '<label>Environment<select name="environment">' +
        choose(
          s.environment,
          Object.entries(environments).map(([id, env]) => [id, env.name]),
        ) +
        "</select></label>" +
        '<label>Queue mode<select name="queueMode">' +
        choose(s.queueMode, [
          ["authored", "Authored order"],
          ["seeded", "Seeded shuffle"],
        ]) +
        "</select></label>" +
        '<label>Queue (C/S, first to last)<input name="queue" maxlength="8" pattern="[CS]{2,8}" required value="' +
        s.queue +
        '"></label>' +
        number("Seed", "seed", s.seed, 0, 0xffffffff) +
        '<label>Starts<select name="first">' +
        choose(s.first, [
          ["one", "Operator"],
          ["two", "Training grid"],
        ]) +
        "</select></label>" +
        "</div><details><summary>Opening modules and active modifiers</summary>" +
        '<fieldset class="exp-grid"><legend>Your modules</legend>' +
        hands(s.hands[0], "ownItem") +
        "</fieldset>" +
        '<fieldset class="exp-grid"><legend>Rival modules</legend>' +
        hands(s.hands[1], "rivalItem") +
        '</fieldset><div class="exp-grid">' +
        toggle("Your Shield", "shieldOwn", s.modifiers.shields[0]) +
        toggle("Rival Shield", "shieldRival", s.modifiers.shields[1]) +
        toggle("Amplifier", "amp", s.modifiers.amp) +
        toggle("Inverter", "invert", s.modifiers.invert) +
        toggle("Jammer", "jam", s.modifiers.jam) +
        '</div></details><fieldset class="exp-grid"><legend>Completion objective</legend>' +
        '<label>Goal<select name="kind">' +
        choose(s.goal.kind, Object.entries(goalNames)) +
        "</select></label>" +
        number("Your action budget", "actions", s.goal.actions, 1, 16) +
        number("Minimum power to preserve", "keep", s.goal.keep, 1, 12) +
        number("Target rival power", "target", s.goal.target, 0, 11) +
        "</fieldset>" +
        '<div class="room-controls">' +
        btn("preview", "Preview") +
        btn("play", "Playtest") +
        btn("duel", "Two-player puzzle") +
        btn("save", "Save or rename") +
        btn("review-saved", "Review saved solution") +
        "</div></form><details><summary>Share and import</summary>" +
        '<label>Scenario code or JSON<textarea id="scenario-code" maxlength="6000" rows="3"></textarea></label>' +
        '<div class="room-controls">' +
        btn("share", "Share code") +
        btn("export", "Export JSON") +
        btn("import", "Import") +
        '</div></details><div class="room-controls">' +
        keyButton +
        "</div>",
    );
    note(message);
  }
  function readForm() {
    const form = $("#scenario-form");
    const data = new FormData(form);
    const n = (id) => (data.get(id) === "" ? NaN : Number(data.get(id)));
    const modules = (key) =>
      Array.from({ length: 4 }, (_, i) => data.get(key + i)).filter(Boolean);
    const value = readScenario({
      v: 1,
      name: data.get("name")?.trim(),
      description: data.get("description")?.trim(),
      collection: data.get("collection")?.trim(),
      max: n("max"),
      power: [n("own"), n("rival")],
      hands: [modules("ownItem"), modules("rivalItem")],
      queue: data.get("queue")?.toUpperCase(),
      queueMode: data.get("queueMode"),
      seed: n("seed"),
      first: data.get("first"),
      environment: data.get("environment"),
      modifiers: {
        shields: [data.has("shieldOwn"), data.has("shieldRival")],
        amp: data.has("amp"),
        invert: data.has("invert"),
        jam: data.has("jam"),
      },
      goal: {
        kind: data.get("kind"),
        actions: n("actions"),
        keep: n("keep"),
        target: n("target"),
      },
    });
    if (!value)
      note(
        "Check the power, module pool, modifiers, queue and objective together.",
      );
    return value;
  }
  function handoff() {
    view = "handoff";
    scene({
      environment: config.environment,
      phase: "preview",
      players: [],
      hand: [],
    });
    paint(
      "<p>Hand the device to Player " +
        (actor + 1) +
        ". Both results will appear after the second attempt.</p>" +
        '<div class="room-controls">' +
        btn("reveal", "Begin attempt") +
        btn("back", "Cancel puzzle") +
        "</div>",
      "Pass to Player " + (actor + 1),
    );
  }
  function brief() {
    return (
      escapeText(goalNames[config.goal.kind]) +
      (config.goal.kind === "target"
        ? " (" + config.goal.target + " power)"
        : "") +
      " · Keep " +
      config.goal.keep +
      " power · " +
      config.goal.actions +
      " actions maximum"
    );
  }
  function play() {
    attempt = startScenario(config);
    battle();
  }
  function battle() {
    view = "play";
    const g = scenarioView(attempt);
    const title = versus
      ? "Player " + (actor + 1) + " · Strategic Puzzle"
      : escapeText(config.name);
    scene({
      ...attempt.match,
      hand: g.player.hand,
      you: "one",
      players: attempt.match.players.map((player) => ({
        ...player,
        count: player.hand.length,
      })),
    });
    if (attempt.result) {
      if (!versus) saveResult(attempt);
      if (versus) {
        versus[actor] = attempt;
        if (actor === 0) {
          view = "handoff";
          actor++;
          attempt = null;
          return handoff();
        }
        const a = versus[0].result,
          b = versus[1].result;
        const winner =
          a.score === b.score
            ? "Tie"
            : a.score > b.score
              ? "Player 1 wins"
              : "Player 2 wins";
        view = "result";
        return paint(
          "<p>Scores " +
            a.score +
            "–" +
            b.score +
            ". A success scores 1,000 plus 20 per remaining power, plus unused actions.</p>" +
            '<div class="room-controls">' +
            btn("review", "Review Player 1", 0) +
            btn("review", "Review Player 2", 1) +
            btn("back", "Return to Workshop") +
            "</div>",
          winner,
        );
      }
      const r = attempt.result;
      view = "result";
      return paint(
        "<p>" +
          r.power +
          " power · " +
          r.actions +
          " actions · Score " +
          r.score +
          "</p>" +
          '<div class="room-controls">' +
          btn("review", "Review solution", 0) +
          btn("play-again", "Try again") +
          btn("back", "Return to Workshop") +
          "</div>",
        r.success ? "Challenge complete" : "Objective missed",
      );
    }
    paint(
      "<p>" +
        brief() +
        "</p>" +
        '<dl class="room-rules"><div><dt>Your power</dt><dd>' +
        g.player.hp +
        "</dd></div><div><dt>Rival power</dt><dd>" +
        g.rival.hp +
        "</dd></div><div><dt>Actions left</dt><dd>" +
        (config.goal.actions - attempt.actions) +
        "</dd></div><div><dt>Clear / Surge</dt><dd>" +
        (g.total - g.surges) +
        " / " +
        g.surges +
        "</dd></div><div><dt>Next Surge chance</dt><dd>" +
        Math.round(g.risk * 100) +
        "%</dd></div></dl>" +
        "<p>Hand · " +
        (g.player.hand.join(" · ") || "Empty") +
        '</p><div class="room-controls">' +
        g.items.map((item) => btn("item", item, item)).join("") +
        '</div><div class="room-controls">' +
        btn("route", "Your grid", "one") +
        btn("route", "Opponent’s grid", "two") +
        btn("back", "End playtest") +
        "</div>",
      title,
    );
  }
  function review() {
    const row = attempt.steps[frame];
    paint(
      "<p>Step " +
        frame +
        " of " +
        (attempt.steps.length - 1) +
        " · " +
        escapeText(row.label) +
        (row.detail ? " · " + escapeText(row.detail) : "") +
        "</p><p>Grid power " +
        row.power.join("–") +
        " · " +
        row.surges +
        " Surges in " +
        row.remaining +
        " pulses</p><p>Hand · " +
        (row.hand.join(" · ") || "Empty") +
        "</p>" +
        '<label>Seek step<input id="workshop-seek" type="range" min="0" max="' +
        (attempt.steps.length - 1) +
        '" value="' +
        frame +
        '"></label><div class="room-controls">' +
        btn("back", "Return to Workshop") +
        "</div>",
      "Review solution",
    );
  }

  root.addEventListener("input", (event) => {
    if (event.target.id === "workshop-seek" && view === "replay") {
      frame = Number(event.target.value);
      review();
      $("#workshop-seek")?.focus({ preventScroll: true });
    }
  });
  root.addEventListener("submit", (event) => {
    if (event.target.id === "scenario-form") event.preventDefault();
  });
  root.addEventListener("click", (event) => {
    if (!root.querySelector(".workshop")) return;
    const command = event.target.closest("[data-work]");
    if (!command) return;
    const { work, value } = command.dataset;
    if (work === "back") return edit();
    if (work === "reveal" && view === "handoff") return play();
    if (work === "play-again" && !versus) return play();
    if (view === "play" && ["route", "item"].includes(work)) {
      if (
        actScenario(
          attempt,
          work === "route" ? "Route" : value,
          work === "route" ? value : "two",
        )
      )
        battle();
      return;
    }
    if (work === "review" && view === "result") {
      if (versus) attempt = versus[Number(value)];
      frame = 0;
      view = "replay";
      return review();
    }
    if (view !== "edit") return;
    if (work === "example" || work === "seeded") {
      selected = null;
      config = structuredClone(exampleScenario);
      if (work === "seeded")
        Object.assign(config, {
          name: "Seeded carrier",
          queueMode: "seeded",
          goal: { kind: "survive", actions: 8, keep: 1, target: 0 },
          queue: "CSCSCS",
        });
      return edit();
    }
    if (["load", "duplicate", "delete"].includes(work)) {
      const row = library
        .list()
        .find((row) => row.name === $("#workshop-library").value);
      if (!row) return note("Choose a saved challenge.");
      if (work === "delete") {
        if (!confirm("Delete “" + row.name + "”?")) return;
        library.remove(row.name);
        if (selected === row.name) selected = null;
        return edit("Challenge removed.");
      }
      selected = work === "load" ? row.name : null;
      config = work === "duplicate" ? { ...row, name: "" } : row;
      return edit(
        work === "duplicate" ? "Give the copy a new name before saving." : "",
      );
    }
    if (work === "import") {
      const imported = readScenario(
        decodeContent("DRS1.", $("#scenario-code").value),
      );
      if (!imported) return note("Invalid or unsupported scenario.");
      const output = library.save(imported);
      if (!output.ok)
        return note("The name already exists or the library is full.");
      config = imported;
      selected = imported.name;
      return edit(
        output.saved ? "Scenario imported." : "Scenario kept for this tab.",
      );
    }
    const next = readForm();
    if (!next) return;
    config = next;
    if (work === "preview") {
      scene({
        environment: config.environment,
        phase: "preview",
        players: [],
        hand: [],
      });
      return note(
        brief() +
          " · " +
          (config.queueMode === "authored"
            ? "Authored queue " + config.queue
            : "Seed " +
              config.seed +
              " · " +
              [...config.queue].filter((pulse) => pulse === "S").length +
              " Surges in " +
              config.queue.length),
      );
    }
    if (work === "review-saved") {
      const result = getSolution(config);
      if (!result) return note("Finish this challenge to save a solution.");
      attempt = result;
      frame = 0;
      view = "replay";
      return review();
    }
    if (work === "play") return play();
    if (work === "duel") {
      versus = [];
      actor = 0;
      return handoff();
    }
    if (work === "save") {
      const output = library.save(config, selected);
      if (!output.ok)
        return note("The name already exists or the library is full.");
      selected = config.name;
      return edit(
        output.saved ? "Challenge saved." : "Challenge kept for this tab.",
      );
    }
    if (work === "share") {
      $("#scenario-code").value = encodeContent("DRS1.", config);
      $("#scenario-code").select();
      return note("Share code ready to copy.");
    }
    if (work === "export") download(config.name + ".scenario.json", config);
  });
  return { open: () => edit() };
}
