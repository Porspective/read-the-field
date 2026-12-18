// Marked film landmarks in a 720 x 405 reference frame. Each pinpoint is a
// foot position and a signed offset for its number. Mark only the two stops.
const DefenseData = (() => {
  const clips = [
    {
      id: "ari",
      game: "2024_06_ARI_GB",
      pid: 999,
      code: "M",
      rush: 4,
      off: "GB",
      def: "ARI",
      team: "Cardinals",
      down: "3rd & 5",
      clock: "Q2 15:00",
      cut: 1.8,
      early: [
        [483, 108, 42, -34],
        [538, 201, 54, -10],
        [474, 321, 64, -18],
      ],
      late: [
        [575, 119, 42, -21],
        [652, 217, 36, -38],
        [581, 336, 69, -28],
      ],
      cue: "Watch 1 and 2 stay deep. Does 3 follow his receiver or guard the sideline?",
      hint: "Two deep players can mean zone or man underneath. The corner keeps matching the receiver instead of sitting near the sideline.",
      lesson:
        "Arizona kept two deep defenders and matched receivers underneath. That last part separates 2-Man from Cover 2 zone.",
      finish:
        "Romeo Doubs broke out toward the sideline for a 10-yard touchdown. Watch the space underneath the deep help.",
      job: 1,
      options: ["2", "1", "M"],
    },
    {
      id: "gb",
      game: "2024_01_GB_PHI",
      pid: 2381,
      code: "1",
      rush: 4,
      off: "PHI",
      def: "GB",
      team: "Packers",
      down: "2nd & 7",
      clock: "Q3 14:22",
      cut: 2.1,
      early: [
        [334, 97, -62, -26],
        [354, 338, -85, -16],
      ],
      late: [
        [173, 84, -68, -24],
        [129, 337, -71, -26],
      ],
      cue: "Both corners run with the wideouts. How much help do they have deep? Use a clue for the offscreen safety.",
      hint: "One deep safety is beyond this crop. Underneath, defenders turn and run with individual receivers.",
      lesson:
        "Green Bay played man with one deep helper. The two corners are visible here. The deep safety starts beyond the TV frame.",
      finish:
        "A.J. Brown ran past the coverage for a 67-yard score. A lone deep safety has a long way to go to reach the sideline.",
      job: 0,
      options: ["1", "3", "0"],
    },
    {
      id: "la",
      game: "2024_14_BUF_LA",
      pid: 2706,
      code: "3",
      rush: 5,
      off: "BUF",
      def: "LA",
      team: "Rams",
      down: "3rd & 8",
      clock: "Q3 4:04",
      cut: 1.65,
      early: [
        [501, 109, 65, -16],
        [488, 175, 84, -10],
        [582, 319, 58, -20],
      ],
      late: [
        [656, 114, -59, -39],
        [568, 157, 60, 10],
        [613, 309, 53, -38],
      ],
      cue: "Watch 1 and 3 give ground. Does 2 turn to follow a receiver or face the quarterback?",
      hint: "The chart gives the corners a deep third each. A safety takes the middle third, outside this crop.",
      lesson:
        "The Rams split the deep field into thirds. Five rushed here, so only three defenders were left underneath those three deep zones.",
      finish:
        "Khalil Shakir caught a slant and took it 51 yards for a touchdown. The catch came underneath the deep coverage.",
      job: 0,
      options: ["4", "3", "1"],
    },
    {
      id: "mia",
      game: "2024_02_BUF_MIA",
      pid: 315,
      code: "0",
      rush: 5,
      off: "BUF",
      def: "MIA",
      team: "Dolphins",
      down: "4th & 3",
      clock: "Q1 9:55",
      cut: 1.3,
      early: [
        [416, 296, 47, 24],
        [483, 251, 3, -91],
        [546, 255, 41, -78],
      ],
      late: [
        [417, 300, 55, 7],
        [515, 243, 11, -90],
        [591, 230, 38, -69],
      ],
      cue: "Fourth down. Look at the traffic near the line and the space behind the matchups.",
      hint: "The chart shows man coverage with no dedicated safety protecting the deep middle. The number of rushers alone can’t tell you that.",
      lesson:
        "Miami played man without a designated deep helper. Five rushed. The zero describes deep help, not how many players blitz.",
      finish:
        "James Cook slipped out for a 17-yard touchdown. With nobody assigned to the deep middle, a short completion can go a long way.",
      job: 0,
      options: ["1", "M", "0"],
    },
    {
      id: "sea",
      game: "2024_08_BUF_SEA",
      pid: 2064,
      code: "3",
      rush: 4,
      off: "BUF",
      def: "SEA",
      team: "Seahawks",
      down: "2nd & 10",
      clock: "Q2 0:25",
      cut: 1.45,
      early: [
        [54, 118, 38, -53],
        [221, 162, 60, 16],
        [254, 276, -71, 6],
      ],
      late: [
        [93, 97, 65, -28],
        [106, 169, 70, -15],
        [126, 304, 63, 5],
      ],
      cue: "Watch 3 back off as the short route crosses inside. Who stays with the receiver?",
      hint: "Four rushed. The chart shows three deep zones and four underneath. Watch the underneath defenders keep their eyes inside.",
      lesson:
        "Seattle and the Rams both used Cover 3. Seattle rushed four and had an extra defender underneath. The shell can stay the same while the rush changes.",
      finish:
        "Dalton Kincaid scored from 12 yards out. Watch how long Allen holds the ball before the throwing lane opens.",
      job: 1,
      options: ["3", "2", "4"],
    },
  ];
  // Diagram coordinates describe a teaching example, not measured NFL locations.
  // Each role defines the highlighted defender, decision, correct landing spot,
  // and two plausible mistakes. Landmarks below are in a 720 x 405 playbook.
  const spots = {
    left: [137, 89, "Deep left"],
    mid: [360, 71, "Deep middle"],
    right: [583, 89, "Deep right"],
    half: [216, 88, "Left half"],
    farhalf: [504, 88, "Right half"],
    quarter: [285, 82, "Inside quarter"],
    flat: [74, 231, "Left flat"],
    far: [646, 231, "Right flat"],
    hook: [355, 202, "Underneath"],
    seam: [230, 176, "Left seam"],
    out: [159, 139, "Outside release"],
    back: [466, 217, "Running back"],
    blitz: [373, 352, "Rush the QB"],
    trail: [517, 164, "Stay in trail"],
    cross: [423, 190, "Crossing route"],
  };
  const rules = {
    0: {
      deep: 0,
      man: true,
      summary: "Man · No deep help",
      read: "Every eligible receiver has a matchup. No defender waits deep as a free safety.",
      jobs: [
        [
          "Backer",
          [429, 271],
          "The back releases to your right. He’s your man. Where do you go?",
          ["back", "mid", "blitz"],
          "Stay with the back. If you rush instead, the quarterback has an immediate throw with no deep safety behind you.",
        ],
        [
          "Corner",
          [108, 259],
          "Your receiver goes vertical. You have no safety help. What takes priority?",
          ["left", "flat", "hook"],
          "Stay on top of the outside receiver. Losing him deep leaves no free safety to repair the mistake.",
        ],
      ],
    },
    1: {
      deep: 1,
      man: true,
      summary: "Man · One deep",
      read: "One defender patrols the deep middle while teammates match receivers underneath.",
      jobs: [
        [
          "Free safety",
          [360, 152],
          "You’re the only deep help. Both outside receivers go long. Where do you start?",
          ["mid", "flat", "blitz"],
          "Stay deeper than the routes and split the threats. Driving on the first short cut opens the middle.",
        ],
        [
          "Corner",
          [111, 255],
          "Your man runs up the sideline. The safety is in the middle. What do you protect?",
          ["out", "hook", "far"],
          "Stay attached to the outside release. Help in the middle doesn’t cover the whole sideline.",
        ],
      ],
    },
    M: {
      deep: 2,
      man: true,
      summary: "Man · Two deep",
      read: "Two safeties divide the deep field. Five underneath defenders run with individual receivers.",
      jobs: [
        [
          "Right safety",
          [483, 161],
          "Your corner trails a receiver up the right sideline. Where is your help needed?",
          ["farhalf", "flat", "hook"],
          "Stay above the right-side routes. The corner can trail because you own that deep half.",
        ],
        [
          "Slot defender",
          [483, 253],
          "Your receiver pushes up the right seam. With a safety above you, where do you go?",
          ["trail", "far", "mid"],
          "Stay tight to the receiver’s inside hip. The safety protects the top. Passing him off like a zone leaves him free underneath.",
        ],
      ],
    },
    2: {
      deep: 2,
      man: false,
      summary: "Zone · Two deep",
      read: "Two safeties split the deep field. The corners can defend the short area by each sideline, called the flat.",
      jobs: [
        [
          "Left corner",
          [130, 269],
          "The outside receiver goes deep and a back leaks left. After disrupting the release, where do you settle?",
          ["flat", "mid", "farhalf"],
          "Sink under the vertical route, then defend the flat when the throw goes outside. Your safety owns the deep half.",
        ],
        [
          "Left safety",
          [240, 155],
          "The corner squats on a short out. A second route pushes deep on the left. Where are you needed?",
          ["half", "far", "blitz"],
          "Get over the vertical threat in your half. The short outside route belongs to the corner.",
        ],
      ],
    },
    3: {
      deep: 3,
      man: false,
      summary: "Zone · Three deep",
      read: "Two outside defenders and a middle safety split the deep field into thirds. Underneath defenders watch the shorter routes.",
      jobs: [
        [
          "Left corner",
          [140, 225],
          "A short route breaks outside while a receiver runs deep past you. Which space is yours?",
          ["left", "flat", "hook"],
          "Keep the deepest threat in front of you in the outside third. Let the underneath defender handle the short throw.",
        ],
        [
          "Middle safety",
          [357, 156],
          "Both corners drop outside. A fast receiver attacks the middle. Where do you go?",
          ["mid", "far", "flat"],
          "Stay over the middle third. The corners handle the outside thirds, so a jump toward either sideline opens the middle.",
        ],
      ],
    },
    4: {
      deep: 4,
      man: false,
      summary: "Zone · Four deep",
      read: "Four defenders divide the deep field into quarters. Safeties can match inside receivers when they go vertical.",
      jobs: [
        [
          "Inside safety",
          [280, 163],
          "The inside receiver runs straight upfield. Your corner has the outside route. What do you take?",
          ["quarter", "flat", "blitz"],
          "Carry the inside vertical through your quarter. The outside corner is occupied by the wideout.",
        ],
        [
          "Outside corner",
          [128, 238],
          "Two receivers attack deep on your side. The safety handles the inside one. Where are you needed?",
          ["left", "quarter", "hook"],
          "Run with the outside vertical through your quarter. Chasing the inside route would put two defenders in the same lane.",
        ],
      ],
    },
  };
  return { clips, rules, spots };
})();
if (typeof module !== "undefined") module.exports = DefenseData;
