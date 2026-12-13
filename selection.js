"use strict";
// Input and rendered targets use the same unzoomed frame coordinates.
const Pick = (() => {
  let moving = false,
    undo = null,
    targets = [],
    message = "",
    armed = null;
  function reset() {
    moving = false;
    undo = armed = null;
    targets = [];
    message = "";
  }
  function hit(x, y) {
    const scale = view.width / Math.max(1, view.clientWidth) / crop.z;
    const label = targets.findLast(
      (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
    );
    // Dense lineups can put the selected caption over another target.
    let nearest = null,
      best = Infinity;
    for (const a of players) {
      const p = positionAt(a);
      if (!p || !visible(a)) continue;
      const dx = x - p.x,
        dy = y - p.y;
      const reach = a.small ? 10 : 15;
      const radius = Math.max(reach, Math.min(28, 12 * scale));
      const high =
        a.style === "arrow"
          ? 30
          : a.style === "focus"
            ? Math.min(17, 11 * scale)
            : 0;
      const low = overheadView
        ? 0
        : a.style === "spot"
          ? a.small
            ? 27
            : 49
          : a.style === "box"
            ? 36
            : 0;
      const d = Math.hypot(dx, dy - clamp(dy, -high, low));
      const torso =
        !overheadView &&
        dy > 0 &&
        dy < Math.min(82, (a.auto?.height || 58) * 0.85) &&
        Math.abs(dx) <= reach;
      if (d > radius && !torso) continue;
      const cost = d <= radius ? d : radius + 0.2 * dy + Math.abs(dx);
      if (cost < best) {
        best = cost;
        nearest = a;
      }
    }
    return best <= 10 ? nearest : label?.a || nearest;
  }
  function status() {
    const bar = $("pickBar");
    bar.hidden = !ready || endedFeed || inking;
    if (bar.hidden) return;
    const text = moving
      ? "Tap the new helmet position"
      : selected.lost && !current()
        ? "Lost sight · Move to mark again"
        : message ||
          (!current()
            ? "Tap a helmet to start"
            : "Tap a marker to select or a free helmet to track");
    if ($("pickHint").textContent !== text) $("pickHint").textContent = text;
    if ($("pickName").textContent !== selected.name)
      $("pickName").textContent = selected.name;
    setPressed("onlyPick", $("solo").checked);
    setPressed("movePick", moving);
    const textMove = moving ? "Cancel" : "Move";
    if ($("movePick").textContent !== textMove)
      $("movePick").textContent = textMove;
    $("undoPick").disabled = !undo || mode !== "idle" || !!stream;
    $("undoPick").hidden = !!stream;
  }
  function focus(a) {
    AutoFilm.cancelStart();
    moving = false;
    a.chosen = true;
    message = positionAt(a)
      ? "Selected · Use Solo to isolate"
      : "Use Move to mark this player";
    choose(a);
  }
  function save(a, added = false) {
    if (stream || mode !== "idle") {
      undo = null;
      return;
    }
    undo = {
      a,
      added,
      prev: selected,
      restart: a.restart,
      ticket: a.ticket,
      jersey: a.jersey,
      votes: a.votes,
      overheadSide: a.overheadSide,
      overheadInk: a.overheadInk,
      points: a.points,
      auto: a.auto,
      scaleHint: a.scaleHint,
      lost: a.lost,
      chosen: a.chosen,
      edited: a.edited,
      visible: a.visible,
      model: a.model,
      armed,
    };
  }
  function tap(e) {
    if (!ready || inking || endedFeed) return;
    if (v.seeking) {
      message = "Frame loading · tap again when ready";
      status();
      return;
    }
    const [x, y] = inkPoint(e);
    const found = !moving && hit(x, y);
    if (found) {
      focus(found);
      return;
    }
    if (!stream && mode !== "idle") pause();
    let a = selected,
      added = false;
    if (!moving && a.points.length) {
      const empty = players.find((p) => !p.points.length && !p.edited);
      // Never silently overwrite an edited player, a previously chosen
      // target, or an automatic path that has later footage.
      const vacant = players
        .filter(
          (p) =>
            p.auto &&
            !p.edited &&
            !p.chosen &&
            !(p.points.at(-1)?.t > stamp + 0.001),
        )
        .sort(
          (a, b) =>
            Number(!!positionAt(a)) - Number(!!positionAt(b)) ||
            Number(a === selected) - Number(b === selected),
        );
      if (empty) a = empty;
      else if (players.length < Vision.capacity) {
        const i = players.length;
        a = player("Player " + (i + 1), "", "", "", i);
        players.push(a);
        added = true;
      } else if (vacant.length) a = vacant[0];
      else {
        message = "22 tracks full · select one and use Move";
        status();
        return;
      }
    }
    save(a, added);
    moving = false;
    choose(a);
    mark(x, y);
  }
  function marked(a) {
    moving = false;
    a.chosen = true;
    armed = a;
    message = stream ? "Following your mark" : "Marked · press Play to track";
  }
  function setup() {
    $("movePick").onclick = () => {
      if (!stream && mode !== "idle") pause();
      AutoFilm.cancelStart();
      moving = !moving;
      message = "";
      status();
    };
    $("onlyPick").onclick = () => {
      $("solo").checked = !$("solo").checked;
      message = $("solo").checked
        ? "Showing only this player"
        : "Showing all visible players";
      $("solo").onchange();
    };
    $("undoPick").onclick = () => {
      if (!undo || mode !== "idle" || stream) return;
      const { a, prev, added, armed: old, ...state } = undo;

      if (added) players.splice(players.indexOf(a), 1);
      else Object.assign(a, state);
      undo = null;
      armed = old;
      moving = false;
      message = "Last mark undone";
      choose(prev);
    };
  }
  return {
    setup,
    reset,
    tap,
    focus,
    save,
    marked,
    status,
    labels(list) {
      targets = list;
    },
    hover(e) {
      if (ready && !inking)
        view.style.cursor =
          !moving && hit(...inkPoint(e)) ? "pointer" : "crosshair";
    },
    clear() {
      moving = false;
      message = "";
      undo = null;
      armed = null;
    },
    get armed() {
      return armed && players.includes(armed) && canTrack(armed) ? armed : null;
    },
  };
})();
