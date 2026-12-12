"""Explore Chiefs vs Patriots, 2017 opener. Python 3.10+ standard library."""

from pathlib import Path
import csv
import json
import math
import re
import sys
from collections import defaultdict, Counter

ROOT = Path(__file__).resolve().parent
DATA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data"


def rows(file):
    with (DATA / file).open(encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)


positions = {p["nflId"]: p["PositionAbbr"] for p in rows("players.csv")}
plays = {
    p["playId"]: p
    for p in rows("plays.csv")
    if p["gameId"] == "2017090700"
    and p["PassResult"] == "C"
    and p["isPenalty"] == "FALSE"
}
frames = defaultdict(lambda: defaultdict(list))
events = defaultdict(dict)
for r in rows("chiefs.csv"):
    k = r["playId"]
    if k not in plays or r["team"] == "ball" or "NA" in (r["x"], r["y"]):
        continue
    f = int(r["frame.id"])
    frames[k][f].append(
        dict(
            id=r["nflId"],
            name=r["displayName"],
            team=r["team"],
            pos=positions.get(r["nflId"], "?"),
            x=float(r["x"]),
            y=float(r["y"]),
            number=int(r["jerseyNumber"]),
        )
    )
    if r["event"] != "NA":
        events[k][r["event"]] = f
out = []
for k, p in plays.items():
    f = events[k].get("pass_forward") or events[k].get("pass_shovel")
    assert f, (k, "no release event")
    off = "away" if p["possessionTeam"] == "KC" else "home"
    d = [r for r in frames[k][f] if r["team"] != off]
    skill = [
        r
        for r in frames[k][f]
        if r["team"] == off and r["pos"] in ("WR", "RB", "FB", "TE")
    ]
    label = re.search(r" pass .*? to (\S+)", p["playDescription"])[1]
    target = [r for r in skill if r["name"][0] + "." + r["name"].split()[-1] == label]
    if len(d) != 11 or len(target) != 1 or len(frames[k][f]) != 22:
        print(
            "problem",
            k,
            label,
            len(d),
            len(frames[k][f]),
            [(r["name"], r["pos"]) for r in frames[k][f] if r["team"] == off],
        )
        continue
    for r in frames[k][f]:
        r["trail"] = [
            [t["x"], t["y"]]
            for n in range(f - 10, f + 1)
            for t in frames[k][n]
            if r["id"] == t["id"]
        ]
    for r in skill:
        r["gap"] = min(math.hypot(r["x"] - q["x"], r["y"] - q["y"]) for q in d)
    leader = max(skill, key=lambda r: r["gap"])
    t = target[0]
    out.append(
        dict(
            play=k,
            team=p["possessionTeam"],
            q=int(p["quarter"]),
            clock=p["GameClock"][:5],
            yards=int(p["PlayResult"]),
            description=p["playDescription"],
            frame=f,
            off=off,
            players=frames[k][f],
            leader=leader["id"],
            target=t["id"],
            hit=leader == t,
        )
    )
    if k == "3725":
        print(
            [
                (
                    r["name"],
                    round(r["gap"], 2),
                    round(math.dist(r["trail"][0], r["trail"][-1]), 2),
                )
                for r in skill
            ]
        )
print("plays, usable, matches", len(plays), len(out), sum(p["hit"] for p in out))
print(Counter((p["team"], p["hit"]) for p in out))
print(Counter(len([s for s in p["players"] if "gap" in s]) for p in out))
print(Counter(r["pos"] for p in out for r in p["players"] if r["team"] == p["off"]))
# Retain derived diagram geometry and per-play statistics, never the full tracking feed.
assert len(out) == len(plays) == 42
cards = []
for p in out:
    people = p["players"]
    (qb,) = [r for r in people if r["team"] == p["off"] and r["pos"] == "QB"]
    group = sorted([r for r in people if "gap" in r], key=lambda r: -r["gap"])
    assert len(group) == 5 and group[0]["gap"] > group[1]["gap"]
    # KC attacked toward increasing x in quarters 1 and 4 in this game.
    direction = (
        1 if (p["team"] == "KC") == (int(p["q"]) in (1, 4)) else -1
    )
    assert all(len(r["trail"]) == 11 for r in people)
    base = min(direction * r["x"] for r in people)

    def map_point(x, y):
        return [
            round(40 + 14 * (direction * x - base)),
            round(14 * (53.33 - y if direction == 1 else y) + 22),
        ]

    dots = []
    for r in people:
        if "gap" in r:
            continue
        dots.append(
            [
                *map_point(r["x"], r["y"]),
                "Q" if qb == r else ("O" if r["team"] == p["off"] else "D"),
            ]
        )
    options = [
        dict(
            name=r["name"],
            n=r["number"],
            gap=round(r["gap"], 2),
            trail=[map_point(*xy) for xy in r["trail"][::2]],
        )
        for r in group
    ]
    depth = re.search(r"pass (short|deep)", p["description"])[1]
    cards.append(
        dict(
            id=p["play"],
            team=p["team"],
            clock=p["clock"],
            td="TOUCHDOWN" in p["description"],
            q=p["q"],
            yards=p["yards"],
            dots=dots,
            options=options,
            qb=qb["name"],
            caught=next(i for i, r in enumerate(group) if r["id"] == p["target"]),
            depth=depth,
        )
    )
assert sum(c["caught"] == 0 for c in cards) == 21
assert sum(c["depth"] == "deep" for c in cards) == 5 and not any(
    c["caught"] == 0 and c["depth"] == "deep" for c in cards
)
assert max(x for c in cards for x, y, s in c["dots"]) <= 600
template = (ROOT / "layout.html").read_text()
(ROOT / "index.html").write_text(
    template.replace("DATA_PLACEHOLDER", json.dumps(cards, separators=(",", ":")))
)
