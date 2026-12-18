// Chart labels belong to the answer key. Keep them out of all prediction inputs.
const Coverage = (() => {
  const names = {
    0: "Cover 0",
    1: "Cover 1",
    M: "2-Man",
    2: "Cover 2",
    3: "Cover 3",
    4: "Cover 4",
    6: "Cover 6",
    9: "Cover 9",
    C: "Combo",
    B: "Blown coverage",
  };
  const basic = ["0", "1", "M", "2", "3", "4"];
  const eligible = (code) => basic.includes(code);
  let source;
  async function load() {
    if (!source)
      source = fetch("coverage-index.json")
        .then((r) => {
          if (!r.ok) throw Error("Chart data unavailable");
          return r.json();
        })
        .catch((e) => {
          source = null;
          throw e;
        });
    return source;
  }
  function lookup(data, db, index) {
    const s = db?.snaps?.[index];
    if (!s || !s[11]) return null;
    const game = db.games[s[0]][0],
      record = data[game]?.[s[1]];
    if (
      !record ||
      record[2] !== db.teams[s[3]] ||
      !Object.hasOwn(names, record[0])
    )
      return null;
    return {
      game,
      pid: s[1],
      code: record[0],
      rush: record[1],
      key: game + ":" + s[1],
    };
  }
  function history(data, { game, pid, def }) {
    const counts = {};
    let total = 0;
    for (const [play, [code, , team]] of Object.entries(data[game] || {})) {
      if (team !== def || Number(play) >= pid) continue;
      counts[code] = (counts[code] || 0) + 1;
      total++;
    }
    return { counts, total };
  }
  function clear(el) {
    el.hidden = true;
    el.replaceChildren();
    el.removeAttribute("data-record");
  }
  async function report(el, db, index) {
    clear(el);
    if (index == null || !db.snaps[index]?.[11]) return;
    const marker = String(index);
    el.dataset.record = marker;
    try {
      const found = lookup(await load(), db, index);
      if (!found || el.dataset.record !== marker) return;
      const note = document.createElement("span");
      note.textContent =
        "Possible log match · " +
        db.teams[db.snaps[index][3]] +
        " · " +
        names[found.code] +
        (found.rush == null ? "" : " · " + found.rush + " rushers");
      const link = document.createElement("a");
      link.href = eligible(found.code)
        ? "defense.html?play=" + encodeURIComponent(found.key)
        : "defense.html";
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = eligible(found.code)
        ? "Practice this coverage →"
        : "Play defense →";
      const credit = document.createElement("small");
      credit.textContent = "FTN Data via nflverse · CC BY-SA 4.0";
      el.replaceChildren(note, link, credit);
      el.hidden = false;
    } catch {
      /* A missing chart should never interrupt film review. */
    }
  }
  function switchSide(el, id) {
    clear(el);
    const link = document.createElement("a");
    link.href = "defense.html?clip=" + encodeURIComponent(id);
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Play defense on this snap →";
    el.replaceChildren(link);
    el.hidden = false;
  }
  return {
    names,
    basic,
    eligible,
    load,
    lookup,
    history,
    report,
    clear,
    switchSide,
  };
})();
if (typeof module !== "undefined") module.exports = Coverage;
