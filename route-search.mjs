// Coordinates in yards from a common snap point, positive right and upfield.
export function measure(points, mode = "shape") {
  const axis = [0];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i],
      [a, b] = points[i - 1];
    axis.push(
      mode === "time" ? i / 10 : axis[i - 1] + Math.hypot(x - a, y - b),
    );
  }
  return { points, axis, end: axis.at(-1) };
}
export function at(track, d) {
  const { points, axis, end } = track;
  if (d <= 0) return points[0];
  if (d >= end) return points.at(-1);
  let i = 1;
  while (axis[i] < d) i++;
  const f = (d - axis[i - 1]) / (axis[i] - axis[i - 1]);
  return points[i].map((x, c) => points[i - 1][c] * (1 - f) + x * f);
}
export function cut(track, d) {
  return [...track.points.filter((_, i) => track.axis[i] < d), at(track, d)];
}
export function mirror(points) {
  return points.map(([x, y]) => [-x, y]);
}
export function compare(
  source,
  records,
  { mode = "shape", span = 6, reflect = false } = {},
) {
  const ref = measure(source.points, mode);
  if (!(span > 0) || ref.end + 1e-8 < span) return [];
  const count =
    mode === "time"
      ? Math.round(span * 10)
      : Math.max(12, Math.round(span * 4));
  const steps = Array.from(
    { length: count },
    (_, i) => (span * (i + 1)) / count,
  );
  const target = steps.map((t) => at(ref, t));
  const byPlay = new Map();
  for (const row of records) {
    if (row.play === source.play) continue;
    const route = measure(row.points, mode);
    if (route.end + 1e-8 < span) continue;
    let err = 0,
      flipped = 0;
    steps.forEach((d, i) => {
      const [x, y] = at(route, d),
        [a, b] = target[i];
      err += (x - a) ** 2 + (y - b) ** 2;
      flipped += (x + a) ** 2 + (y - b) ** 2;
    });
    const mirrored = reflect && flipped < err;
    const rms = Math.sqrt((mirrored ? flipped : err) / count);
    if (!byPlay.has(row.play) || byPlay.get(row.play).rms > rms)
      byPlay.set(row.play, {
        row,
        mirrored,
        rms,
        track: mirrored ? measure(mirror(row.points), mode) : route,
      });
  }
  return [...byPlay.values()].sort(
    (a, b) => a.rms - b.rms || a.row.play - b.row.play,
  );
}
