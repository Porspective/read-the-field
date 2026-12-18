# Read the Field

[Beat the model on film](https://porspective.github.io/read-the-field/duel.html) · [Play defense](https://porspective.github.io/read-the-field/defense.html) · [Open the film room](https://porspective.github.io/read-the-field/film.html?tracker=1) · [NFL predictions](https://porspective.github.io/read-the-field/film.html#predict) · [Explore 42 completed passes](https://porspective.github.io/read-the-field/data.html)

[**Run the prediction benchmark**](https://porspective.github.io/read-the-field/lab.html) · [**Interrupt the video tracker**](https://porspective.github.io/read-the-field/lab.html#tracking)

## Read the defense

[Play the five film rounds](https://porspective.github.io/read-the-field/defense.html) or [study the Packers coverage against Philadelphia](https://porspective.github.io/read-the-field/defense.html?play=2024_01_GB_PHI%3A2381). **Pre-snap** and **The read** show two marked moments from each of the five Read the QB broadcasts. Play or scrub up to the second stop. Keys 1–3 select the coverage. A second point is available for picking the assignment on the board with A–C, 1–3 or a tap. Review the correct path, watch the full play and retry missed snaps. Reduced-motion mode leaves replay under your control.

- **What’s observed.** The rings mark selected defenders by hand at those two frames only. TV crops hide players. The coverage score uses a charted label, including when the film leaves room for multiple interpretations. The two Cover 3 plays show different rush counts. The chart also identifies a slant on both plays, with 2.00 seconds to throw against the Rams and 4.70 against Seattle. Expand the tendency line after a play to see the same defense’s earlier charted dropbacks in that game, across all coverage categories. The current snap and later snaps are excluded.
- **What’s illustrated.** Each of six coverages has a teaching diagram and two player decisions. The routes and defenders illustrate basic responsibilities, with the rush omitted. An actual call can include checks, pattern matches and exchanges that change those assignments. A correct answer on the board makes no claim about an individual NFL player's actual instructions. Background reading includes [USA Football on reading defenses](https://blogs.usafootball.com/blog/730/teach-your-quarterback-how-to-read-defenses) and [the two-deep man concept](https://bleacherreport.com/articles/2154983-nfl-101-breaking-down-the-basics-of-2-man-coverage).
- **Playbook.** Filter by any of 32 defenses. Five different schemes per round encourage comparison. The 38,263 practice situations supply real down, distance, opponent, time, coverage and result for Cover 0, Cover 1, 2-Man, Cover 2, Cover 3 and Cover 4. They reuse the teaching diagrams. The film set is five clips, and the practice mix is intentionally different from league frequencies.
- **Local uploads.** A possible match in the NFL log can reveal coverage after a QB pick or after confirming a dropback in Beat the Model. The chart stays out of both forecasts. The browser can miss a scoreboard or get it wrong. This feature looks up a record and cannot infer any arbitrary team's coverage from pixels. Missing data leaves the normal film game intact.

### Source and reproduction

The compact coverage index and the coverage/rush labels in the film answer key are adaptations of [FTN Data via nflverse](https://nflreadr.nflverse.com/reference/load_participation.html), distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See the [data dictionary](https://nflreadr.nflverse.com/articles/dictionary_participation.html). The game context comes from [nflverse play-by-play](https://github.com/nflverse/nflverse-data/releases/tag/pbp) by nflverse contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The separate broadcast permissions described below do not transfer with the data.

Get the 2024 and 2025 `pbp_participation_YEAR.csv` files from the [participation release](https://github.com/nflverse/nflverse-data/releases/tag/pbp_participation) and put them in `data/`. With the bundled `snaps.json`, run `python3 build-coverage.py data`. The join checks game ID, play ID and possession, retains 41,517 of 41,581 regulation dropbacks in this 2024–25 sample, and encodes each record as [coverage code, rusher count, defense, primary route, seconds to throw, QB pressure flag]. One impossible count of 45 is stored as null. The label is still usable.

Run `node test-defense.cjs` to validate the join, five film keys, earlier-only counts, 32 teams and all 12 assignments. Serve the repository with `python3 -m http.server 8411 --bind 127.0.0.1`. With Playwright and Chrome, run `node test-defense-ui.cjs`, `node test-duel-ui.cjs`, `node test-qb-film.cjs` and `node test-qb-upload.cjs`. These check mobile and desktop layouts, freeze timing, scoring, links between games, interrupted loads and corrections.

### Who gets the throw?

[**Upload your own pass**](https://porspective.github.io/read-the-field/qb.html) with **Upload film**. Start with a wide sideline shot showing both uniforms and the quarterback shortly before the snap. A seekable H.264 MP4 is a good first test. The file stays local. Pick one of two to five automatically marked options. Watch the replay, then confirm the intended target to score the round, or **Skip** if the target is missing or the play is unclear. For another play in the same video, move **Freeze** and press **Rescan**. The offense and direction controls can override a bad read without placing any player markers.

- `qb-scan.js` looks for sustained motion in the opening ten seconds, allowing for small camera pans. It samples a formation frame and a decision frame roughly one second after the estimated snap. The existing YOLOX Nano worker detects people in overlapping crops. The scanner estimates jersey groups from clothing pixels, fits yard stripes to compensate for perspective, infers the line and offensive direction, and excludes the likely quarterback and players clustered in the pocket.
- The same geometry model used for the five featured passes ranks the resulting positions before your pick. Percentages are relative to this set of candidates. No player names, template coordinates, filenames or historical outcomes enter the upload prediction. A separate, optional scoreboard lookup runs after your choice. A possible NFL log can suggest the recorded passer and target by name. It cannot map a name to a letter.
- This is an experimental single-play reader. A camera cut, quick throw, obstructed route, close crop, overhead drill or similar jersey colors can spoil the read. The scanner can stop too early or late, miss a receiver, or include a defender or blocker. It does not verify eligibility, classify every play as a pass, or identify every player.
- Run `node test-qb-upload.cjs` with the server below and Playwright with Chrome. It passes the five video files through the upload input under the same generic name and checks the offense, markers, hidden predictions, scoring, cancellation, recovery, replay, mobile layouts and rescanning. Supply a base URL ending in a slash followed by local MP4 paths to exercise additional footage. These are functional checks, not an accuracy benchmark.

[**Play Read the QB on NFL film**](https://porspective.github.io/read-the-field/qb.html). Five 2024 broadcasts stop before release. Tap a marked receiver or press A, B or C. After you choose, watch the throw and compare your score with the model. **Show picks** returns to the decision frame. **Full replay** plays from the start. Reduced-motion mode waits for a replay request. Each short, silent 720p edit in `clips/qb` uses the corresponding source in the [broadcast table](#broadcast-tracking-check) with keys la, ari, gb, mia and sea. The supplied permission covers hosting these edits in this game. No license for further distribution is implied.

Each featured freeze has three hand-marked options, including the target. The model fits on 34 first-half passes from Kansas City at New England in 2017. It uses approximate separation, throwing lane, width and depth. A local estimate of yard-line spacing and camera angle converts the marked feet to approximate offsets from the quarterback. Offscreen defenders are missing. Neither the answer nor the post-throw footage enters the features. The model picked one of the five targets. This curated game is too short to measure generalization. Run `node test-qb-film.cjs` with Chrome, Playwright and the server below for frame timing, picks, replay, mobile layouts, recovery and motion preferences.

[**Route view**](https://porspective.github.io/read-the-field/qb-routes.html) preserves the separate five-option game. Watch all 22 players move, replay the routes, then choose one of five targets. The model locks its pick before yours. Each round reveals the intended receiver, the outcome and the model’s estimates. Incompletions count. The dashed line connects positions at the freeze frame.

These are animated coordinates from the [NFL Big Data Bowl sample](https://github.com/nfl-football-ops/Big-Data-Bowl/tree/master/Data) for Kansas City at New England in 2017. They are independent of the video tracker. Each play shows one second of movement ending 0.2 seconds before release. The browser fits a regularized conditional logistic regression on 34 first-half passes. It picks the intended target on 11 of 33 second-half passes. Uniform random choice has a 20% expected hit rate. This small within-game test cannot establish how it will perform in a different game.

The model uses depth, displacement, position group, receiver separation and defenders in the passing lane. Names, descriptions and results are excluded from the feature calculation. The sample requires a recorded release, complete tracking, five backs or receivers including tight ends, no flagged penalty and an unambiguous target in the play description. Rebuild with `python3 build_qb.py data` after downloading the three files under [Reproduce](#reproduce). Run `node test-qb.cjs` and `node test-qb-ui.cjs` to check the split, label isolation, scoring and touch controls.

### What the film can identify

The [film challenge](https://porspective.github.io/read-the-field/duel.html) reads scoreboard regions and checks the NFL archive. When logos replace names, both scores, quarter, clock, down and distance must resolve to a unique record to infer the teams. Review gives the possible recorded passer and target or runner. This does not locate those people on screen. Check the game date before trusting the names. The archive covers a subset of NFL plays and a similar scoreboard could give a false match.

For a visible broadcast track, the app attempts a jersey read on larger, separated players. Three consistent high-confidence OCR readings in 1.8 seconds are required before suggesting a number. The viewer must type a number before any roster names appear. Pause and select a marker to enter a number yourself. Suggestions come from both clubs' season rosters. A recycled number, blurred digit or switched track can mislead. An earlier two-read rule produced one suggestion in seven playback tests and that suggestion was wrong. The stricter check is experimental. No benchmark here establishes visual name accuracy or identity through a camera cut. Run `node test-recognition.cjs /path/to/fixtures` for the seven matched clips to verify after-play names and log any jersey suggestions separately. Rebuild with `python3 build-identities.py data` using the 2024 and 2025 [nflverse rosters](https://github.com/nflverse/nflverse-data/releases/tag/rosters) and [play-by-play](https://github.com/nflverse/nflverse-data/releases/tag/pbp) as `roster_YEAR.csv` and `play_by_play_YEAR.csv.gz`.

### Broadcast tracking check

A correct sample requires the same track ID to land within 18 pixels of a hand-marked helmet at 1152 × 648. Match each player once to the nearest initial automatic detection within 35 pixels. Never reuse a starting ID. Count a missing, hidden or estimated point as a miss. Exclude unmarked moments, including uncertain or offscreen players. This measures proximity on selected players. It can miss identity swaps in a pile and does not penalize extra detections.

The first eight clips became development footage as I adjusted field boundaries, helmet placement and appearance matching. Against commit `eb73683`, the score improved from 170/397 to 274/397. Through four seconds it was 239/317, then 35/80 after four seconds. Before adjusting for painted end zones, the new tracker scored just 1/61 on the Jets clip. Testing the upload flow separately retrieved the correct game and participants on seven of these eight clips. Seattle did not resolve.

I froze the tracking code before the Arizona clip. It scored 21/53 there, up from 20/53. Both versions missed all nine checks after four seconds. The scoreboard reader got the down, distance, clock and quarter but left the teams blank. These short clips from nine games are too small and too selective for a whole-game accuracy claim.

| Local key | Source highlight | Previous | Updated | Updated after 4 s |
|---|---|---:|---:|---:|
| gb | [Green Bay vs Philadelphia](https://www.philadelphiaeagles.com/video/highlight-a-j-brown-with-a-67-yard-touchdown-catch-from-jalen-hurts-vs-green-bay-packers) | 19/32 | 24/32 | 9/14 |
| la | [Buffalo vs Los Angeles](https://www.buffalobills.com/video/can-t-catch-him-khalil-shakir-takes-a-josh-allen-pass-51-yards-for-a-touchdown-bills-at-rams) | 8/25 | 11/25 | — |
| cin | [Philadelphia vs Cincinnati](https://www.philadelphiaeagles.com/video/highlight-eagles-bengals-jalen-hurts-with-a-45-yard-touchdown-pass-to-devonta-smith) | 20/44 | 34/44 | — |
| mia | [Buffalo vs Miami](https://www.buffalobills.com/video/cookin-josh-allen-with-a-17-yard-touchdown-pass-to-james-cook-bills-at-dolphins) | 28/42 | 40/42 | — |
| dal | [Philadelphia vs Dallas](https://www.philadelphiaeagles.com/video/highlight-jalen-hurts-with-a-14-yard-td-pass-to-dallas-goedert-vs-dallas) | 32/73 | 51/73 | 13/25 |
| sea | [Buffalo vs Seattle](https://www.buffalobills.com/video/dalton-kincaid-catches-a-12-yard-touchdown-pass-from-josh-allen-bills-at-seahawks) | 39/56 | 45/56 | 4/10 |
| jax | [Jacksonville vs Buffalo](https://www.buffalobills.com/video/dalton-kincaid-s-first-td-catch-of-2024-comes-after-josh-allen-escapes-pocket-bills-vs-jaguars) | 24/64 | 28/64 | 5/17 |
| nyj | [New York Jets vs Buffalo](https://www.buffalobills.com/video/josh-allen-scores-his-65th-career-rushing-touchdown-bills-vs-jets-week-17) | 0/61 | 41/61 | 4/14 |
| ari | [Arizona vs Green Bay (held out)](https://www.packers.com/video/touchdown-romeo-doubs-packers-vs-cardinals-2024) | 20/53 | 21/53 | 0/9 |

The code includes annotations only. With Chrome and Playwright installed, serve the directory at `http://127.0.0.1:8411/` and run `node test-unseen.cjs /path/to/fixtures`. Supply your own 1920 × 1080 clips starting at the opening frame of each linked highlight, named with the local key followed by `1080.mp4`. Append keys to select clips. Set `BASE_URL` to a locally served checkout of the previous version to repeat the comparison. The script samples at 10 fps through 6.5 seconds using a separate decoder. It calls the core tracker directly after the first scan. This isolates persistence without manual corrections or later rescans. Half-second checks start at the time in `broadcast-marks.json` for each clip. A dash means there were no marked late samples. Results may vary with the decoder and initial frame.

### Two experiments you can rerun

**Would you trust a call before the snap?** The [Model Lab](https://porspective.github.io/read-the-field/lab.html) scores every eligible snap in 2024 or 2025 using models trained on earlier seasons. Try raising minimum confidence to 80%. In 2025 that keeps 12,626 of 34,273 snaps (36.8%). The model gets 11,424 of those right (90.5%). The rest receive no call at that threshold. Inspect its most confident mistakes and download individual probabilities with game and play IDs.

The full 2025 test compares 25,509 correct decisions for boosted trees against 25,380 for the previous situation and team rate model. That adds 0.38 percentage points. A paired percentile bootstrap resampling 285 whole games 2,000 times gives an interval of +0.11 to +0.63 points. This describes resampling variation on a repeatedly evaluated historical season. Filtering by the boosted model's confidence can favor it. The result uses recorded pre-snap fields and excludes video errors.

**What happens when a feed stalls?** The [tracking stress test](https://porspective.github.io/read-the-field/lab.html#tracking) runs the overhead tracker twice on practice footage at 10 samples per second, with and without a missing burst. Both passes share the same decoded frames and independent track state. The browser loads hand labels only after both passes finish. Switch passes and time points to see missed or displaced positions. The two development clips show the limits of short-term recovery. Neither establishes performance on new footage.

Run `node test-lab.cjs` to verify the season splits, masked features, confidence filters and resampling. Serve the repo locally on port 8411 and run `node test-lab-ui.cjs` with Playwright and Chrome to check browser inference, export, dropped samples and small screens.

### Start with the film

The opening clip is Buffalo at Chicago. Choose **Run** or **Dropback** to start the play, then check your call against the outcome. **See model** pauses the film at its current timestamp. Change the situation, explore the field map and earlier plays, or pin a forecast to the video. The five-snap challenge uses separate 2025 plays.

### Red zone challenge

[Call five plays against the model](https://porspective.github.io/read-the-field/redzone.html). Everyone opening the same link faces the same five real 2025 NFL situations. Choose a run or dropback. Each reveal compares the same model with the shotgun input hidden and with it supplied. The latter counts toward the score. The field graphic shows the pre-snap spot and illustrates yardage from the play record. It does not reconstruct the play. Select **Copy score & link** to share the set or **New five** for another one.

The challenge samples from 5,349 plays at or inside the 20. A deterministic seed picks five different games and offenses by down, distance and clock before looking at results. Each set has fourth and one, first down, a second down near the goal line, third down and a close late game. Five picks aren't a benchmark. The [full comparison](#predict-the-next-play) uses all 34,273 eligible snaps, including those outside the red zone. The 2023–24 model made 1,266 more correct calls when given the shotgun flag. The comparison uses structured game data. Film tracking has separate tests.

Rebuild the nflverse subset with `node build-redzone.cjs` after updating the data. Run `node test-redzone.cjs` for row alignment, reproducibility and isolation of pre-snap inputs, and `node test-challenge.cjs` with Playwright and Chromium for touch, replay, sharing and error recovery. The preview photo shows the tracker on [Jaxon Matthew Willis’s practice footage](https://www.pexels.com/video/football-from-a-drone-s-perspective-17879644/).

### Beat the model on film

[Open the film challenge](https://porspective.github.io/read-the-field/duel.html). Play the six edits in sequence (Buffalo, SMU, UCF, Bills at Rams, overhead practice and Packers vs Eagles), or select **Upload film**. From the tracker, open a local file, pause it and choose **Beat the model from this frame**. The game uses a second local video player at the same timestamp. Uploaded files and the round log stay in this tab. Reloading, leaving the challenge or selecting a new game clears them.

1. Pause before the snap. Check the team with the ball, the defense and the situation. Enter custom team names or select NFL teams. **⇄** swaps possession and the two scores. The score reader and formation detector can miss or misread details. Correct them before you call.
2. Tap **Run** or **Dropback**. Both picks lock before playback. **Just show the prediction** instead opens the odds without playing the film or awarding a point. The area estimate is conditional on the model's top call and a mapped direction. It is not part of scoring.
3. After playback, confirm the result or skip kicks, penalties, replays and unclear clips. Use **Correct result** before moving on. The sample plays have annotated results. For uploads, an archive match can suggest an answer only at review. Sacks and scrambles count as dropbacks.
4. **Next snap** searches up to 75 seconds of the same recording. A muted decoder samples for low motion and textured turf. This is a cue to check, not a validated snap detector. Use the timeline to correct it, or **Add next clip** to keep the same teams and score across files.

**Player overlays.** Tap a marker or use **Next player** to follow a track. Tap that marker again to release it. **Solo** isolates the selection. **Trails**, **Off** and **½×** control paths, graphics and playback speed independently. Amber dashes denote an estimated position. Marker counts exclude those estimates. A temporary number belongs to a path and does not identify a person.

For the original Buffalo, SMU and UCF edits, `node build-duel-tracks.cjs` uses FFmpeg and the project's trackers to generate `duel-tracks.json` at 30 fps. Initial marks, labels and selected correction frames are supplied by hand. The Buffalo focus switches from Chicago's defender to Singletary once the runner is visible. The display shows a subset of players. These paths do not establish accuracy on uploads.

The three added examples and local uploads use decoded video frames in the browser. A detector scan supplies visible positions. The overhead or sideline tracker follows them, with a new scan when coverage drops. Tap an unmarked helmet to add a temporary track. An overlap, a camera cut or a bad detection can break a path or put it on the wrong player. Movement is shown in image coordinates with translation compensation when available on sideline views. The score and probability do not use overlay tags or later video. With the same local server used below, run `node test-duel-overlay.cjs` to check markers, player selection, controls and replay.

The challenge reads just the paused frame for a scoreboard and possible shotgun look. A unique match by both NFL teams, scores, quarter, clock and any readable down and distance can supply missing game context from 2024–25. A 2024 match uses the 2023 model. Otherwise the model uses 2023–24, including unmatched clips unless the 2024 season is selected. Unmatched historical footage might overlap training. The 2021 Buffalo demo is a retrospective comparison with later data. College and custom team names have no NFL team adjustment. The standalone 74.4% benchmark below does not measure this video workflow.

With missing inputs, the browser averages up to 384 estimates over earlier NFL situations, keeping supplied fields fixed and using the unknown-alignment model when necessary. Earlier confirmed plays for the same offense and down in this session each receive one vote against ten votes for the initial model probability. With no down supplied it uses all earlier graded snaps for that offense. The team adjustments, prior results and situation affect the odds. Names and routes of individual players are not inputs.

Run `node test-duel.cjs` for model checks. Serve this directory at http://127.0.0.1:8411/ and run `node test-duel-ui.cjs` with Playwright and Chrome for real file playback, custom teams, mobile layouts, error recovery, scoring, manual corrections, finding the next setup and the handoff from the tracker. A base URL can be passed as the first argument. Optional second and third arguments are local pre-snap JAX–PHI and LA–PHI broadcast fixtures. They are not distributed with the code.

### Automatic game log

[Play the automatic demo](https://porspective.github.io/read-the-field/film.html?clip=series). This 23-second edited practice sequence has two distinct plays, two black transitions and a replay. It uses the same tracking and logging code as uploads. No snap times or answers for it are embedded in the player.

Open a recording or start a camera or tab share. Leave Auto on and the tab visible. The game log runs during normal playback. Choose a row to see its paths and jump to the pre-snap frame on a recording. Drag the **Since snap** slider to preview the paths up to a moment, then release it to seek recorded film. During a live feed you can inspect saved paths while the stream keeps running. Search by time, situation, forecast, result or possible jersey. **Save game** exports JSON with timestamps in seconds and path points as elapsed seconds, x and y in thousandths of the frame. Each path belongs to a track segment. Dots show starting positions. Paths include camera motion.

- A settled group and a burst of motion relative to the other tracks trigger a likely snap. A cut, new lineup, sustained lull, timeout or end of video closes the entry. Time estimates can be early or late. The log suppresses likely repeats using a possible unique game-log match or a sequence of low-resolution visual signatures. For recordings longer than 45 seconds, sustained scenes without a field or active tracks can advance at 4×. Live sources cannot fast-forward. Graphics, cuts and ads with field footage can still fool these checks.
- The last pre-snap estimate is frozen. Available scoreboard or alignment reads take priority. Fallback rates come from the bundled 2023 NFL sample with 21,628 dropbacks in 35,291 plays, 18,630 in 25,475 shotgun plays and 2,998 in 9,816 other plays. Overhead backfield depth is a proxy for the alignment. The estimator blends eight observations of baseline weight with earlier resolved plays in the same look and available offense/down context. Motion estimates get 0.35 weight. With no offense identified, tendencies can mix teams.
- Outcomes labeled * are possible archive matches. A ? denotes an overhead movement estimate based on backfield depth changes relative to blockers and downfield releases. Neither establishes the actual call. Missing evidence stays unclear. On large sideline crops two repeated high-confidence OCR readings can flag a possible uniform number and light/dark group. Newly seen numbers are clues. They cannot confirm identities or substitutions. Number, team and archive errors can propagate.
- Recorded play logs, compact signatures and sampled paths use local IndexedDB keyed by a partial file fingerprint. Clear site data to remove them. Live logs are session-only. Switching sources resets the live view. Auto trims full-rate points periodically after 100 seconds, retaining about 90 seconds for CSV and dense review. The play log keeps older sampled routes. No video is uploaded.
- Run `node test-game.cjs` for three hours of **synthetic** events with 144 plays and negative controls. Run `node test-game-room.cjs` with Playwright and Chromium for actual playback, duplicate handling, times, saved logs, reopening, search and JSON export. The browser test uses short practice footage. End-to-end accuracy on a full game, natural replays, substitutions and live broadcasts remains unmeasured.

### Watch from above

[All 22](https://porspective.github.io/read-the-field/film.html?clip=wide) opens with both units in view. [Inside run](https://porspective.github.io/read-the-field/film.html?clip=aerial) starts closer with 21 players and an official. Both are edited practice clips. Players can leave the picture during the play.

Choose **Open overhead** for a local video from directly above. Start before the snap with the line running horizontally, dark helmets above it and white helmets below it. Keep the formation inside the sidelines. The detector looks for blue, white and shadow around small players, ignores the outer 7.5% on either side and checks for a deep official. It can miss players in different colors, at different scales or near the edge. **Open film** and live sources check for a top-down formation and otherwise use the sideline tracker.

Cyan and lime indicate inferred starting sides. Each ring follows a numbered track. Select a ring to see its label and trail. The overhead matcher uses motion, a reference patch, jersey color and distance from nearby tracks. It avoids automatically filling a lost slot with a new player during continuous tracking. **Rescan** can start new paths. Check markers after contact and camera moves. The sideline shotgun heuristic and broadcast scoreboard reader are disabled for overhead clips.

During a short interruption in the same overhead shot, the tracker keeps a recent movement history and the last appearance patch for up to 0.8 seconds from the last measurement. A candidate has to beat the alternatives for both the track and the detection. A confirmed return starts a fresh trail on the same track. Unresolved tracks show their last measured time. Camera cuts end the match. A track number is local to a path, not a roster identity.

### Track the formation from the sideline

Use a steady, elevated sideline shot. Keep the players you care about in frame. Pause on a wide pre-snap view. **Rescan** checks smaller overlapping crops as well as the full field strips. Playback and live feeds use a lighter scan between tracking updates. The meter shows how many distinct positions are tracked across the frame, even when **Solo** hides other markers. Estimated positions and nearly coincident centers are excluded. A full meter can still include officials, substitutes or duplicate detections. It cannot recover players outside the picture.

**Predict → Quick read** checks the tracked positions at that timestamp. With at least eight distinct positions it looks for a line of similarly colored jerseys and a pair at similar depth behind it. It uses the suggested shotgun flag or leaves alignment unknown. Verify the alignment, down and distance before pinning. On uploads and live feeds, a possible shotgun look on the opening scan or a settled formation can also inform the automatic read. The model uses that alignment flag alongside available game context. It has no individual-player inputs. The Buffalo game-book example and guided SMU read keep their own context.

### Pick a player while paused

Tap a marker, label or tracked player to select them without moving the other markers. **Solo** isolates the selection. Tap an unmarked helmet for a new track. At the 22-player limit the app can reuse an unselected automatic slot with no later points. If all 22 are protected, choose **Move** on the track you want to change. Use **Undo** before playing or seeking to restore the last mark. **Play** tracks a new mark even with Auto off, including before the SMU reference frame.

A change in both local tile colors and overall frame color can trigger a shot change. The tracker ends continuous paths there and can start fresh automatic segments. Reselect your player after the cut. Edits between similar angles can still be missed. Fast camera moves and flashes can trigger false cuts. A recorded clip can seek back to recover shorter steps after a large frame skip. A live feed cannot rewind.

## Clip library

The eleven clips are available directly from the film strip. Select a clip to reset the tracks. You can share its URL with the `?clip=` key below. Save any CSV you want to keep before changing sources. The four TV replays open separately in the teams’ players via **4 NFL replays**. Share the video tab if the browser and player allow it. The tracker never needs your account details.

| Clip key | Original film | Creator | Clip and thumbnail license |
| --- | --- | --- | --- |
| buffalo | [Buffalo at Chicago](https://commons.wikimedia.org/wiki/File:Devin_Singletary_touchdown_(51394753691).webm) | Ryan Dickey | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| singletary | [Devin Singletary touchdown](https://commons.wikimedia.org/wiki/File:Devin_Singletary_touchdown_(51394753691).webm) | Ryan Dickey | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| naples | [Naples Middle High School Football](https://www.dvidshub.net/video/939802/afn-naples-naples-middle-high-school-football-b-roll) | Caleb Foote / AFN Naples | [Public domain, reuse conditions](https://www.dvidshub.net/about/copyright) |
| series | [Wide](https://www.pexels.com/video/football-from-a-drone-s-perspective-17879644/) and [tight](https://www.pexels.com/video/drone-football-practice-18450900/) practice edits, with a repeat and black transitions | Jaxon Matthew Willis | [Pexels License](https://www.pexels.com/license/) |
| wide | [Football from a Drone’s Perspective](https://www.pexels.com/video/football-from-a-drone-s-perspective-17879644/) | Jaxon Matthew Willis | [Pexels License](https://www.pexels.com/license/) |
| aerial | [Drone Football Practice](https://www.pexels.com/video/drone-football-practice-18450900/) | Jaxon Matthew Willis | [Pexels License](https://www.pexels.com/license/) |
| bethel | [Team drill](https://commons.wikimedia.org/wiki/File:Justin_Bethel_interception_from_minicamp_day_3.webm) | Atlanta Falcons | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| ridley | [Calvin Ridley](https://commons.wikimedia.org/wiki/File:Minicamp_day_1_highlights_of_WR_Calvin_Ridley.webm) | Atlanta Falcons | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| saubert | [Eric Saubert](https://commons.wikimedia.org/wiki/File:Minicamp_day_1_highlights_of_TE_Eric_Saubert.webm) | Atlanta Falcons | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| smu | [SMU vs Louisville](https://commons.wikimedia.org/wiki/File:Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm) | OutlawRun | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| ucf | [UCF vs FAU](https://commons.wikimedia.org/wiki/File:Milton_Touchdown_Pass_to_Davis.webm) | [Flickr 127662106@N04](https://www.flickr.com/photos/127662106@N04/) | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |

**Focus** is the default highlight. The selected player gets a nameplate and pointer. Other players keep compact markers. With camera correction on, the trail stops across unreliable pans. Switch to Ring, Box, Arrow or Spot under Highlights.

The Singletary and Naples replays start with one supplied label and helmet position each. Tracking follows the decoded frames from there. These labels do not demonstrate automatic player identification. The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.

Clips are trimmed, muted, resized and re-encoded. The Buffalo, SMU and UCF footage is also cropped. Thumbnails are extracted from those edits. No endorsement is implied. For automatic starts the tracker scans the opening frame and accounts for spacing when choosing markers. The featured player starts with a hand-marked location if a detection is nearby, if no starters are found, or if playback starts before the scan finishes. Uploaded videos and live feeds have no saved marks. The guided SMU clip uses its own four starting marks. All later tracking uses decoded frames. Challenges and result times are annotated for the library. The two individual route drills have no run/dropback challenge.

The [NFL game book, page 11](https://static.www.nfl.com/image/upload/v1677629326/gamecenter/55d0de4f-ca11-11eb-a5bf-7852384af74d.pdf#page=11) supplies Buffalo’s pre-snap situation and the outcome. The model receives only the situation. The estimate compares a 2021 preseason play with **later** seasons, 2023–25. This retrospective example is excluded from the benchmark. The displayed percentage is for run versus dropback. Direction is a separate estimate. For a unique 2024 or 2025 scoreboard match on your own footage, the form and archive use earlier seasons only. Editing the inputs prevents incoming reads from overwriting your changes until you reset.

With Playwright and Chromium installed, run `node test-library.cjs` to check all clips, challenge scoring, pins, legacy links and narrow layouts locally.

## NFL tracking data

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

## Route search

[Draw a route or replay two similar starts](https://porspective.github.io/read-the-field/routes.html). I used the [NFL Big Data Bowl sample](https://github.com/nfl-football-ops/Big-Data-Bowl/tree/master/Data) from Kansas City at New England on September 7, 2017. The diagram aligns each player's position at the snap and rotates the field so the offense moves up. All distances are in yards.

Of 69 complete or incomplete passes without penalties, 68 supplied at least one qualifying path. The index contains 310 paths by wide receivers, tight ends, running backs and fullbacks. Each has continuous tracking from snap through release, at least 1.5 seconds of play and at least six yards traveled. Some players may have blocked. Tracking alone can't identify the play call.

The search skips the entire starting play and keeps one match per other play. It ranks by root mean square distance between positions at 15 equal time steps through 1.5 seconds or 24 equal distance steps through six yards. Switching to distance lets players run the same shape at different speeds. Drawings use the length of your sketch and stay in the browser. You can also allow left-right reflections.

In the opening example, Demarcus Robinson (Q4, 6:51) has the closest start to Tyreek Hill (Q2, 2:07) by time. The error across the first 15 samples is 0.25 yards. At exactly 1.5 seconds the two aligned points are 0.26 yards apart. The first sample over one yard apart comes at 1.9 seconds. When the quarterback released the ball on Robinson’s play, 3.7 seconds after the snap, the gap is 14.2 yards. This measures how the paths diverged on different plays.

Download the three files under [Reproduce](#reproduce), then run these checks from the repository root. The interface test uses Playwright and locally installed Chrome. Pass it the public demo URL as an argument to check a deployment.

```sh
python3 build_routes.py data
python3 test-route-data.py data
node --test test-routes.mjs
node test-route-ui.cjs
```

## Reproduce

The self-contained data.html works offline. To regenerate it, use Python 3.10 or later with the standard library. Download the three public files directly from the [NFL Big Data Bowl sample](https://github.com/nfl-football-ops/Big-Data-Bowl/tree/master/Data).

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

[Open the film tracker](https://porspective.github.io/read-the-field/film.html?tracker=1). This is a separate experiment. The video does not supply the NFL statistics above.

1. Choose **SMU vs LOU**, then **Track live** to follow four players on SMU’s touchdown against Louisville. Select **Jabari Mack** and choose **Next estimate** after playback. Watch where the defender disappears behind Romello Brinson. Use **Review** at quarter speed to check how the marker recovers.
2. Pick **Yamir Knight** and **Solo** to see the scoring route. Choose a ring, box, arrow or spotlight, adjust the trail or dim the field around the selected player. The eye toggles a single overlay. Hidden players still track.
3. Open your own clip to start Auto. To correct a track, choose **Move**, tap a helmet and use **Edit player** for the name, number, position and team. Use **Add player** to mark up to 22 people. For the best start, mark them all on the same paused frame. The distant profile looks for a tiny light helmet above a saturated red or blue jersey.
4. Use **Use camera** or **Share tab** for footage you have permission to share. Keep the tracker visible. Auto scans the preview as frames arrive. Resizing the live tab starts fresh automatic paths and retains the original coordinates for previous points. Re-mark custom players after a resize. The app asks for video only and neither uploads nor records the feed. **End live feed** releases the source. Save the CSV before switching clips.
5. To correct a track, select its player, choose **Move** and tap the right helmet. This replaces that player’s later points. **Clear** removes the selected path. **SMU vs LOU** restores the four initial marks.

### Compare two routes

1. Starting from **SMU vs LOU**, turn on **Matchup**, **Follow** and **Track live**. Follow keeps the selected player or pair in view. Use the menu below the film to change opponents.
2. Click **Widest** after the play and choose **Loop 1s** to replay the moment. Click the chart to jump to any other point. The graph shows helmet separation in source video pixels. **Closest** and **Widest** skip estimated positions. Players at different depths can look close together on screen.
3. Use **Draw** to pause a clip and add an arrow, oval or freehand line to the current frame. **Save frame** downloads a local PNG of the view, with the chart in Matchup mode. A live feed supports stills, while drawing and seeking require a clip.

### How it works

In the guided SMU example, playback starts before the snap. Tracking starts at 1.50 seconds with four hand-marked helmet centers. All subsequent positions come from the decoded pixels and frame timestamps. The sample labels use visible jerseys and the [SMU roster](https://smumustangs.com/sports/football/roster/2025), [Louisville roster](https://gocards.com/sports/football/roster/2025) and [official play log](https://smumustangs.com/sports/football/stats/2025/louisville/boxscore/13991). Kevin Jennings threw the touchdown to Knight on the far side. Brinson runs the near route. On uploaded footage the detector assigns temporary track numbers. Names and positions require confirmation.

The standard tracker scores a helmet and upper-body patch against the first mark, the last match and a slowly updated reference. It adjusts the predicted position for the camera pan. In wide views, jersey movement helps separate a player from the background. A sudden stop on a stationary obstacle can trigger a brief estimate. A nearby detection with a compatible jersey color and size can restore a weak track if the match is unambiguous. Missing a scan alone no longer ends a good track.

Use the forward frame button while paused to extend a track. Rewinding and stepping through saved positions preserves the existing points. Short gaps between saved frames can display as estimates. After a long seek, Auto can start fresh segments during playback. For a missing or incorrect marker, use **Move** to place it on the same player again.

The guided SMU and distant-player matcher combines a center-weighted patch, helmet brightness, shoulder and torso colors, recent motion and the initial reference. When a dark helmet and light jersey pass behind a nearby player moving in the same direction, that other track can constrain the search. Weak matches hold the reference fixed. For about half a second the algorithm can project motion and search for a reappearance. Large timestamp gaps or extended losses require another mark. Similar uniforms, dropped frames, crowding and cuts can still cause identity switches. Check the selected player in the magnified view.

Orange dashes show estimates. After reacquisition, the app interpolates between the surrounding observations for review. The CSV distinguishes new detections, detector corrections, manual marks, tracked points, predictions, interpolations and reacquisitions. Estimated rows have blank match errors. Positions use pixels in the source frame and times are in seconds from the clip or live preview start.

**Follow camera pan** shifts the older points of a trail to account for camera movement. Each frame contributes up to 24 textured patches. The algorithm averages the displacements of patches that agree across multiple columns. Weak agreement breaks the trail into segments. Toggle the correction off to see the original path. This estimates translation only. Zoom, perspective and moving foreground objects can distort the result. CSV positions and simultaneous helmet gaps stay in the original video coordinates. The app does not measure yards or identify a play call.

Serve this folder over HTTPS or a loopback address such as http://localhost:8000 with `python3 -m http.server 8000 --bind 127.0.0.1`. Live options depend on browser support and permissions. Protected video may be blocked.

### Overhead tracking checks

Run `node test-overhead.cjs` with FFmpeg installed. The tracker receives video frames only. The test uses approximate hand-marked positions in `wide-checks.json` and `aerial-checks.json`. Opening detections must match all starting players one to one within 10 pixels. At later checkpoints, each measured position must be within 14 pixels of that same player on the 1152 × 648 frame and at least as close to that player as to anyone else. Lost tracks and estimates count as misses. Off-screen references are null. An identity that returns after a gap can score on a later frame.

| Practice clip | Opening | 30 fps | 10 fps |
| --- | ---: | ---: | ---: |
| All 22 | 22 / 22 | 184 / 188 | 183 / 188 |
| Inside run | 21 / 21 | 62 / 63 | 61 / 63 |

The wide check samples nine times from 1 through 6 seconds. The tighter view samples 4, 5 and 6 seconds. These development clips informed the tracker. Labels during contact are approximate. Browser decoding and frame timing can change results. This measures selected visible positions on these two clips. It does not establish uninterrupted identity, accuracy on unseen games or play prediction accuracy.

The test also reverses the player array and compares the entire output frame by frame. To simulate an interrupted feed, it withholds frames 64–79 and scores the remaining visible checkpoints starting at frame 80. All 22 scored 103/144 and Inside run scored 58/63. These are short, same-camera interruptions. This test does not simulate a game-long broadcast or identify players by name.

With Playwright installed, run `node test-recovery.cjs` to check a 10 fps browser-decoded interruption. This feeds a controlled gap into the live tracking code, then checks the selected receiver against an independent hand mark after the crossing. It does not require camera access.

### Can a tracker check its own work?

[Open UCF vs FAU](https://porspective.github.io/read-the-field/film.html?clip=ucf) and pause at five seconds. Look at the near receiver in black and the defender in white. In a standalone replay the tracker placed their helmets **112 pixels apart**. Hand marks on the same frame put them about **172 pixels apart**. The receiver track had drifted 57 pixels from its reference. Running backward for half a second came within **2 pixels** of its own earlier position.

Run `node audit-gap.cjs` with FFmpeg on PATH to reproduce the gap table. Add `--json` for per-player positions, references, errors and flags or `--10fps` to process every third frame. The test uses the same six starting clicks and three development clips as the sideline checks. It runs offline, without corrections from the browser detector. No new automatic warning has been enabled in the player.

For each half-second endpoint a fresh tracker starts from the forward estimate using the original size hint. It traces the same frames in reverse and compares its return position to the **forward track** at the start of that interval. Both directions estimate camera translation. The check requests review above 18 pixels of return error. Missing or predicted endpoints count separately. The reference test scores the forward endpoint independently against a hand mark within 18 pixels. Later hand marks never guide either pass.

| Frame rate | Within return threshold, hit / miss | Flagged, hit / miss | Check unavailable, hit / miss |
| --- | ---: | ---: | ---: |
| 30 fps | 54 / 2 | 4 / 0 | 0 / 0 |
| 10 fps | 50 / 1 | 5 / 0 | 2 / 2 |

At 30 fps the warning missed both errors and flagged four positions within tolerance. A tracker can retrace a drifting path. There are only ten checks per player and the same receiver accounts for both misses at 30 fps. These results describe this test. They do not measure continuous identity or general accuracy. A common camera translation cancels in the same-frame gap. Zoom, perspective and depth remain uncalibrated. The values describe screen pixels on a 1024 × 530 clip, with no yardage or coverage assignment inferred.

### Sideline tracking checks

Run `node test-field-track.cjs` with Node and FFmpeg. The test seeds six targets on the Buffalo, UCF and Ridley clips, then checks their positions every half second for five seconds. The same starting locations go to both matchers. Each check requires a measured point within 18 pixels of the hand-marked helmet. Lost and estimated points count as misses. These are development samples, with no periodic detector corrections. They measure individual locations, so a miss followed by recovery can still earn later matches.

| Decoded frames used | Previous matcher | New matcher |
| --- | ---: | ---: |
| Every frame at 30 fps | 45 / 60 | 58 / 60 |
| Every third frame at 10 fps | 39 / 60 | 57 / 60 |

A receiver crossing behind the sideline down marker remains difficult, especially when frames are skipped. The tests use the same clips used during development and do not establish accuracy for other cameras, whole formations or play forecasts.

### Check the example

Run `node test-track.cjs` with Node and FFmpeg installed. Three four-player tests check the overlap, recovery and manually reviewed positions at four frames, with all frames, with five omitted and with nine omitted. Each run checks cumulative camera movement and verifies a reset on a cut to a blank frame. A separate single-player test starts at one second and checks 20 approximate Brinson helmet centers at 30 fps, then skips frames to exercise 15 and 10 fps. All checks cover one play. The browser never loads the test labels.

Chromium tests covered local video, roster changes, review, highlights, matchup replay, zoom, drawing, PNG and CSV export and simulated live inputs including the example replayed through a canvas stream. Physical cameras and third-party broadcasts were not tested.

### Film credit

[Southern Methodist University vs. Louisville 2025 touchdown pass](https://commons.wikimedia.org/wiki/File:Southern_Methodist_University_vs._Louisville_2025_touchdown_pass.webm) by OutlawRun, via Wikimedia Commons. The cropped, muted, trimmed and re-encoded video sample and its annotated preview are available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The creator has no affiliation with this project.

## Predict the next play

[Call the next play](https://porspective.github.io/read-the-field/film.html#predict) uses 104,292 regulation snaps from 855 games, including the postseason, across all 32 teams in the 2023–25 NFL seasons. Change the game situation or try **Play vs model** for five 2025 snaps excluded from training. Change the scope above the field to compare an offense, opponents facing a particular defense, a matchup or the whole league. Click any populated zone to filter the history. The season and call filters only affect the list.

### What counts as a hit

The question assumes a run or dropback. A sack or quarterback scramble counts as a dropback. The dataset uses records labeled run or pass, with a down in regulation, excluding two-point attempts. No penalties marked as no-plays, spikes, kneels, kicks or punts are targets. The challenge and test model only fit on the 70,019 eligible snaps from 2023–24. The interactive estimates fit on all three seasons.

| Test on the 2025 season | Correct | Accuracy |
| --- | ---: | ---: |
| Always predict dropback | 20,647 / 34,273 | 60.2% |
| Model without shotgun flag | 24,243 / 34,273 | 70.7% |
| Model with shotgun flag | 25,509 / 34,273 | 74.4% |
| Both call and area, with shotgun flag | 7,998 / 31,695 mapped | 25.2% |

On the same 2025 records the previous model got 23,925 right without alignment and 25,380 with it. The Brier score (lower is better) improved from 0.1890 to 0.1837 and from 0.1744 to 0.1707 respectively. The 2024 check trained only on 2023 also improved both measures. These are repeated historical evaluations on structured fields. They exclude OCR errors, estimating the alignment from video and custom team logs.

The final row requires the run side, or the throw's depth category and side, to match as well. It excludes plays with no mapped direction. The model cannot infer playbook names, routes, or a quarterback’s intended read. Accuracy on one held-out season does not establish performance in future games.

### Model and data

The inputs are offense, defense, down, distance, yards to the goal line, quarter, time remaining, offensive score margin and optionally the shotgun flag. The browser uses 82 shallow gradient-boosted decision trees trained for binary log loss. The inputs include exact yards, goal-to-go, time to halftime or the end of regulation and the magnitude of the lead. Each snap contributes once with its recorded alignment and once with alignment masked. The models in models.js are trained through 2023, 2024 or 2025. Predictions for matched archived snaps use only prior seasons. The remaining average differences for offense and defense are regularized toward zero and weighted most strongly near a 50–50 split. Choose Unknown to omit the alignment entirely. See fit_model.py and forecast.js for training and inference.

For the more specific area pick, the model assumes the top call and a mapped play. It combines the team's counts with 40 observations distributed according to league rates in the same down, distance band, alignment and red-zone group. Separately, the field map shows raw shares across all mapped calls for the selected scope, down, distance band and alignment. No row in the map represents field coordinates.

The bundled snaps.json is a compact numeric adaptation of [nflverse play-by-play](https://github.com/nflverse/nflverse-data/releases/tag/pbp) by nflverse contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Game entries pair game ID and date. Each snap stores game index, play ID, offensive and defensive team indexes, down, yards to go, yards to goal, quarter, seconds left in quarter, offensive lead, shotgun flag, dropback flag, zone, gain, outcome and offensive touchdown flag. Zone 0 is unknown. Zones 1–3, 4–6 and 7–9 are left/middle/right for runs, short passes and deep passes respectively. Outcomes 0–5 mean run, sack, scramble, interception, completion and other pass.

Run the verification on the bundled data with Node. To refresh the same seasons from upstream, run the remaining commands. Historical data corrections can change the counts.

```sh
node test-forecast.cjs
mkdir -p data
for year in 2023 2024 2025; do
  curl -fL "https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_${year}.csv.gz" -o "data/$year.csv.gz"
done
python3 build_snaps.py
# Requires NumPy
python3 fit_model.py
node test-forecast.cjs
```

### Automatic video analysis

[Try Auto on the raw clip](https://porspective.github.io/read-the-field/film.html?auto=1) or open a recording, camera or shared tab. Auto scans the video before drawing overlays. The first run downloads the [local detection and text models](engine/README.md) and play data. Use a recent browser with WebAssembly SIMD, OffscreenCanvas and DecompressionStream. Camera and screen capture require permission and a secure context.

- The detector checks overlapping field crops for people, ranks them using size, turf and neighboring players, and starts up to 22 numbered tracks. It uses motion and local appearance between scans. A lost slot can start a new path, marked **new detection** in CSV. Numbers identify slots. They can switch people. Edit the name or correct a mark to keep a slot from automatic reassignment. Rescan starts new segments on available automatic tracks.
- A backfield pair behind a cluster suggests a possible shotgun alignment. The English text reader checks common CBS and NBC score graphics in a full 16:9 picture, including letterboxed feeds. It also looks for down and distance near the top and bottom edges. Either can trigger a league tendency from 2023–24. A college clip can show an NFL comparison. Estimates can start after the snap if the camera misses the setup.
- For a possible game match, both team abbreviations, both scores, quarter, clock, down and distance must resolve to one archived snap within a small clock tolerance. For 2024 and 2025 matches, the forecast uses earlier seasons only. Five seconds after the read, the possible game log appears. It supplies names and the recorded outcome. The video does not establish that the play is the same or that the result occurred at that time. The companion results.json stores both pre-play scores and indexes into a player name list for each row of snaps.json, from the same nflverse data and license.
- Wide, uninterrupted views of green turf work best. The field filter also checks for snow and isolated runners in closer shots. Cuts, occlusion, camera motion, distant players and officials can throw off tracks. Partial graphics, unusual layouts and compression can change or prevent a read. The benchmark above used clean structured data. It does not measure automatic recognition accuracy.

Run `node test-auto.cjs` to verify score parsing, missing data handling, the unique-play lookup and separation between the target result and the forecast. For browser checks with real clips, see [the broadcast test](#broadcast-test).

### Use with film

Press **Play** on the SMU example to watch the read change as the film runs. Use the four buttons below the video to jump between the formation, snap, release and result. The overlay is included in **Save frame**. The sample read uses the 11 earlier SMU offensive third downs in the [official game log](https://smumustangs.com/sports/football/stats/2025/louisville/boxscore/13991). Seven of the eight with four to eight yards to go were passes. Four of those seven passes went short right, from the offense’s perspective. The end-zone region uses hand-aligned field landmarks. The play milestones and result are annotated for this example. The college demo is separate from the NFL accuracy test.

Open a recording or connect a live feed, then choose **Predict**. Use **Quick read** with only down and distance or enter the full situation under **Full NFL model**. Press **Pin prediction here** before the snap. Mark **Run** or **Dropback** when the result is visible. The prediction is frozen at the original timestamp. The result appears from its own timestamp onward. Each additional pin starts a new play. On a recording, use the markers to jump back or undo a result and remove a pin. Live streams cannot rewind.

Quick read compares against 2023–25 NFL plays with the same down and distance band (1, 2–3, 4–6, 7–10 or 11+ yards). Optionally specify alignment and name a team to include its labeled results from the same situation. Earlier results on the current recording and previously logged calls from other videos are pooled using that name. The NFL reference rate gets the weight of eight observations. Without NFL history at least three local results are required. This is a heuristic for games with limited context, including college film. It has no measured non-NFL accuracy. A partial scoreboard read uses a 2023–24 reference and can narrow to the last two minutes of a half with 60 or more matching examples. NFL estimates use the historical database above. Manual predictions take precedence over automatic estimates. The browser saves notes and timestamps locally when storage is available. A fingerprint of the recording size and its first and last 64 KiB links those markers to the clip when reopened. Video stays on the device. Local logs never enter the NFL benchmark.

### Formation checks

Run `node test-formation.cjs` to follow 22 separated moving textures over 30 frames after seeding. Supply the optional directory with the two Big Data Bowl CSVs (`node test-formation.cjs data`) to check the formation rule on 132 complete, labeled snap frames from the Kansas City–New England sample game. The side-view projection gives every player the same height and assigns a light or dark jersey from the known team. These are idealized coordinates. No camera detection is involved.

The rule suggested shotgun on 70 of 73 SHOTGUN snaps, 1 of 25 SINGLEBACK, 3 of 8 PISTOL, 0 of 9 EMPTY, 0 of 11 I_FORM and 0 of 6 JUMBO. These labels are separate formation categories. The rule looks for a pair and misses empty backfields. This game was used during development. The counts do not establish accuracy on unseen games.

### Broadcast test

The test set has **four plays**. These are development checks on a small sample. Multiple frames from one play share the same scoreboard and many of the same players. The Ravens play was added after developing the scoreboard templates. Player placement was evaluated on the same clips used to refine the field filters.

| Check | Earlier version (99720d4) | Updated |
| --- | ---: | ---: |
| Correct play found in the archive from the scoreboard | 0 / 12 | 12 / 12 |
| Frames with at least one automatic candidate selected | 22 / 36 | 36 / 36 |
| Frames with a selected marker within 20 pixels of the runner’s helmet | 1 / 16 | 10 / 16 |

A selected candidate may be a different player, official or sideline worker. The last check compares up to 22 estimated centers with a hand-marked helmet location in a 1152 × 648 picture. It does not measure identity continuity or whether the model knows who has the ball. A helmet near a pile of players is especially hard to score. Archive lookup measures recognition of past plays. These numbers do not measure prediction accuracy on live games.

For the 0.15-second frame of each highlight, the detailed scan placed 55 markers. Of these, 46 matched the 82 approximate helmet locations marked on 720 × 405 contact sheets. The six-slot version (3cc1c0b) matched 21 of the same 82. Each marker and reference can match once within 16 pixels. New counts were 13/20 (Jacksonville), 11/20 (Buffalo), 9/21 (snow) and 13/21 (Baltimore). Individual positions in a pile can be ambiguous. This checks placement in four stills only. Continuous playback uses fewer crops.

The test uses the following public highlights. These broadcast clips are linked externally. Only the separately credited library footage is bundled.

- `bark` uses the [Eagles’ backward hurdle highlight](https://www.philadelphiaeagles.com/video/highlight-saquon-barkley-leaps-backwards-over-jaguars-defender).
- `allen` uses the [Bills’ fourth-down touchdown highlight](https://www.buffalobills.com/video/can-t-miss-play-josh-allen-s-clutch-td-run-on-fourth-down-boosts-bills-lead-to-30-21-bills-vs-chiefs).
- `snow` uses the [Eagles’ 78-yard playoff run](https://www.philadelphiaeagles.com/video/highlight-rams-eagles-saquon-barkley-rushes-for-a-78-yard-td-vs-rams).
- `ravens` uses the [Eagles’ touchdown in Baltimore](https://www.philadelphiaeagles.com/video/highlight-eagles-ravens-saquon-barkley-rushes-for-a-25-yard-touchdown-vs-baltimore-ravens).

To repeat the check with local frames you have permission to use, install Playwright and its Chromium browser. Run `node test-broadcast.cjs /path/to/frames`. Use 1280 × 720 PNGs named like `bark-0.15.png` for each clip at 0.15, 1.3, 3.2, 5.6, 7.6, 9.5, 10.45, 11.5 and 12.5 seconds. The script reads the scoreboard on the first three frames and compares helmet locations on the last four. Different edits, player controls, compression or renderers can change the results. The script runs locally in an isolated browser and reports regressions against the counts above.
