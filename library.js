"use strict";
const FilmLibrary = (() => {
  const id = (n) => document.getElementById(n);
  const clips = [
    {
      key: "buffalo",
      title: "Bills at Bears",
      label: "NFL · 4th & 1",
      name: "BUF at CHI · 2021 preseason",
      source: "Devin_Singletary_touchdown_(51394753691).webm",
      author: "Ryan Dickey",
      license: "by/2.0",
      cut: 2.65,
      reveal: 9,
      actual: "Run",
      result: "Singletary · 14-yard TD",
      mark: [445, 246],
    },
    {
      key: "singletary",
      title: "Singletary",
      label: "NFL · TD run",
      name: "Bills at Bears · 14-yard TD",
      mark: [536, 244],
      focus: {
        name: "Devin Singletary",
        number: "26",
        team: "BUF",
        position: "RB",
        scaleHint: 62,
      },
      source: "Devin_Singletary_touchdown_(51394753691).webm",
      author: "Ryan Dickey",
      license: "by/2.0",
    },
    {
      key: "naples",
      title: "Naples",
      label: "High school",
      name: "Naples · High school football",
      mark: [648, 170],
      focus: { name: "Ball carrier", number: "4", scaleHint: 155 },
      source:
        "https://www.dvidshub.net/video/939802/afn-naples-naples-middle-high-school-football-b-roll",
      author: "Caleb Foote / AFN Naples",
      rights: "Public domain · Use conditions",
      terms: "https://www.dvidshub.net/about/copyright",
    },
    {
      key: "series",
      title: "Auto game",
      label: "2 plays + replay",
      name: "Practice · Automatic breakdown",
      author: "Jaxon Matthew Willis",
      source:
        "https://www.pexels.com/video/football-from-a-drone-s-perspective-17879644/",
      series: true,
      overhead: true,
    },
    {
      key: "wide",
      title: "All 22",
      label: "Drone · Wide",
      name: "All 22 · Overhead practice",
      author: "Jaxon Matthew Willis",
      source:
        "https://www.pexels.com/video/football-from-a-drone-s-perspective-17879644/",
      overhead: true,
    },
    {
      key: "aerial",
      title: "Inside run",
      label: "Drone · Tight",
      name: "Inside run · Overhead practice",
      author: "Jaxon Matthew Willis",
      source: "https://www.pexels.com/video/drone-football-practice-18450900/",
      overhead: true,
    },
    {
      key: "bethel",
      title: "Justin Bethel",
      label: "ATL · Defense",
      name: "Atlanta · Team drill",
      source: "Justin_Bethel_interception_from_minicamp_day_3.webm",
      cut: 0.35,
      reveal: 5.25,
      actual: "Dropback",
      result: "Bethel · Interception",
      mark: [461, 102],
    },
    {
      key: "ridley",
      title: "Calvin Ridley",
      label: "ATL · Route",
      name: "Atlanta · Receiver drill",
      source: "Minicamp_day_1_highlights_of_WR_Calvin_Ridley.webm",
      mark: [270, 56],
    },
    {
      key: "saubert",
      title: "Eric Saubert",
      label: "ATL · Coverage",
      name: "Atlanta · Tight end drill",
      source: "Minicamp_day_1_highlights_of_TE_Eric_Saubert.webm",
      mark: [478, 145],
    },
    {
      key: "smu",
      title: "SMU vs LOU",
      label: "NCAA · Guided",
      name: "SMU vs Louisville · 2025",
      source:
        "Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm",
      author: "OutlawRun",
      license: "by-sa/4.0",
      cut: 0.8,
      reveal: 3.4,
      actual: "Dropback",
      result: "Jennings to Knight · TD",
    },
    {
      key: "ucf",
      title: "UCF vs FAU",
      label: "NCAA · Night",
      name: "UCF vs FAU · 2018",
      source: "Milton_Touchdown_Pass_to_Davis.webm",
      author: "Flickr 127662106@N04",
      license: "by-sa/2.0",
      cut: 0.6,
      reveal: 5.5,
      actual: "Dropback",
      result: "Milton to Davis · TD",
      mark: [324, 290],
    },
  ];
  const reel = id("reel"),
    pick = id("callPlay");
  let current = null,
    choice = null,
    last = "",
    raw = false;
  function link(text, href) {
    const a = document.createElement("a");
    a.textContent = text;
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  for (const c of clips) {
    if (c.terms) c.src = c.source;
    else if (c.overhead) {
      c.src = c.source;
      c.rights = "Pexels License";
      c.terms = "https://www.pexels.com/license/";
    } else {
      c.author ||= "Atlanta Falcons";
      c.license ||= "by/3.0";
      c.rights = "CC " + c.license.replace("/", " ").toUpperCase();
      c.src = "https://commons.wikimedia.org/wiki/File:" + c.source;
      c.terms = "https://creativecommons.org/licenses/" + c.license + "/";
    }
    c.video = c.key === "smu" ? "sample.webm" : "clips/" + c.key + ".webm";
    const b = document.createElement("button");
    b.dataset.clip = c.key;
    b.innerHTML =
      '<img alt="" src="clips/' +
      c.key +
      '.jpg"><span><small>' +
      c.label +
      "</small>" +
      c.title +
      "</span>";
    b.onclick = () => {
      openFilm(null, false, c);
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    reel.append(b);
  }
  function select(c = null, unmarked = false) {
    current = c;
    choice = null;
    last = "";
    raw = unmarked;
    for (const b of reel.children)
      b.setAttribute("aria-pressed", b.dataset.clip === c?.key);
    const credit = id("credit");
    credit.replaceChildren();
    if (c) {
      credit.append(
        link(c.author, c.src),
        " · Edited, muted · ",
        link(c.rights, c.terms),
      );
      if (c.focus)
        credit.append(
          " · Opening mark and jersey label supplied. Movement tracked from video.",
        );
      if (c.key === "naples")
        credit.append(
          " The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.",
        );
      if (c.series)
        credit.append(
          " · ",
          link(
            "Second practice clip",
            clips.find((x) => x.key === "aerial").src,
          ),
        );
      if (c.key === "buffalo")
        credit.append(
          " · ",
          link(
            "NFL game book",
            "https://static.www.nfl.com/image/upload/v1677629326/gamecenter/55d0de4f-ca11-11eb-a5bf-7852384af74d.pdf#page=11",
          ),
        );
    }
    const url = new URL(location.href);
    url.searchParams.delete("auto");
    if (c && c.key !== "buffalo") url.searchParams.set("clip", c.key);
    else url.searchParams.delete("clip");
    if (raw) url.searchParams.set("auto", "1");
    history.replaceState(null, "", url);
    if (!c) {
      id("broadcastList").hidden = true;
      id("broadcasts").setAttribute("aria-expanded", "false");
      id("broadcasts").firstElementChild.textContent = "＋";
    }
    id("sourceLabel").textContent = c?.name || "Your film";
    pick.hidden = true;
    FilmModel.select(c?.key, raw);
  }
  function initial() {
    const params = new URLSearchParams(location.search),
      auto = params.get("auto") === "1";
    const c =
      clips.find((c) => c.key === params.get("clip")) ||
      (auto ? clips.find((c) => c.key === "smu") : clips[0]);
    openFilm(null, auto && (c.key === "smu" || !!c.focus), c);
    if (location.hash === "#predict")
      window.addEventListener("load", () => id("predict").scrollIntoView(), {
        once: true,
      });
  }
  function sync(pinned) {
    const c = current;
    const canGuess = c?.actual && !raw && !pinned;
    id("plainModel").hidden = !!canGuess;
    pick.hidden = !canGuess;
    if (!canGuess) return null;
    const result = stamp >= c.reveal,
      locked = stamp >= c.cut || !!choice;
    const state = [result, locked, choice].join("|");
    if (state !== last) {
      last = state;
      id("yourPick").textContent = result
        ? (choice ? (choice === c.actual ? "Correct · " : "Miss · ") : "") +
          c.result
        : choice
          ? "Your call · " + choice
          : locked
            ? "Watch the play"
            : "Your call";
      for (const b of pick.querySelectorAll("button")) b.hidden = locked;
      pick.querySelector("a").textContent =
        c.key === "buffalo" ? "See model ↓" : "NFL history ↓";
    }
    return result;
  }
  for (const b of pick.querySelectorAll("button"))
    b.onclick = () => {
      if (!ready || !current || choice || stamp >= current.cut) return;
      choice = b.dataset.choice;
      draw();
      if (mode === "idle") run("play");
    };
  id("broadcasts").onclick = () => {
    const list = id("broadcastList");
    list.hidden = !list.hidden;
    if (!list.hidden && ready && !stream) pause();
    id("broadcasts").setAttribute("aria-expanded", !list.hidden);
    id("broadcasts").firstElementChild.textContent = list.hidden ? "＋" : "−";
  };
  id("shareReplay").onclick = () => {
    if (stream) id("watch").scrollIntoView();
    else if (navigator.mediaDevices?.getDisplayMedia) connect(false);
    else
      id("shareReplay").textContent = "Use a desktop browser for tab sharing";
  };
  for (const a of document.querySelectorAll('a[href="#predict"]'))
    a.addEventListener("click", () => {
      if (ready && !stream) pause();
      id("scout").open = false;
    });
  return {
    initial,
    select,
    sync,
    get current() {
      return current;
    },
    get guided() {
      return clips.find((c) => c.key === "smu");
    },
    get paused() {
      return !!current && !raw && !current.series;
    },
  };
})();
