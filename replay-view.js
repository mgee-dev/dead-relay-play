import {
  analyzeDecision,
  compact,
  inverterObservation,
  percent,
  publicRisk,
  turningPoints,
} from "./decision-analysis.js?v=recovery-refills";
import { missionById } from "./campaign-data.js?v=campaign1";
import { environmentId } from "./environments.js?v=env1";
import { replayRound } from "./round-cues.js?v=env1";
import { roundVisual } from "./round-visual.js?v=item-engine";
import { opponentId } from "./opponents.js?v=robots1";
import {
  buildReplay,
  replayController,
  replaySeats,
  replaySpeeds,
} from "./replay.js?v=item-engine";
import { eventText } from "./history-view.js?v=item-engine";
import { pulseVisual } from "./pulse.js?v=replay1";
import { audio, pulseSound, sound } from "./audio.js?v=replay1";
import { itemVisual } from "./item-visual.js?v=item-engine";

function wait(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}
function marker(event) {
  if (!event) return ["start", "Start"];
  if (event.kind === "pulse")
    return event.blocked
      ? ["shield", "Shield block"]
      : event.surge
        ? ["surge", "Surge"]
        : ["clear", "Clear"];
  if (event.kind === "item")
    return event.change > 0
      ? ["restore", "Power restored"]
      : ["item", event.item];
  if (event.kind === "round") return ["round", "Round " + event.round];
  if (event.kind === "end") return ["end", "Match complete"];
  return ["turn", "Turn " + event.turn];
}

export function mountReplay(
  root,
  record,
  {
    screen,
    options,
    scene,
    showScene,
    exit,
    error,
    notes = {},
    analysis = false,
  },
) {
  const track = buildReplay(record);
  const points = turningPoints(track.frames);
  const important = [...points.keys()];
  const evaluations = new Map();
  let perspective = record.perspective ?? 0;
  const mission = missionById.get(record.campaign?.mission);
  root.innerHTML =
    '<section class="panel terminal terminal-hud replay-panel" aria-labelledby="replay-title">' +
    '<div class="hud-header"><div><small class="terminal-label">' +
    (mission ? mission.title : "Completed match") +
    '</small><h2 id="replay-title" tabindex="-1">Replay</h2></div>' +
    '<button type="button" data-replay="exit">Exit replay</button></div>' +
    '<div class="replay-options"><label>Perspective<select id="replay-seat"><option value="0"></option><option value="1"></option></select></label>' +
    '<label>Speed<select id="replay-speed">' +
    replaySpeeds
      .map((value) => '<option value="' + value + '">' + value + "×</option>")
      .join("") +
    "</select></label></div>" +
    '<div class="seat-bank replay-seats">' +
    [0, 1]
      .map(
        () =>
          '<section class="seat"><small></small><h3></h3><div class="power-gauge" aria-hidden="true"></div><span class="grid-power"></span></section>',
      )
      .join("") +
    "</div>" +
    '<div class="replay-readout"><small class="replay-position"></small><strong id="replay-event"></strong><p id="replay-detail"></p>' +
    '<p id="replay-combo" hidden></p></div>' +
    '<details class="replay-analysis"' +
    (analysis ? " open" : "") +
    '> <summary>Decision analysis</summary><div class="row replay-analysis-nav">' +
    '<button type="button" data-replay="prev-key">Previous turning point</button>' +
    '<button type="button" data-replay="next-key">Next turning point</button></div>' +
    '<div id="replay-analysis-body"></div></details>' +
    '<div class="replay-controls" aria-label="Playback controls">' +
    '<button type="button" class="hot replay-play" data-replay="play">Play</button>' +
    '<button type="button" data-replay="restart">Restart</button>' +
    '<button type="button" data-replay="start">Beginning</button><button type="button" data-replay="end">End</button>' +
    '<button type="button" data-replay="prev">Previous action</button><button type="button" data-replay="next">Next action</button>' +
    '<button type="button" data-replay="prev-round">Previous round</button><button type="button" data-replay="next-round">Next round</button></div>' +
    '<label class="replay-scrubber">Replay timeline <span id="replay-count"></span><input id="replay-seek" type="range" min="0" max="' +
    (track.frames.length - 1) +
    '" step="1" value="0"></label>' +
    '<ol class="replay-timeline" aria-label="Chronological match log around the selected event"></ol>' +
    '<p class="replay-note">Playback follows recorded actions at the selected speed.</p>' +
    "</section>";
  const panel = root.querySelector(".replay-panel");
  const find = (s) => panel.querySelector(s);
  const seatSelect = find("#replay-seat"),
    speedSelect = find("#replay-speed"),
    scrubber = find("#replay-seek");
  const list = find(".replay-timeline"),
    playButton = find(".replay-play");
  const seats = [...panel.querySelectorAll(".replay-seats .seat")];
  const gridMax = record.settings.max;
  for (const [i, option] of [...seatSelect.options].entries()) {
    option.textContent =
      record.players[i] + (record.perspective === i ? " (you)" : "");
  }
  seatSelect.value = String(perspective);
  speedSelect.value = "1";
  screen.dataset.replay = "true";
  const analysisPanel = find(".replay-analysis");
  let selected = -1;
  let frameIndex = 0;
  let frameForScene = track.frames[0];

  function tableState() {
    return {
      phase: frameForScene.winner === null ? "play" : "end",
      hand:
        frameForScene.event === null
          ? (record.campaign?.startingKits?.[perspective] ?? [])
          : [],
      environment: environmentId(record.environment),
      opponent:
        record.mode === "solo" ? opponentId(record.opponent) : undefined,
      replay: true,
      inverted: frameForScene.inverted,
      mult: frameForScene.mult,
      skip: frameForScene.skip,
      you: perspective,
      turn: frameForScene.actor,
      players: frameForScene.power.map((hp, id) => ({
        id,
        hp,
        shield: frameForScene.shields[id],
      })),
    };
  }
  function refreshScene() {
    showScene(tableState());
  }
  function clearEffect() {
    screen.replaceChildren();
    screen.className = "";
    delete screen.dataset.item;
    scene()?.drawItem?.(null);
  }

  function paintAnalysis(index) {
    if (!analysisPanel.open) return;
    const body = find("#replay-analysis-body");
    const frame = track.frames[index];
    const before = track.frames[Math.max(0, index - 1)];
    const messages = [];
    if (points.has(index)) messages.push(["Turning point", points.get(index)]);
    if (index > 0) {
      messages.push([
        "Power before → after",
        before.power
          .map((hp, i) => record.players[i] + " " + hp + " → " + frame.power[i])
          .join(" · "),
      ]);
      if (publicRisk(before) != null && publicRisk(frame) != null)
        messages.push([
          "Public Surge estimate",
          percent(publicRisk(before)) + " → " + percent(publicRisk(frame)),
        ]);
      if (frame.shields.some((shield, i) => shield !== before.shields[i]))
        messages.push([
          "Shield changes",
          frame.shields
            .flatMap((shield, i) =>
              shield === before.shields[i]
                ? []
                : [
                    record.players[i] +
                      (shield ? " raised Shield" : " lost Shield"),
                  ],
            )
            .join(" · "),
        ]);
      if (frame.combo.length > 1)
        messages.push(["Items in this turn", frame.combo.join(" → ")]);
      if (frame.actor !== before.actor)
        messages.push([
          "Initiative",
          record.players[before.actor] + " → " + record.players[frame.actor],
        ]);
    }
    let assessment;
    if (perspective === record.perspective && notes[index - 1]) {
      if (!evaluations.has(index))
        evaluations.set(
          index,
          analyzeDecision(
            notes[index - 1],
            frame.event,
            inverterObservation(record.events, notes, index - 1),
          ),
        );
      assessment = evaluations.get(index);
    }
    if (assessment) {
      messages.push([
        "Recorded information",
        percent(assessment.risk) + " Surge chance before this action.",
      ]);
      messages.push([
        "Immediate routing comparison",
        "Local · " +
          compact(assessment.local.loss) +
          " expected power loss, " +
          percent(assessment.local.retain) +
          " chance to keep control. Rival · " +
          compact(assessment.rival.loss) +
          " expected power loss, " +
          percent(assessment.rival.retain) +
          " chance to keep control. Figures use the recorded information.",
      ]);
      for (const note of assessment.observations)
        messages.push(["Decision context", note]);
      if (assessment.alternatives.length)
        messages.push([
          "Planning comparison",
          assessment.alternatives
            .map(
              ({ items, gain }) =>
                items.join(" → ") +
                " before a rival route adds " +
                compact(gain) +
                " immediate expected power loss",
            )
            .join(". ") +
            ". This comparison omits later turns and the cost of spending those modules.",
        ]);
    } else {
      messages.push([
        "Analysis availability",
        perspective !== record.perspective
          ? "Private evidence is available only from your recorded seat."
          : "No private evidence was recorded for this step. The replay shows public events and state changes.",
      ]);
    }
    body.replaceChildren();
    for (const [label, detail] of messages) {
      const row = document.createElement("p");
      const name = document.createElement("strong");
      name.textContent = label;
      row.append(name, " " + detail);
      body.append(row);
    }
  }

  function paint(frame, playback) {
    const { event } = frame;
    const { index, last, playing } = playback;
    frameForScene = frame;
    frameIndex = index;
    refreshScene();
    for (const [i, seat] of replaySeats(record, frame, perspective).entries()) {
      const grid = seats[i];
      grid.className =
        "seat " +
        (seat.near ? "local-grid" : "rival-grid") +
        (seat.active ? " active" : "");
      grid.querySelector("small").textContent =
        (seat.near ? "Near grid" : "Far grid") +
        (seat.shield ? " · Shield" : "") +
        (frame.skip && !seat.active ? " · Jammed" : "");
      grid
        .querySelector("small")
        .classList.toggle("replay-shield", seat.shield);
      grid.querySelector("h3").textContent = seat.name;
      grid.querySelector(".power-gauge").innerHTML = Array.from(
        { length: gridMax },
        (_, n) => (n < seat.power ? '<i class="filled"></i>' : "<i></i>"),
      ).join("");
      grid.querySelector(".grid-power").textContent = seat.power
        ? seat.power + "/" + gridMax + " power"
        : "Offline";
    }
    const [kind, title] = marker(event);
    find(".replay-position").textContent =
      "Round " +
      frame.round +
      " · Turn " +
      frame.turn +
      " · " +
      (frame.total - frame.surges) +
      " Clear / " +
      frame.surges +
      " Surge";
    const heading = find("#replay-event"),
      detail = find("#replay-detail"),
      combo = find("#replay-combo");
    heading.textContent = title;
    heading.dataset.kind = kind;
    detail.innerHTML = event
      ? eventText(event, record)
      : "Starting grid power and first turn.";
    if (!event && record.campaign?.startingKits) {
      const kits = record.campaign.startingKits.map(
        (hand, id) =>
          record.players[id] + " · " + (hand.join(", ") || "No items"),
      );
      detail.textContent += " " + kits.join(" / ");
    }
    if (event?.kind === "item" || event?.kind === "pulse")
      detail.prepend(record.players[event.actor] + " · ");
    combo.hidden = frame.combo.length < 2;
    combo.textContent = "Combination · " + frame.combo.join(" → ");
    scrubber.value = String(index);
    scrubber.setAttribute(
      "aria-valuetext",
      index === 0 ? "Beginning" : index + " of " + last + " · " + title,
    );
    find("#replay-count").textContent = index + " / " + last;
    playButton.textContent = playing
      ? "Pause"
      : index === last
        ? "Play from start"
        : "Play";
    for (const key of ["start", "prev"])
      find("[data-replay=" + key + "]").disabled = index === 0;
    for (const key of ["end", "next"])
      find("[data-replay=" + key + "]").disabled = index === last;
    find('[data-replay="prev-round"]').disabled =
      frame.round <= track.frames[0].round;
    find('[data-replay="next-round"]').disabled =
      frame.round >= track.frames[last].round;
    find('[data-replay="prev-key"]').disabled = !important.some(
      (at) => at < index,
    );
    find('[data-replay="next-key"]').disabled = !important.some(
      (at) => at > index,
    );
    paintAnalysis(index);
    if (selected === index) return;
    const hadFocus = list.contains(document.activeElement);
    selected = index;
    const first = Math.max(0, Math.min(index - 3, last - 7));
    list.innerHTML = track.frames
      .slice(first, first + 8)
      .map((row, i) => {
        const at = i + first,
          [type, name] = marker(row.event),
          current = at === index;
        return (
          '<li><button type="button" data-seek="' +
          at +
          '"' +
          (current ? ' aria-current="step"' : "") +
          '><span class="replay-marker" data-kind="' +
          type +
          '">' +
          name +
          (points.has(at) ? " · Turning point" : "") +
          "</span><small>R" +
          row.round +
          " · T" +
          row.turn +
          '</small><span class="replay-timeline-note">' +
          (row.event ? eventText(row.event, record) : "Initial grid power") +
          "</span></button></li>"
        );
      })
      .join("");
    const active = list.querySelector('[aria-current="step"]');
    if (hadFocus) active?.focus({ preventScroll: true });
    if (active)
      list.scrollTop = (
        active.parentElement.previousElementSibling ?? active
      ).offsetTop;
  }

  async function animate(frame, speed, signal, arrive) {
    const e = frame.event,
      opts = options;
    signal.addEventListener("abort", clearEffect, { once: true });
    try {
      if (e.kind === "pulse") {
        const hit = { surge: e.surge, amplified: e.amplified, loss: e.loss };
        await pulseVisual(
          screen,
          scene(),
          e.target === perspective,
          hit,
          opts,
          {
            signal,
            speed,
            active: () => !signal.aborted,
            charge: () => pulseSound(opts, hit, "charge", { signal, speed }),
            launch: () => pulseSound(opts, hit, "launch", { signal, speed }),
            impact: () => {
              pulseSound(opts, hit, "impact", { signal, speed });
              if (e.blocked) scene()?.consumeShield?.(e.target === perspective);
              if (record.mode === "solo" && e.surge)
                scene()?.react?.(e.blocked ? "shield" : "hit");
              arrive();
            },
          },
        );
      } else if (e.kind === "item") {
        await itemVisual(
          screen,
          scene(),
          {
            name: e.item,
            actor: record.players[e.actor],
            near: e.actor === perspective,
          },
          {
            change: e.change,
            detail:
              e.item === "Discard"
                ? "Discarded " + (e.discarded ? "Surge" : "Clear")
                : undefined,
          },
          opts,
          {
            signal,
            speed,
            arrive,
            reveal() {
              sound(opts, true, { signal, speed });
              if (record.mode === "solo")
                scene()?.react?.(
                  e.change > 0 ? "recover" : e.change < 0 ? "hit" : "item",
                );
            },
          },
        );
      } else if (e.kind === "round") {
        await roundVisual(
          screen,
          scene(),
          replayRound(e, record.environment),
          opts,
          {
            signal,
            speed,
            arrive() {
              if (record.mode === "solo" && !scene()?.drawRound)
                scene()?.react?.("round");
              arrive();
            },
            counts: () => sound(opts, true, { signal, speed }),
          },
        );
      } else {
        if (record.mode === "solo" && e.kind === "end")
          scene()?.react?.(record.winner === 1 ? "win" : "lose");
        arrive();
        await wait((e.kind === "turn" ? 170 : 500) / speed, signal);
      }
    } finally {
      signal.removeEventListener("abort", clearEffect);
      if (!signal.aborted) {
        clearEffect();
        if (e.kind === "pulse") refreshScene();
      }
    }
  }

  const control = replayController(track, { paint, animate, error });
  const handlers = {
    exit: () => exit(control.index),
    play: () => {
      if (control.playing) return control.pause();
      audio(options);
      control.play();
    },
    restart: () => {
      audio(options);
      control.restart();
    },
    start: () => control.seek(0),
    end: () => control.seek(track.frames.length - 1),
    prev: () => control.step(-1),
    next: () => control.step(1),
    "prev-round": () => control.step(-1, true),
    "next-round": () => control.step(1, true),
    "prev-key": () => {
      const at = important.filter((point) => point < control.index).at(-1);
      if (at !== undefined) control.seek(at);
    },
    "next-key": () => {
      const at = important.find((point) => point > control.index);
      if (at !== undefined) control.seek(at);
    },
  };
  panel.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    event.stopPropagation();
    if (button.dataset.seek !== undefined)
      control.seek(Number(button.dataset.seek));
    else handlers[button.dataset.replay]?.();
  };
  panel.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      handlers.exit();
    }
  };
  analysisPanel.ontoggle = () => paintAnalysis(frameIndex);
  scrubber.oninput = () => control.seek(Number(scrubber.value));
  speedSelect.onchange = () => control.setSpeed(Number(speedSelect.value));
  seatSelect.onchange = () => {
    perspective = Number(seatSelect.value);
    control.pause();
  };
  // The renderer owns the transient pulse geometry. Cancelling restores it
  // synchronously in pulseVisual; the item overlay is cleared before repaint.
  control.show();
  find("h2").focus({ preventScroll: true });
  return {
    tableState,
    pause() {
      control.pause();
    },
    dispose() {
      control.dispose();
      clearEffect();
      delete screen.dataset.replay;
    },
  };
}
