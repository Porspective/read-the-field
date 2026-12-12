"use strict";
// All earlier SMU third downs in the sample game, excluding penalties with no play.
// Source: SMU game book linked below the video. No outcome from the featured snap.
(function () {
  const byId = (id) => document.getElementById(id);
  const panel = byId("nflPanel");
  panel.ontoggle = () => {
    if (!panel.open || byId("modelSlot").firstChild) return;
    const frame = document.createElement("iframe");
    frame.title = "NFL run or dropback prediction";
    frame.src = "predict.html?panel=1";
    frame.onload = () => {
      const body = frame.contentDocument?.body;
      if (body)
        new ResizeObserver(() => {
          if (body.offsetHeight)
            frame.style.height = body.offsetHeight + 3 + "px";
        }).observe(body);
    };
    byId("modelSlot").append(frame);
  };
  const example = [
    ["Q1 14:00", 7, "Short right"],
    ["Q1 1:29", 24, "Short right"],
    ["Q2 10:59", 6, "Short right"],
    ["Q2 5:17", 7, "Short middle"],
    ["Q2 0:55", 1, "Run middle"],
    ["Q3 9:15", 4, "Short left"],
    ["Q3 7:19", 8, "Short right"],
    ["Q3 4:30", 6, "Short right"],
    ["Q3 3:34", 7, "Short middle"],
    ["Q3 1:35", 7, "Run middle"],
    ["Q4 13:18", 2, "Run right"],
  ];
  const table = byId("filmExamples");
  function row(parent, cells, match = false) {
    const line = document.createElement("div");
    line.className = "snapline";
    if (match) line.classList.add("similar");
    for (const v of cells) {
      const text = document.createElement("span");
      text.textContent = v;
      line.append(text);
    }
    parent.append(line);
  }
  const near = example.filter(([, y]) => Math.abs(y - 6) <= 2);
  const passes = near.filter((r) => !r[2].startsWith("Run"));
  byId("filmRead").textContent =
    "Lean pass · " +
    passes.length +
    " of " +
    near.length +
    " earlier third downs with 4–8 yards to go.";
  byId("filmSide").textContent =
    passes.filter((r) => r[2] === "Short right").length +
    " of those " +
    passes.length +
    " passes went short right. Small sample from this game only.";
  for (const [t, y, c] of example)
    row(table, [t, "3rd & " + y, c], Math.abs(y - 6) <= 2);
  const key = "rtf.calls.v1";
  let log = [],
    canSave = true;
  const status = byId("callNote");
  function volatile() {
    canSave = false;
    status.textContent =
      "Browser storage unavailable. New entries stay in this tab until reload.";
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "[]");
    if (
      !Array.isArray(saved) ||
      !saved.every(
        (s) =>
          s &&
          typeof s.team === "string" &&
          typeof s.kind === "string" &&
          Number.isInteger(s.yards) &&
          Number.isInteger(s.down),
      )
    )
      throw new Error();
    log = saved;
  } catch {
    volatile();
  }
  const team = () => byId("callName").value.trim().toUpperCase();
  const down = () => Number(byId("callDown").value);
  const distance = () => Number(byId("callYards").value);
  const form = byId("localBoard");
  const owned = () => log.filter((r) => r.team === team());
  function render() {
    const all = owned(),
      n = distance(),
      d = down();
    const same = all.filter((r) => r.down === d && Math.abs(r.yards - n) <= 2);
    const pass = same.filter((r) => r.kind === "Dropback").length;
    const table = byId("myCalls");
    table.replaceChildren();
    byId("undoCall").disabled = !all.length;
    byId("lastCalls").textContent = "Recent calls · " + all.length + " logged";
    for (const s of all.slice(-8).reverse())
      row(
        table,
        [
          s.team,
          ["", "1st", "2nd", "3rd", "4th"][s.down] + " & " + s.yards,
          s.kind,
        ],
        same.includes(s),
      );
    byId("localPick").textContent = !team()
      ? "Enter the offense to start a team history."
      : !form.checkValidity()
        ? "Enter 1–99 yards."
        : !same.length
          ? "No similar snaps yet. Log the actual call after the play."
          : (same.length < 3
              ? "Small sample"
              : pass * 2 === same.length
                ? "Even split"
                : "Lean " + (pass * 2 > same.length ? "dropback" : "run")) +
            " · " +
            pass +
            " dropbacks in " +
            same.length +
            " similar snaps.";
  }
  function save() {
    if (canSave)
      try {
        localStorage.setItem(key, JSON.stringify(log));
        status.textContent = "Saved in this browser only.";
      } catch {
        volatile();
      }
    render();
  }
  form.oninput = render;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!team() || !e.submitter || !e.submitter.value) return;
    log.push({
      team: team(),
      down: down(),
      yards: distance(),
      kind: e.submitter.value,
    });
    save();
  };
  byId("undoCall").onclick = () => {
    const i = log.findLastIndex((r) => r.team === team());
    if (i >= 0) {
      log.splice(i, 1);
      save();
    }
  };
  render();
})();
