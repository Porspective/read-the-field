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

1. Choose **Track live** on the sample to follow the marked receiver continuously. For a local file, tap a helmet and start tracking, or tap during playback. **Track 2s** pauses for a spot check. Continuing from that frame preserves motion history.
2. For live video, choose **Use camera** or **Share tab** and select footage you have permission to share. Tap a player in the preview. Keep the tracker visible. The browser handles video permission. The app requests no audio and neither uploads nor records the feed. **End live feed** releases the source and clears the preview. Export your points before changing sources.
3. If the ring slips, tap the player again. For recorded clips you can scrub back, re-mark the helmet to replace subsequent positions and review at half or quarter speed. The CSV includes source-pixel coordinates and labels manual corrections. Live times are relative to the start of the preview.

The code compares center-weighted RGB patches around a motion prediction. It uses elapsed frame time, a coarse search with local refinement, and a blend of the initial and updated references. Orange marks a weaker match. A large frame gap or poor match can interrupt tracking. A similar-looking helmet can still fool it. This follows one image feature. Pans, zooms, cuts and occlusion matter. It cannot infer identity, yardage, assignments or play calls.

Serve this folder over HTTPS or a loopback address such as http://localhost:8000 with `python3 -m http.server 8000 --bind 127.0.0.1`. Live options depend on browser support and permissions. Protected video may be blocked.

### Check the example

Run `node test-track.cjs` with Node and FFmpeg installed. The test starts at one second and checks the receiver against approximate manual helmet centers on the bundled 1152 × 450 clip. At 30 fps the largest discrepancy across 20 checks was 6.3 pixels. The script also skips frames to exercise 15 and 10 fps. These checks cover one play. Only the first point is supplied to the tracker. The browser never loads the test labels.

Browser checks in Chromium covered ordinary playback, a local file, pause and resume, CSV export and simulated live inputs including the example replayed through a canvas stream. Physical cameras and third-party broadcasts were not tested.

### Film credit

[Southern Methodist University vs. Louisville 2025 touchdown pass](https://commons.wikimedia.org/wiki/File:Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm) by OutlawRun, via Wikimedia Commons. The cropped, muted, trimmed and re-encoded video sample and its annotated preview are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The creator has no affiliation with this project.
