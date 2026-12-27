import {
  campaignTitle,
  chapterById,
  missionById,
  missions,
} from "./campaign-data.js?v=campaign1";
import { campaignSummary, unlocked } from "./campaign-progress.js?v=campaign1";
import { environments } from "./environments.js?v=env1";
import { opponents } from "./opponents.js?v=ai2";

const btn = (op, text, id = "", disabled = false, classes = "") =>
  '<button type="button" data-op="' +
  op +
  '" data-id="' +
  id +
  '" class="' +
  classes +
  '"' +
  (disabled ? " disabled" : "") +
  ">" +
  text +
  "</button>";
const rating = (value) =>
  '<span class="campaign-stars" aria-label="' +
  value +
  ' of 3 stars">' +
  '<span aria-hidden="true">' +
  "★".repeat(value) +
  "☆".repeat(3 - value) +
  "</span></span>";
const role = (description) =>
  '<small class="terminal-label">' + description + "</small>";

export function missionObjectives(mission, result) {
  return (
    '<ul class="campaign-objectives"><li><b>Primary · 1 star</b> ' +
    mission.primary +
    "</li>" +
    mission.objectives
      .map(
        (objective, i) =>
          "<li><b>Optional · 1 star</b> " +
          objective.text +
          (result
            ? ' <span class="' +
              (result.met[i] ? "met" : "") +
              '">' +
              (result.met[i] ? "Met" : "Missed") +
              "</span>"
            : "") +
          "</li>",
      )
      .join("") +
    "</ul>"
  );
}
function preview(mission) {
  const image =
    mission.environment === "dr07"
      ? "./assets/hub.webp?v=graphics2"
      : "./assets/environments/" +
        mission.environment +
        "/" +
        mission.opponent +
        ".webp?v=" +
        (mission.environment === "orbital" ? "env1-shutters" : "env1");
  return (
    '<figure class="campaign-preview"><img alt="" src="' +
    image +
    '"><figcaption>' +
    environments[mission.environment].name +
    " · " +
    opponents[mission.opponent].name +
    " · " +
    mission.difficulty +
    "</figcaption></figure>"
  );
}
function briefing(mission, data) {
  const { config, initial } = mission;
  const loadout = (hand) => (hand.length ? hand.join(", ") : "None");
  return (
    '<section class="campaign-brief" id="campaign-brief" aria-labelledby="campaign-mission">' +
    role("Mission briefing") +
    '<h3 id="campaign-mission">' +
    mission.title +
    "</h3>" +
    preview(mission) +
    "<p>" +
    mission.briefing +
    "</p>" +
    '<dl class="campaign-spec"><div><dt>Opening power</dt><dd>' +
    initial.power[0] +
    " local / " +
    initial.power[1] +
    " rival · " +
    config.max +
    " max</dd></div>" +
    "<div><dt>Starting inventories</dt><dd>Local · " +
    loadout(initial.hands[0]) +
    "<br>Rival · " +
    loadout(initial.hands[1]) +
    "</dd></div>" +
    "<div><dt>Round setup</dt><dd>" +
    config.roundSize +
    " pulses · " +
    config.pulseDistribution +
    " mix · " +
    config.refill +
    " refill · " +
    config.itemLimit +
    " items per turn</dd></div>" +
    "<div><dt>First turn</dt><dd>" +
    (config.firstTurn === "one" ? "Local grid" : "Rival grid") +
    "</dd></div></dl>" +
    missionObjectives(mission) +
    '<p class="campaign-best">Best rating ' +
    rating(data?.best?.stars ?? 0) +
    " · " +
    (data?.attempts ?? 0) +
    " attempts" +
    (data?.best
      ? " · " + data.best.power + " power in " + data.best.rounds + " rounds"
      : "") +
    "</p>" +
    '<details class="campaign-narrative"><summary>Incoming transmission</summary><p>' +
    mission.opening +
    "</p></details>" +
    btn(
      "campaign-start",
      data?.best ? "Replay mission" : "Start mission",
      mission.id,
      false,
      "hot",
    ) +
    "</section>"
  );
}

export function campaignMarkup(progress, chapters, selectedChapter, notice) {
  const summary = campaignSummary(progress);
  const chapter = chapterById.get(selectedChapter);
  const available = unlocked(progress, chapter.missions[0].id);
  const mission =
    chapter.missions.find((entry) => entry.id === progress.selected) ??
    chapter.missions.find((entry) => unlocked(progress, entry.id));
  const location = environments[chapter.environment].name;
  const overview =
    '<div class="campaign-summary" aria-label="Campaign progress"><span><b>' +
    summary.completed +
    " / " +
    missions.length +
    "</b> missions</span><span><b>" +
    summary.stars +
    " / " +
    missions.length * 3 +
    "</b> stars</span><span><b>" +
    summary.records.length +
    " / " +
    chapters.length +
    "</b> records</span></div>";
  const rail =
    '<nav class="campaign-chapters" aria-label="Campaign chapters">' +
    chapters
      .map((site, index) => {
        const complete = site.missions.filter(
          (entry) => progress.results[entry.id]?.best,
        ).length;
        return (
          '<button type="button" data-op="campaign-chapter" data-id="' +
          site.id +
          '"' +
          (site.id === chapter.id ? ' aria-current="true"' : "") +
          "><span>" +
          String(index + 1).padStart(2, "0") +
          " · " +
          site.title +
          "</span><small>" +
          environments[site.environment].name +
          " · " +
          complete +
          " / " +
          site.missions.length +
          "</small></button>"
        );
      })
      .join("") +
    "</nav>";
  return (
    '<section class="panel terminal campaign-panel" aria-labelledby="campaign-title">' +
    '<div class="hud-header"><div>' +
    role("Campaign") +
    '<h2 id="campaign-title">' +
    campaignTitle +
    "</h2></div>" +
    btn("cancel", "Main menu") +
    "</div>" +
    overview +
    (summary.completed === missions.length
      ? '<p class="campaign-complete">Restoration complete. All five facilities have acknowledged the restored relay.</p>'
      : "") +
    '<div class="row campaign-actions">' +
    btn("campaign-continue", "Continue Campaign", "", false, "hot") +
    "</div>" +
    (notice
      ? '<p class="campaign-notice" role="status">' + notice + "</p>"
      : "") +
    rail +
    '<div class="campaign-section"><h3>' +
    chapter.title +
    "</h3><p>" +
    location +
    "</p>" +
    (available
      ? '<details class="campaign-narrative"><summary>Chapter introduction</summary><p>' +
        chapter.introduction +
        "</p></details>"
      : "<p>Complete the previous chapter to access this facility.</p>") +
    '<ol class="campaign-missions">' +
    chapter.missions
      .map((entry) => {
        const row = progress.results[entry.id];
        const canPlay = unlocked(progress, entry.id);
        return (
          '<li><button type="button" data-op="campaign-mission" data-id="' +
          entry.id +
          '"' +
          (!canPlay ? " disabled" : "") +
          (entry.id === mission?.id ? ' aria-current="true"' : "") +
          ">" +
          "<span>" +
          entry.title +
          "</span>" +
          (canPlay ? rating(row?.best?.stars ?? 0) : "<small>Locked</small>") +
          "</button></li>"
        );
      })
      .join("") +
    "</ol></div>" +
    (mission && available
      ? briefing(mission, progress.results[mission.id])
      : "") +
    '<section class="campaign-records"><h3>Recovered facility records</h3>' +
    (summary.records.length
      ? summary.records
          .map(
            (site) =>
              "<details><summary>" +
              site.record[0] +
              " · " +
              environments[site.environment].name +
              "</summary><p>" +
              site.record[1] +
              "</p></details>",
          )
          .join("")
      : "<p>Complete a chapter to recover its record.</p>") +
    "</section>" +
    '<details class="campaign-storage"><summary>Local campaign save</summary>' +
    '<p>Progress is stored in this browser.</p><div class="row">' +
    btn("campaign-export", "Export progress") +
    btn("campaign-import", "Import progress") +
    btn("campaign-reset", "Reset campaign", "", false, "danger-action") +
    "</div></details></section>"
  );
}
export function campaignResultMarkup(game) {
  const mission = missionById.get(game.campaign.mission);
  const chapter = chapterById.get(mission.chapter);
  const result = game.campaignResult;
  if (!result) return "";
  const complete = chapter.missions.at(-1) === mission && result.stars > 0;
  return (
    '<section class="campaign-result"><h3>' +
    mission.title +
    " " +
    rating(result.stars) +
    "</h3>" +
    (result.stars
      ? '<p class="result-winner">' +
        (complete ? "Chapter restored. " : "Mission complete. ") +
        result.stars +
        " of 3 stars earned.</p>"
      : "<p>Primary objective incomplete. Best ratings and unlocked missions remain available.</p>") +
    missionObjectives(mission, result) +
    (result.stars
      ? '<details class="campaign-narrative"><summary>' +
        (complete
          ? chapter === chapterById.get("final-transmission")
            ? "Final transmission"
            : "Chapter conclusion"
          : "Completion transmission") +
        "</summary><p>" +
        mission.completion +
        "</p>" +
        (complete ? "<p>" + chapter.conclusion + "</p>" : "") +
        "</details>"
      : "") +
    "</section>"
  );
}
