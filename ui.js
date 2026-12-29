import { achievements, progressionStore } from "./expansion-insights.js?v=expansion1";
import { masteryStore } from "./mastery-progress.js?v=recovery-refills";
import { readExpansion, rulesError, variants } from "./expansion-rules.js?v=expansion1";
import { draftAvailability, draftHands, draftTurn, publicVariant, validSupply } from "./expansion-variants.js?v=expansion1";
import { bindRulesEditor, rulesEditorMarkup } from "./expansion-editor.js?v=expansion1";
import { canSubmit, initialPresentationPace, patchChildren, presentationPace, presentationQueue } from "./gameplay-presentation.js?v=cinematic-restore1";
import {
  applyDraftPick, beginExperienceMatch, createExperience, finishDraft, finishExperienceMatch, formatName, formats,
  pacing, reactionGate, reactions, readExperience, resetSeries, returnToRoom, roomCommand, rulesLocked,
  seriesWinner, setReady, setRules, summarizeMatch,
} from "./multiplayer-experience.js?v=expansion1";
import {
  matchReport, roomPool, roomPreview, scoreLine, seriesReport, sessionReport,
} from "./multiplayer-view.js?v=expansion1";
import { relayTimings } from "./relay.js?v=expansion1";
import { clueText, spectrumMask } from "./intel.js?v=item-engine";
import { chapters, chapterById, missionById, missions } from "./campaign-data.js?v=campaign1";
import { campaignStore, campaignSummary, evaluateMission, nextMission, validateCampaign, unlocked } from "./campaign-progress.js?v=campaign1";
import { campaignMarkup, campaignResultMarkup, missionObjectives } from "./campaign-view.js?v=campaign1";
import { environments, environmentId, rerollEnvironment } from "./environments.js?v=env1";
import { roundCue } from "./round-cues.js?v=env1";
import { roundVisual } from "./round-visual.js?v=item-engine";
import { graphicsPresets, graphicsQuality } from "./graphics-quality.js?v=graphics2";
import { opponents, selectOpponent, opponentName, rerollOpponent } from "./opponents.js?v=ai2";
import {
  beginHistory,
  historyStore,
  historyPackets,
  historyReceiver,
} from "./match-history.js?v=expansion1";
import {
  historyList,
  historyNotice,
  matchLogMarkup,
  bindMatchLog,
  detailedMarkup,
  paintWinChart,
} from "./history-view.js?v=expansion1";
import { room, guestView, readView, validCode } from "./online.js?v=expansion1";
import {
  applyGuestMove,
  guestRecovery,
  matchingSync,
  moveCommand,
  onlineControls,
  reconcileMove,
  revisionNumber,
  sessionStore,
  validAck,
  validMove,
  validTicket,
} from "./online-session.js?v=expansion1";
import { createMotion } from "./motion.js?v=env1-shutters";
import { decisionNotebook, observeDecision, validateObservation } from "./decision-notes.js?v=expansion1-review";
import { itemVisual } from "./item-visual.js?v=item-engine";
import { receivedItem } from "./item-cues.js?v=item-engine";
import { start, act, bot } from "./game.js?v=expansion1";
import { help, itemRarity, turnPanel } from "./turn.js?v=recovery-refills";
import { pulseVisual } from "./pulse.js?v=experience1";
import { audio, sound, pulseSound } from "./audio.js?v=replay1";
import {
  emptyLifetime,
  loadLifetime,
  saveLifetime,
  recordLifetime,
  lifetimeReport,
} from "./lifetime.js?v=expansion1";
import {
  maxPresets,
  presetFields,
  validPresetName,
  loadPresets,
  savePresets,
} from "./presets.js?v=expansion1";

let statsStorage;
try {
  statsStorage = window.localStorage;
} catch {
  /* Storage may be blocked. */
}
let lifetime = loadLifetime(statsStorage);
const histories = historyStore(statsStorage);
const decisions = decisionNotebook(statsStorage);
const campaign = campaignStore(statsStorage);
const expansionProgress = progressionStore(statsStorage);
const analyticsFilters = { mode: "", variant: "" };
let workshop, workshopScene, insightsView;
document.documentElement.dataset.accent = expansionProgress.accent;
let campaignChapter, campaignView;
let masteryUI, masterySave, practice, masteryTab = "challenges", masteryCategory = "probability";
let lastSavedMatch;
const historyFilters = {
  mode: "",
  difficulty: "",
  opponent: "",
  result: "",
  date: "newest",
};
let statsSaved = !!statsStorage;

function recordCompletion(r) {
  if (r?.phase !== "end" || r.mastery) return;
  if ((!link || link.host) && experience?.phase === "match" && r.history)
    finishExperienceMatch(experience, summarizeMatch(r.history));
  if (!r.shared) decisions.finish(r.matchId, link && !link.host ? 1 : 0);
  if (r.history && r.matchId !== lastSavedMatch) {
    lastSavedMatch = r.matchId;
    histories.add(r.history);
    expansionProgress.ingest(histories.list());
    if (r.campaign) {
      const mission = missionById.get(r.campaign.mission);
      r.campaignResult = evaluateMission(mission, r.history);
      campaign.finish(mission.id, r.campaignResult);
    }
  }
  if (r.campaign) return;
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
  "Graphics quality": "High",
  Shadows: true,
  Camera: true,
  Grain: true,
  CRT: true,
  "Cinematic round transitions": true,
  "Gameplay pacing": "Cinematic",
  "Receive reactions": true,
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
o["Graphics quality"] = graphicsQuality(saved);
o["Gameplay pacing"] = initialPresentationPace(saved);
o.cinematicPresentationRevision = 1;
if (matchMedia("(prefers-reduced-motion)").matches) o["Reduced motion"] = true;
let scene,
  game,
  timer,
  link = null,
  replay = null;
function apply() {
  o["Low performance"] = o["Graphics quality"] === "Low";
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
  presentScene(replay ? replay.tableState() : game ?? campaignView ?? workshopScene);
}
function presentScene(view) {
  scene?.update(o, view);
  const room = $("#scene");
  room.dataset.environment=environmentId(view?.environment);
  room.classList.toggle(
    "critical",
    !!view && view.phase === "play" && view.players.some((p) => p.hp <= 2),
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
  import("./scene.js?v=item-engine")
    .then((m) => {
      if (o["Compatibility mode"] || $("#scene").classList.contains("motion")) return;
      scene = m.create(o);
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
  itemController,
  pulseController,
  roundController,
  animating = false;
const screen = document.createElement("div");
screen.id = "impact";
screen.setAttribute("role", "status");
document.body.append(screen);
function settle(ms, signal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}
const visualPace = () => presentationPace(o["Gameplay pacing"], !!experience);
const presentation = presentationQueue(
  (frame) => frame.matchId === match?.matchId && resolveTurn(frame),
  (failed) => {
    if (failed?.matchId === match?.matchId && match) render(true);
    showConnection();
    scheduleRematch();
  },
  () => o["Gameplay pacing"] === "Cinematic" && !o["Reduced motion"] ? 8 : 2,
);
function abortPresentation() {
  const active = [itemController, pulseController, roundController];
  itemController = pulseController = roundController = null;
  for (const controller of active) controller?.abort();
  animating = false;
  presentation.clear();
  main.inert = false;
  screen.replaceChildren();
  screen.className = "";
}
function queuePresentation() {
  const { history, ...frame } = match;
  frame.players = frame.players.map((player) => ({
    ...player, ...(player.hand ? { hand: [...player.hand] } : {}),
  }));
  frame.hand = frame.hand?.slice();
  frame.pulses = frame.pulses?.slice();
  frame.used = frame.used.slice();
  frame.experienceView = { ...experience, results: experience.results.slice() };
  match.item = match.effect = null;
  presentation.push(frame);
}
function icon(name) {
  return "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
}
async function showItem(item, current) {
  const previous = game;
  const actor = current.players.find((player) => player.name === item.actor);
  if (!actor || !previous) return render(false, false, current);
  const controller = new AbortController();
  itemController?.abort();
  itemController = controller;
  animating = true;
  showConnection();
  cancelHold();
  clearTimeout(timer);
  main.setAttribute("aria-busy", "true");
  $("output").textContent = "";
  const near = actor.id === previous.you;
  // As in the original mobile presentation, bring the relay scene into view
  // before a local item animation, then return to the player’s controls.
  const top = scrollY;
  const focusAnimation = near && visualPace().speed === 1 &&
    !o["Reduced motion"] && innerWidth <= 900 && top > 0;
  if (focusAnimation) window.scrollTo(0, 0);
  const guest = !!link && !link.host;
  const peek =
    near && !current.covered ? (guest ? current.peek : actor.peek) : null;
  const scan =
    (item.name === "Spyglass" || item.name === "Discard") &&
    typeof peek === "boolean"
      ? "Scan · " + (peek ? "Surge" : "Clear")
      : null;
  const spectrum = near && !current.covered && item.name === "Spectrum"
    ? (guest ? current.clues : actor.clues)?.find(([mask]) => mask === spectrumMask)
    : null;
  const detail = [
    spectrum ? clueText(spectrum, guest ? current.total : current.pulses.length) : null,
    item.name === "Discard" && current.last
      ? "Discarded " + current.last
      : null,
    scan,
  ]
    .filter(Boolean)
    .join(" · ");
  const stolen =
    item.name === "Steal" && near && !current.covered
      ? receivedItem(previous.hand, guest ? current.hand : actor.hand)
      : undefined;
  let arrived = false;
  try {
    await itemVisual(
      screen,
      scene,
      { name: item.name, actor: item.actor, near },
      {
        change: item.change,
        detail: stolen ? "Received " + stolen : detail,
        stolen,
      },
      o,
      {
        signal: controller.signal,
        speed: visualPace().speed,
        active: () => itemController === controller && match?.matchId === current.matchId,
        reveal() {
          sound(o, true, { signal: controller.signal });
          if (current.opponent)
            scene?.react?.(
              item.change > 0 ? "recover" : item.change < 0 ? "hit" : "item",
            );
        },
        arrive() {
          arrived = true;
          render(true, true, current);
        },
      },
    );
  } finally {
    if (itemController === controller) {
      itemController = null;
      main.removeAttribute("aria-busy");
      animating = false;
      showConnection();
      if (match?.matchId === current.matchId) {
        if (!arrived) render(true, true, current);
        if (!link) scheduleBot(current);
        if (focusAnimation && !match.covered && scrollY === 0) window.scrollTo(0, top);
      }
    }
  }
}

async function resolveTurn(current = match) {
  recordCompletion(match);
  if (current.item) {
    const item = current.item;
    current.item = null;
    return showItem(item, current);
  }
  const hit = current.effect;
  if (!hit) return showRoundOrRender(false, current);
  delete current.effect;
  const controller = new AbortController();
  pulseController = controller;
  animating = true;
  showConnection();
  cancelHold();
  main.setAttribute("aria-busy", "true");
  const target = current.players.find((p) => p.id === hit.grid);
  const near = hit.grid === (game?.you ?? matchView(current).you);
  const { speed, settle: pause } = visualPace();
  try {
    await pulseVisual(screen, scene, near, hit, o, {
      signal: controller.signal,
      speed,
      active: () => pulseController === controller && match?.matchId === current.matchId,
      charge: () => pulseSound(o, hit, "charge"),
      launch: () => pulseSound(o, hit, "launch"),
      impact() {
        pulseSound(o, hit, "impact");
        if (current.opponent && hit.surge)
          scene?.react?.(hit.loss ? "hit" : "shield");
        const seat = main.querySelector('[data-grid="' + hit.grid + '"]');
        const power = seat?.querySelector(".grid-power");
        if (power) {
          // Refill counts become visible with the delivery, after the previous pulse.
          const before = game?.players.find((p) => p.id === hit.grid);
          power.textContent = powerLabel({ ...target, count: before?.count ?? target.count }, current.max);
        }
        const gauge = seat?.querySelector(".power-gauge");
        if (gauge) [...gauge.children].forEach((pip, i) => pip.classList.toggle("filled", i < target.hp));
        if (hit.surge && !hit.loss) {
          scene?.consumeShield?.(near);
          seat?.querySelector(".grid-shield")?.remove();
        }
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
    await settle(pause, controller.signal);
  } finally {
    if (pulseController === controller) {
      pulseController = null;
      screen.replaceChildren();
      screen.className = "";
      animating = false;
      showConnection();
    }
  }
  if (controller.signal.aborted || match?.matchId !== current.matchId) return;
  return showRoundOrRender(true, current);
}

let revision = 0,
  pending = false,
  queue = Promise.resolve(),
  connection = "",
  binding,
  guestSnapshot,
  remoteAck,
  guestMove,
  guestAudit,
  historyFlow,
  historyCache,
  rematchId,
  rematchScheduled = false,
  guestSync,
  hostBarrier,
  hostOffer,
  hostUpdate,
  waitingSince,
  syncSentAt = 0,
  promptSentAt = 0,
  moveSentAt = 0;
let experience = null, roomIntent = null, sentReaction = reactionGate(), receivedReaction = reactionGate();
let tabStorage;
try {
  tabStorage = window.sessionStorage;
} catch {}
const onlineSave = sessionStore(tabStorage);
const transportReady = () => connection === "Connected";
const syncPaused = () =>
  link?.host
    ? !!(hostBarrier || hostUpdate)
    : !!guestSync?.ticket || (!guestSnapshot && !experience);
const connected = () => transportReady() && !syncPaused();
const confirmationDelay = 12_000;
const syncId = () => match?.matchId ?? experience?.current ?? experience?.id;
const roomNames = () => link ? ["Host", "Guest"] : localNames;
let localNames = ["Player 1", "Player 2"];

function experienceNames() {
  return match?.players.map((player) => player.name) ?? roomNames();
}
function roomUI() {
  if (experience?.phase === "draft") return drawDraft();
  if (experience?.phase !== "lobby") return;
  if (!main.querySelector(".shared-room")) {
    modal.close();
    main.innerHTML = '<section class="terminal panel shared-room"><small class="terminal-label">' +
      (link ? "Online 1v1" : "Pass &amp; Play") + '</small><h2>Relay lobby</h2>' +
      '<p class="room-status" role="status"></p><div class="room-seats"></div>' +
      '<dl class="room-rules" aria-label="Match settings"></dl>' +
      '<div class="room-pool"></div><div class="room-reports"></div><div class="room-controls">' +
      btn("room-ready", "Ready", "hot", "0") +
      (!link ? btn("room-ready", "Player 2 ready", "", "1") : "") +
      (!link || link.host ? btn("room-start", "Start match", "hot") +
        btn("room-settings", "Match settings") + btn("room-series-reset", "New series") : "") +
      btn("settings", "Local settings") + (link ? btn("room-reactions", "Send reaction") : "") + btn("cancel", "Leave room") +
      '</div></section>';
    window.scrollTo(0, 0);
    focusPanel();
  }
  updateRoomUI();
}
function updateRoomUI() {
  if (experience?.phase === "draft") return updateDraftControls();
  const panel = main.querySelector(".shared-room");
  if (!panel || experience?.phase !== "lobby") return;
  const names = roomNames();
  const ready = !link || connected();
  const owner = !link || link.host;
  const complete = seriesWinner(experience) !== null;
  const replace = (selector, html) => {
    const node = panel.querySelector(selector);
    if (node.dataset.content !== html) {
      node.dataset.content = html;
      node.innerHTML = html;
    }
  };
  replace(".room-seats", names.map((name, seat) =>
    '<div><strong>' + name + '</strong><span>' +
    (link && !ready ? (seat === Number(!link.host) ? "This device" : connection) : "Connected") +
    ' · ' + (experience.ready[seat] ? "Ready" : "Not ready") + '</span></div>').join(""));
  replace(".room-rules", roomPreview(experience.settings, names));
  replace(".room-pool", roomPool(experience.settings));
  replace(".room-reports", scoreLine(experience, names) + seriesReport(experience, names) + sessionReport(experience, names));
  const status = panel.querySelector(".room-status");
  const text = !ready ? "Waiting for the relay to synchronise the lobby." :
    roomIntent ? "Waiting for host confirmation." : complete ? "Series complete. The host can start a new series." :
    experience.ready.every(Boolean) ? "Both players are ready." :
    "Confirm the settings to get ready. The host starts the match.";
  if (status.textContent !== text) status.textContent = text;
  for (const button of panel.querySelectorAll('[data-op="room-ready"]')) {
    const seat = link ? Number(!link.host) : Number(button.dataset.id);
    const checked = experience.ready[seat];
    button.textContent = (link ? "" : names[seat] + " · ") + (checked ? "Unready" : "Ready");
    button.setAttribute("aria-pressed", checked);
    button.disabled = !ready || !!roomIntent || complete;
  }
  if (!owner) return;
  panel.querySelector('[data-op="room-start"]').disabled =
    !ready || complete || !experience.ready.every(Boolean);
  panel.querySelector('[data-op="room-settings"]').disabled = !ready || rulesLocked(experience);
  const reset = panel.querySelector('[data-op="room-series-reset"]');
  reset.hidden = !experience.results.length;
  reset.disabled = !ready;
}
function experienceChanged() {
  if (link?.host) {
    revision++;
    publishState();
  }
  roomUI();
}
function showExperienceLobby() {
  if (!returnToRoom(experience)) return;
  match = game = null;
  stopReplay();
  presentScene();
  experienceChanged();
}
function startExperienceMatch() {
  if (link && (!link.host || !connected())) return;
  const id = crypto.randomUUID().replaceAll("-", "");
  const first = experience.previousStarter === null
    ? crypto.getRandomValues(new Uint8Array(1))[0] % 2 : 1 - experience.previousStarter;
  if (!beginExperienceMatch(experience, id, first)) return;
  if (experience.phase === "draft") {
    match = game = null;
    presentScene();
    return experienceChanged();
  }
  return launchPreparedMatch();
}
function launchPreparedMatch(initial, draftLog) {
  const settings = experience.settings;
  const names = roomNames();
  const previous = experience.previousStarter;
  match = {
    ...settings, online: !!link, shared: !link, difficulty: null,
    competition: { room: experience.id, series: experience.results[0]?.id ?? experience.current,
      leg: experience.results.length + 1, format: settings.format },
    ...(draftLog ? { draftLog } : {}),
    ...(previous !== null ? { phase: "end", startingSeat: previous ? "two" : "one" } : {}),
    itemLimit: settings.itemLimit ?? Infinity,
    players: names.map((name, i) => ({ name, id: i ? "two" : "one", ai: false })),
  };
  return restart(experience.current, initial);
}
function drawDraft() {
  const draft = experience.draft;
  const names = roomNames();
  const hands = draftHands(draft);
  const owner = draftTurn(draft);
  const step = draft.picks.length;
  const key = experience.current + ":" + step;
  if (main.firstElementChild?.dataset.draft !== key) {
    modal.close();
    main.innerHTML = '<section class="panel terminal shared-room" data-draft="' + key +
      '"><small class="terminal-label">Opening inventory</small><h2>Resource Draft</h2>' +
      '<p>Take one of each module at most. Available copies are shared. ' +
      'The player who picks second gets the two middle picks in each block of four.</p>' +
      '<p class="draft-status" role="status"></p><div class="room-seats">' +
      names.map((name, seat) => '<div><strong>' + name + '</strong><span>' +
        (hands[seat].join(" · ") || "No picks yet") + '</span></div>').join("") + '</div>' +
      '<p>Pick ' + (step + 1) + ' of ' + (draft.slots * 2) + '</p><div class="room-controls">' +
      draft.market.map((name) => btn("draft-pick", name + " · " + draftAvailability(draft, name), "", name,
        hands[owner].includes(name) || !draftAvailability(draft, name))).join("") +
      '</div><div class="room-controls">' + btn("settings", "Local settings") +
      btn("cancel", "Leave room") + '</div></section>';
    focusPanel();
  }
  updateDraftControls();
}
function updateDraftControls() {
  const status = main.querySelector(".draft-status");
  if (!status || experience?.phase !== "draft") return;
  const owner = draftTurn(experience.draft);
  const text = link && !connected() ? "Waiting for draft synchronisation." :
    roomIntent ? "Confirming your pick." : roomNames()[owner] + " chooses next.";
  if (status.textContent !== text) status.textContent = text;
  const hands = draftHands(experience.draft);
  for (const button of main.querySelectorAll('[data-op="draft-pick"]'))
    button.disabled = !!roomIntent || (link && (!connected() || Number(!link.host) !== owner)) ||
      hands[owner].includes(button.dataset.id) || !draftAvailability(experience.draft, button.dataset.id);
}
function acceptDraftPick(seat, command) {
  if (!applyDraftPick(experience, seat, command)) return false;
  const log = structuredClone(experience.draft);
  const hands = finishDraft(experience);
  if (hands) launchPreparedMatch({ power: [experience.settings.max, experience.settings.max], hands }, log);
  else experienceChanged();
  return true;
}

function sendRequired(session, message) {
  const delivery = session.send(message);
  void delivery.then((sent) => {
    if (!sent && link === session) session.failDelivery();
  });
  return delivery;
}

function requestGuestSync(renew = false) {
  if (!link || link.host) return;
  const before = guestSync.ticket;
  guestSync.begin(renew);
  if (before !== guestSync.ticket) syncSentAt = 0;
  showConnection();
  if (
    transportReady() &&
    (!syncSentAt || Date.now() - syncSentAt >= confirmationDelay)
  ) {
    syncSentAt = Date.now();
    void sendRequired(link, { type: "sync", ticket: guestSync.ticket });
  }
}

function dispatchRoomIntent() {
  if (!link || link.host || !connected() || !roomIntent) return;
  const command = roomCommand(roomIntent, experience);
  if (!command) {
    roomIntent = null;
    checkpointRoom();
    showConnection();
    return;
  }
  const session = link;
  roomIntent.started = Date.now();
  checkpointRoom();
  void session.send(command).then((sent) => {
    if (!sent && link === session) requestGuestSync();
  });
}
function dispatchGuestMove() {
  const session = link,
    command = guestMove;
  if (!session || session.host || !command || !connected()) return;
  moveSentAt = Date.now();
  void session.send(command).then((sent) => {
    // An admission failure leaves the original command available for
    // reconciliation. Never create a second action ID for the same click.
    if (!sent && link === session && session.active() && guestMove === command)
      requestGuestSync();
  });
}

function promptGuestSync() {
  if (
    !link?.host ||
    !transportReady() ||
    !hostBarrier ||
    hostOffer ||
    (promptSentAt && Date.now() - promptSentAt < confirmationDelay)
  )
    return;
  promptSentAt = Date.now();
  void sendRequired(link, { type: "sync-needed" });
}

function watchOnline(session) {
  if (link !== session) return;
  const now = Date.now();
  if (
    (waitingSince && now - waitingSince >= relayTimings.idle) ||
    (historyFlow && now - historyFlow.progress >= relayTimings.idle)
  )
    return session.failDelivery();
  if (!transportReady()) return;
  if (roomIntent && now - roomIntent.started >= confirmationDelay) requestGuestSync();
  if (session.host) promptGuestSync();
  else if (
    guestSync.ticket ||
    (guestMove && Date.now() - moveSentAt >= confirmationDelay)
  )
    requestGuestSync();
}

function showConnection() {
  const presenting = animating || presentation.busy;
  if (!link) {
    updateActionControls(presenting, false);
    return;
  }
  const synchronising = transportReady() && syncPaused();
  const { awaiting, busy } = onlineControls(
    transportReady(),
    syncPaused(),
    pending || !!roomIntent,
    presenting,
  );
  if (
    awaiting &&
    (transportReady() || connection === "Reconnecting" || match?.matchId)
  )
    waitingSince ??= Date.now();
  else waitingSince = null;
  const label = synchronising
    ? (experience?.phase === "lobby" ? "Synchronising lobby" : experience?.phase === "draft" ? "Synchronising draft" : "Synchronising match")
    : pending && connected() && !link.host
      ? "Waiting for host"
      : connection;
  const status = $("#status");
  const nextStatus = label + " · " + (link.host ? "Host" : "Guest");
  if (status.textContent !== nextStatus) status.textContent = nextStatus;
  updateRoomUI();
  const notice = $(".connection-notice");
  if (notice) {
    const message = !transportReady()
      ? "Game actions are paused while the relay reconnects."
      : synchronising
        ? "Waiting for both grids to confirm the match state."
        : guestMove
          ? "Waiting for the host to confirm your action."
          : historyFlow
            ? "Sending the match log before rematch."
            : rematchId
              ? "Starting the rematch…"
              : "";
    if (notice.textContent !== message) notice.textContent = message;
    notice.hidden = !message;
  }
  updateActionControls(busy, Boolean(historyFlow || rematchId));
}

function updateActionControls(busy, betweenMatches) {
  if (busy !== main.hasAttribute("aria-busy")) {
    if (busy) main.setAttribute("aria-busy", "true");
    else main.removeAttribute("aria-busy");
  }
  const feedback = main.querySelector(".action-feedback");
  if (feedback) {
    const text = pending ? "Action submitted" : animating || presentation.busy ? "Resolving action" : "";
    if (feedback.textContent !== text) feedback.textContent = text;
  }
  for (const button of main.querySelectorAll(
    '[data-op="give"],[data-op="play"],[data-op="pick"],[data-op="reset"],[data-op="room-return"]',
  )) {
    const lock = busy || (betweenMatches && ["reset", "room-return"].includes(button.dataset.op));
    const locked = lock && !button.disabled;
    if (locked && !button.hasAttribute("aria-disabled")) button.setAttribute("aria-disabled", "true");
    else if (!locked && button.hasAttribute("aria-disabled")) button.removeAttribute("aria-disabled");
  }
}

function scheduleRematch() {
  if (
    !link?.host ||
    !rematchId ||
    rematchScheduled ||
    !connected() ||
    animating || presentation.busy ||
    historyFlow
  )
    return;
  rematchScheduled = true;
  enqueue(() => {
    rematchScheduled = false;
    if (!connected() || historyFlow) return;
    const current = rematchId === match?.matchId && match?.phase === "end";
    rematchId = null;
    if (current) return showExperienceLobby();
    showConnection();
  });
}

function checkpointRoom() {
  if (!binding || !experience || !link) return;
  const snapshot = match
    ? (link.host ? { ...match, item: null, effect: null } : guestSnapshot)
    : null;
  const checkpoint = { revision, snapshot, experience, remoteAck, guestMove, guestAudit, roomIntent };
  const decisionNotes = snapshot && decisions.checkpoint(snapshot.matchId);
  // Keep the room recoverable if the optional notebook exceeds the storage quota.
  if (!decisionNotes || !onlineSave.match(binding, { ...checkpoint, decisionNotes }))
    onlineSave.match(binding, checkpoint);
}
function onlineMenu() {
  popup(
    "Online 1v1",
    "<p>Play a friend on a second device. The host runs the match. A paired room can reconnect for up to 10 minutes.</p>" +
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
    '<section class="panel handoff lobby terminal"><small class="terminal-label">Online 1v1</small><h2>' +
    title +
    "</h2>" +
    content +
    btn("cancel", "Back to menu") +
    "</section>";
  window.scrollTo(0, 0);
  focusPanel();
}
function disconnect() {
  const old = link;
  link = null;
  old?.close();
  onlineSave.clear();
  pending = false;
  experience = roomIntent = null;
  sentReaction = reactionGate();
  receivedReaction = reactionGate();
  revision = 0;
  queue = Promise.resolve();
  connection = "";
  binding =
    guestSnapshot =
    remoteAck =
    guestMove =
    guestAudit =
    historyFlow =
    historyCache =
      null;
  rematchId = null;
  rematchScheduled = false;
  guestSync = hostBarrier = hostOffer = hostUpdate = waitingSince = null;
  syncSentAt = promptSentAt = moveSentAt = 0;
  main.removeAttribute("aria-busy");
  $("#status").textContent = $("#scene").classList.contains("motion")
    ? "Local · Lite"
    : "Local play";
}
function resumeRoom() {
  const saved = onlineSave.load();
  if (!saved) return false;
  try {
    const { snapshot } = saved.app;
    experience = readExperience(saved.app.experience);
    if (!experience || (snapshot === null ? !["lobby", "draft"].includes(experience.phase) :
      snapshot.matchId !== experience.current)) throw Error("Invalid room checkpoint");
    if (snapshot === null) {
      match = guestSnapshot = null;
    } else if (saved.relay.host) {
      if (
        !snapshot.online ||
        !snapshot.stats ||
        !Array.isArray(snapshot.pulses) ||
        snapshot.players?.length !== 2 || !validSupply(snapshot) ||
        JSON.stringify(snapshot.expansion === undefined ? undefined : readExpansion(snapshot.expansion)) !==
          JSON.stringify(experience.settings.expansion) ||
        !["play", "end"].includes(snapshot.phase)
      )
        throw Error("Invalid host snapshot");
      readView(guestView(snapshot));
      match = { ...snapshot, itemLimit: snapshot.itemLimit ?? Infinity };
    } else {
      guestSnapshot = snapshot;
      match = readView({ ...snapshot, item: null, effect: null });
      if (match.variant !== experience.settings.expansion?.variant ||
          match.capacity !== experience.settings.expansion?.capacity) throw Error("Invalid match variant");
    }
  } catch {
    onlineSave.clear();
    experience = match = null;
    return false;
  }
  binding = saved.relay.binding;
  revision = saved.app.revision;
  remoteAck = validAck(saved.app.remoteAck) ? saved.app.remoteAck : null;
  guestMove = validMove(saved.app.guestMove) ? saved.app.guestMove : null;
  guestAudit = guestMove ? validateObservation(saved.app.guestAudit) : null;
  if (match) decisions.restore(match.matchId, saved.app.decisionNotes);
  pending = !!guestMove;
  const intent = !saved.relay.host && roomCommand(saved.app.roomIntent, experience);
  roomIntent = intent ? { ...intent, started: Date.now() } : null;
  game = null;
  connectRoom(null, saved.relay);
  return true;
}

function connectRoom(code, recovery) {
  lobby(
    recovery ? "Reconnecting" : code ? "Joining room" : "Opening room",
    "<p>Connecting through the HTTPS relay…</p>",
  );
  const receiver = historyReceiver();
  let logRequested = null;
  guestSync = guestRecovery();
  hostBarrier = recovery?.host ? true : null;
  hostOffer = hostUpdate = waitingSince = null;
  syncSentAt = promptSentAt = moveSentAt = 0;
  if (recovery && !recovery.host) guestSync.begin();
  function receiveSyncReady(msg) {
    if (
      !transportReady() ||
      !matchingSync(
        { ticket: guestSync.ticket, matchId: syncId(), rev: revision },
        msg,
      ) ||
      !guestSync.finish(msg)
    )
      return;
    showConnection();
    dispatchRoomIntent();
    dispatchGuestMove();
    if (
      match?.phase === "end" &&
      match.historyIncoming &&
      logRequested !== match.matchId &&
      !histories.list().some((record) => record.id === match.matchId)
    ) {
      logRequested = match.matchId;
      void session
        .send(
          { type: "history-request", id: match.matchId },
          { background: true },
        )
        .then((sent) => {
          if (!sent && link === session && match?.matchId === logRequested) {
            match.historyIncoming = false;
            refreshMatchLogButton(match.matchId);
            const notice = $(".log-transfer");
            if (notice)
              notice.textContent = "The match log could not be requested.";
          }
        });
    }
  }
  function sendSyncReady(offer) {
    if (offer.finishing || !offer.stamp) return;
    offer.finishing = true;
    void sendRequired(session, { type: "sync-ready", ...offer.stamp }).then(
      (sent) => {
        offer.finishing = false;
        if (
          sent &&
          link === session &&
          hostOffer === offer &&
          transportReady()
        ) {
          offer.done = true;
          hostBarrier = null;
          showConnection();
          scheduleRematch();
        }
      },
    );
  }
  const session = room(
    code,
    {
      ready(key) {
        lobby(
          "Relay ready",
          '<p>On the other device, open Online 1v1 and enter this code.</p><div id="roomCode">' +
            key.match(/.{4}/g).join(" ") +
            "</div>" +
            btn("copy", "Copy code") +
            '<p role="status">Waiting for your friend… This room stays open for up to 30 minutes.</p>',
        );
      },
      save(checkpoint) {
        if (link !== session) return;
        binding = checkpoint.binding;
        onlineSave.relay(checkpoint);
      },
      clear() {
        if (link === session) onlineSave.clear();
      },
      status(next) {
        if (link !== session) return;
        const changed = connection !== next;
        connection = next;
        if (changed && next === "Reconnecting") {
          if (session.host) {
            hostBarrier = true;
            hostOffer = null;
            promptSentAt = 0;
          } else requestGuestSync(true);
        }
        if (session.host) promptGuestSync();
        else if (guestSync.ticket) requestGuestSync();
        showConnection();
        scheduleRematch();
      },
      tick: () => watchOnline(session),
      connected() {
        if (link !== session) return;
        if (recovery) {
          if (session.host) enqueue(() => match ? render(true) : roomUI());
        } else if (session.host) enqueue(() => { roomUI(); publishState(); });
        else
          lobby(
            "Synchronising match",
            "<p>Waiting for the host’s match state…</p>",
          );
      },
      error(reason) {
        queue.finally(() => {
          if (link !== session) return;
          if (replay && match?.phase === "end") {
            disconnect();
            game = match = null;
            toast("Connection lost. Replay is available locally.");
            return;
          }
          menu();
          popup(
            "Connection lost",
            "<p>" + reason + "</p>" + btn("online", "Try again", "hot"),
          );
        });
      },
      message(msg) {
        if (link !== session) return;
        if (msg.type === "sync-needed" && !session.host) {
          requestGuestSync();
          return;
        }
        if (msg.type === "sync" && session.host && validTicket(msg.ticket)) {
          if (hostOffer?.ticket === msg.ticket && hostOffer.done) {
            sendSyncReady(hostOffer);
            return;
          }
          hostBarrier = true;
          if (hostOffer?.ticket !== msg.ticket)
            hostOffer = { ticket: msg.ticket };
          const offer = hostOffer;
          showConnection();
          return enqueue(() => {
            if (hostOffer === offer && syncId() && !offer.finishing)
              publishState({ sync: true, offer });
          });
        }
        if (msg.type === "sync-ack" && session.host) {
          return enqueue(() => {
            const offer = hostOffer;
            if (!matchingSync(offer?.stamp, msg)) return;
            if (revision !== msg.rev || syncId() !== msg.matchId)
              publishState({ sync: true, offer });
            else sendSyncReady(offer);
          });
        }
        if (msg.type === "sync-ready" && !session.host) {
          return enqueue(() => receiveSyncReady(msg));
        }
        if (msg.type === "reaction" && receivedReaction(msg.value) && o["Receive reactions"]) {
          if (experience)
            toast((session.host ? "Guest" : "Host") + " · " + msg.value);
          return;
        }
        if (msg.type === "draft-pick" && session.host) {
          return enqueue(() => {
            if (!transportReady() || hostBarrier) return;
            if (!acceptDraftPick(1, msg)) publishState();
          });
        }
        if (msg.type === "room-ready" && session.host) {
          return enqueue(() => {
            if (transportReady() && !hostBarrier && setReady(experience, 1, msg.ready, msg.epoch)) experienceChanged();
            else if (transportReady() && !hostBarrier) publishState();
          });
        }
        if (msg.type === "room-return" && session.host && msg.matchId === match?.matchId &&
            match?.phase === "end" && msg.epoch === experience.epoch) {
          rematchId = match.matchId;
          scheduleRematch();
          return;
        }
        if (msg.type === "match-history" && !session.host) {
          const record = receiver.accept(msg);
          if (record) {
            histories.add(record);
            expansionProgress.ingest(histories.list());
            refreshMatchLogButton(record.id);
          }
          return;
        }
        if (msg.type === "state" && !session.host) {
          if (!revisionNumber(msg.rev) || msg.rev < revision) return;
          const room = msg.experience === undefined ? experience : readExperience(msg.experience);
          if (!room || (experience && experience.id !== room.id)) return;
          if (msg.view === null && ["lobby", "draft"].includes(room.phase)) {
            return enqueue(() => {
              if (msg.rev < revision || (msg.rev === revision && match)) return;
              const changing = experience?.phase !== room.phase;
              revision = msg.rev;
              experience = room;
              if (!roomCommand(roomIntent, room)) roomIntent = null;
              pending = false;
              guestMove = guestAudit = guestSnapshot = null;
              if (changing) {
                abortPresentation();
                stopReplay();
                match = game = null;
                presentScene();
              }
              checkpointRoom();
              roomUI();
              showConnection();
              const installed = guestSync.install(msg, syncId());
              if (installed) void sendRequired(session, { type: "sync-ack", ...installed });
            });
          }
          let next;
          try { next = readView(msg.view); } catch { return; }
          if (next.variant !== room.settings.expansion?.variant ||
              next.capacity !== room.settings.expansion?.capacity ||
              !next.matchId || next.matchId !== room.current ||
              (next.phase === "end" ? room.phase !== "result" : room.phase !== "match")) return;
          return enqueue(() => {
            if (
              msg.rev < revision ||
              (msg.rev === revision &&
                match?.matchId &&
                match.matchId !== next.matchId)
            )
              return;
            const fresh = msg.rev > revision || match?.matchId !== next.matchId;
            const snapshot = msg.sync === true || !!guestSync.ticket;
            revision = msg.rev;
            experience = room;
            if (!roomCommand(roomIntent, room)) roomIntent = null;
            const disposition = reconcileMove(
              guestMove,
              next.matchId,
              revision,
              msg.ack,
            );
            if (disposition && disposition !== "pending") {
              if (disposition === "committed" && guestMove.matchId === next.matchId)
                decisions.record(guestMove.matchId, msg.ack.eventIndex, guestAudit);
              if (disposition === "rejected")
                toast(
                  "The host could not apply that action. The match is up to date.",
                );
              else if (disposition === "superseded")
                toast(
                  "The match advanced before your action could be confirmed.",
                );
              guestMove = guestAudit = null;
              moveSentAt = 0;
            }
            pending = !!guestMove;
            receiver.expect(next, msg.historyParts);
            next.historyIncoming =
              next.phase === "end" &&
              Number.isSafeInteger(msg.historyParts) &&
              msg.historyParts > 0;
            if (fresh || snapshot)
              guestSnapshot = { ...msg.view, item: null, effect: null };
            if (fresh || snapshot) {
              const keepReplay =
                replay &&
                next.phase === "end" &&
                next.matchId === match?.matchId;
              match = next;
              checkpointRoom();
              if (!keepReplay) {
                stopReplay();
                if (msg.start || snapshot) modal.close();
                if (snapshot) {
                  abortPresentation();
                  match.item = match.effect = null;
                  render(true);
                } else {
                  if (msg.start) {
                    abortPresentation();
                    game = null;
                  }
                  queuePresentation();
                }
              }
            } else {
              checkpointRoom();
              showConnection();
            }
            // An untagged frame or a response to a previous interruption can
            // refresh displayed state but cannot release the recovery lock.
            const installed = snapshot && guestSync.install(msg, next.matchId);
            if (installed)
              void sendRequired(session, { type: "sync-ack", ...installed });
          });
        }
        if (
          msg.type === "history-request" &&
          session.host &&
          match?.phase === "end" &&
          msg.id === match.matchId
        ) {
          if (historyFlow) historyFlow.repeat = true;
          else publishState({ sync: true, history: true });
          return;
        }
        if (msg.type === "move" && session.host) {
          return enqueue(() => {
            const eventIndex = match?.history?.events.length;
            const result = applyGuestMove(
              match,
              revision,
              remoteAck,
              msg,
              (action, target) => act(match, match.players[1], action, target),
            );
            if (!result) return;
            if (result === remoteAck || !result.accepted) {
              remoteAck = result;
              return publishState({ sync: true });
            }
            // The log ordinal is public after completion. It identifies the
            // guest decision without transmitting the guest’s evidence.
            remoteAck = { ...result, eventIndex };
            revision++;
            publishState({ history: true });
            queuePresentation();
          });
        }
      },
    },
    recovery,
  );
  link = session;
  connection = recovery
    ? "Reconnecting"
    : code
      ? "Connecting"
      : "Waiting for opponent";
  showConnection();
}
function enqueue(work) {
  const session = link;
  queue = queue
    .then(() => (link === session ? work() : undefined))
    .catch(() => {
      if (link !== session) return;
      menu();
      popup(
        "Connection lost",
        "<p>The relay could not apply a game update.</p>" +
          btn("online", "Try again", "hot"),
      );
    });
  return queue;
}

function publishState({
  start = false,
  sync = false,
  history = false,
  unavailable = false,
  offer,
} = {}) {
  if (!link?.host || !experience) return;
  recordCompletion(match);
  checkpointRoom();
  const session = link;
  if (historyCache?.id !== match?.matchId)
    historyCache =
      match?.phase === "end"
        ? { id: match.matchId, packets: historyPackets(match.history) }
        : null;
  const packets = historyCache?.packets ?? [];
  const view = match ? guestView(match) : null;
  if (sync && view) view.item = view.effect = null;
  if (offer)
    offer.stamp = {
      ticket: offer.ticket,
      matchId: syncId(),
      rev: revision,
    };
  const update = (hostUpdate = {});
  showConnection();
  const delivery = sendRequired(session, {
    type: "state",
    rev: revision,
    start,
    sync,
    view,
    ...(!match || start || match.phase === "end" || offer ? { experience } : {}),
    ack: remoteAck,
    historyParts: unavailable ? 0 : packets.length,
    ...(offer ? { ticket: offer.ticket } : {}),
  });
  void delivery.then((sent) => {
    if (sent && link === session && hostUpdate === update) {
      hostUpdate = null;
      showConnection();
      scheduleRematch();
    }
  });
  if (!history || !packets.length || historyFlow?.id === match?.matchId) return;
  const flow = (historyFlow = { id: match.matchId, progress: Date.now() });
  showConnection();
  void (async () => {
    let sent = await delivery;
    for (const packet of packets) {
      if (!sent || link !== session || historyFlow !== flow) break;
      sent = await session.send(packet, { background: true });
      if (sent) flow.progress = Date.now();
    }
    if (historyFlow === flow) {
      historyFlow = null;
      if (link === session && session.active() && match?.matchId === flow.id) {
        if (flow.repeat) publishState({ sync: true, history: true });
        else if (!sent) publishState({ sync: true, unavailable: true });
      }
      showConnection();
      scheduleRematch();
    }
  })();
}

function restoreOnlineOrMenu() {
  const expired = onlineSave.expired();
  if (resumeRoom()) return;
  menu();
  if (expired) toast("The saved room expired. Start a new room.");
}

window.addEventListener("pagehide", () => {
  replay?.pause();
  link?.suspend();
});
window.addEventListener("pageshow", (event) => {
  if (!event.persisted || !link) return;
  link = null;
  queue = Promise.resolve();
  historyFlow = rematchId = null;
  rematchScheduled = false;
  abortPresentation();
  restoreOnlineOrMenu();
});
window.addEventListener("online", () => link?.wake());
window.addEventListener("offline", () => link?.wake(true));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) link?.wake(navigator.onLine === false);
  else if (link && match && !replay && presentation.busy) {
    abortPresentation();
    render(true);
  }
});

function menu() {
  workshopScene = null;
  practice = null;
  campaignView = null;
  abortPresentation();
  stopReplay();
  disconnect();
  clearTimeout(botTimer);
  game = match = null;
  modal.close();
  apply();
  main.innerHTML =
    '<section class="menu terminal" aria-labelledby="game-title">' +
    '<div class="terminal-label"><span class="relay-mark" aria-hidden="true"></span>Relay control / 07</div>' +
    '<h1 id="game-title" aria-label="Dead Relay">Dead<span>Relay</span></h1>' +
    '<nav class="mode-list" aria-label="Game modes">' +
    [
      ["online", "Online 1v1", "Host or join a relay room"],
      ["shared", "Pass &amp; Play", "Two players on one device"],
      ["solo", "Singleplayer", "Choose a robotic opponent"],
      ["campaign", "Campaign", "Restore five isolated relay facilities"],
      ["mastery", "Mastery", "Official challenges and item reference"],
      ["workshop", "Workshop", "Create, share or play a scenario"],
    ]
      .map(([op, title, desc], i) =>
        btn(
          op,
          "<span><b>" +
            title +
            "</b><small>" +
            desc +
            '</small></span><span class="mode-arrow" aria-hidden="true">↗</span>',
          i === 0 ? "mode-primary" : "",
        ),
      )
      .join("") +
    '</nav><nav class="utilities" aria-label="Game utilities">' +
    btn("help", "How to play") +
    btn("analytics", "Analytics") +
    btn("progression", "Progression") +
    btn("match-history", "Match History") +
    btn("settings", "Settings") +
    "</nav></section>";
}

function officialProgress() {
  const story = campaignSummary(campaign.progress);
  const study = (masterySave ?? masteryStore(statsStorage)).progress;
  return { campaign: story.completed + "/" + missions.length,
    campaignComplete: story.completed === missions.length,
    stars: Object.values(study.best).reduce((sum, value) => sum + value, 0) };
}
async function openInsights(page) {
  const before = main.firstElementChild;
  try {
    insightsView ??= await import("./expansion-insights-view.js?v=expansion1");
    if (before !== main.firstElementChild) return;
    if (page === "progression") showProgression();
    else showAnalytics();
  } catch { toast("Analytics could not load."); }
}
function showProgression() {
  expansionProgress.ingest(histories.list());
  main.innerHTML = insightsView.renderProgression(expansionProgress.read(), officialProgress(), btn);
  focusPanel();
}
function showAnalytics(focused) {
  main.innerHTML = insightsView.renderAnalytics(histories.list(), analyticsFilters, btn);
  for (const key of ["mode", "variant"]) {
    const filter = $("#analytics-" + key);
    filter.onchange = () => { analyticsFilters[key] = filter.value; showAnalytics(key); };
  }
  if (focused) $("#analytics-" + focused).focus();
  else focusPanel();
}
async function showWorkshop() {
  const before = main.firstElementChild;
  try {
    if (!workshop) {
      const { createWorkshopPanel } = await import("./workshop-panel.js?v=expansion1");
      if (main.firstElementChild !== before) return;
      workshop = createWorkshopPanel(main, statsStorage, {
        focus: focusPanel,
        scene(view) {
          workshopScene = view;
          presentScene(view);
        },
        saveResult: (attempt) => expansionProgress.workshop(attempt),
        getSolution: (scenario) => expansionProgress.solution(scenario),
        download: downloadJson,
      });
    }
    workshop.open();
  } catch { toast("Workshop could not load."); }
}
function masteryPage() {
  modal.close();
  if (match?.mastery) {
    practice = match = game = null;
    apply();
  }
  main.innerHTML = masteryUI.masteryMarkup(
    masteryTab,
    masteryCategory,
    masterySave,
    btn,
  );
  const select = $("#mastery-category");
  if (select)
    select.onchange = () => {
      masteryCategory = select.value;
      masteryPage();
      $("#mastery-category")?.focus();
    };
  focusPanel();
}

function masteryResult(exercise, result) {
  masterySave.finish(exercise, result.stars);
  main.innerHTML = masteryUI.exerciseResult(exercise, result, btn);
  focusPanel();
}

async function masteryAction(op, id) {
  if (!masteryUI) {
    const origin = main.firstElementChild;
    try {
      masteryUI = await import("./mastery-view.js?v=recovery-refills");
    } catch {
      toast("The training terminal could not load. Try again.");
      return;
    }
    masterySave ??= masteryUI.masteryStore(statsStorage);
    if (origin !== main.firstElementChild) return;
  }
  if (op === "mastery" || op === "mastery-back") return masteryPage();
  if (op === "mastery-tab") {
    masteryTab = id;
    return masteryPage();
  }
  if (op === "mastery-export")
    return downloadJson("dead-relay-mastery.json", masterySave.progress);
  if (op === "mastery-import") {
    popup(
      "Import Mastery progress",
      '<label>Mastery JSON <input type="file" accept=".json,application/json"></label><p id="mastery-import-status" role="status"></p>',
    );
    const picker = modal.querySelector("input");
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      try {
        if (file.size > 32_000) throw Error();
        const record = JSON.parse(await file.text());
        if (!confirm("Replace Mastery progress on this device?")) return;
        if (!masterySave.import(record)) throw Error();
        modal.close();
        masteryPage();
      } catch {
        $("#mastery-import-status").textContent =
          "This file is not a valid Mastery save.";
      }
    };
    return;
  }
  if (op === "mastery-reset") {
    if (
      confirm(
        "Reset all challenge stars and tutorial completions on this device?",
      )
    ) {
      masterySave.reset();
      masteryPage();
    }
    return;
  }
  const exercise = masteryUI.exerciseById(id);
  if (!exercise) return;
  masteryTab = exercise.tutorial ? "tutorial" : "challenges";
  if (exercise.category) masteryCategory = exercise.category;
  if (op === "mastery-briefing") {
    popup(
      exercise.title,
      "<p>" +
        exercise.prompt +
        "</p><ul>" +
        exercise.score
          .map((goal) => "<li>" + masteryUI.goalName(goal) + "</li>")
          .join("") +
        "</ul>",
    );
    return;
  }
  if (op === "mastery-start") {
    practice = masteryUI.startLab(exercise);
    match = practice.state;
    game = null;
    render(true);
    focusPanel();
    return;
  }
  if (match?.mastery) {
    practice = match = game = null;
    apply();
  }
  main.innerHTML = masteryUI.exerciseMarkup(exercise, btn);
  const form = $("#mastery-quiz");
  if (form)
    form.onsubmit = (event) => {
      event.preventDefault();
      const fields = new FormData(form);
      const answers = exercise.questions.map((_, i) => {
        const answer = fields.get("q" + i);
        return answer === null ? undefined : Number(answer);
      });
      masteryResult(exercise, masteryUI.quizResult(exercise, answers));
    };
  focusPanel();
}

function lifetimePage() {
  const records = histories.list();
  if (statsSaved) lifetime = loadLifetime(statsStorage);
  const report = lifetimeReport(lifetime);
  const percent = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "—");
  const totals = report.totals;
  const modeRows = Object.entries(report.modes)
    .map(([name, row]) => {
      const shared = name === "Pass & Play";
      const rate = percent(row.wins, row.played);
      const bar =
        !shared && row.played
          ? '<span class="win-bar" aria-hidden="true"><span style="width:' +
            rate +
            '"></span></span>'
          : "";
      return (
        '<tr><th scope="row">' +
        name +
        "</th><td>" +
        row.played +
        "</td><td>" +
        (shared ? "—" : row.wins) +
        "</td><td>" +
        (shared ? "—" : row.losses) +
        "</td><td>" +
        (shared ? "—" : rate) +
        bar +
        "</td></tr>"
      );
    })
    .join("");
  const itemRows = Object.entries(report.items)
    .filter(([name, row]) => name !== "Delay" || row.dealt > 0 || row.used > 0)
    .map(
      ([name, row]) =>
        '<tr><th scope="row">' +
        name +
        "</th><td>" +
        row.dealt +
        "</td><td>" +
        row.used +
        "</td><td>" +
        percent(row.used, row.dealt) +
        "</td></tr>",
    )
    .join("");
  main.innerHTML =
    '<section class="panel lifetime-stats terminal"><div class="row panel-nav">' +
    '<small class="terminal-label">Records / Local</small>' +
    btn("cancel", "Back to menu") +
    '</div><h2>Lifetime statistics</h2><div class="lifetime-totals">' +
    "<div><small>Matches</small><b>" +
    totals.played +
    "</b></div>" +
    "<div><small>Wins</small><b>" +
    totals.wins +
    "</b></div>" +
    "<div><small>Losses</small><b>" +
    totals.losses +
    "</b></div>" +
    "<div><small>Win rate</small><b>" +
    percent(totals.wins, totals.wins + totals.losses) +
    "</b></div></div>" +
    '<div class="stats-actions">' +
    btn("match-history", "Match History") +
    btn("export-stats", "Export JSON") +
    btn("copy-stats", "Copy report") +
    btn("reset-stats", "Reset statistics") +
    "</div>" +
    '<h3>Difficulty and game mode</h3><div class="stats-table-wrap"><table><thead><tr><th scope="col">Mode</th><th scope="col">Played</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Win rate</th></tr></thead><tbody>' +
    modeRows +
    "</tbody></table></div><p>Pass &amp; Play contributes to matches played. Win rates cover singleplayer and online play.</p>" +
    '<h3>Singleplayer opponents</h3><div class="stats-table-wrap"><table><thead><tr><th scope="col">Opponent</th><th scope="col">Played</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Win rate</th></tr></thead><tbody>' +
    Object.entries(report.opponents)
      .map(
        ([id, row]) =>
          '<tr><th scope="row">' +
          opponents[id].name +
          "</th><td>" +
          row.played +
          "</td><td>" +
          row.wins +
          "</td><td>" +
          row.losses +
          "</td><td>" +
          percent(row.wins, row.played) +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div><p>Solo matches played before the roster count toward Echo, the original opponent.</p>" +
    '<h3>Item usage · both players</h3><div class="stats-table-wrap"><table><thead><tr><th scope="col">Item</th><th scope="col">Dealt</th><th scope="col">Used</th><th scope="col">Use rate</th></tr></thead><tbody>' +
    itemRows +
    "</tbody></table></div><p>Totals cover completed matches. Stolen items do not count as new deals.</p>" +
    "<p>" +
    (statsSaved
      ? "Saved on this browser only. No account or upload."
      : "Local storage is unavailable. These records may be lost on reload; export them first.") +
    "</p>" +
    detailedMarkup(records) +
    "</section>";
  paintWinChart(main, records);
  window.scrollTo(0, 0);
  focusPanel();
}

function showCampaign(chapterId) {
  if (match || replay) menu();
  campaignChapter = chapterById.has(chapterId) ? chapterId : missionById.get(campaign.progress.selected).chapter;
  const chapter = chapterById.get(campaignChapter);
  campaignView = { environment:chapter.environment, opponent:chapter.opponent, hand:[], players:[], replay:true };
  main.innerHTML = campaignMarkup(campaign.progress, chapters, campaignChapter, campaign.status);
  presentScene(campaignView);
  window.scrollTo(0, 0);
  focusPanel();
}
function launchCampaign(id) {
  const mission = missionById.get(id);
  if (!mission || !unlocked(campaign.progress,id) || link || (match && match.phase !== "end")) return;
  if (!campaign.attempt(id)) return;
  campaignView = null;
  clearTimeout(timer);
  $("output").textContent = "";
  modal.close();
  match = {
    ...mission.config,
    opponent: mission.opponent, opponentChoice: mission.opponent,
    environment: mission.environment, environmentChoice: mission.environment,
    difficulty: mission.difficulty,
    campaign: { chapter: mission.chapter, mission: id },
    players: [
      { id: "one", name: "Operator", ai: false },
      { id: "two", name: opponents[mission.opponent].name, ai: true },
    ],
  };
  return restart();
}
function campaignAction(op,id) {
  if (op === "campaign") return showCampaign();
  if (op === "campaign-chapter") return showCampaign(id);
  if (op === "campaign-mission") {
    if (!campaign.select(id)) return;
    showCampaign(missionById.get(id).chapter);
    $("#campaign-brief")?.scrollIntoView({ block: "nearest" });
    return;
  }
  if (op === "campaign-continue") {
    const mission = nextMission(campaign.progress);
    campaign.select(mission.id);
    return showCampaign(mission.chapter);
  }
  if (op === "campaign-start") return launchCampaign(id);
  if (op === "campaign-objectives") {
    const mission = missionById.get(match?.campaign?.mission);
    if (mission) popup(mission.title, missionObjectives(mission));
    return;
  }
  if (op === "campaign-export") return downloadJson("dead-relay-campaign.json",campaign.progress);
  if (op === "campaign-reset" && confirm("Reset campaign progress, ratings and recovered records in this browser?")) {
    campaign.reset();
    showCampaign();
    toast("Campaign progress reset.");
  }
  if (op === "campaign-import") {
    popup("Import campaign progress",
      '<label>Campaign JSON <input type="file" accept=".json,application/json"></label><p id="campaign-import-status" role="status"></p>');
    modal.querySelector("input").onchange = async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      let value;
      try {
        if (file.size <= 131072) value = validateCampaign(JSON.parse(await file.text()));
      } catch {
        // The imported save is invalid or unreadable.
      }
      if (!modal.open || !event.target.isConnected) return;
      if (!value) {
        $("#campaign-import-status").textContent = "This file is not a valid campaign save.";
        return;
      }
      if (!modal.open || !confirm("Replace the campaign progress in this browser with this save?")) return;
      campaign.import(value);
      modal.close();
      showCampaign();
      toast("Campaign progress imported.");
    };
  }
}

function openHistory() {
  main.innerHTML =
    '<section class="panel terminal match-history"><div class="row panel-nav"><small class="terminal-label">Records / Local</small>' +
    btn("lifetime", "Statistics") +
    btn("cancel", "Main menu") +
    "</div><h2>Match History</h2>" +
    "<p>" +
    historyNotice(histories.temporary()) +
    '</p><div id="history-list"></div><div class="stats-actions">' +
    btn("export-history", "Export JSON") +
    btn("clear-history", "Delete all history", "danger-action") +
    "</div></section>";
  const list = $("#history-list");
  list.onchange = (event) => {
    const key = event.target.id.replace("history-", "");
    if (!Object.hasOwn(historyFilters, key)) return;
    historyFilters[key] = event.target.value;
    paintHistory();
    $("#history-" + key).focus();
  };
  paintHistory();
  window.scrollTo(0, 0);
  focusPanel();
}
function paintHistory() {
  const records = histories.list();
  $("#history-list").innerHTML = historyList(records, historyFilters);
  main.querySelector('[data-op="export-history"]').disabled = !records.length;
  main.querySelector('[data-op="clear-history"]').disabled = !records.length;
  main.querySelector(".match-history > p").textContent = historyNotice(
    histories.temporary(),
  );
}
function refreshMatchLogButton(id) {
  const button = main.querySelector('[data-op="review-match"]');
  if (
    game?.phase === "end" &&
    game.matchId === id &&
    button?.dataset.id === id
  ) {
    button.disabled = false;
    for (const op of ["watch-replay", "review-decisions"]) {
      const action = main.querySelector('[data-op="' + op + '"]');
      if (action?.dataset.id === id) action.disabled = false;
    }
    main.querySelector(".log-transfer")?.remove();
  }
}
function openMatchLog(record, index = -1) {
  popup(
    "Match Log",
    '<div class="completed-log">' +
      matchLogMarkup(record, histories.temporary(record.id)) +
      "</div>",
  );
  bindMatchLog(modal, record, index);
}
function stopReplay() {
  if (!replay) return;
  replay.dispose();
  replay = null;
  presentScene(game);
}
async function openReplay(record, analysis = false) {
  if (replay || (match && match.phase !== "end") || !record.events.length)
    return;
  const origin = main.firstElementChild;
  let mountReplay;
  try { ({ mountReplay } = await import("./replay-view.js?v=expansion1")); }
  catch { toast("Replay could not load. Try again."); return; }
  if (replay || main.firstElementChild !== origin || (match && match.phase !== "end")) return;
  const fromResult = !!main.querySelector(".match-result");
  const fromLog = modal.open && !!modal.querySelector(".completed-log");
  modal.close();
  window.scrollTo(0, 0);
  replay = mountReplay(main, record, {
    screen,
    options: o,
    scene: () => scene,
    showScene: presentScene,
    notes: decisions.forRecord(record),
    analysis,
    error: () =>
      toast("Replay paused. You can still seek through recorded events."),
    exit(index) {
      stopReplay();
      if (fromResult && game?.phase === "end") {
        draw(game);
        focusPanel();
      } else openHistory();
      if (fromLog) openMatchLog(record, index - 1);
    },
  });
}
function downloadJson(filename, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function focusPanel() {
  const heading = main.querySelector("h2, h1");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}
function popup(title, body) {
  modal.oninput = null;
  modal.innerHTML =
    btn("close", "×", "close") +
    '<h2 id="dialog-title" tabindex="-1" autofocus>' +
    title +
    "</h2>" +
    body;
  modal.setAttribute("aria-labelledby", "dialog-title");
  modal.querySelector(".close").setAttribute("aria-label", "Close");
  modal.showModal();
}

const presets = {
  Classic: [6, 2, "auto", "auto"],
  "Quick match": [3, 1, 1, 4],
  "Full kit": [8, 4, 4, 8],
  "No items": [6, 0, 0, "auto"],
};
const difficultyChoices = [
  ["Easy", "Considers likely outcomes. Uses at most one item per turn."],
  ["Medium", "Plans simple combinations with up to two items per turn."],
  ["Hard", "Looks further ahead and uses the full match item limit."],
  ["Expert", "Plans longer combinations and carries forward its own confirmed pulse evidence."],
];
const distributionChoices = [
  ["balanced", "Close to half Clear and half Surge."],
  ["variable", "The mix varies by round. Near-even counts are most common."],
];
function optionRail(id, title, choices, selected) {
  return (
    '<fieldset class="option-rail" id="' +
    id +
    '-options"><legend>' +
    title +
    "</legend><div>" +
    choices
      .map(
        ([value, desc]) =>
          '<label><input type="radio" name="' +
          id +
          '" value="' +
          value +
          '"' +
          (value === selected ? " checked" : "") +
          "><span><b>" +
          value[0].toUpperCase() +
          value.slice(1) +
          "</b><small>" +
          desc +
          "</small></span></label>",
      )
      .join("") +
    "</div></fieldset>"
  );
}
function getSetting(id) {
  return ($("#" + id) || $('input[name="' + id + '"]:checked')).value;
}
function setSetting(id, value) {
  const control = $("#" + id);
  if (control) control.value = value;
  else {
    const option = [...document.getElementsByName(id)].find(
      (input) => input.value === value,
    );
    if (option) option.checked = true;
  }
}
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
    '<div class="rules"><fieldset class="rule-fields"><legend>Match rules</legend>' +
    select("preset", "Preset", [...Object.keys(presets), "Custom"]) +
    select("environment", "Environment", [
      ["random", "Random Environment"],
      ...Object.entries(environments).map(([id, entry]) => [id, entry.name]),
    ]) +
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
    select("limit", "Items per turn", [1, 2, 3, ["all", "Unlimited"]]) +
    select("starter", "First turn", [
      ["random", "Random"],
      ["one", shared ? "Player 1" : "You"],
      ["two", shared ? "Player 2" : "Computer"],
      ...(shared ? [["alternate", "Alternate after completed matches"]] : []),
    ]) +
    (shared ? select("series-format", "Series format", formats.map((n) => [n, formatName(n)])) : "") +
    "</fieldset>" +
    optionRail(
      "distribution",
      "Pulse distribution",
      distributionChoices,
      "balanced",
    ) +
    '<details class="preset-tools"><summary>Manage saved presets</summary><label for="preset-name">Preset name<input id="preset-name" maxlength="30" placeholder="Name your settings" autocomplete="off"></label>' +
    '<div class="preset-actions"><button type="button" id="preset-save">Save preset</button><button type="button" id="preset-delete" disabled>Delete preset</button></div>' +
    '<p id="preset-status" role="status">Saved presets stay in this browser.</p></details></div>'
  );
}
function opponentOptions() {
  return (
    '<fieldset class="opponent-field"><legend>Robotic opponent</legend><div class="opponent-picker">' +
    '<div class="opponent-portrait"><img id="opponent-preview" alt="" width="260" height="166"><span id="opponent-random" hidden>?</span></div>' +
    '<div><label>Choose opponent<select id="opponent">' +
    Object.entries(opponents)
      .map(([id, p]) => '<option value="' + id + '">' + p.name + "</option>")
      .join("") +
    '<option value="random">Random Opponent</option></select></label><strong id="opponent-title"></strong>' +
    '<p id="opponent-description"></p><small id="opponent-difficulty"></small></div></div></fieldset>'
  );
}
function updateOpponentPreview() {
  const picker = $("#opponent");
  if (!picker) return;
  const profile = opponents[picker.value],
    preview = $("#opponent-preview");
  preview.hidden = !profile;
  $("#opponent-random").hidden = !!profile;
  if (profile) {
    preview.src =
      "./assets/opponents/" + picker.value + "-portrait.webp?v=graphics2";
    preview.alt = profile.name + " in the relay chamber";
  } else preview.removeAttribute("src");
  $("#opponent-title").textContent = profile?.title ?? "Any of five robots";
  $("#opponent-description").textContent =
    profile?.description ??
    "A robot is randomly selected for each match, including rematches.";
  $("#opponent-difficulty").textContent =
    "Difficulty · " + getSetting("difficulty");
}
function updateEnvironmentPreview() {
  const choice = $("#environment").value;
  const card = $("#environment-preview");
  const image = card.querySelector("img");
  const description = card.querySelector("small");
  const entry = environments[choice];
  image.hidden = !entry;
  if (entry)
    image.src =
      choice === "dr07"
        ? "./assets/hub.webp?v=graphics2"
        : "./assets/environments/" + choice +
          (choice === "orbital" ? "/preview.webp?v=env1-shutters" : "/preview.webp?v=env1");
  else image.removeAttribute("src");
  description.textContent =
    entry?.description ??
    "Each of the five environments has a 20% chance per match.";
}
function entry(op) {
  const editing = op === "room-edit";
  const hosting = op === "relay" || (editing && !!link);
  const shared = op === "shared" || hosting || editing;
  const mode = hosting ? "online" : shared ? "shared" : "solo";
  if (hosting)
    popup(
      editing ? "Lobby settings" : "Host with relay",
      '<p>Choose the rules, then share your room code.</p><form class="match-form">' +
        matchOptions(true)
          .replace("Player 1", "Host")
          .replace("Player 2", "Guest") +
        rulesEditorMarkup(mode) +
        '<div class="form-footer"><p id="setup-status" role="alert"></p><button class="hot">' + (editing ? "Apply settings" : "Create room") + "</button></div></form>",
    );
  else
    popup(
      editing ? "Lobby settings" : shared ? "Pass & Play" : "Singleplayer",
      "<p>" +
        (shared
          ? "Two players, one screen. Pass the device when the name changes."
          : "Play against the computer.") +
        '</p><form class="match-form"><div class="operator-fields"><label>' +
        (shared ? "Player 1" : "Nickname") +
        '<input id="first" required maxlength="16" value="Player 1"></label>' +
        (shared
          ? '<label>Player 2<input id="second" required maxlength="16" value="Player 2"></label>'
          : "") +
        "</div>" +
        (shared
          ? ""
          : opponentOptions() +
            optionRail(
              "difficulty",
              "AI difficulty",
              difficultyChoices,
              "Medium",
            )) +
        matchOptions(shared) +
        rulesEditorMarkup(mode) +
        '<div class="form-footer"><p id="setup-status" role="alert"></p><button class="hot">' + (editing ? "Apply settings" : "Start game") + "</button></div></form>",
    );
  let savedPresets = loadPresets(statsStorage);
  const picker = $("#preset"),
    nameField = $("#preset-name");
  const status = (message) => {
    $("#preset-status").textContent = message;
  };
  const savedValue = (name) => "saved:" + name;
  function selectedPreset() {
    return savedPresets.find((p) => savedValue(p.name) === picker.value);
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
    const values = Object.hasOwn(presets, picker.value)
      ? presets[picker.value]
      : null;
    if (saved) {
      for (const id of presetFields)
        setSetting(
          id,
          id === "starter" && !shared && saved.settings[id] === "alternate"
            ? "one"
            : (saved.settings[id] ??
              (id === "environment" ? environmentId() : undefined)),
        );
      if ($("#difficulty-options") && saved.settings.difficulty)
        setSetting("difficulty", saved.settings.difficulty);
      if ($("#opponent"))
        $("#opponent").value = saved.settings.opponent ?? "echo";
      nameField.value = saved.name;
    } else if (values) {
      presetFields
        .slice(0, 4)
        .forEach((id, i) => ($("#" + id).value = values[i]));
      setSetting("distribution", "balanced");
      $("#limit").value = "3";
      $("#starter").value = shared ? "random" : "one";
      nameField.value = "";
    }
    $("#preset-delete").disabled = !saved;
    updateOpponentPreview();
    updateEnvironmentPreview();
  }
  const preview = document.createElement("div");
  preview.id = "environment-preview";
  preview.innerHTML = '<img alt="" width="120" height="64"><small></small>';
  $("#environment").closest("fieldset").after(preview);
  refreshPresets("Classic");
  loadPreset();
  if (editing) {
    const s = experience.settings;
    const controls = {
      health: s.max, initial: s.startItems, refill: s.refill ?? "auto",
      size: s.roundSize ?? "auto", starter: s.firstTurn, limit: s.itemLimit ?? "all",
      environment: s.environmentChoice, distribution: s.pulseDistribution, "series-format": s.format,
    };
    for (const [key, value] of Object.entries(controls)) setSetting(key, String(value));
    if (!hosting) {
      [$("#first").value, $("#second").value] = localNames;
      $("#first").readOnly = $("#second").readOnly = true;
    }
    picker.value = "Custom";
    updateEnvironmentPreview();
  }
  function markCustom() {
    picker.value = "Custom";
    $("#preset-delete").disabled = true;
  }
  $(".rules").onchange = (e) => {
    if (e.target.id === "preset") loadPreset();
    else if (presetFields.includes(e.target.id || e.target.name)) markCustom();
    if (e.target.id === "environment") updateEnvironmentPreview();
  };
  if ($("#difficulty-options")) {
    const changeOpponent = () => {
      markCustom();
      updateOpponentPreview();
    };
    $("#difficulty-options").onchange = changeOpponent;
    $("#opponent").onchange = changeOpponent;
  }
  $("#preset-save").onclick = () => {
    const name = nameField.value.trim();
    if (!validPresetName(name)) {
      status(
        "Use a unique name of 1–30 letters, numbers, spaces, hyphens or underscores. Built-in names are reserved.",
      );
      return;
    }
    const latest = loadPresets(statsStorage);
    const existing = latest.findIndex(
      (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    if (
      existing >= 0 &&
      !confirm("Replace saved preset “" + latest[existing].name + "”?")
    )
      return;
    if (existing < 0 && latest.length >= maxPresets) {
      status(
        "You can save up to " + maxPresets + " presets. Delete one first.",
      );
      return;
    }
    const settings = Object.fromEntries(
      presetFields.map((id) => [id, getSetting(id)]),
    );
    if ($("#difficulty-options"))
      settings.difficulty = getSetting("difficulty");
    else if (existing >= 0 && latest[existing].settings.difficulty)
      settings.difficulty = latest[existing].settings.difficulty;
    if ($("#opponent")) settings.opponent = $("#opponent").value;
    else if (existing >= 0 && latest[existing].settings.opponent)
      settings.opponent = latest[existing].settings.opponent;
    const preset = { name, settings };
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
    const latest = loadPresets(statsStorage).filter(
      (p) => p.name.toLowerCase() !== saved.name.toLowerCase(),
    );
    if (!savePresets(statsStorage, latest)) {
      status("Could not delete preset. Browser storage may be unavailable.");
      return;
    }
    savedPresets = latest;
    nameField.value = "";
    refreshPresets("Custom");
    status("Preset deleted. Current settings are unchanged.");
  };
  const form = modal.querySelector(".match-form");
  const basic = () => ({
    environmentChoice: getSetting("environment"),
    max: Number($("#health").value),
    startItems: Number($("#initial").value),
    refill: $("#refill").value === "auto" ? null : Number($("#refill").value),
    roundSize: $("#size").value === "auto" ? null : Number($("#size").value),
    pulseDistribution: getSetting("distribution"),
    firstTurn: $("#starter").value,
    itemLimit: $("#limit").value === "all" ? null : Number($("#limit").value),
    format: Number($("#series-format")?.value ?? 1),
  });
  const editor = bindRulesEditor(form, statsStorage, mode, basic, (rules) => {
    const values = {
      health: rules.max, initial: rules.startItems, refill: rules.refill ?? "auto",
      size: rules.roundSize ?? "auto", starter: rules.firstTurn, limit: rules.itemLimit ?? "all",
      environment: rules.environmentChoice, distribution: rules.pulseDistribution, "series-format": rules.format,
    };
    for (const [key, value] of Object.entries(values))
      if (key !== "series-format" || shared) setSetting(key, String(value));
    markCustom();
    updateEnvironmentPreview();
  }, downloadJson);
  if (editing) editor.apply(experience.settings, experience.settings.expansion?.name);
  form.addEventListener("change", () => editor.feedback());
  form.onsubmit = (e) => {
    e.preventDefault();
    const rules = editor.current();
    const warning = rulesError(rules, mode);
    if (warning) { $("#setup-status").textContent = warning; return; }
    const a = hosting ? "Host" : $("#first").value.trim();
    const opponentChoice = shared ? null : $("#opponent").value;
    const opponent = shared ? null : selectOpponent(opponentChoice);
    const b = hosting
      ? "Guest"
      : shared
        ? $("#second").value.trim()
        : opponentName(opponent, a);
    if (
      ![a, b].every((n) => /^[-a-zA-Z0-9_ ]{1,16}$/.test(n)) ||
      a.toLowerCase() === b.toLowerCase()
    ) {
      $("#setup-status").textContent =
        "Use different names with letters, numbers, spaces, - or _.";
      return;
    }
    const setup = {
      ...(opponent ? { opponent, opponentChoice } : {}),
      difficulty: shared ? null : getSetting("difficulty"),
      ...rules,
      shared: shared && !hosting,
      online: hosting,
      players: [
        { id: "one", name: a, ai: false },
        { id: "two", name: b, ai: !shared },
      ],
    };
    modal.close();
    modal.replaceChildren();
    if (editing) {
      if (link && (!link.host || !connected())) return;
      if (setRules(experience, setup)) experienceChanged();
      return;
    }
    if (shared) {
      experience = createExperience(setup);
      if (hosting) return connectRoom("");
      localNames = [a, b];
      experience.ready = [true, true];
      return startExperienceMatch();
    }
    match = { ...setup, itemLimit: setup.itemLimit ?? Infinity };
    restart();
  };
}
function restart(id, initial) {
  match.analyticsEnabled = true;
  rerollEnvironment(match);
  rerollOpponent(match);
  start(match, { matchId: id, initial: initial ?? missionById.get(match.campaign?.mission)?.initial });
  beginHistory(match);
  if (link?.host) {
    revision++;
    remoteAck = null;
    publishState({ start: true });
  }
  match.covered = match.shared;
  game = null;
  if (link) return queuePresentation();
  return showRoundOrRender();
}
async function showRoundOrRender(routed = false, current = match) {
  if (
    current.phase !== "play" ||
    (game?.matchId === current.matchId && game.round === current.round) ||
    !o["Cinematic round transitions"] ||
    o["Reduced motion"]
  )
    return render(routed, false, current);
  const view = matchView(current);
  const cue = roundCue(game, view);
  const staged = {
    ...view,
    hand: cue.carried,
    roundChanging: true,
    players: view.players.map((player) => ({
      ...player,
      count: Math.max(
        0,
        player.count -
          cue.deliveries.filter(
            (item) => item.near === (player.id === view.you),
          ).length,
      ),
    })),
  };
  const controller = new AbortController();
  roundController?.abort();
  roundController = controller;
  clearTimeout(botTimer);
  cancelHold();
  animating = true;
  main.setAttribute("aria-busy", "true");
  draw(staged);
  showConnection();
  presentScene(staged);
  let arrived = false;
  try {
    await roundVisual(screen, scene, cue, o, {
      signal: controller.signal,
      allowSkip: true,
      speed: visualPace().speed,
      active: () => roundController === controller && match?.matchId === current.matchId,
      counts() {
        sound(o, true, { signal: controller.signal });
      },
      arrive() {
        arrived = true;
        render(true, true, current);
        if (!scene?.drawRound && view.opponent) scene?.react?.("round");
      },
    });
  } finally {
    if (roundController === controller) {
      roundController = null;
      main.inert = false;
      main.removeAttribute("aria-busy");
      animating = false;
      showConnection();
      scheduleRematch();
      if (match?.matchId === current.matchId) {
        if (!arrived) render(true, true, current);
        if (document.activeElement === document.body)
          main.querySelector("h2")?.focus({ preventScroll: true });
        if (!link) scheduleBot(current);
      }
    }
  }
}
function active() {
  return match.players.find((x) => x.id === match.turn);
}
function matchView(r) {
  const me = r.shared ? active() : r.players[0];
  return link && !link.host
    ? r
    : {
        ...r,
        you: me.id,
        hand: r.covered ? [] : me.hand.slice(),
        peek: r.covered ? null : me.peek,
        clues: r.covered || r.turn !== me.id ? [] : me.clues,
        log: r.log.slice(),
        players: r.players.map((x) => ({
          id: x.id,
          name: x.name,
          count: x.hand.length,
          hp: x.hp,
          shield: x.shield,
        })),
        ...(r.expansion ? { variant: r.expansion.variant, capacity: r.expansion.capacity, variantState: publicVariant(r) } : {}),
        bad: r.pulses.filter(Boolean).length,
        total: r.pulses.length,
      };
}
function render(routed = false, holdBot = false, r = match) {
  clearTimeout(botTimer);
  if (r === match) recordCompletion(r);
  const g = matchView(r);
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
  const focused = document.activeElement;
  const restore = main.contains(focused);
  if (r.mastery && practice?.result) masteryResult(practice.exercise, practice.result);
  else draw(g);
  showConnection();
  const heading = main.querySelector("h2");
  if (heading) {
    heading.tabIndex = -1;
    if ((restore && !focused.isConnected) || g.phase === "end")
      heading.focus({ preventScroll: true });
  }
  presentScene(game);

  if (!holdBot && !link) scheduleBot(r);
}
function scheduleBot(r) {
  if (r.phase === "play" && active()?.ai) {
    botTimer = setTimeout(() => {
      bot(r, active());
      resolveTurn();
    }, 1150);
  }
}
function localAction(state, player, action, target) {
  const index = state.history?.events.length;
  const note = !state.shared && observeDecision(matchView(state));
  const accepted = act(state, player, action, target);
  if (accepted && note) decisions.record(state.matchId, index, note);
  return accepted;
}

function play(value, target) {
  if (!canSubmit({
    inPlay: match?.phase === "play" && (!link || game?.phase === "play"),
    ownTurn: link ? game?.turn === game?.you && match?.turn === game?.turn : match && !active()?.ai,
    covered: match?.covered, ready: !link || connected(), pending,
    presenting: animating || presentation.busy,
  })) return;
  if (match?.mastery) {
    if (practice && masteryUI.labAction(practice, value, target)) return resolveTurn();
    return;
  }
  if (link) {
    if (!link.host) {
      pending = true;
      guestMove = moveCommand(game.matchId, revision, value, target ?? "one");
      guestAudit = observeDecision(game);
      checkpointRoom();
      showConnection();
      dispatchGuestMove();
      return;
    }
    pending = true;
    showConnection();
    enqueue(() => {
      try {
        if (!connected()) return;
        if (localAction(match, match.players[0], value, target)) {
          revision++;
          publishState({ history: true });
          queuePresentation();
        } else toast("Choose another action.");
      } finally {
        pending = false;
        showConnection();
      }
    });
    return;
  }
  const p = active();
  if (!localAction(match, p, value, target)) return toast("Choose another action.");
  match.covered = match.shared && match.phase === "play" && match.turn !== p.id;
  resolveTurn();
}
function powerSegments(hp, max) {
  return Array.from(
    { length: max },
    (_, i) => '<i class="' + (i < hp ? "filled" : "") + '"></i>',
  ).join("");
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
  const rows = Object.entries(g.stats)
    .filter(([, entry]) => entry.dealt > 0 || entry.used.some(Boolean))
    .map(
      ([name, entry]) =>
        '<tr><th scope="row">' +
        name +
        "</th><td>" +
        entry.dealt +
        "</td><td>" +
        entry.used[0] +
        "</td><td>" +
        entry.used[1] +
        "</td></tr>",
    )
    .join("");
  return (
    rows && '<details class="match-stats" open><summary>Match item statistics</summary>' +
    "<p>Dealt counts new items added to the match; use counts are per player. Stolen items are not new deals.</p>" +
    '<table><thead><tr><th scope="col">Item</th><th scope="col">Dealt</th><th scope="col">' +
    g.players[0].name +
    ' used</th><th scope="col">' +
    g.players[1].name +
    " used</th></tr></thead><tbody>" +
    rows +
    "</tbody></table></details>"
  );
}
function variantBanner(g) {
  if (!g.variant || g.variant === "classic") return "";
  const state = g.variantState;
  const status = g.variant === "stock" ? state.reserve + " modules left in the reserve" :
    g.variant === "adaptive" ? state.condition + " · Next round " + state.nextCondition +
      " (" + state.nextRefill + " refill)" :
    g.variant === "mirror" ? "Shared opening kit" : "Drafted opening kits";
  return '<p class="variant-banner"><strong>' + variants[g.variant].name +
    '</strong> · ' + status + '</p>';
}
function draw(g) {
  const room = g.experienceView ?? experience;
  const mission = missionById.get(g.campaign?.mission);
  const me = g.players.find((x) => x.id === g.you),
    end = g.phase === "end",
    turn = g.turn === g.you && !end;
  const current = g.players.find((x) => x.id === g.turn);
  if (g.shared && g.covered && !g.roundChanging) {
    modal.close();
    main.innerHTML =
      '<section class="panel handoff terminal"><small class="terminal-label">Pass &amp; Play</small><h2>Pass to ' +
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

  const seats =
    '<div class="seat-bank">' +
    [me, ...g.players.filter((x) => x !== me)]
      .map((x) => {
        const local = x === me;
        const status =
          (g.skip && x.id !== g.turn
            ? '<span class="grid-tag jammed">Jammed</span>'
            : "") +
          (x.shield ? '<span class="grid-tag grid-shield">Shield</span>' : "");
        return (
          '<section class="seat ' +
          (local ? "local-grid" : "rival-grid") +
          (x.id === g.turn && !end ? " active" : "") +
          '" data-grid="' +
          x.id +
          '">' +
          '<div class="grid-kicker"><small>' +
          (local ? "A / Local grid" : "B / Rival grid") +
          "</small>" +
          status +
          "</div>" +
          "<h3>" +
          x.name +
          (g.difficulty && !local
            ? " <span>· " + g.difficulty + "</span>"
            : "") +
          '</h3><div class="power-gauge" aria-hidden="true">' +
          powerSegments(x.hp, g.max) +
          "</div>" +
          '<span class="grid-power">' +
          powerLabel(x, g.max) +
          "</span></section>"
        );
      })
      .join("") +
    "</div>";
  const won = g.turn === g.you;
  const hasHistory =
    end && histories.list().some((record) => record.id === g.matchId);
  const seriesDone = end && room?.settings.format > 1 && seriesWinner(room) !== null;
  const title = seriesDone ? "Series complete" : g.roundChanging ? "Preparing relay" : end
    ? mission
      ? won ? "Mission complete" : "Mission incomplete"
      : g.shared
      ? g.winner + " wins"
      : won
        ? "Victory"
        : "Defeat"
    : turn && !g.shared
      ? "Your turn"
      : current.name + "’s turn";
  const markup =
    '<section class="panel terminal ' +
    (end
      ? "match-result " + (won || g.shared ? "won" : "lost")
      : "terminal-hud") +
    '" data-match="' + g.matchId + '" data-perspective="' + g.you + '"><div class="hud-header"><div><small class="terminal-label">' +
    (g.mastery ? "Training · " + practice.exercise.title + " · " : mission ? mission.title + " · " : "") +
    (end ? "Match complete" : "Round " + String(g.round).padStart(2, "0")) +
    "</small><h2>" +
    title +
    "</h2></div>" +
    (end || g.roundChanging
      ? ""
      : '<div class="row panel-nav">' +
        btn("help", "Help") +
        (mission ? btn("campaign-objectives", "Objectives") : "") +
        btn("history", "Log") +
        (link ? btn("room-reactions", "React") : "") +
        (g.mastery ? btn("mastery-back", "Exit exercise") : btn("leave", "Leave")) +
        "</div>") +
    "</div>" +
    (link ? '<p class="connection-notice" role="status" hidden></p>' : "") +
    (!end ? '<p class="action-feedback" role="status"></p>' : "") +
    scoreLine(room, g.players.map((p) => p.name)) +
    variantBanner(g) +
    (g.mastery ? masteryUI.drillBrief(practice, btn) : "") +
    (end && !g.shared && !mission
      ? '<p class="result-winner">' + g.winner + " kept their grid online.</p>"
      : "") +
    seats +
    (end && room ? matchReport(room) + seriesReport(room, experienceNames()) + sessionReport(room, experienceNames()) : "") +
    (end
      ? (mission ? campaignResultMarkup(g) : "") + '<div class="result-actions">' +
        (mission ? btn("campaign-start", won ? "Replay mission" : "Retry mission", "hot", mission.id)+
          (g.campaignResult?.stars ? btn("campaign-continue","Continue Campaign") : "") +
          btn("campaign","Campaign") : link && !link.host
          ? '<p role="status">The host starts matches from the lobby.</p>'
          : (seriesDone ? "" : btn("reset", room?.settings.format > 1 ? "Next match" : "Rematch", "hot"))) +
        (room ? btn("room-return", "Return to lobby") : "") +
        (link ? btn("room-reactions", "Send reaction") : "") +
        btn(
          "review-match",
          "Match Log",
          "log-action",
          g.matchId ?? "",
          !hasHistory,
        ) +
        btn(
          "watch-replay",
          "Watch Replay",
          "log-action",
          g.matchId ?? "",
          !hasHistory,
        ) +
        btn("review-decisions", "Review decisions", "log-action", g.matchId ?? "", !hasHistory) +
        btn("leave", "Main menu") +
        "</div>" +
        (!hasHistory
          ? '<p class="log-transfer" role="status">' +
            (g.historyIncoming
              ? "Receiving the match log…"
              : "A detailed log is unavailable for this match.") +
            "</p>"
          : "") +
        itemSummary(g)
      : g.roundChanging ? "" : turnPanel(g, me, turn, btn)) +
    "</section>";
  const template = document.createElement("template");
  template.innerHTML = markup;
  for (const b of template.content.querySelectorAll(".gear button")) {
    const img = new Image();
    img.alt = "";
    img.src = icon(b.dataset.id);
    b.querySelector("svg")?.replaceWith(img);
  }
  const old = main.firstElementChild;
  const next = template.content.firstElementChild;
  if (!end && old?.classList.contains("terminal-hud") && old.dataset.match === g.matchId &&
      old.dataset.perspective === g.you) patchChildren(old, next);
  else main.replaceChildren(next);
}
document.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || b.getAttribute("aria-disabled") === "true") return;
  const { op, id } = b.dataset;
  if ((animating || presentation.busy) && !["help", "history", "settings", "close"].includes(op)) return;
  audio(o);
  sound(o);
  if (!op) return;
  if (op.startsWith("mastery")) return masteryAction(op, id);
  if (op.startsWith("campaign")) return campaignAction(op,id);
  if (op === "online") return onlineMenu();
  if (op === "relay") return entry(op);
  if (op === "room-ready" && experience?.phase === "lobby") {
    if (link && !connected()) return;
    const seat = link ? Number(!link.host) : Number(id);
    const next = !experience.ready[seat];
    if (link && !link.host) {
      if (roomIntent) return;
      roomIntent = { type: "room-ready", epoch: experience.epoch, ready: next };
      showConnection();
      dispatchRoomIntent();
    } else if (setReady(experience, seat, next, experience.epoch)) experienceChanged();
    return;
  }
  if (op === "draft-pick" && experience?.phase === "draft") {
    if ((link && !connected()) || roomIntent) return;
    const cmd = { type: "draft-pick", item: id, step: experience.draft.picks.length,
      matchId: experience.current, epoch: experience.epoch };
    if (!link) acceptDraftPick(draftTurn(experience.draft), cmd);
    else if (link.host) acceptDraftPick(0, cmd);
    else if (roomCommand(cmd, experience)) {
      roomIntent = cmd;
      showConnection();
      dispatchRoomIntent();
    }
    return;
  }
  if (op === "room-start") return startExperienceMatch();
  if (op === "room-settings" && experience?.phase === "lobby" && !rulesLocked(experience))
    return entry("room-edit");
  if (op === "room-series-reset") {
    if (experience && (!link || (link.host && connected())) &&
        experience.results.length &&
        (seriesWinner(experience) !== null || confirm("End the current series and start a new one?")) &&
        resetSeries(experience)) experienceChanged();
    return;
  }
  if (op === "room-return" && experience?.phase === "result") {
    if (!link) return showExperienceLobby();
    if (!connected() || roomIntent) return;
    if (link.host) {
      rematchId = match.matchId;
      return scheduleRematch();
    }
    roomIntent = { type: "room-return", epoch: experience.epoch, matchId: match.matchId };
    showConnection();
    dispatchRoomIntent();
    return;
  }
  if (op === "room-reactions" && link && connected())
    return popup("Send a reaction", '<div class="room-controls">' +
      reactions.map((value) => btn("room-react", value, "", value)).join("") + "</div>");
  if (op === "room-react" && link && connected() && experience) {
    if (!sentReaction(id)) return toast("Wait a moment before sending another reaction.");
    modal.close();
    await link.send({ type: "reaction", value: id }, { background: true });
    return;
  }
  if (op === "cancel") {
    menu();
    focusPanel();
    return;
  }
  if (op === "workshop") return showWorkshop();
  if (op === "analytics" || op === "progression") return openInsights(op);
  if (op === "accent") {
    if (expansionProgress.selectAccent(id, achievements(expansionProgress.read(), officialProgress()))) {
      document.documentElement.dataset.accent = id;
      showProgression();
    }
    return;
  }
  if (op === "lifetime") return lifetimePage();
  if (op === "match-history") return openHistory();
  if (op === "review-match" || op === "watch-replay" || op === "review-decisions") {
    const record = histories.list().find((r) => r.id === id);
    if (!record) return;
    return op === "review-match" ? openMatchLog(record) : openReplay(record, op === "review-decisions");
  }
  if (op === "export-history")
    return downloadJson("dead-relay-match-history.json", {
      version: 1,
      matches: histories.list(),
    });
  if (op === "delete-match" || op === "clear-history") {
    if (
      !confirm(
        op === "delete-match"
          ? "Delete this match from history?"
          : "Delete all detailed match history? Lifetime totals will be kept.",
      )
    )
      return;
    const ok = op === "delete-match" ? histories.remove(id) : histories.clear();
    if (ok) {
      if (op === "delete-match") decisions.remove(id);
      else decisions.clear();
    }
    if (!ok)
      return toast(
        "Could not delete saved history. Browser storage is unavailable.",
      );
    paintHistory();
    focusPanel();
    return;
  }
  if (op === "export-stats")
    return downloadJson(
      "dead-relay-lifetime-statistics.json",
      lifetimeReport(lifetime),
    );
  if (op === "copy-stats") {
    const report = JSON.stringify(lifetimeReport(lifetime), null, 2);
    try {
      await navigator.clipboard.writeText(report);
      toast("Statistics copied.");
    } catch {
      popup(
        "Copy statistics",
        '<p>Select and copy this report.</p><textarea id="stats-copy" rows="12" readonly></textarea>',
      );
      const field = $("#stats-copy");
      field.value = report;
      field.focus();
      field.select();
    }
    return;
  }
  if (op === "reset-stats") {
    if (
      !confirm(
        "Reset lifetime totals on this browser? Detailed match history will be kept.",
      )
    )
      return;
    const cleared = emptyLifetime();
    if (statsStorage && !saveLifetime(statsStorage, cleared)) {
      toast(
        "Could not reset saved statistics. Browser storage is unavailable.",
      );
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
    if (game.phase === "end" || confirm("End this game?")) {
      menu();
      focusPanel();
    }
    return;
  }
  if (op === "reset") {
    if (!link && !experience) return restart();
    if (!link && experience?.phase === "result") {
      if (!returnToRoom(experience)) return;
      experience.ready = [true, true];
      return startExperienceMatch();
    }
    if (link?.host && match?.phase === "end") {
      rematchId = match.matchId;
      showConnection();
      scheduleRematch();
    }
    return;
  }
  if (op === "reveal") {
    match.covered = false;
    return render();
  }
  if (op === "settings") {
    replay?.pause();
    popup(
      "Settings",
      [
        ["Audio", ["Master", "Music", "Effects"]],
        ["Display", ["Graphics quality", "Shadows", "Camera", "Grain", "CRT"]],
        [
          "Accessibility & performance",
          ["Reduced motion", "Cinematic round transitions", "Compatibility mode"],
        ],
        ["Multiplayer", ["Gameplay pacing", "Receive reactions"]],
      ]
        .map(
          ([name, keys]) =>
            '<fieldset class="settings-group"><legend>' +
            name +
            "</legend>" +
            keys
              .map((k) => typeof o[k] === "string"
                ? '<label><span>' + k + '</span><select data-key="' + k + '">' +
                  (k === "Gameplay pacing" ? pacing : Object.keys(graphicsPresets)).map(value =>
                    '<option' + (value === o[k] ? ' selected' : '') + '>' + value + '</option>',
                  ).join("") + '</select></label>'
                :
                  "<label><span>" +
                  k +
                  '</span><input data-key="' +
                  k +
                  '" ' +
                  (typeof o[k] === "boolean"
                    ? 'type="checkbox" ' + (o[k] ? "checked" : "")
                    : 'type="range" min="0" max="100" value="' + o[k] + '"') +
                  "></label>",
              )
              .join("") +
            "</fieldset>",
        )
        .join("") + btn("full", "Toggle fullscreen"),
    );
    modal.oninput = (e) => {
      const x = e.target;
      if (x.dataset.key) {
        o[x.dataset.key] = x.tagName === "SELECT" ? x.value : x.type === "range" ? +x.value : x.checked;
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
      (!match ? btn("mastery-tab", "Interactive tutorial", "hot", "tutorial") : "") +
      "<p><b>Keep your grid online.</b> The first grid to run out of power goes offline. The other grid wins.</p><p>Each round mixes clear pulses and surges. Balanced uses roughly equal counts; Variable gives near-even counts five tickets each, near-third and near-two-thirds counts four each, and other mixed counts one each. Both types are present at the start. With two pulses, the split is always one of each. The counts show what remains.</p><p><b>Local buffer</b> keeps your turn on clear. A surge drains your grid and passes control.</p><p><b>Rival grid</b> passes control. A surge drains their grid. Clear costs nothing.</p><p>Use optional modules before routing. Each type works once per turn, up to the match limit. Jammer can pair with one Shield, Inverter, Repair Pack or Unstable Battery in either order. Choose one repair type. Reshape the queue before using Inverter or Amplifier. Equilibrium and Generator clear scans. Inverter hides the next result until routing. Repair Pack and Unstable Battery become more common in ordinary refills from round three.</p><p>In Online and Pass &amp; Play, Alternate chooses the first starter randomly, then switches sides after each completed match.</p>" +
        Object.entries(help)
          .map(
            ([a, v]) =>
              "<p><em>" +
              a +
              "</em>" +
              (itemRarity[a] ? " (" + itemRarity[a] + ")" : "") +
              " · " +
              v +
              "</p>",
          )
          .join("") +
        "<p>In Singleplayer, Easy considers likely outcomes and uses one item at most. Medium plans simple combinations with up to two items. Hard looks further ahead and uses the full match item limit. Pass & Play uses one device. For Online 1v1, host a room and share the code with a friend. Keep both tabs available. A paired room can recover in the same tab after an interruption.</p>",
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
restoreOnlineOrMenu();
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
