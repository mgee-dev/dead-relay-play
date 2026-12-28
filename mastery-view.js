import {
  categories,
  challenges,
  tutorials,
  challengeById,
  tutorialById,
} from "./mastery-data.js?v=recovery-refills";
import {
  earnedMilestones,
  milestones,
  masteryStore,
} from "./mastery-progress.js?v=recovery-refills";
import {
  isDrill,
  startLab,
  labAction,
  quizResult,
} from "./mastery-lab.js?v=recovery-refills";
import {
  itemReference,
  refillExplanation,
} from "./mastery-reference.js?v=recovery-refills";

export { masteryStore, isDrill, startLab, labAction, quizResult };
export const exerciseById = (id) =>
  challengeById.get(id) ?? tutorialById.get(id);
const levels = ["", "Beginner", "Intermediate", "Advanced", "Expert"];
const starLabel = (stars) => (stars ? stars + " / 3 stars" : "Unsolved");
const goalNames = {
  scan: "Confirm the head with Spyglass",
  retain: "Guarantee retained control",
  hit: "Guarantee an unblocked rival Surge",
  double: "Guarantee a two-power rival Surge",
  safe: "Avoid local power loss",
  guard: "Prepare Shield",
  healed: "Restore power",
  blocked: "Absorb a certain local Surge",
  discarded: "Remove the head with Discard",
  added: "Add one of each pulse type",
  balanced: "Achieve the nearest even mix",
  capacity: "Reach ten pulses",
  "retained-count": "Preserve the starting queue length",
  spectrum: "Complete the Spectrum scan",
  battery: "Test Battery at survivable power",
};
export function goalName(goal) {
  if (goal.startsWith("save:")) return "Keep " + goal.slice(5) + " unused";
  if (goal.startsWith("combo:"))
    return "Use " + goal.slice(6).replace(">", " before ");
  return goalNames[goal];
}

const header = (label, title, back) =>
  '<div class="hud-header"><div><small class="terminal-label">' +
  label +
  "</small><h2>" +
  title +
  "</h2></div>" +
  back +
  "</div>";
const wrap = (html) =>
  '<section class="panel terminal mastery-panel">' + html + "</section>";

export function masteryMarkup(tab, category, store, btn) {
  const data = store.progress;
  const tabs = [
    ["challenges", "Challenges"],
    ["tutorial", "Tutorial"],
    ["items", "Item encyclopaedia"],
    ["progress", "Progress"],
  ];
  const tabButtons = tabs
    .map(([id, label]) => {
      const html = btn("mastery-tab", label, id === tab ? "hot" : "", id);
      return id === tab
        ? html.replace("<button ", '<button aria-current="page" ')
        : html;
    })
    .join("");
  let body;
  if (tab === "challenges") {
    body =
      '<label class="mastery-filter">Challenge category<select id="mastery-category">' +
      categories
        .map(
          ([id, title]) =>
            '<option value="' +
            id +
            '"' +
            (id === category ? " selected" : "") +
            ">" +
            title +
            "</option>",
        )
        .join("") +
      '</select></label><ul class="mastery-list">' +
      challenges
        .filter((challenge) => challenge.category === category)
        .map(
          (challenge) =>
            "<li>" +
            btn(
              "mastery-exercise",
              "<b>" +
                challenge.title +
                "</b><small>" +
                levels[challenge.level] +
                " · " +
                starLabel(data.best[challenge.id]) +
                "</small>",
              "",
              challenge.id,
            ) +
            "</li>",
        )
        .join("") +
      "</ul>";
  } else if (tab === "tutorial") {
    body =
      '<p>Choose any exercise. Revisit it whenever you want.</p><ul class="mastery-list">' +
      tutorials
        .map(
          (lesson) =>
            "<li>" +
            btn(
              "mastery-exercise",
              "<b>" +
                lesson.title +
                "</b><small>" +
                (data.lessons.includes(lesson.id)
                  ? "Complete"
                  : isDrill(lesson)
                    ? "Training console"
                    : "Decision exercise") +
                "</small>",
              "",
              lesson.id,
            ) +
            "</li>",
        )
        .join("") +
      "</ul>";
  } else if (tab === "items") {
    body =
      "<p>" +
      refillExplanation +
      '</p><div class="mastery-reference">' +
      itemReference
        .map(
          (item) =>
            '<details><summary><img loading="lazy" width="36" height="36" src="./assets/' +
            item.name.toLowerCase().replaceAll(" ", "-") +
            '.png" alt=""><strong>' +
            item.name +
            '</strong><span class="mastery-' +
            item.rarity.toLowerCase() +
            '">' +
            item.rarity +
            " · " +
            item.chance +
            '%</span></summary><div class="mastery-entry"><p>' +
            item.effect +
            "</p><dl><dt>Requirements</dt><dd>" +
            item.requirements +
            "</dd><dt>Trade-off</dt><dd>" +
            item.tradeoff +
            "</dd><dt>Example</dt><dd>" +
            item.example +
            "</dd><dt>Can follow this item</dt><dd>" +
            item.after.join(", ") +
            "</dd><dt>Can precede this item</dt><dd>" +
            item.before.join(", ") +
            "</dd></dl><small>Pair lists show possible orders. The grid, remaining pulses and scan still decide eligibility.</small></div></details>",
        )
        .join("") +
      "</div>";
  } else {
    const earned = new Set(earnedMilestones(data).map(([name]) => name));
    body =
      '<ul class="mastery-milestones">' +
      milestones
        .map(
          ([name, ids]) =>
            "<li><strong>" +
            name +
            "</strong><span>" +
            (earned.has(name)
              ? "Earned"
              : "Earn 3 stars in " +
                ids.map((id) => challengeById.get(id).title).join(" and ")) +
            "</span></li>",
        )
        .join("") +
      "</ul>" +
      '<div class="row result-actions">' +
      btn("mastery-export", "Export progress") +
      btn("mastery-import", "Import progress") +
      btn("mastery-reset", "Reset progress") +
      "</div>";
  }
  const stars = Object.values(data.best).reduce((sum, count) => sum + count, 0);
  return wrap(
    header("Training terminal", "Mastery", btn("cancel", "Main menu")) +
      '<nav class="mastery-nav" aria-label="Mastery sections">' +
      tabButtons +
      "</nav>" +
      '<p class="mastery-totals">' +
      Object.keys(data.best).length +
      " / " +
      challenges.length +
      " challenges · " +
      stars +
      " / " +
      challenges.length * 3 +
      " stars · " +
      data.lessons.length +
      " / " +
      tutorials.length +
      " lessons</p>" +
      (!store.saved
        ? '<p role="status">Browser storage is unavailable. Export to keep this session.</p>'
        : "") +
      body,
  );
}

function choiceOrder() {
  const order = [0, 1, 2];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function exerciseMarkup(exercise, btn) {
  const intro =
    header(
      exercise.tutorial ? "Tutorial" : levels[exercise.level] + " challenge",
      exercise.title,
      btn("mastery-back", "Back"),
    ) +
    "<p>" +
    exercise.prompt +
    "</p>";
  if (isDrill(exercise)) {
    return wrap(
      intro +
        '<ol class="mastery-checklist">' +
        exercise.score
          .map(
            (goal, i) =>
              "<li>" +
              (i ? "" : "<strong>Required</strong> · ") +
              goalName(goal) +
              "</li>",
          )
          .join("") +
        "</ol><p>The drill uses the standard items and routes. Its grade checks the known position and your choices.</p>" +
        btn("mastery-start", "Enter training console", "hot", exercise.id),
    );
  }
  return wrap(
    intro +
      '<form id="mastery-quiz">' +
      exercise.questions
        .map(
          ({ ask, options }, i) =>
            "<fieldset><legend>" +
            ask +
            "</legend>" +
            choiceOrder()
              .map(
                (index) =>
                  '<label><input type="radio" name="q' +
                  i +
                  '" value="' +
                  index +
                  '" required> ' +
                  options[index] +
                  "</label>",
              )
              .join("") +
            "</fieldset>",
        )
        .join("") +
      "<p>The first answer is required for stars. Each further correct answer adds a star.</p>" +
      '<button type="submit" class="hot">Check decisions</button></form>',
  );
}

export function drillBrief(lab, btn) {
  const { exercise } = lab;
  return (
    '<aside class="mastery-brief"><p>' +
    exercise.prompt +
    "</p><small>Required · " +
    goalName(exercise.score[0]) +
    "</small>" +
    btn("mastery-briefing", "Briefing", "", exercise.id) +
    "</aside>"
  );
}

export function exerciseResult(exercise, result, btn) {
  const title = result.stars
    ? exercise.tutorial
      ? "Exercise complete"
      : "Challenge complete"
    : "Try again";
  const labels = isDrill(exercise)
    ? exercise.score.map(goalName)
    : exercise.questions.map((q) => q.options[0]);
  const next = exercise.tutorial
    ? tutorials[tutorials.findIndex((entry) => entry.id === exercise.id) + 1]
    : null;
  return wrap(
    header("Training result", title, btn("mastery-back", "Back to Mastery")) +
      "<p><strong>" +
      exercise.title +
      "</strong>" +
      (exercise.tutorial ? "" : " · " + result.stars + " / 3 stars") +
      "</p>" +
      '<ul class="mastery-checklist">' +
      labels
        .map(
          (description, i) =>
            "<li>" +
            (result.met[i] ? "Met · " : "Review · ") +
            description +
            "</li>",
        )
        .join("") +
      "</ul><p>" +
      exercise.explanation +
      '</p><div class="row result-actions">' +
      btn(
        isDrill(exercise) ? "mastery-start" : "mastery-exercise",
        "Retry",
        "hot",
        exercise.id,
      ) +
      (next ? btn("mastery-exercise", "Next lesson", "", next.id) : "") +
      "</div>",
  );
}
