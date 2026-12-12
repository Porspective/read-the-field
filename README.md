# Read the Field

[Explore 42 completed passes](https://porspective.github.io/read-the-field/)

If you freeze the field as the quarterback throws, how often does the player with the most room end up catching the ball?

![Two options at release, Hill and Hunt](cover.png)

The opening play is Kansas City at New England, September 7, 2017. Tyreek Hill had 3.51 yards to his closest defender. Kareem Hunt had 1.35. In the preceding second, the straight-line changes in their positions were 0.88 and 7.88 yards respectively. Hunt caught the pass for a 78-yard touchdown.

## The experiment

For each completed pass, find the nearest of 11 defenders to each of the five offensive players listed at WR, TE, RB or FB. Pick the player with the largest of those five distances. Compare the guess to the name in the play description.

| Play log depth | Matches | Completions |
| --- | ---: | ---: |
| Short | 21 | 37 |
| Deep | 0 | 5 |
| Total | 21 | 42 |

I included all 42 completions with no penalty flag in the sample game. Two flagged completions were excluded. Three shovel passes have a separate release event, so the script uses that when the ordinary forward pass event is absent. Excluding those three yields 21 matches in 39 plays.

This is a descriptive baseline. All examples are known completions. Some players may have been blocking. The gap ignores coverage angles, pressure and how long the ball takes to arrive. Five deep completions tell us very little about other games. The first play is a deliberately chosen example of a miss.

## Reproduce

The self-contained index.html works offline. To regenerate it, use Python 3.10 or later with the standard library. Download the three public files directly from the [NFL Big Data Bowl sample](https://github.com/nfl-football-ops/Big-Data-Bowl/tree/master/Data).

```sh
mkdir -p data
base=https://raw.githubusercontent.com/nfl-football-ops/Big-Data-Bowl/master/Data
curl -fL "$base/tracking_gameId_2017090700.csv" -o data/chiefs.csv
curl -fL "$base/plays.csv" -o data/plays.csv
curl -fL "$base/players.csv" -o data/players.csv
python3 analyze.py
```

Use analyze.py for the data logic and layout.html for the interface. The build checks the counts above, verifies five candidates per play and checks that a full second of pre-release tracking exists. For this game the diagram flips direction by team and quarter so the offense faces right. Distances are computed before drawing or rounding. The raw feeds are excluded from this repository.

An independent portfolio project by Porter Robertson, built with AI assistance. No NFL affiliation.

## Follow a player in real game film

[Open the film tracker](https://porspective.github.io/read-the-field/film.html). The video tab is a separate experiment using a college play. It does not supply the NFL statistics above.

1. Use the marked starting position in the example, or open a local clip and tap a helmet. The file stays in the browser.
2. Track two seconds. The script samples video locally, predicts a nearby search center from recent velocity, and compares small RGB patches. It blends the original reference and an adaptive patch to help with appearance changes.
3. Review in slow motion. If the ring slips, pause, click the correct position and continue. Download the points as a CSV. The first and corrected points are marked manual.

Tested on the provided sample from 1.0 to 3.0 seconds in Chromium. The example supplies only the initial point. The following positions are computed on demand. An orange marker indicates a weaker match. This follows one selected image feature in screen coordinates. Similar helmets, occlusion, cuts, scrolling and zoom can cause errors. It does not infer identity, route type, yards, assignments or an entire playbook.

Serve this folder over HTTP for film mode, for example with Python's http.server module on a loopback address. Choose a browser with support for the video's codec.

### Film credit

[Southern Methodist University vs. Louisville 2025 touchdown pass](https://commons.wikimedia.org/wiki/File:Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm) by OutlawRun, via Wikimedia Commons. The cropped, muted, trimmed and re-encoded video sample and its annotated preview are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The creator has no affiliation with this project.
