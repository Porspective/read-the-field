"use strict";
const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString("en-US");
const pct = (x) => (x * 100).toFixed(1) + "%";
const put = (id, text) => ($(id).textContent = text);
let worker,
  seasonData,
  report,
  missIndex = 0;
function runSeason() {
  const year = +$("season").value;
  worker?.terminate();
  $("busy").hidden = false;
  $("findings").hidden = true;
  put("busy", "Scoring " + year + " in this browser…");
  seasonData = null;
  const fail = () =>
    put(
      "busy",
      "Couldn’t load the play data. Check your connection and run again.",
    );
  try {
    worker = new Worker("lab-worker.js");
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.error) return fail();
      seasonData = data;
      render();
    };
    worker.postMessage(year);
  } catch {
    fail();
  }
}
function line(id, values, fill) {
  const div = document.createElement("div");
  div.className = "line data" + (id === "calibration" ? " calibration" : "");
  for (const label of values) {
    const x = document.createElement("span");
    x.textContent = label;
    div.append(x);
  }
  if (fill !== undefined) {
    const bar = document.createElement("i");
    bar.style.width = pct(fill);
    div.append(bar);
  }
  $(id).append(div);
}
function render() {
  const min = +$("minimum").value;
  put("cutoff", min + "%");
  if (!seasonData) return;
  report = Bench.summarize(seasonData.rows, +$("down").value, min / 100);
  const { eligible, subset, games, stats, ci, bins, misses } = report;
  const n = subset.length;
  $("busy").hidden = !!n;
  $("findings").hidden = !n;
  if (!n) {
    put("busy", "No plays at this confidence. Lower the threshold.");
    return;
  }
  put("accuracy", pct(stats[0].correct / n));
  put("hits", num(stats[0].correct) + " of " + num(n) + " correct");
  put("coverage", pct(n / eligible) + " of " + num(eligible) + " plays kept");
  $("bars").replaceChildren();
  [
    "Boosted trees",
    "Previous model",
    "Trees without alignment",
    "Always dropback",
  ].forEach((label, i) => {
    const rate = stats[i].correct / n;
    line("bars", [label, pct(rate), (stats[i].brier / n).toFixed(4)], rate);
  });
  const delta = stats[0].correct - stats[1].correct;
  put(
    "delta",
    delta === 0
      ? "Same number correct"
      : num(Math.abs(delta)) +
          (delta > 0 ? " more" : " fewer") +
          " correct calls",
  );
  const signed = (v) => (v > 0 ? "+" : "") + v.toFixed(2);
  put(
    "uncertainty",
    signed((100 * delta) / n) +
      " percentage points across " +
      num(games) +
      " games. " +
      (ci
        ? "95% game bootstrap interval from " +
          signed(ci[0]) +
          " to " +
          signed(ci[1]) +
          " points."
        : "Too few games for an interval.") +
      (min > 50 ? " The boosted model chooses which plays to keep." : ""),
  );
  $("calibration").replaceChildren();
  for (const bin of bins)
    if (bin.n)
      line("calibration", [
        num(bin.n),
        pct(bin.total / bin.n),
        pct(bin.correct / bin.n),
      ]);
  const year = +$("season").value;
  put(
    "split",
    "Trained on " +
      num(seasonData.train) +
      " snaps from " +
      (year === 2025 ? "2023–24" : "2023") +
      ". Tested on " +
      num(seasonData.rows.length) +
      " eligible snaps from " +
      year +
      ".",
  );
  missIndex = 0;
  $("missTitle").closest(".miss").hidden = !misses.length;
  if (misses.length) showMiss();
}
function showMiss() {
  const { s, p } = report.misses[missIndex],
    { games, teams } = seasonData;
  const flag = s[10] ? "Shotgun" : "Under center";
  const clock =
    Math.floor(s[8] / 60) + ":" + String(s[8] % 60).padStart(2, "0");
  const ordinal = ["", "1st", "2nd", "3rd", "4th"][s[4]];
  put(
    "missTitle",
    "Most confident misses · " +
      num(missIndex + 1) +
      " / " +
      num(report.misses.length),
  );
  put(
    "matchup",
    teams[s[2]] +
      " vs " +
      teams[s[3]] +
      " · " +
      ordinal +
      " & " +
      (s[5] === s[6] ? "goal" : s[5]),
  );
  put(
    "scenario",
    flag +
      " · " +
      s[6] +
      " yd to goal · Q" +
      s[7] +
      " " +
      clock +
      " · " +
      (s[9] === 0
        ? "Tied"
        : teams[s[2]] + (s[9] > 0 ? " up " : " down ") + Math.abs(s[9])),
  );
  put("reference", games[s[0]][0] + " · Play " + s[1]);
  put(
    "wrong",
    "Predicted " +
      (p[0] >= 0.5 ? "dropback" : "run") +
      " · " +
      pct(Math.max(p[0], 1 - p[0])),
  );
  put("truth", "Actual " + (s[11] ? "dropback" : "run"));
  $("nextMiss").disabled = report.misses.length < 2;
}
$("nextMiss").onclick = () => {
  missIndex = (missIndex + 1) % report.misses.length;
  showMiss();
};
$("csv").onclick = () => {
  const lines = [
    "game_id,play_id,offense,defense,down,to_go,yards_to_goal,quarter,seconds,lead,shotgun,actual_dropback,model_p_dropback,previous_p_dropback,masked_p_dropback,training_p_dropback",
  ];
  for (const { s, p } of report.subset)
    lines.push(
      [
        seasonData.games[s[0]][0],
        s[1],
        seasonData.teams[s[2]],
        seasonData.teams[s[3]],
        ...s.slice(4),
        ...p,
      ].join(","),
    );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([lines.join("\n") + "\n"], { type: "text/csv" }),
  );
  link.download = "read-the-field-" + $("season").value + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
};
$("season").onchange = $("rerun").onclick = runSeason;
$("down").onchange = $("minimum").oninput = render;
function navigate() {
  const tracking = location.hash === "#tracking";
  $("modelPane").hidden = tracking;
  $("trackPane").hidden = !tracking;
  put(
    "heading",
    tracking ? "Can it find them again?" : "How often is it right?",
  );
  $(tracking ? "modelLink" : "trackLink").removeAttribute("aria-current");
  $(tracking ? "trackLink" : "modelLink").setAttribute("aria-current", "page");
  if (tracking) startTrial();
  else if (!worker) runSeason();
}
window.addEventListener("hashchange", navigate);
window.addEventListener("DOMContentLoaded", navigate);
