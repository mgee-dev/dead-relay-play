import { room, guestView, readView, validCode } from "./online.js?v=itemweights2";
import { createMotion } from "./motion.js?v=chamber1";
import { grab } from "./grab.js";
import { start, act, bot } from "./game.js?v=itemweights2";
import { help, turnPanel } from "./turn.js?v=itemweights2";
import { pulseVisual } from "./pulse.js?v=cinema1";
import { audio, sound, pulseSound } from "./audio.js?v=cinema1";
import { emptyLifetime, loadLifetime, saveLifetime, recordLifetime, lifetimeReport } from "./lifetime.js?v=itemweights2";
import { maxPresets, presetFields, validPresetName, loadPresets, savePresets } from "./presets.js?v=2";

let statsStorage;
try { statsStorage = window.localStorage; } catch { /* Storage may be blocked. */ }
let lifetime = loadLifetime(statsStorage);
let statsSaved = !!statsStorage;

function recordCompletion(r) {
  if (r?.phase !== "end") return;
  if (statsSaved) lifetime = loadLifetime(statsStorage);
  const next = recordLifetime(lifetime, r, link && !link.host ? "two" : "one");
  if (next === lifetime) return;
  lifetime = next;
  statsSaved = saveLifetime(statsStorage, lifetime);
}
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
function savedOptions() {
  try {
    return JSON.parse(localStorage.options || "{}");
  } catch {
    return {};
  }
}
const o = {
  "Compatibility mode":
    /AppleWebKit/.test(navigator.userAgent) &&
    (!/Chrome|Chromium|Edg/.test(navigator.userAgent) ||
      /iPad|iPhone|iPod/.test(navigator.userAgent)),
  Master: 60,
  Music: 35,
  Effects: 60,
  Graphics: true,
  Shadows: true,
  Camera: true,
  Grain: true,
  CRT: true,
  "Reduced motion": matchMedia("(prefers-reduced-motion)").matches,
  "Low performance": false,
};
const saved = savedOptions();
for (const key of Object.keys(o)) {
  if (typeof saved?.[key] === typeof o[key])
    o[key] =
      typeof o[key] === "number"
        ? Math.max(0, Math.min(100, saved[key]))
        : saved[key];
}
if (matchMedia("(prefers-reduced-motion)").matches) o["Reduced motion"] = true;
let scene,
  game,
  timer,
  link = null;
function apply() {
  document.body.className = [
    o.Grain && !o["Low performance"] ? "grain" : "",
    o.CRT ? "crt" : "",
    o["Reduced motion"] ? "still" : "",
  ].join(" ");
  try {
    localStorage.options = JSON.stringify(o);
  } catch {
    /* Storage may be blocked. */
  }
  scene?.update(o, game);
  const room = $("#scene");
  room.classList.toggle(
    "critical",
    !!game && game.phase === "play" && game.players.some((p) => p.hp <= 2),
  );
  room.classList.toggle("dust", !o["Low performance"] && !o["Reduced motion"]);
}
apply();
function compatibility() {
  if ($("#scene").classList.contains("motion")) return;
  scene?.dispose?.();
  scene = createMotion();
  if (!link) $("#status").textContent = "Local · Lite";
  apply();
}

if (o["Compatibility mode"]) compatibility();
else
  import("./scene.js?v=chamber1")
    .then((m) => {
      scene = m.create();
      apply();
      const canvas = $("#scene canvas");
      canvas.addEventListener("webglcontextlost", compatibility, {
        once: true,
      });
      setTimeout(() => {
        if (!canvas.dataset.rendered) compatibility();
      }, 3500);
    })
    .catch(compatibility);
function toast(v) {
  clearTimeout(timer);
  $("output").textContent = v;
  timer = setTimeout(() => ($("output").textContent = ""), 3800);
}

const btn = (op, label, cls = "", id = "", off = false) =>
  '<button class="' +
  cls +
  '" data-op="' +
  op +
  '" data-id="' +
  id +
  '" ' +
  (off ? "disabled" : "") +
  ">" +
  label +
  "</button>";

let match,
  botTimer,
  animating = false;
const screen = document.createElement("div");
screen.id = "impact";
screen.setAttribute("role", "status");
document.body.append(screen);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function icon(name) {
  return "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
}
async function showItem(item) {
  animating = true;
  cancelHold();
  clearTimeout(timer);
  $("output").textContent = "";
  const { name, actor, change } = item;
  scene?.itemLight?.(name);

  const playerItem = game.turn === game.you && !o["Reduced motion"];

  const top = scrollY;
  if (playerItem && innerWidth <= 900) window.scrollTo(0, 0);
  screen.className = "resolving";
  screen.dataset.item = name;
  const label = document.createElement("strong");
  label.textContent =
    actor +
    " · " +
    name +
    (change != null ? "  " + (change > 0 ? "+" : "") + change + " power" : "");
  const image = new Image();
  image.alt = "";
  image.src = icon(name);
  if (playerItem) {
    const source = scene?.pickup(name);
    if (source) {
      const end = await grab(screen, source, image).catch(() => null);
      if (end) {
        image.style.left = label.style.left = end.x + "px";
        image.style.top = end.y + "px";
        label.style.top =
          Math.min(
            innerHeight - 48,
            end.y + Math.min(135, innerHeight * 0.16),
          ) + "px";
      }
    }
  }
  screen.className = "resolving item-use";
  screen.append(image, label);
  await delay(o["Reduced motion"] ? 220 : 980);
  screen.replaceChildren();
  screen.className = "";
  delete screen.dataset.item;
  animating = false;
  render();
  if (playerItem && !match.covered && top) window.scrollTo(0, top);
}
async function resolveTurn() {
  recordCompletion(match);
  if (match.item) {
    const item = match.item;
    match.item = null;
    return showItem(item);
  }
  const hit = match.effect;
  if (!hit) return render();
  delete match.effect;
  animating = true;
  cancelHold();
  modal.close();
  main.setAttribute("aria-busy", "true");
  const routedMatch = match;
  const target = match.players.find((p) => p.id === hit.grid);
  const near = hit.grid === game.you;
  await pulseVisual(screen, scene, near, hit, o, {
    active: () => match === routedMatch,
    charge: () => pulseSound(o, hit, "charge"),
    launch: () => pulseSound(o, hit, "launch"),
    impact() {
      pulseSound(o, hit, "impact");
      const seat = main.querySelector('[data-grid="' + hit.grid + '"]');
      const power = seat?.querySelector(".grid-power");
      if (power) power.textContent = powerLabel(target, match.max);
      if (hit.surge && !hit.loss) seat?.querySelector(".grid-shield")?.remove();
      const result = document.createElement("strong");
      result.className = "signal-result";
      const heading = document.createElement("span");
      heading.className = "signal-heading";
      heading.textContent = hit.loss
        ? "SURGE — DANGEROUS"
        : hit.surge
          ? "SHIELD — BLOCKED"
          : "CLEAR — SAFE";
      const detail = document.createElement("span");
      detail.className = "signal-detail";
      detail.textContent =
        (near ? "Your grid" : "Opponent’s grid") +
        " · " +
        (hit.amplified ? "Amplified · " : "") +
        (hit.loss ? "−" + hit.loss + " power" : "No power lost");
      result.append(heading, detail);
      screen.append(result);
    },
  });
  if (match !== routedMatch) return;
  // Give players a little longer to read the result without slowing the pulse itself.
  await delay(300);
  if (match !== routedMatch) return;
  screen.replaceChildren();
  screen.className = "";
  main.removeAttribute("aria-busy");
  animating = false;
  render(true);
}

let revision = 0,
  pending = false,
  queue = Promise.resolve();
function onlineMenu() {
  popup(
    "Online 1v1",
    "<p>Play a friend on a second device. The host runs the match. Keep both tabs open and awake.</p>" +
      btn("relay", "Host with relay") +
      '<p class="privacy">Game messages are encrypted and sent through ppng.io over HTTPS.</p>' +
      '<form id="join"><label>Room code<input id="code" maxlength="18" autocorrect="off" autocapitalize="characters" autocomplete="off" spellcheck="false" required placeholder="12 characters"></label><button>Join game</button><p role="alert"></p></form>' +
      '<p class="privacy">Share the code only with someone you trust. The relay service can see your IP address.</p>',
  );
  $("#join").onsubmit = (e) => {
    e.preventDefault();
    const code = $("#code").value.toUpperCase().replace(/[\s-]/g, "");
    if (!validCode(code))
      return ($("#join p").textContent =
        "Enter the 12 characters shown on the host’s screen.");
    connectRoom(code);
  };
}
function lobby(title, content) {
  modal.close();
  main.innerHTML =
    '<section class="panel handoff lobby"><small>Online 1v1</small><h2>' +
    title +
    "</h2>" +
    content +
    btn("cancel", "Back to menu") +
    "</section>";
  window.scrollTo(0, 0);
}
function disconnect() {
  const old = link;
  link = null;
  old?.close();
  main.removeAttribute("aria-busy");
  pending = false;
  revision = 0;
  queue = Promise.resolve();
  $("#status").textContent = $("#scene").classList.contains("motion")
    ? "Local · Lite"
    : "Local play";
}
function connectRoom(code) {
  lobby(
    code ? "Joining room" : "Opening room",
    " <p>Connecting through the HTTPS relay…</p>",
  );
  const session = room(code, {
    ready(key) {
      lobby(
        "Relay ready",
        '<p>On the other device, open Online 1v1 and enter this code.</p><div id="roomCode">' +
          key.match(/.{4}/g).join(" ") +
          "</div>" +
          btn("copy", "Copy code") +
          '<p role="status">Waiting for your friend… Keep this tab open.</p>',
      );
    },
    status(message) {
      if (link === session) toast(message);
    },
    connected() {
      $("#status").textContent = "Relay" + (code ? " · Guest" : " · Host");
      if (!code) {
        modal.close();
        restart();
      } else lobby("Connected", "<p>Waiting for the host…</p>");
    },
    error(reason) {
      queue.finally(() => {
        if (link !== session) return;
        disconnect();
        menu();
        popup(
          "Room closed",
          "<p>" + reason + "</p>" + btn("online", "Try again", "hot"),
        );
      });
    },
    message(msg) {
      if (link !== session) return;
      if (msg.type === "state" && !session.host) {
        if (!Number.isSafeInteger(msg.rev) || msg.rev <= revision) return;
        const next = readView(msg.view);
        enqueue(async () => {
          if (msg.rev <= revision) return;
          revision = msg.rev;
          pending = false;
          main.removeAttribute("aria-busy");
          $("#status").textContent = "Relay · Guest";
          modal.close();
          match = next;
          if (msg.start) game = null;
          await resolveTurn();
        });
      } else if (msg.type === "move" && session.host) {
        enqueue(() => {
          if (
            msg.rev !== revision ||
            match.turn !== "two" ||
            match.phase !== "play"
          )
            return publishState(false);
          if (
            typeof msg.action !== "string" ||
            !act(match, match.players[1], msg.action, msg.target)
          ) {
            publishState(false);
            return;
          }
          publishState(false);
          return resolveTurn();
        });
      }
    },
  });
  link = session;
}
function enqueue(work) {
  const session = link;
  queue = queue
    .then(() => (link === session ? work() : undefined))
    .catch(() => {
      if (link !== session) return;
      animating = false;
      screen.replaceChildren();
      screen.className = "";
      menu();
      main.removeAttribute("aria-busy");
      toast("Room closed. Reload both devices to try again.");
    });
}
function publishState(start) {
  const view = guestView(match);
  link.send({ type: "state", rev: ++revision, start, view });
}
window.addEventListener("pagehide", () => {
  if (link) disconnect();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted && (match?.online || $(".lobby"))) menu();
});

function menu() {
  animating = false;
  screen.replaceChildren();
  screen.className = "";
  disconnect();
  clearTimeout(botTimer);
  game = match = null;
  modal.close();
  apply();
  main.innerHTML =
    '<section class="menu"><small>▰▰▰ &nbsp; SIGNAL LOST</small><h1>DEAD<br>RELAY</h1>' +
    [
      ["solo", "Singleplayer"],
      ["shared", "Pass & Play · One iPad"],
      ["online", "Online 1v1"],
      ["help", "How to Play"],
      ["lifetime", "Lifetime Statistics"],
      ["settings", "Settings"],
    ]
      .map(([op, label], i) =>
        btn(op, label + "<span>↗</span>", i ? "" : "hot"),
      )
      .join("") +
    "</section>";
}
function lifetimePage() {
  if (statsSaved) lifetime = loadLifetime(statsStorage);
  const report = lifetimeReport(lifetime);
  const percent = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
  const totals = report.totals;
  const modeRows = Object.entries(report.modes).map(([name, row]) => {
    const shared = name === "Pass & Play";
    return "<tr><th scope=\"row\">" + name + "</th><td>" + row.played +
      "</td><td>" + (shared ? "—" : row.wins) + "</td><td>" +
      (shared ? "—" : row.losses) + "</td><td>" +
      (shared ? "—" : percent(row.wins, row.played)) + "</td></tr>";
  }).join("");
  const itemRows = Object.entries(report.items).map(([name, row]) =>
    "<tr><th scope=\"row\">" + name + "</th><td>" + row.dealt +
    "</td><td>" + row.used + "</td><td>" + percent(row.used, row.dealt) + "</td></tr>"
  ).join("");
  main.innerHTML = '<section class="panel handoff lifetime-stats"><div class="row">' +
    '<small>Local records</small>' + btn("cancel", "Back to menu") +
    '</div><h2>Lifetime statistics</h2><div class="lifetime-totals">' +
    '<div><small>Matches</small><b>' + totals.played + '</b></div>' +
    '<div><small>Wins</small><b>' + totals.wins + '</b></div>' +
    '<div><small>Losses</small><b>' + totals.losses + '</b></div>' +
    '<div><small>Win rate</small><b>' + percent(totals.wins, totals.wins + totals.losses) + '</b></div></div>' +
    '<h3>By game mode</h3><div class="stats-table-wrap"><table><thead><tr><th scope="col">Mode</th><th scope="col">Played</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Win rate</th></tr></thead><tbody>' +
    modeRows + '</tbody></table></div><p>Pass &amp; Play counts matches only; both players share this device. Custom rules are included.</p>' +
    '<h3>Item usage · both players</h3><div class="stats-table-wrap"><table><thead><tr><th scope="col">Item</th><th scope="col">Dealt</th><th scope="col">Used</th><th scope="col">Use rate</th></tr></thead><tbody>' +
    itemRows + '</tbody></table></div><p>Only completed matches from this update onwards are included. Stolen items are not new deals.</p>' +
    '<p>' + (statsSaved ? "Saved on this browser only. No account or upload." : "Local storage is unavailable. These records may be lost on reload; export them first.") + '</p>' +
    '<div class="stats-actions">' + btn("export-stats", "Export JSON") + btn("copy-stats", "Copy report") +
    btn("reset-stats", "Reset statistics") + '</div></section>';
  window.scrollTo(0, 0);
}
function popup(title, body) {
  modal.innerHTML =
    btn("close", "×", "close") + "<h2>" + title + "</h2>" + body;
  modal.setAttribute("aria-label", title);
  modal.querySelector(".close").setAttribute("aria-label", "Close");
  modal.showModal();
}

const presets = {
  Classic: [6, 2, "auto", "auto"],
  "Quick match": [3, 1, 1, 4],
  "Full kit": [8, 4, 4, 8],
  "No items": [6, 0, 0, "auto"],
};
function matchOptions(shared) {
  function select(id, label, choices) {
    return (
      "<label>" +
      label +
      '<select id="' +
      id +
      '">' +
      choices
        .map((v) => {
          const [value, text] = Array.isArray(v) ? v : [v, v];
          return '<option value="' + value + '">' + text + "</option>";
        })
        .join("") +
      "</select></label>"
    );
  }
  const counts = [0, 1, 2, 3, 4];
  return (
    '<fieldset class="rules"><legend>Custom match</legend>' +
    select("preset", "Preset", [...Object.keys(presets), "Custom"]) +
    select(
      "health",
      "Grid power",
      Array.from({ length: 12 }, (_, i) => i + 1),
    ) +
    select("initial", "Starting items", counts) +
    select("refill", "Items per new round", [["auto", "Auto · 2"], ...counts]) +
    select("size", "Pulses per round", [
      ["auto", "Auto · 4 to 8"],
      2,
      3,
      4,
      5,
      6,
      7,
      8,
    ]) +
    select("distribution", "Pulse distribution", [
      ["balanced", "Balanced"], ["variable", "Variable"],
    ]) +
    select("limit", "Items per turn", [1, 2, 3, ["all", "Unlimited"]]) +
    select("starter", "First turn", [
      ["random", "Random"],
      ["one", shared ? "Player 1" : "You"],
      ["two", shared ? "Player 2" : "Computer"],
    ]) +
    "<p>Both grids start with different sets when items are enabled. Steal and recovery items arrive only on refills. Keep up to four items.</p>" +
    '<div class="preset-tools"><label for="preset-name">Preset name<input id="preset-name" maxlength="30" placeholder="Name your settings" autocomplete="off"></label>' +
    '<div class="preset-actions"><button type="button" id="preset-save">Save preset</button><button type="button" id="preset-delete" disabled>Delete preset</button></div>' +
    '<p id="preset-status" role="status">Saved presets stay in this browser.</p></div></fieldset>'
  );
}
function entry(op) {
  const hosting = op === "relay";
  const shared = op === "shared" || hosting;
  if (hosting)
    popup(
      "Host with relay",
      "<p>Choose the rules, then share your room code.</p><form>" +
        matchOptions(true)
          .replace("Player 1", "Host")
          .replace("Player 2", "Guest") +
        '<button class="hot">Create room</button></form>',
    );
  else
    popup(
      shared ? "Pass & Play" : "Singleplayer",
      "<p>" +
        (shared
          ? "Two players, one screen. Pass the device when the name changes."
          : "Play against the computer.") +
        "</p><form><label>" +
        (shared ? "Player 1" : "Nickname") +
        '<input id="first" required maxlength="16" value="Player 1"></label>' +
        (shared
          ? '<label>Player 2<input id="second" required maxlength="16" value="Player 2"></label>'
          : '<label>AI difficulty<select id="difficulty"><option>Easy</option><option selected>Medium</option><option>Hard</option></select></label>') +
        matchOptions(shared) +
        '<button class="hot">Start game</button></form>',
    );
  let savedPresets = loadPresets(statsStorage);
  const picker = $("#preset"), nameField = $("#preset-name");
  const status = (message) => { $("#preset-status").textContent = message; };
  const savedValue = (name) => "saved:" + name;
  function selectedPreset() {
    return savedPresets.find(p => savedValue(p.name) === picker.value);
  }
  function refreshPresets(value) {
    picker.querySelector("optgroup")?.remove();
    if (savedPresets.length) {
      const group = document.createElement("optgroup");
      group.label = "Your saved presets";
      for (const p of savedPresets) {
        const option = document.createElement("option");
        option.value = savedValue(p.name);
        option.textContent = p.name;
        group.append(option);
      }
      picker.append(group);
    }
    picker.value = value;
    $("#preset-delete").disabled = !selectedPreset();
  }
  function loadPreset() {
    const saved = selectedPreset();
    const values = Object.hasOwn(presets, picker.value) ? presets[picker.value] : null;
    if (saved) {
      for (const id of presetFields) $("#" + id).value = saved.settings[id];
      if ($("#difficulty") && saved.settings.difficulty)
        $("#difficulty").value = saved.settings.difficulty;
      nameField.value = saved.name;
    } else if (values) {
      presetFields.slice(0, 4).forEach((id, i) => ($("#" + id).value = values[i]));
      $("#distribution").value = "balanced";
      $("#limit").value = "3";
      $("#starter").value = shared ? "random" : "one";
      nameField.value = "";
    }
    $("#preset-delete").disabled = !saved;
  }
  refreshPresets("Classic");
  loadPreset();
  function markCustom() {
    picker.value = "Custom";
    $("#preset-delete").disabled = true;
  }
  $(".rules").onchange = (e) => {
    if (e.target.id === "preset") loadPreset();
    else if (presetFields.includes(e.target.id)) markCustom();
  };
  if ($("#difficulty")) $("#difficulty").onchange = markCustom;
  $("#preset-save").onclick = () => {
    const name = nameField.value.trim();
    if (!validPresetName(name)) {
      status("Use a unique name of 1–30 letters, numbers, spaces, hyphens or underscores. Built-in names are reserved.");
      return;
    }
    const latest = loadPresets(statsStorage);
    const existing = latest.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
    if (existing >= 0 && !confirm("Replace saved preset “" + latest[existing].name + "”?")) return;
    if (existing < 0 && latest.length >= maxPresets) {
      status("You can save up to " + maxPresets + " presets. Delete one first.");
      return;
    }
    const settings = Object.fromEntries(presetFields.map(id => [id, $("#" + id).value]));
    if ($("#difficulty")) settings.difficulty = $("#difficulty").value;
    else if (existing >= 0 && latest[existing].settings.difficulty)
      settings.difficulty = latest[existing].settings.difficulty;
    const preset = {name, settings};
    if (existing >= 0) latest[existing] = preset;
    else latest.push(preset);
    if (!savePresets(statsStorage, latest)) {
      status("Could not save preset. Browser storage may be unavailable.");
      return;
    }
    savedPresets = latest;
    nameField.value = name;
    refreshPresets(savedValue(name));
    status("Preset saved.");
  };
  $("#preset-delete").onclick = () => {
    const saved = selectedPreset();
    if (!saved || !confirm("Delete saved preset “" + saved.name + "”?")) return;
    const latest = loadPresets(statsStorage).filter(p => p.name.toLowerCase() !== saved.name.toLowerCase());
    if (!savePresets(statsStorage, latest)) {
      status("Could not delete preset. Browser storage may be unavailable.");
      return;
    }
    savedPresets = latest;
    nameField.value = "";
    refreshPresets("Custom");
    status("Preset deleted. Current settings are unchanged.");
  };
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const a = hosting ? "Host" : $("#first").value.trim(),
      b = hosting
        ? "Guest"
        : shared
          ? $("#second").value.trim()
          : a.toLowerCase() === "echo"
            ? "Static"
            : "Echo";
    if (
      ![a, b].every((n) => /^[-a-zA-Z0-9_ ]{1,16}$/.test(n)) ||
      a.toLowerCase() === b.toLowerCase()
    ) {
      modal.querySelector("p").textContent =
        "Use different names with letters, numbers, spaces, - or _.";
      return;
    }
    match = {
      difficulty: shared ? null : $("#difficulty").value,
      max: Number($("#health").value),
      startItems: Number($("#initial").value),
      refill: $("#refill").value === "auto" ? null : Number($("#refill").value),
      roundSize: $("#size").value === "auto" ? null : Number($("#size").value),
      pulseDistribution: $("#distribution").value,
      firstTurn: $("#starter").value,
      itemLimit:
        $("#limit").value === "all" ? Infinity : Number($("#limit").value),
      shared: shared && !hosting,
      online: hosting,
      players: [
        { id: "one", name: a, ai: false },
        { id: "two", name: b, ai: !shared },
      ],
    };
    modal.close();
    if (hosting) return connectRoom("");
    restart();
  };
}
function restart() {
  start(match);
  if (link?.host) publishState(true);
  match.covered = match.shared;
  game = null;
  render();
}
function active() {
  return match.players.find((x) => x.id === match.turn);
}
function render(routed = false) {
  clearTimeout(botTimer);
  const r = match,
    me = r.shared ? active() : r.players[0];
  const g =
    link && !link.host
      ? r
      : {
          ...r,
          you: me.id,
          hand: r.covered ? [] : me.hand.slice(),
          peek: r.covered ? null : me.peek,
          log: r.log.slice(),
          players: r.players.map((x) => ({
            id: x.id,
            name: x.name,
            count: x.hand.length,
            hp: x.hp,
            shield: x.shield,
          })),
          bad: r.pulses.filter(Boolean).length,
          total: r.pulses.length,
        };
  if (
    !routed &&
    game &&
    g.log[0] !== game.log[0] &&
    g.round === game.round &&
    g.total === game.total
  ) {
    sound(o, true);
  }
  if (
    !routed &&
    game?.phase === "play" &&
    g.last &&
    (g.total !== game.total || g.round !== game.round)
  ) {
    toast("Pulse · " + g.last);
  }
  game = g;
  recordCompletion(r);
  const restore = main.contains(document.activeElement);
  draw(g);
  const heading = main.querySelector("h2");
  if (heading) {
    heading.tabIndex = -1;
    if (restore) heading.focus({ preventScroll: true });
  }
  apply();

  if (r.phase === "play" && active().ai) {
    botTimer = setTimeout(() => {
      bot(r, active());
      resolveTurn();
    }, 1150);
  }
}
function play(value, target) {
  if (link) {
    if (!game || pending || game.turn !== game.you || game.phase !== "play")
      return;
    if (!link.host) {
      pending = true;
      main.setAttribute("aria-busy", "true");
      $("#status").textContent = "Waiting for host…";
      link.send({ type: "move", rev: revision, action: value, target });
      return;
    }
    pending = true;
    enqueue(async () => {
      if (act(match, match.players[0], value, target)) {
        publishState(false);
        await resolveTurn();
      } else toast("Choose another action.");
      pending = false;
    });
    return;
  }
  if (!match || match.covered || active().ai) return;
  const p = active();
  if (!act(match, p, value, target)) return toast("Choose another action.");
  match.covered = match.shared && match.phase === "play" && match.turn !== p.id;
  resolveTurn();
}
function powerLabel(p, max) {
  const count = p.count ?? p.hand.length;
  return p.hp
    ? p.hp +
        "/" +
        max +
        " power · " +
        count +
        (count === 1 ? " item" : " items")
    : "OFFLINE";
}
function itemSummary(g) {
  if (!g.stats) return "";
  const rows = Object.entries(g.stats).map(([name, entry]) =>
    "<tr><th scope=\"row\">" + name + "</th><td>" + entry.dealt +
    "</td><td>" + entry.used[0] + "</td><td>" + entry.used[1] + "</td></tr>"
  ).join("");
  return '<details class="match-stats" open><summary>Match item statistics</summary>' +
    '<p>Dealt counts new items added to the match; use counts are per player. Stolen items are not new deals.</p>' +
    '<table><thead><tr><th scope="col">Item</th><th scope="col">Dealt</th><th scope="col">' +
    g.players[0].name + ' used</th><th scope="col">' + g.players[1].name +
    ' used</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
}
function draw(g) {
  const me = g.players.find((x) => x.id === g.you),
    end = g.phase === "end",
    turn = g.turn === g.you && !end;
  const current = g.players.find((x) => x.id === g.turn);
  if (g.shared && g.covered) {
    modal.close();
    main.innerHTML =
      '<section class="panel handoff"><small>Pass & Play</small><h2>Pass to ' +
      current.name +
      "</h2><p>Only " +
      current.name +
      " should look at the screen now.</p>" +
      btn("reveal", "Show my turn", "hot") +
      btn("leave", "End game") +
      "</section>";
    window.scrollTo(0, 0);
    return;
  }

  const seats = g.players
    .map(
      (x) =>
        '<div class="seat ' +
        (x.id === g.turn ? "active" : "") +
        '" data-grid="' +
        x.id +
        '"><button disabled>' +
        x.name +
        (g.difficulty && x !== me ? " · " + g.difficulty : "") +
        (x === me && !end ? " (you)" : "") +
        (g.skip && x.id !== g.turn
          ? '<b class="status"><img alt="" src="' +
            icon("Jammer") +
            '">Jammed</b>'
          : "") +
        (x.shield
          ? '<b class="status grid-shield"><img alt="" src="' +
            icon("Shield") +
            '">Shield</b>'
          : "") +
        '<span class="grid-power">' +
        powerLabel(x, g.max) +
        "</span></button></div>",
    )
    .join("");
  const title = end
    ? g.winner + " wins"
    : turn && !g.shared
      ? "Your turn"
      : current.name + "’s turn";
  main.innerHTML =
    '<section class="panel"><div class="row"><small>Round ' +
    g.round +
    "</small>" +
    btn("help", "How to play") +
    btn("history", "Log") +
    btn("leave", "Leave") +
    "</div><h2>" +
    title +
    "</h2>" +
    seats +
    (end
      ? link && !link.host
        ? "<p>Waiting for the host to start a rematch.</p>"
        : btn("reset", "Play again", "hot")
      : turnPanel(g, me, turn, btn)) +
    (end ? itemSummary(g) : "") +
    "<aside>" +
    g.log.slice(0, 4).join("<br>") +
    "</aside></section>";
  for (const b of main.querySelectorAll(".gear button")) {
    const img = new Image();
    img.alt = "";
    img.src = icon(b.dataset.id);
    b.querySelector("svg")?.replaceWith(img);
  }
}
document.onclick = async (e) => {
  if (animating) return;
  audio(o);
  const b = e.target.closest("button");
  if (!b) return;
  sound(o);
  const { op, id } = b.dataset;
  if (!op) return;
  if (op === "online") return onlineMenu();
  if (op === "relay") return entry(op);
  if (op === "cancel") return menu();
  if (op === "lifetime") return lifetimePage();
  if (op === "export-stats") {
    const report = JSON.stringify(lifetimeReport(lifetime), null, 2);
    const url = URL.createObjectURL(new Blob([report], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "dead-relay-lifetime-statistics.json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  if (op === "copy-stats") {
    const report = JSON.stringify(lifetimeReport(lifetime), null, 2);
    try {
      await navigator.clipboard.writeText(report);
      toast("Statistics copied.");
    } catch {
      popup("Copy statistics", '<p>Select and copy this report.</p><textarea id="stats-copy" rows="12" readonly></textarea>');
      const field = $("#stats-copy");
      field.value = report;
      field.focus();
      field.select();
    }
    return;
  }
  if (op === "reset-stats") {
    if (!confirm("Reset all lifetime statistics on this browser? This cannot be undone.")) return;
    const cleared = emptyLifetime();
    if (statsStorage && !saveLifetime(statsStorage, cleared)) {
      toast("Could not reset saved statistics. Browser storage is unavailable.");
      return;
    }
    lifetime = cleared;
    statsSaved = !!statsStorage;
    lifetimePage();
    toast("Lifetime statistics reset.");
    return;
  }
  if (op === "copy") {
    try {
      await navigator.clipboard.writeText($("#roomCode").textContent);
      b.textContent = "Copied";
    } catch {
      toast("Select the code to copy it.");
    }
    return;
  }
  if (op === "close") return modal.close();
  if (op === "history")
    return popup(
      "Turn log",
      game.log.map((line) => "<p>" + line + "</p>").join(""),
    );

  if (op === "shared" || op === "solo") return entry(op);
  if (op === "leave") {
    if (game.phase === "end" || confirm("End this game?")) menu();
    return;
  }
  if (op === "reset" && (!link || link.host)) return restart();
  if (op === "reveal") {
    match.covered = false;
    return render();
  }
  if (op === "settings") {
    popup(
      "Settings",
      Object.entries(o)
        .map(
          ([k, v]) =>
            "<label>" +
            k +
            '<input data-key="' +
            k +
            '" ' +
            (typeof v === "boolean"
              ? 'type="checkbox" ' + (v ? "checked" : "")
              : 'type="range" value="' + v + '"') +
            "></label>",
        )
        .join("") + btn("full", "Toggle fullscreen"),
    );
    modal.oninput = (e) => {
      const x = e.target;
      if (x.dataset.key) {
        o[x.dataset.key] = x.type === "range" ? +x.value : x.checked;
        apply();
        if (x.dataset.key === "Compatibility mode") {
          if (o[x.dataset.key]) compatibility();
          else {
            modal
              .querySelector("h2")
              .insertAdjacentHTML(
                "afterend",
                "<p>Reload after this game to enable 3D.</p>",
              );
          }
        }
        audio(o);
      }
    };
    return;
  }
  if (op === "full")
    return (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen?.()
    )?.catch(() => toast("Fullscreen unavailable"));
  if (op === "help")
    return popup(
      "How to play",
      "<p><b>Keep your grid online.</b> The first grid to run out of power goes offline. The other grid wins.</p><p>Each round mixes clear pulses and surges. Balanced uses roughly equal counts; Variable favours roughly equal, one-third and two-thirds splits while allowing other mixed compositions. Both types are present at the start. With two pulses, the split is always one of each. The counts show what remains.</p><p><b>Local buffer</b> keeps your turn on clear. A surge drains your grid and passes control.</p><p><b>Rival grid</b> passes control. A surge drains their grid. Clear costs nothing.</p><p>Use optional modules before routing. Each type works once per turn, up to the match limit. Jammer can pair with one Shield, Inverter, Repair Pack or Unstable Battery in either order. Choose one repair type. Discard before modifying a pulse to scan its replacement. Inverter hides the result until routing.</p>" +
        Object.entries(help)
          .map(([a, v]) => "<p><em>" + a + "</em>" +
            (a === "Shield" ? " (Uncommon)" : a === "Unstable Battery" ? " (Rare)" : "") +
            " · " + v + "</p>")
          .join("") +
        "<p>In Singleplayer, Easy sometimes guesses and plays one item at most. Medium uses the pulse counts and basic combinations. Hard plans around grid power, shields and item combinations. Pass & Play uses one device. For Online 1v1, host a room and share the code with a friend. Keep both tabs open. Reloading ends the match.</p>",
    );

  if (op === "pick")
    return popup(
      "Steal from",
      game.players
        .filter((x) => x.id !== game.you && x.hp && x.count)
        .map((x) => btn("steal", x.name + " · " + x.count + " items", "", x.id))
        .join(""),
    );
  if (op === "steal" || op === "give") {
    modal.close();

    return play(op === "give" ? "Route" : "Steal", id);
  }
  if (op === "play") play(id);
};
menu();
for (const name of Object.keys(help)) new Image().src = icon(name);
let hold;
function cancelHold() {
  if (hold) clearTimeout(hold.timer);
  hold = null;
}
document.addEventListener("pointerdown", (e) => {
  if (animating) return;
  cancelHold();
  const b = e.target.closest(".gear button");
  if (e.button !== 0 || modal.open) return;
  const hit = e.target.closest(".panel,.menu,header,footer")
    ? null
    : scene?.inspect(e.clientX, e.clientY);
  if (!b && !hit) return;
  if (b) delete b.dataset.inspected;
  const name = b?.dataset.id ?? hit.name;
  hold = {
    x: e.clientX,
    y: e.clientY,
    timer: setTimeout(() => {
      if (b && !b.isConnected) return;
      if (b) b.dataset.inspected = "true";
      popup(name, "<p></p>" + btn("close", "Got it", "hot"));
      modal.querySelector("p").textContent = help[name];
      const image = hit ? new Image() : b.querySelector("img")?.cloneNode();
      if (hit) image.src = hit.src;
      if (image) {
        image.className = "inspect";
        modal.querySelector("p").before(image);
      }
      cancelHold();
    }, 480),
  };
});
document.addEventListener("pointermove", (e) => {
  if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10)
    cancelHold();
});
for (const event of ["pointerup", "pointercancel", "blur"])
  window.addEventListener(event, cancelHold);
document.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".gear button")) e.preventDefault();
});
document.addEventListener(
  "click",
  (e) => {
    const b = e.target.closest(".gear button");
    if (b?.dataset.inspected && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      delete b.dataset.inspected;
    }
  },
  true,
);
