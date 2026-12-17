"""Build relative pass paths for Route Search. No raw feed or game footage."""
import csv
import json
import math
from datetime import datetime
import sys
from collections import Counter, defaultdict
from pathlib import Path

GAME = '2017090700'
ROLES = {'WR', 'TE', 'RB', 'FB'}


def direction(team, quarter):
    # For this game only. KC attacks increasing x in Q1 and Q4.
    return 1 if (team == 'KC') == (quarter in (1, 4)) else -1


def relative(start, current, sign):
    # Positive right and forward, measured from each player's own snap.
    return [round(sign * (start[1] - current[1]), 2),
            round(sign * (current[0] - start[0]), 2)]


def build(root):
    def rows(file):
        with (root / file).open(encoding='utf-8-sig', newline='') as f:
            yield from csv.DictReader(f)

    role = {p['nflId']: p['PositionAbbr'] for p in rows('players.csv')}
    plays = {p['playId']: p for p in rows('plays.csv')
             if p['gameId'] == GAME and p['PassResult'] in {'C', 'I'}
             and p['isPenalty'] == 'FALSE'}
    tracks = defaultdict(lambda: defaultdict(dict))
    events = defaultdict(dict)
    for r in rows('chiefs.csv'):
        pid, player = r['playId'], r['nflId']
        if pid not in plays or r['gameId'] != GAME or r['team'] == 'ball':
            continue
        t = int(r['frame.id'])
        if r['event'] in ('ball_snap', 'pass_forward', 'pass_shovel'):
            assert events[pid].setdefault(r['event'], t) == t
        if r['x'] != 'NA' and r['y'] != 'NA':
            assert t not in tracks[pid][player]
            tracks[pid][player][t] = r

    def xy(r):
        return (float(r['x']), float(r['y']))

    paths, counts, errors = [], Counter(), []
    for pid in sorted(plays, key=int):
        p, ev = plays[pid], events[pid]
        team, q = p['possessionTeam'], int(p['quarter'])
        sign = direction(team, q)
        side = 'away' if team == 'KC' else 'home'
        snap = ev['ball_snap']
        end = ev.get('pass_forward', ev.get('pass_shovel'))
        assert end and end > snap
        attack = {k: a for k, a in tracks[pid].items()
                  if snap in a and a[snap]['team'] == side}
        # Cross-check orientation against a separate play log and the linemen.
        y = int(p['yardlineNumber'])
        line = 10 + y if p['yardlineSide'] == team else 110 - y
        linemen = [xy(a[snap])[0] for k, a in attack.items()
                   if role.get(k) in {'C', 'T', 'G', 'OT', 'OG'}]
        assert len(linemen) >= 4
        avg = sum(linemen) / len(linemen)
        errors.append(abs((avg if sign == 1 else 120 - avg) - line))
        assert errors[-1] < 3, (pid, line, avg)
        for k, a in sorted(attack.items()):
            if role.get(k) not in ROLES:
                continue
            if any(t not in a for t in range(snap, end + 1)):
                counts['missing frames'] += 1
                continue
            times = [datetime.fromisoformat(a[t]['time'].replace('Z','+00:00'))
                     for t in range(snap, end + 1)]
            assert all((b - a).total_seconds() == 1 for a, b in zip(times, times[10:])), pid
            points = [relative(xy(a[snap]), xy(a[t]), sign)
                      for t in range(snap, end + 1)]
            if len(points) < 16 or sum(map(math.dist, points, points[1:])) < 6:
                counts['short'] += 1
                continue
            paths.append(dict(play=int(pid), q=q, team=team, clock=p['GameClock'][:5],
                              name=a[snap]['displayName'],
                              role=role[k], points=points))
    assert len(plays) == 69 and len(set((p['play'], p['name']) for p in paths)) == len(paths)
    print(len(paths), 'paths on', len({p['play'] for p in paths}), 'plays.',
          len(errors), 'direction checks. Largest line offset', round(max(errors), 3), 'yards.', counts)
    return paths


if __name__ == '__main__':
    data = build(Path(sys.argv[1] if len(sys.argv) > 1 else 'data'))
    Path('routes.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
