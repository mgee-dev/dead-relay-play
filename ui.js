import { room, guestView, readView, validCode } from "./online.js?v=relay1";
import { createMotion } from "./motion.js?v=grab1";
import { grab } from "./grab.js";
import { start, act, bot } from "./game.js?v=limits1";
import { help, turnPanel } from "./turn.js?v=limits1";
import { audio, sound } from "./audio.js";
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
  ...savedOptions(),
};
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
  showCuffs(game);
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
  import("./scene.js?v=grab1")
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
document.body.append(screen);
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function icon(name) {
  return "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
}
function showCuffs(g) {
  const root = $("#scene");
  root.querySelector(".cuffs")?.remove();
  if (!g?.skip || g.turn !== g.you) return;
  const links = Array.from(
    { length: 11 },
    (_, i) =>
      '<ellipse cx="' +
      (40 + i * 12) +
      '" cy="' +
      (21 + 12 * Math.sin((i * Math.PI) / 10)) +
      '" rx="9" ry="' +
      (i % 2 ? 3 : 6) +
      '"/>',
  ).join("");
  root.insertAdjacentHTML(
    "beforeend",
    '<svg class="cuffs" viewBox="0 0 200 48" aria-hidden="true"><g stroke="#bbbcc2" fill="none" stroke-width="4">' +
      links +
      '<ellipse cx="23" cy="19" rx="20" ry="12" stroke-width="6"/><ellipse cx="177" cy="19" rx="20" ry="12" stroke-width="6"/></g></svg>',
  );
}
async function showItem(item) {
  animating = true;
  cancelHold();
  clearTimeout(timer);
  $("output").textContent = "";
  const { name, actor, change } = item;
  const saw = name === "Handsaw";
  const playerItem = game.turn === game.you && !o["Reduced motion"];
  const table = saw || name === "Handcuff" || playerItem;
  const top = scrollY;
  if (table && innerWidth <= 900 && !o["Reduced motion"]) window.scrollTo(0, 0);
  screen.className = "resolving";
  screen.dataset.item = name;
  const label = document.createElement("strong");
  label.textContent =
    actor +
    " · " +
    name +
    (change != null ? "  " + (change > 0 ? "+" : "") + change + " HP" : "");
  const image = new Image();
  image.alt = "";
  image.src = icon(name);
  if (playerItem) {
    const source = scene?.pickup(name);
    if (source) {
      const end = await grab(screen, source, image);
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
  if (saw && !o["Reduced motion"]) {
    const rect = $("#scene canvas")?.getBoundingClientRect();
    if (rect) {
      const h = Math.min(rect.height, rect.width * 1.15);
      const center =
        innerWidth > 900 &&
        !$("#scene").classList.contains("motion") &&
        !getComputedStyle($("#scene")).getPropertyValue("--tablet")
          ? 0.718
          : 0.5;
      image.style.left = rect.left + rect.width * center + h * 0.055 + "px";
      image.style.top = rect.top + rect.height / 2 - h * 0.02 + "px";
      image.style.width = h * 0.22 + "px";
    }
  }
  await delay(o["Reduced motion"] ? 200 : 560);
  if (saw) scene?.update(o, { ...game, mult: 2 });
  if (name === "Handcuff") showCuffs({ ...game, skip: true });
  await delay(o["Reduced motion"] ? 300 : 430);
  screen.replaceChildren();
  screen.className = "";
  delete screen.dataset.item;
  animating = false;
  render();
  if (table && !match.covered && top) window.scrollTo(0, top);
}
async function resolveTurn() {
  if (match.item) {
    const item = match.item;
    match.item = null;
    return showItem(item);
  }
  const hit = match.effect;
  if (hit && match.online && game.turn !== game.you) {
    hit.ownTurn = false;
    hit.opponent = false;
  }
  if (!hit) return render();
  delete match.effect;
  animating = true;
  cancelHold();
  modal.close();
  main.setAttribute("aria-busy", "true");
  const away = !!(hit.ownTurn && scene && !o["Reduced motion"]);
  screen.className = hit.ownTurn && !away ? "resolving dim" : "resolving";
  const lift = hit.opponent && scene && !o["Reduced motion"];
  if ((lift || away) && innerWidth <= 900) window.scrollTo(0, 0);
  if (lift) $("#scene .cuffs")?.remove();
  scene?.beginPulse(lift, away);
  await delay(away ? 660 : lift ? 750 : 220);
  scene?.impact(hit.live);
  sound(o, hit.live);
  if (hit.ownTurn) {
    screen.className = hit.live ? "resolving blackout" : "resolving aura";
    await delay(hit.live ? 1000 : 800);
    if (away) {
      screen.className = "resolving";
      scene.returnToTable();
      await delay(480);
    }
  } else {
    screen.className = hit.live ? "resolving danger" : "resolving safe";
    await delay(260);
  }
  if (!hit.ownTurn && hit.damage) {
    screen.className = "resolving blackout";
    await delay(1000);
  } else if (lift) await delay(430);
  scene?.settle();
  screen.className = "";
  main.removeAttribute("aria-busy");
  animating = false;
  render();
}

let revision = 0,
  pending = false,
  queue = Promise.resolve();
function onlineMenu() {
  popup(
    "Online 1v1",
    "<p>Play a friend on a second device. The host runs the match. Keep both tabs open and awake.</p>" +
      btn("host", "Host direct", "hot") +
      btn("relay", "Host with relay") +
      '<p class="privacy">If direct play fails, use the relay. It sends encrypted game messages through ppng.io over HTTPS.</p>' +
      '<form id="join"><label>Room code<input id="code" maxlength="18" autocorrect="off" autocapitalize="characters" autocomplete="off" spellcheck="false" required placeholder="8 or 12 characters"></label><button>Join game</button><p role="alert"></p></form>' +
      '<p class="privacy">Share the code only with someone you trust. PeerJS Cloud helps you connect. Direct play may reveal your IP address to the other player. Some networks block it.</p>',
  );
  $("#join").onsubmit = (e) => {
    e.preventDefault();
    const code = $("#code").value.toUpperCase().replace(/[\s-]/g, "");
    if (!validCode(code))
      return ($("#join p").textContent =
        "Enter the 8 or 12 characters shown on the host’s screen.");
    connectRoom(code, code.length === 12);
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
  pending = false;
  revision = 0;
  queue = Promise.resolve();
  $("#status").textContent = $("#scene").classList.contains("motion")
    ? "Local · Lite"
    : "Local play";
}
function connectRoom(code, relay = false) {
  lobby(
    code ? "Joining room" : "Opening room",
    relay
      ? "<p>Connecting through the HTTPS relay…</p>"
      : "<p>Connecting to PeerJS…</p>",
  );
  const session = room(
    code,
    {
      ready(key) {
        lobby(
          relay ? "Relay ready" : "Room ready",
          '<p>On the other device, open Online 1v1 and enter this code.</p><div id="roomCode">' +
            (relay ? key.match(/.{4}/g).join(" ") : key) +
            "</div>" +
            btn("copy", "Copy code") +
            '<p role="status">Waiting for your friend… Keep this tab open.</p>',
        );
      },
      connected() {
        $("#status").textContent =
          (relay ? "Relay" : "Online") + (code ? " · Guest" : " · Host");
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
            revision = msg.rev;
            pending = false;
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
              return;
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
    },
    relay,
  );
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
      ["settings", "Settings"],
    ]
      .map(([op, label], i) =>
        btn(op, label + "<span>↗</span>", i ? "" : "hot"),
      )
      .join("") +
    "</section>";
}
function popup(title, body) {
  modal.innerHTML =
    btn("close", "×", "close") + "<h2>" + title + "</h2>" + body;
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
      "Starting HP",
      Array.from({ length: 12 }, (_, i) => i + 1),
    ) +
    select("initial", "Starting items", counts) +
    select("refill", "Items per new round", [
      ["auto", "Auto · 2 to 3"],
      ...counts,
    ]) +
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
    select("limit", "Items per turn", [1, 2, 3, ["all", "Unlimited"]]) +
    select("starter", "First turn", [
      ["random", "Random"],
      ["one", shared ? "Player 1" : "You"],
      ["two", shared ? "Player 2" : "Computer"],
    ]) +
    "<p>Starting items vary each match. Both players get the same number. Unused items carry over, up to four each.</p></fieldset>"
  );
}
function entry(op) {
  const hosting = op === "host" || op === "relay";
  const shared = op === "shared" || hosting;
  if (hosting)
    popup(
      op === "relay" ? "Host with relay" : "Host game",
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
  const fields = ["health", "initial", "refill", "size"];
  function loadPreset() {
    const values = presets[$("#preset").value];
    if (!values) return;
    fields.forEach((id, i) => ($("#" + id).value = values[i]));
    $("#limit").value = "3";
    $("#starter").value = shared ? "random" : "one";
  }
  loadPreset();
  $(".rules").onchange = (e) => {
    if (e.target.id === "preset") loadPreset();
    else $("#preset").value = "Custom";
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
    if (hosting) return connectRoom("", op === "relay");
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
function render() {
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
    game &&
    g.log[0] !== game.log[0] &&
    g.round === game.round &&
    g.total === game.total
  ) {
    sound(o, true);
  }
  if (
    game?.phase === "play" &&
    g.last &&
    (g.total !== game.total || g.round !== game.round)
  ) {
    toast("Pulse · " + g.last);
  }
  game = g;
  draw(g);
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
        '"><button disabled>' +
        x.name +
        (g.difficulty && x !== me ? " · " + g.difficulty : "") +
        (x === me && !end ? " (you)" : "") +
        (g.skip && x.id !== g.turn
          ? '<b class="status"><img alt="" src="' +
            icon("Handcuff") +
            '">Cuffed · skip</b>'
          : "") +
        (x.shield
          ? '<b class="status"><img alt="" src="' +
            icon("Shield") +
            '">Shield</b>'
          : "") +
        "<span>" +
        (x.hp
          ? x.hp +
            "/" +
            g.max +
            " HP · " +
            x.count +
            (x.count === 1 ? " item" : " items")
          : "OUT") +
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
  if (op === "host" || op === "relay") return entry(op);
  if (op === "cancel") return menu();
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
      "<p><b>Last player with health wins.</b> HP means health. At zero, you’re out.</p><p>1. Check your items. If you have a Spyglass, tap it to see the next pulse privately.</p><p>2. <b>Safe?</b> Take it yourself. Nobody loses health and you go again.</p><p>3. <em>Dangerous?</em> Send it to a rival. They lose 1 HP and the turn passes. Use the Handsaw first to make it 2 HP.</p><p>Without a Spyglass, guess using the counts. Sending a Safe pulse to a rival ends your turn with no damage. Taking a Dangerous one costs you health and your turn.</p><p>The default is three items per turn. Change this in Custom match. Even on Unlimited, each type can only be used once per turn. Extra copies stay in your hand.</p><p>Play Handcuff first. Only Inverter can follow it, and that ends item use for the turn. Choose either Repair Pack or Unstable Battery in a turn. You can still pair Repair Pack with Shield, or use an eligible stolen item within the limit.</p><p>Discard before changing a pulse. Use the Spyglass before the Inverter, and the Inverter before the Handsaw. The Inverter keeps the counts unchanged until the flipped pulse is used. Refills favour new items, but you can get duplicates if you have room. Each use spends one copy. Healing items can appear in refills.</p>" +
        Object.entries(help)
          .map(([a, v]) => "<p><em>" + a + "</em> · " + v + "</p>")
          .join("") +
        "<p>In Singleplayer, Easy sometimes guesses and plays one item at most. Medium uses the pulse counts and basic combinations. Hard plans around health, shields and item combinations. Pass & Play uses one device. For Online 1v1, host a room and share the code with a friend. Keep both tabs open. Reloading ends the match.</p>",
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
