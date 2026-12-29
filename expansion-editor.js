import {
  activeItems,
  defaultTickets,
  ordinaryRules,
  readRuleset,
  refillChances,
  rulesError,
  validName,
  variants,
} from "./expansion-rules.js?v=expansion1";
import {
  contentLibrary,
  decodeContent,
  encodeContent,
} from "./expansion-content.js?v=expansion1";

export const escapeText = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
export const options = (values) =>
  values
    .map(
      ([id, label]) =>
        '<option value="' +
        escapeText(id) +
        '">' +
        escapeText(label) +
        "</option>",
    )
    .join("");
const button = (key, label) =>
  '<button type="button" data-rule="' + key + '">' + label + "</button>";
export function rulesEditorMarkup(mode) {
  return (
    '<fieldset class="exp-variant"><legend>Variant</legend><label>Game format<select id="match-variant">' +
    options(
      Object.entries(variants)
        .filter(([, variant]) => variant.modes.includes(mode))
        .map(([key, variant]) => [key, variant.name]),
    ) +
    '</select></label><p id="variant-help"></p></fieldset>' +
    '<details class="exp-advanced"><summary>Advanced rules and saved rulesets</summary>' +
    '<label>Inventory capacity<select id="inventory-capacity">' +
    options([1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])).replace(
      'value="4"',
      'value="4" selected',
    ) +
    '</select></label><label class="exp-check"><input type="checkbox" id="custom-weights"> Custom item pool and weights</label>' +
    "<p>Weight zero removes a module. Shares assume equal inventory weight and an eligible module.</p>" +
    '<div class="exp-weights" hidden>' +
    activeItems
      .map(
        (name, i) =>
          "<label>" +
          escapeText(name) +
          '<input type="number" min="0" max="100" step="1" data-weight="' +
          i +
          '" value="' +
          defaultTickets[name] +
          '"><span data-odds="' +
          i +
          '"></span></label>',
      )
      .join("") +
    "</div>" +
    '<label>Saved ruleset<select id="ruleset-library"></select></label>' +
    '<div class="room-controls">' +
    button("load", "Load") +
    button("duplicate", "Duplicate") +
    button("delete", "Delete") +
    button("reset", "Reset rules") +
    "</div>" +
    '<label>Ruleset name<input id="ruleset-name" maxlength="30"></label>' +
    '<label>Description<textarea id="ruleset-description" maxlength="240" rows="2"></textarea></label>' +
    '<div class="room-controls">' +
    button("save", "Save or rename") +
    button("share", "Share code") +
    button("export", "Export JSON") +
    "</div>" +
    '<label>Ruleset code or JSON<textarea id="ruleset-code" maxlength="6000" rows="2"></textarea></label>' +
    '<div class="room-controls">' +
    button("import", "Import") +
    "</div></details>" +
    '<p class="exp-validation" id="ruleset-status" role="status"></p>'
  );
}

export function bindRulesEditor(
  form,
  storage,
  mode,
  getBasic,
  setBasic,
  download,
) {
  const find = (selector) => form.querySelector(selector);
  const library = contentLibrary(
    storage,
    "dead-relay.rulesets.v1",
    readRuleset,
  );
  let original = null;
  const normalize = () => {
    const custom = find("#custom-weights").checked;
    const capacity = Number(find("#inventory-capacity").value);
    const variant = find("#match-variant").value;
    const name = find("#ruleset-name").value.trim();
    if (!custom && capacity === 4 && variant === "classic" && !validName(name))
      return undefined;
    const weights = custom
      ? Object.fromEntries(
          activeItems.map((item, i) => {
            const input = find('[data-weight="' + i + '"]');
            return [item, input.value === "" ? -1 : Number(input.value)];
          }),
        )
      : null;
    return {
      v: 1,
      variant,
      capacity,
      weights,
      ...(validName(name) ? { name } : {}),
    };
  };
  const current = () => {
    const expansion = normalize();
    return { ...getBasic(), ...(expansion ? { expansion } : {}) };
  };
  function feedback(message) {
    const currentRules = current();
    const error = rulesError(currentRules, mode);
    const variant = currentRules.expansion?.variant ?? "classic";
    find("#variant-help").textContent = variants[variant].description;
    find(".exp-weights").hidden = !find("#custom-weights").checked;
    const shares = refillChances(currentRules);
    activeItems.forEach((item, i) => {
      find('[data-odds="' + i + '"]').textContent = error
        ? "—"
        : (100 * shares[item]).toFixed(1) + "%";
    });
    const extras = currentRules.expansion;
    const summary = extras
      ? [
          extras.capacity !== 4 ? extras.capacity + " inventory slots" : "",
          extras.weights
            ? activeItems.filter((name) => extras.weights[name] > 0).length +
              " enabled modules"
            : "",
        ].filter(Boolean)
      : [];
    find("#ruleset-status").textContent =
      message ?? (error || summary.join(" · "));
    return error;
  }
  function choices(name) {
    const select = find("#ruleset-library");
    select.innerHTML = options([
      ["", "Choose saved ruleset"],
      ...library.list().map(({ name }) => [name, name]),
    ]);
    select.value = name ?? "";
  }
  function apply(rules, name, description) {
    setBasic(rules);
    const expansion = rules.expansion;
    find("#match-variant").value = expansion?.variant ?? "classic";
    find("#inventory-capacity").value = String(expansion?.capacity ?? 4);
    find("#custom-weights").checked = !!expansion?.weights;
    activeItems.forEach((item, i) => {
      find('[data-weight="' + i + '"]').value = (expansion?.weights ??
        defaultTickets)[item];
    });
    find("#ruleset-name").value = name ?? "";
    find("#ruleset-description").value = description ?? "";
    feedback();
  }
  const entry = () =>
    readRuleset({
      v: 1,
      name: find("#ruleset-name").value.trim(),
      description: find("#ruleset-description").value.trim(),
      rules: current(),
    });
  const saved = (result) =>
    result.ok
      ? result.saved
        ? "Ruleset saved."
        : "Ruleset kept for this tab."
      : "Choose a unique name and check the library limit.";
  form.addEventListener("input", () => feedback());
  form.addEventListener("click", (event) => {
    const action = event.target.closest("[data-rule]")?.dataset.rule;
    if (!action) return;
    const name = find("#ruleset-library").value;
    const selected = library.list().find((row) => row.name === name);
    if (action === "reset") {
      original = null;
      choices();
      return apply({
        ...ordinaryRules,
        firstTurn: mode === "solo" ? "one" : "random",
      });
    }
    if (action === "load" || action === "duplicate") {
      if (!selected) return feedback("Select a saved ruleset.");
      const error = rulesError(selected.rules, mode);
      if (error) return feedback(error);
      original = action === "load" ? selected.name : null;
      apply(selected.rules, original ?? "", selected.description);
      if (action === "duplicate")
        return feedback("Give the copy a new name, then save.");
      return;
    }
    if (action === "delete") {
      if (!selected || !confirm("Delete “" + selected.name + "”?")) return;
      library.remove(selected.name);
      if (original === selected.name) original = null;
      choices();
      return feedback("Ruleset removed.");
    }
    if (action === "import") {
      const value = readRuleset(
        decodeContent("DRR1.", find("#ruleset-code").value),
      );
      if (!value) return feedback("Invalid or unsupported ruleset.");
      const error = rulesError(value.rules, mode);
      if (error) return feedback(error);
      const result = library.save(value);
      if (!result.ok) return feedback(saved(result));
      original = value.name;
      choices(value.name);
      apply(value.rules, value.name, value.description);
      return feedback(saved(result));
    }
    const value = entry();
    if (!value || rulesError(value.rules, mode))
      return feedback("Enter a valid name and match settings.");
    if (action === "save") {
      const result = library.save(value, original);
      if (result.ok) {
        original = value.name;
        choices(value.name);
      }
      return feedback(saved(result));
    }
    if (action === "share") {
      const field = find("#ruleset-code");
      field.value = encodeContent("DRR1.", value);
      field.select();
      return feedback("Share code ready to copy.");
    }
    if (action === "export") download(value.name + ".rules.json", value);
  });
  choices();
  feedback();
  return { current, feedback, apply };
}
