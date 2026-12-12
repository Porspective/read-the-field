"""Build a compact, auditable play database from nflverse play-by-play."""
import csv
import gzip
import json
import sys
from pathlib import Path

base = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
snaps = []
games = {}
actors = {}
people = {"": 0}
teams = "ARI ATL BAL BUF CAR CHI CIN CLE DAL DEN DET GB HOU IND JAX KC LA LAC LV MIA MIN NE NO NYG NYJ PHI PIT SEA SF TB TEN WAS".split()
for season in range(2023, 2026):
    with gzip.open(base / f"{season}.csv.gz", "rt", encoding="utf-8-sig") as file:
        rows = csv.reader(file)
        fields = next(rows)
        keys = ("game_id game_date play_id posteam defteam down ydstogo yardline_100 "
                "qtr quarter_seconds_remaining score_differential shotgun qb_dropback "
                "run_location pass_location pass_length yards_gained qb_scramble sack "
                "complete_pass play_type two_point_attempt touchdown td_team interception "
                "passer_player_name receiver_player_name rusher_player_name posteam_score defteam_score").split()
        indexes = [fields.index(k) for k in keys]
        play_type_index = fields.index("play_type")
        for row in rows:
            if row[play_type_index] not in ("run", "pass"):
                continue
            p = {k: row[i] for k, i in zip(keys, indexes)}
            if p["two_point_attempt"] == "1" or not p["down"] or int(p["qtr"]) > 4:
                continue
            g = p["game_id"]
            if g not in games:
                games[g] = [len(games), p["game_date"]]
            drop = int(p["qb_dropback"])
            side = p["pass_location"] if drop else p["run_location"]
            zone = {"left": 1, "middle": 2, "right": 3, "": 0}[side]
            if drop and zone:
                zone += 6 if p["pass_length"] == "deep" else 3
            outcome = (1 if p["sack"] == "1" else 2 if p["qb_scramble"] == "1"
                       else 3 if p["interception"] == "1" else 4 if p["complete_pass"] == "1"
                       else 5 if drop else 0)
            # Keep named play results separate from pre-snap inputs.
            who = [p["passer_player_name"] or p["rusher_player_name"], p["receiver_player_name"]]
            actors[(games[g][0], int(p["play_id"]))] = [
                int(p["posteam_score"] or -1), int(p["defteam_score"] or -1),
                *[people.setdefault(name, len(people)) for name in who]
            ]
            snaps.append([games[g][0], int(p["play_id"]), teams.index(p["posteam"]),
                          teams.index(p["defteam"]), *[int(p[k]) for k in keys[5:13]],
                          zone, int(p["yards_gained"] or 0), outcome,
                          int(p["touchdown"] == "1" and p["td_team"] == p["posteam"])])
games = [[g, d] for g, (_, d) in games.items()]
snaps.sort(key=lambda p: (games[p[0]][1], p[0], p[1]))
assert len(set((p[0], p[1]) for p in snaps)) == len(snaps)
assert all(1 <= p[5] <= p[6] and 1 <= p[6] <= 99 for p in snaps)
print(len(snaps), "plays in", len(games), "games")
with open("snaps.json", "w") as out:
    json.dump(dict(teams=teams, games=games, snaps=snaps), out, separators=(",", ":"))

with open("results.json", "w") as out:
    json.dump(dict(people=list(people), plays=[actors[(s[0], s[1])] for s in snaps]),
              out, separators=(",", ":"))
