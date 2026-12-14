"use strict";
const Quarterback = (() => {
  // The classifier has access to geometry and field position only.
  // Sensor paths end two ticks before release. Film supplies one pre-throw frame.
  function inputs({ options, defenders }) {
    return options.map(({ path, role }) => {
      const [x, y] = path.at(-1),
        [a, b] = path[0];
      const distance = ([u, v]) => Math.hypot(u - x, v - y);
      const gap = Math.min(...defenders.map((p) => distance(p.at(-1))));
      const earlier = Math.min(
        ...defenders.map((p) => Math.hypot(p[0][0] - a, p[0][1] - b)),
      );
      // Closest defender to the interior of the straight passing lane.
      let lane = 10;
      for (const path of defenders) {
        const [u, v] = path.at(-1);
        const t = (u * x + v * y) / Math.max(0.01, x * x + y * y);
        if (t > 0.15 && t < 0.92)
          lane = Math.min(lane, Math.hypot(u - t * x, v - t * y));
      }
      return [
        Math.min(gap, 7) / 4,
        Math.max(-4, Math.min(4, gap - earlier)) / 4,
        Math.min(1, lane / 6),
        Math.abs(x) / 20,
        y / 20,
        Math.hypot(x - a, y - b) / 6,
        Math.abs(x - a) / 5,
        (y - b) / 6,
        Number(y <= 3),
        Number(role === "WR"),
        Number(role === "TE"),
      ];
    });
  }
  function probabilities(features, weights) {
    const logits = features.map((v) =>
      v.reduce((sum, f, j) => sum + weights[j] * f, 0),
    );
    const values = logits.map((x) => Math.exp(x - Math.max(...logits)));
    const sum = values.reduce((s, v) => s + v, 0);
    return values.map((v) => v / sum);
  }
  function train(firstHalf, film = false) {
    // Film has no verified velocities, earlier positions or position groups.
    function features(p) {
      const matrix = inputs(p);
      return film
        ? matrix.map((row) => [0, 2, 3, 4, 8].map((j) => row[j]))
        : matrix;
    }
    if (!firstHalf.length || firstHalf.some((p) => p.q > 2))
      throw Error("First half only");
    const rows = firstHalf.map((p) => ({ x: features(p), y: p.answer }));
    // L2-regularized conditional logistic regression, one choice per pass.
    const w = Array(rows[0].x[0].length).fill(0);
    for (let n = 0; n < 180; n++) {
      const grad = w.map((v) => -2 * v);
      for (const { x, y } of rows) {
        const prob = probabilities(x, w);
        x.forEach((v, i) =>
          v.forEach((z, j) => (grad[j] += z * (Number(i === y) - prob[i]))),
        );
      }
      w.forEach((v, j) => (w[j] = v + (0.5 * grad[j]) / rows.length));
    }
    return ({ options, defenders }) => {
      const probs = probabilities(features({ options, defenders }), w);
      return { choice: probs.indexOf(Math.max(...probs)), probs };
    };
  }
  return { inputs, train };
})();
if (typeof module !== "undefined") module.exports = Quarterback;
