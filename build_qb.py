"""Rebuild the receiver game from the NFL Big Data Bowl 2017 sample."""

import csv, json, math, re, sys
from collections import defaultdict, Counter
from pathlib import Path

root = Path(sys.argv[1] if len(sys.argv) > 1 else "data")


def rows(name):
    with (root / name).open(encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)


positions = {p["nflId"]: p["PositionAbbr"] for p in rows("players.csv")}
plays = {
    p["playId"]: p
    for p in rows("plays.csv")
    if p["gameId"] == "2017090700"
    and p["PassResult"] in ["C", "I"]
    and p["isPenalty"] == "FALSE"
}
tracks = defaultdict(lambda: defaultdict(dict))
events = defaultdict(dict)
for r in rows("chiefs.csv"):
    k = r["playId"]
    if k not in plays or r["team"] == "ball" or "NA" in (r["x"], r["y"]):
        continue
    frame = int(r["frame.id"])
    tracks[k][frame][r["nflId"]] = r
    if r["event"] != "NA":
        events[k][r["event"]] = frame

cards = []
for key, p in sorted(plays.items(), key=lambda pair: int(pair[0])):
    release = events[key].get("pass_forward") or events[key].get("pass_shovel")
    if not release:
        continue
    off = "away" if p["possessionTeam"] == "KC" else "home"
    sign = 1 if (int(p["quarter"]) in [1, 4]) == (off == "away") else -1
    cut = release - 2
    refs = tracks[key][cut]
    if len(refs) != 22 or not all(
        refs.keys() == tracks[key][t].keys() for t in range(cut - 10, cut + 1)
    ):
        continue
    # Translate relative to the QB and rotate every offense to attack upfield.
    qb = next(
        (r for n, r in refs.items() if r["team"] == off and positions.get(n) == "QB"),
        None,
    )
    if not qb:
        continue

    def xy(r):
        return [
            round(sign * (float(qb["y"]) - float(r["y"])), 2),
            round(sign * (float(r["x"]) - float(qb["x"])), 2),
        ]

    opts = []
    defenders = []
    line = []
    for n, r in sorted(refs.items()):
        path = [xy(tracks[key][i][n]) for i in range(cut - 10, cut + 1, 2)]
        role = positions.get(n)
        if r["team"] != off:
            defenders.append(path)
        elif role in ["WR", "RB", "TE", "FB"]:
            opts.append(
                dict(
                    name=r["displayName"],
                    number=int(r["jerseyNumber"]),
                    role=role,
                    path=path,
                )
            )
        elif role != "QB":
            line.append(path)
    if len(opts) != 5 or len(defenders) != 11 or len(line) != 5:
        continue
    opts.sort(key=lambda r: r["path"][-1][0])
    label = re.search(r" pass .*? to ([^ ,]+)", p["playDescription"])
    if not label:
        continue
    match = [
        i
        for i, r in enumerate(opts)
        if r["name"][0] + "." + r["name"].split()[-1] == label[1].strip(".")
    ]
    if len(match) != 1:
        continue
    cards.append(
        dict(
            id=key,
            team=p["possessionTeam"],
            q=int(p["quarter"]),
            clock=p["GameClock"][:5],
            down=int(p["down"]),
            distance=int(p["yardsToGo"]),
            qb=qb["displayName"],
            passer=[
                xy(tracks[key][i][qb["nflId"]]) for i in range(cut - 10, cut + 1, 2)
            ],
            options=opts,
            defenders=defenders,
            line=line,
            answer=match[0],
            complete=p["PassResult"] == "C",
            yards=int(p["PlayResult"]),
            description=p["playDescription"],
        )
    )
print(
    "eligible plays",
    len(cards),
    "of",
    len(plays),
    Counter((x["q"], x["complete"]) for x in cards),
)
Path("qb-plays.json").write_text(json.dumps(cards, separators=(",", ":")) + "\n")
