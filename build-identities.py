"""Join compact 2024–25 game records to nflverse roster IDs. No names are model inputs."""

import csv, gzip, json, sys
from pathlib import Path

folder = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
db = json.loads(Path("snaps.json").read_text())
log = json.loads(Path("results.json").read_text())
clubs = {}
players = {}
events = {}
for year in ("2024", "2025"):
    with (folder / f"roster_{year}.csv").open(encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            team = r["team"]
            if team not in db["teams"] or not r["jersey_number"].isdigit():
                continue
            entry = [r["full_name"], r["position"], int(r["jersey_number"])]
            players[(year, team, r["gsis_id"])] = entry
            options = clubs.setdefault(year + team, {}).setdefault(
                r["jersey_number"], []
            )
            if entry not in options:
                options.append(entry)
    with gzip.open(
        folder / f"play_by_play_{year}.csv.gz", "rt", encoding="utf-8-sig"
    ) as f:
        for r in csv.DictReader(f):
            if r["play_type"] not in ("pass", "run"):
                continue
            team = r["posteam"]
            pair = [
                players.get((year, team, identifier)) if identifier else None
                for identifier in [
                    r["passer_player_id"] or r["rusher_player_id"],
                    r["receiver_player_id"],
                ]
            ]
            events[(r["game_id"], int(r["play_id"]))] = pair
# Index the name by team, year and play-log abbreviation. If the same
# abbreviation corresponds to multiple players, retain the original label.
index = {}
for i, s in enumerate(db["snaps"]):
    game = db["games"][s[0]][0]
    if game[:4] == "2023":
        continue
    for x, p in zip(log["plays"][i][2:4], events.get((game, s[1]), [])):
        if not x or not p:
            continue
        key = game[:4] + db["teams"][s[2]] + "-" + str(x)
        index[key] = p if index.get(key, p) == p else None
Path("identities.json").write_text(
    json.dumps(dict(clubs=clubs, index=index), separators=(",", ":")) + "\n"
)
