"""Independent audit from the original Big Data Bowl CSVs, standard library."""
import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from build_routes import build, relative

root = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
records = json.loads(Path("routes.json").read_text())
assert records == build(root)
assert relative((30, 12), (39, 15), 1) == relative((90, 41), (81, 38), -1)
assert relative((30, 12), (39, 15), 1) == [-3, 9]
# Check the coordinate direction without a team or quarter lookup. In the
# opening example the opposing lines determine the direction at the snap.
wanted = {1993: "Tyreek Hill", 4227: "Demarcus Robinson", 4089: "Phillip Dorsett"}
raw = defaultdict(list)
with (root / "chiefs.csv").open() as f:
    for r in csv.DictReader(f):
        if int(r["playId"]) in wanted:
            raw[int(r["playId"])].append(r)
aligned = {}
for pid, name in wanted.items():
    data = raw[pid]
    snap = [r for r in data if r["event"] == "ball_snap"]
    first = next(r for r in snap if r["displayName"] == name)
    sides = [sorted(float(r["x"]) for r in snap if (r["team"] == first["team"]) == same)
             for same in [True, False]]
    assert len(sides[0]) == len(sides[1]) == 11
    sign = 1 if sides[0][5] < sides[1][5] else -1
    start = int(first["frame.id"])
    stop = next(int(r["frame.id"]) for r in data if r["event"] == "pass_forward")
    trace = sorted((int(r["frame.id"]),float(r["x"]),float(r["y"])) for r in data
                   if r["displayName"] == name and start <= int(r["frame.id"]) <= stop)
    points = [[round((trace[0][2]-y)*sign,2),round((x-trace[0][1])*sign,2)] for _,x,y in trace]
    assert points == next(x["points"] for x in records if x["play"] == pid and x["name"] == name)
    aligned[pid] = points
for pid in [4227,4089]:
    diff = [math.dist(a,b) for a,b in zip(aligned[1993],aligned[pid])]
    rms = math.sqrt(sum(x*x for x in diff[1:16])/15)
    print(pid,"RMS through 1.5 s",round(rms,4),"at 3.7 s",round(diff[37],4))
    assert round(rms,2) == {4227:0.25,4089:0.26}[pid]
    if pid == 4227:
        assert round(diff[15] * 36, 1) == 9.4
        assert next(i for i, gap in enumerate(diff) if gap > 1) == 19
        assert round(diff[37],1) == 14.2
