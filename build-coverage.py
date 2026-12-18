"""Generate coverage labels using a team-checked game and play join.

Sources and terms in README. Run after build_snaps.py. Input files
pbp_participation_2024.csv and pbp_participation_2025.csv from nflverse.
"""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

# The keys are for display after a play. Never add them to prediction inputs.
CODES = {'COVER_0': '0', 'COVER_1': '1', '2_MAN': 'M', 'COVER_2': '2',
         'COVER_3': '3', 'COVER_4': '4', 'COVER_6': '6', 'COVER_9': '9',
         'COMBO': 'C', 'BLOWN': 'B'}


def build(base):
    db = json.loads(Path('snaps.json').read_text())
    keys = {}
    for s in db['snaps']:
        game = db['games'][s[0]][0]
        if int(game[:4]) >= 2024 and s[11]:
            key = (game, str(s[1]))
            assert key not in keys
            keys[key] = (db['teams'][s[2]], db['teams'][s[3]])
    out = {}
    for year in (2024, 2025):
        counts = Counter()
        with (base / f'pbp_participation_{year}.csv').open(encoding='utf-8-sig', newline='') as f:
            for row in csv.DictReader(f):
                g, p = row['nflverse_game_id'], row['play_id']
                typ = row['defense_coverage_type']
                if not typ or (g, p) not in keys:
                    continue
                offense, defense = keys[g, p]
                if offense != row['possession_team']:
                    counts['team mismatch'] += 1
                    continue
                code = CODES[typ]
                assert g.startswith(str(year))
                if code in '01M234':
                    assert row['defense_man_zone_type'] == ('MAN_COVERAGE' if code in '01M' else 'ZONE_COVERAGE')
                assert p not in out.setdefault(g, {})
                # Preserve a missing rush count as null, distinct from zero.
                rush = row['number_of_pass_rushers']
                if rush and not 0 <= int(rush) <= 11:
                    counts['invalid rush count'] += 1
                    rush = None
                route = row['route'].lower() or None
                duration = row['time_to_throw']
                seconds = float(duration) if duration else None
                pressure = {'TRUE': 1, 'FALSE': 0, '': None}[row['was_pressure']]
                out[g][p] = [code, int(rush) if rush else None, defense,
                             route, seconds, pressure]
                counts[code] += 1
        print(year, counts)
    print(len(keys), 'dropbacks,', sum(map(len, out.values())), 'charted,',
          sum(v[0] in '01M234' for game in out.values() for v in game.values()), 'drill plays')
    return out


if __name__ == '__main__':
    data = build(Path(sys.argv[1]) if len(sys.argv)>1 else Path('data'))
    Path('coverage-index.json').write_text(json.dumps(data, sort_keys=True, separators=(',', ':'))+'\n')
