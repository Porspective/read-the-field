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

## Break down a play in real game film

[Open the film tracker](https://porspective.github.io/read-the-field/film.html). This is a separate experiment. The video does not supply the NFL statistics above.

1. Choose **Track live** to follow four players on SMU’s touchdown against Louisville. Select **Jabari Mack** and choose **Next estimate** after playback. Watch where the defender disappears behind Romello Brinson. Use **Review** at quarter speed to check how the marker recovers.
2. Pick **Yamir Knight** and **Solo** to see the scoring route. Choose a ring, box, arrow or spotlight, adjust the trail or dim the field around the selected player. The eye toggles a single overlay. Hidden players still track.
3. On your own clip, tap a helmet and use **Edit player** for the name, number, position and team. Use **Add player** to mark up to six people. For the best start, mark them all on the same paused frame. The distant profile looks for a tiny light helmet above a saturated red or blue jersey.
4. Use **Use camera** or **Share tab** for footage you have permission to share. Keep the tracker visible. Tap a helmet in the preview to begin. The app asks for video only and neither uploads nor records the feed. **End live feed** releases the source. Save the CSV before switching clips.
5. To correct a track, select its player and tap the right helmet. This replaces that player’s later points. **Clear** removes the selected path. **Example** restores the four initial marks.

### Compare two routes

1. Starting from **Example**, turn on **Matchup**, **Follow** and **Track live**. Follow keeps the selected player or pair in view. Use the menu below the film to change opponents.
2. Click **Widest** after the play and choose **Loop 1s** to replay the moment. Click the chart to jump to any other point. The graph shows helmet separation in source video pixels. **Closest** and **Widest** skip estimated positions. Players at different depths can look close together on screen.
3. Use **Draw** to pause a clip and add an arrow, oval or freehand line to the current frame. **Save frame** downloads a local PNG of the view, with the chart in Matchup mode. A live feed supports stills, while drawing and seeking require a clip.

### How it works

The app starts the example at 1.50 seconds with four hand-marked helmet centers. All subsequent positions come from the decoded pixels and frame timestamps. The sample labels use visible jerseys and the [SMU roster](https://smumustangs.com/sports/football/roster/2025), [Louisville roster](https://gocards.com/sports/football/roster/2025) and [official play log](https://smumustangs.com/sports/football/stats/2025/louisville/boxscore/13991). Kevin Jennings threw the touchdown to Knight on the far side. Brinson runs the near route. Uploaded footage has no automatic player identification.

The matcher combines a center-weighted patch, helmet brightness, shoulder and torso colors, recent motion and the initial reference. When a dark helmet and light jersey pass behind a nearby player moving in the same direction, that other track can constrain the search. Weak matches hold the reference fixed. For about half a second the algorithm can project motion and search for a reappearance. Large timestamp gaps or extended losses require another mark. Similar uniforms, dropped frames, crowding and cuts can still cause identity switches. Check the selected player in the magnified view.

Orange dashes show estimates. After reacquisition, the app interpolates between the surrounding observations for review. The CSV distinguishes manual marks, tracked points, predictions, interpolations and reacquisitions. Estimated rows have blank match errors. Positions use pixels in the source frame and times are in seconds from the clip or live preview start.

**Follow camera pan** shifts the older points of a trail to account for camera movement. Each frame contributes up to 24 textured patches. The algorithm averages the displacements of patches that agree across multiple columns. Weak agreement breaks the trail into segments. Toggle the correction off to see the original path. This estimates translation only. Zoom, perspective and moving foreground objects can distort the result. CSV positions and simultaneous helmet gaps stay in the original video coordinates. The app does not measure yards or identify a play call.

Serve this folder over HTTPS or a loopback address such as http://localhost:8000 with `python3 -m http.server 8000 --bind 127.0.0.1`. Live options depend on browser support and permissions. Protected video may be blocked.

### Check the example

Run `node test-track.cjs` with Node and FFmpeg installed. Three four-player tests check the overlap, recovery and manually reviewed positions at four frames, with all frames, with five omitted and with nine omitted. Each run checks cumulative camera movement and verifies a reset on a cut to a blank frame. A separate single-player test starts at one second and checks 20 approximate Brinson helmet centers at 30 fps, then skips frames to exercise 15 and 10 fps. All checks cover one play. The browser never loads the test labels.

Chromium tests covered local video, roster changes, review, highlights, matchup replay, zoom, drawing, PNG and CSV export and simulated live inputs including the example replayed through a canvas stream. Physical cameras and third-party broadcasts were not tested.

### Film credit

[Southern Methodist University vs. Louisville 2025 touchdown pass](https://commons.wikimedia.org/wiki/File:Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm) by OutlawRun, via Wikimedia Commons. The cropped, muted, trimmed and re-encoded video sample and its annotated preview are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The creator has no affiliation with this project.
