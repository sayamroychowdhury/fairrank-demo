"use strict";
const byId = (id) => document.getElementById(id);
const format = (n) => n.toLocaleString("en-US");
const metrics = {
  ndcg: [
    "Ranking quality",
    "NDCG",
    "NDCG rewards relevant songs near the top. Higher scores mean a better match to what listeners played.",
  ],
  artists: [
    "Artist coverage",
    "Artists",
    "Share of all training artists who appeared at least once in the recommendations. Higher means a wider reach.",
  ],
  gini: [
    "Exposure Gini",
    "Gini",
    "Lower scores mean more even exposure. A score near 1 means a few artists received most of the visibility.",
  ],
  tail: [
    "Long-tail exposure",
    "Tail share",
    "Share of rank-weighted visibility going to artists outside the most played fifth of the training catalogue.",
  ],
  recall: [
    "Recall",
    "Recall",
    "Average share of each listener’s eligible targets found in their list. Higher is better.",
  ],
  hit: [
    "Hit rate",
    "Hit rate",
    "Share of lists containing at least one relevant song.",
  ],
  catalog: [
    "Track coverage",
    "Tracks",
    "Share of the training catalogue recommended at least once.",
  ],
  diversity: [
    "Artist diversity",
    "Diversity",
    "Average share of song pairs within each list that come from different artists.",
  ],
};
const percent = (key) => !["ndcg", "gini"].includes(key);
const show = (v, key) =>
  percent(key) ? (v * 100).toFixed(2) + "%" : v.toFixed(5);
const taskName = (task) =>
  task === "next"
    ? "Next track"
    : task === "discovery"
      ? "Discovery"
      : "Cold start · " + task.slice(5);
const intro = (task) =>
  task === "next"
    ? "Predict the first play in the test window, including repeats."
    : task === "discovery"
      ? "Find unheard tracks among the first 20 test plays."
      : "Predict the next play for a new listener after " +
        task.slice(5) +
        " matched " +
        (task === "cold-1" ? "play." : "plays.");
const list = (items, fn) => items.map(fn).join("");
const keys = Object.keys(metrics);
const variants = (name) => /^(No |Adaptive|Strength )/.test(name);
function finding(a, b) {
  const d = a.ndcg - b.ndcg,
    g = a.gini - b.gini;
  const quality =
    d === 0
      ? a.ndcg === 0
        ? "Neither ranking found a relevant track"
        : "Ranking quality stayed the same"
      : b.ndcg === 0
        ? "NDCG rose from zero to " + show(a.ndcg, "ndcg")
        : "NDCG " +
          (d > 0 ? "rose " : "fell ") +
          ((100 * Math.abs(d)) / b.ndcg).toFixed(2) +
          "%";
  const exposure =
    Math.abs(g) < 0.000005
      ? "Exposure Gini changed by less than 0.000005."
      : "Exposure Gini " +
        (g < 0 ? "fell " : "rose ") +
        Math.abs(g).toFixed(5) +
        ", so visibility was " +
        (g < 0 ? "more even." : "more concentrated.");
  const delta = (a.artists - b.artists) * 100;
  const reach =
    Math.abs(delta) < 0.005
      ? ""
      : "Artist coverage " +
        (delta > 0 ? "rose " : "fell ") +
        Math.abs(delta).toFixed(2) +
        " percentage points. ";
  return reach + quality + ". " + exposure;
}
function draw(data) {
  const { stats, rows, sample, seeds } = data;
  let task = "next";
  function order(task) {
    if (task === "next") return 0;
    if (task === "discovery") return 1;
    return 1 + Number(task.slice(5));
  }
  const tasks = [...new Set(rows.map((r) => r.task))].sort(
    (a, b) => order(a) - order(b),
  );
  byId("stats").innerHTML = list(
    [
      [stats.training_after, "training plays"],
      [stats.listeners, "listeners"],
      [stats.tracks, "tracks"],
    ],
    ([v, k]) => "<span><b>" + format(v) + "</b> " + k + "</span>",
  );
  byId("metric").innerHTML = list(
    keys,
    (k) => '<option value="' + k + '">' + metrics[k][0] + "</option>",
  );
  const cold = tasks.filter((t) => t.startsWith("cold-"));
  const sections = tasks.filter((t) => !cold.includes(t));
  if (cold.length) sections.push("cold");
  byId("prefix").innerHTML = list(
    cold,
    (t) =>
      '<option value="' +
      t +
      '">' +
      t.slice(5) +
      (t === "cold-1" ? " prior play" : " prior plays") +
      "</option>",
  );
  byId("tasks").innerHTML = list(
    sections,
    (t) =>
      '<button data-task="' +
      t +
      '">' +
      (t === "cold" ? "Cold start" : taskName(t)) +
      "</button>",
  );
  byId("version").textContent =
    (sample ? "Sample" : "Full study") +
    " · " +
    data.revision +
    " · Seed" +
    (sample ? " " : "s ") +
    seeds.join(", ");
  byId("split").textContent =
    "We split " +
    format(stats.unique_events) +
    " listening events by time into training, validation and test windows at the 70th and 85th percentiles. Only the first window trains the models. " +
    (sample
      ? "This sample uses listener IDs up to 100."
      : "The final evaluation excludes IDs up to 100 because we reviewed them in a pilot.");
  byId("blend").textContent =
    "The hybrid considers popularity, item similarity, metadata and scores from BPR and LightGCN" +
    (sample ? "." : " with recent artist preferences and track transitions.") +
    " For both warm tasks, validation gave 90% of the weight to the transition and artist channel across all three seeds.";
  byId("adjust").textContent =
    "FairRank discounts prior artist exposure, rewards novelty and limits repeated artists. Each promoted track must score at least 70% of the best remaining track. Exposure counts higher positions more heavily.";
  byId("caveat").textContent =
    "Even after reordering, most visibility goes to a small fraction of artists. The validation rule seeks the lowest exposure Gini while retaining at least 97% of hybrid NDCG at 10. It can select zero adjustment. This target carries no test guarantee. Exposure counts positions in recommendation lists. It cannot tell us whether people listened. Listeners without a matched history or target are excluded, which can favour familiar music. " +
    (sample
      ? "These pilot results are exploratory."
      : "Seed variation reflects different initialisations and listener orders on the same data. It does not estimate uncertainty across populations.");
  function update() {
    const k = Number(byId("cut").value),
      key = byId("metric").value;
    const group = rows.filter((r) => r.k === k && r.task === task);
    const a = group.find((r) => r.model === byId("compare").value),
      b = group.find((r) => r.model === "Hybrid");
    document
      .querySelectorAll("[data-task]")
      .forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.task === (cold.includes(task) ? "cold" : task)),
        ),
      );
    byId("prefix").hidden = !cold.includes(task);
    byId("population").innerHTML =
      "<strong>" +
      a.n +
      " of " +
      a.queries +
      " test listeners eligible.</strong> " +
      intro(task);
    byId("summary").textContent = [
      sample ? "Pilot data only." : "",
      a.n < 30
        ? "Fewer than 30 eligible listeners. Treat this comparison as exploratory."
        : "",
      a.ndcg === 0 && b.ndcg === 0
        ? "Both rankings missed all eligible targets at this cutoff. Relevance retention cannot be assessed."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    byId("chartTitle").textContent = metrics[key][0] + " at " + k;
    byId("definition").textContent = metrics[key][2];
    const visible = group
      .filter((r) => byId("all").checked || r === a || !variants(r.model))
      .sort((a, b) => (key === "gini" ? 1 : -1) * (a[key] - b[key]));
    const max = Math.max(...visible.map((r) => r[key])) || 1;
    const step = 10 ** (Math.floor(Math.log10(max)) - 1);
    const end = Math.min(1, Math.ceil(max / step) * step);
    byId("bars").innerHTML = list(
      visible,
      (r) =>
        '<div class="bar ' +
        (r === a ? "current" : r === b ? "baseline" : "") +
        '"><span>' +
        r.model +
        '</span><div class="rail"><i style="width:' +
        (r[key] / end) * 100 +
        '%"></i></div><span>' +
        show(r[key], key) +
        "</span></div>",
    );
    byId("scale").innerHTML =
      "<div>" +
      list(
        [0, 0.5, 1],
        (v) =>
          "<span>" +
          Number((v * end * (percent(key) ? 100 : 1)).toPrecision(3)) +
          (percent(key) ? "%" : "") +
          "</span>",
      ) +
      "</div>";
    byId("spread").textContent = sample
      ? "Single seed"
      : "Mean across " + seeds.length + " seeds";
    byId("finding").textContent = finding(a, b);
    byId("comp").innerHTML =
      '<div class="legend"><span></span><span>Hybrid</span><b>' +
      a.model.replace("Strength ", "λ = ") +
      "</b></div>" +
      list(
        ["ndcg", "gini", "artists", "tail", "recall"],
        (m) =>
          '<div class="stat"><span>' +
          metrics[m][1] +
          "</span><span>" +
          show(b[m], m) +
          "</span><b>" +
          show(a[m], m) +
          "</b></div>",
      );
    byId("note").textContent =
      (a.model === "FairRank"
        ? "Validation selects the adjustment separately for each seed."
        : a.model === "Allocation"
          ? "Allocation assigns tracks in rounds, then fills remaining slots by relevance."
          : a.model === "Adaptive"
            ? "The exposure penalty changes with the listener’s historical share of popular artists."
            : "This fixed penalty is an experimental setting. The novelty bonus and artist repetition penalty are also active.") +
      " Both rankings share a shortlist. The hybrid uses relevance alone.";
    document.querySelector("#table table").innerHTML =
      "<thead><tr><th>Model</th>" +
      list(keys, (m) => "<th>" + metrics[m][1] + "</th>") +
      "</tr></thead><tbody>" +
      list(
        group,
        (r) =>
          "<tr><td>" +
          r.model +
          "</td>" +
          list(
            keys,
            (m) =>
              "<td>" +
              show(r[m], m) +
              (sample ? "" : " ± " + show(r[m + "_sd"], m)) +
              "</td>",
          ) +
          "</tr>",
      ) +
      "</tbody>";
    document.querySelector("#table summary").textContent = sample
      ? "All model scores"
      : "All model scores · mean ± sample standard deviation";
  }
  byId("tasks").onclick = (e) => {
    if (e.target.dataset.task) {
      task =
        e.target.dataset.task === "cold"
          ? byId("prefix").value
          : e.target.dataset.task;
      update();
    }
  };
  byId("prefix").onchange = (e) => {
    task = e.target.value;
    update();
  };
  for (const id of ["cut", "metric", "all", "compare"])
    byId(id).onchange = update;
  update();
  if (location.hash === "#results")
    requestAnimationFrame(() => byId("results").scrollIntoView());
  byId("status").hidden = true;
  byId("results").hidden = false;
}
document.querySelector(".wave").innerHTML = list(
  [
    7, 15, 24, 13, 26, 43, 71, 31, 50, 29, 12, 21, 45, 68, 47, 28, 53, 36, 20,
    8,
  ],
  (h) => '<i style="height:' + h + '%"></i>',
);
fetch("./results.json")
  .then((r) => {
    if (!r.ok) throw Error();
    return r.json();
  })
  .then(draw)
  .catch(() => {
    byId("status").textContent =
      "Results could not load. Refresh this page to retry.";
  });
