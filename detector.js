// YOLOX-Nano inference runs off the playback thread. No frame leaves this worker.
"use strict";
importScripts("engine/ort.wasm.min.js");
let model;
async function init() {
  const [bytes, r] = await Promise.all([
    fetch("engine/nano.onnx").then((r) => r.arrayBuffer()),
    fetch("engine/simd.bin"),
  ]);
  if (!r.ok) throw Error("Runtime unavailable");
  const bin = await new Response(
    r.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  const url = URL.createObjectURL(
    new Blob([bin], { type: "application/wasm" }),
  );
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { "ort-wasm-simd.wasm": url };
  try {
    return await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
const edge = 416,
  area = edge * edge;
const canvas = new OffscreenCanvas(edge, edge);
const g = canvas.getContext("2d", { willReadFrequently: true });
async function detect(bitmap, left, top, size, snow = false) {
  g.fillStyle = "#727272";
  g.fillRect(0, 0, edge, edge);
  g.drawImage(bitmap, left, top, size, size, 0, 0, edge, edge);
  const rgba = g.getImageData(0, 0, edge, edge).data;
  if (snow) {
    for (let i = 0; i < rgba.length; i += 4)
      for (let c = 0; c < 3; c++)
        rgba[i + c] = (rgba[i + c] - 158) * 1.65 + 128;
  }
  const input = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) {
    input[i] = rgba[4 * i + 2];
    input[i + area] = rgba[4 * i + 1];
    input[i + area * 2] = rgba[4 * i];
  }
  const outputs = await model.run({
    [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, edge, edge]),
  });
  const data = outputs[model.outputNames[0]].data;
  const boxes = [];
  let i = 0;
  for (const stride of [8, 16, 32]) {
    const scale = (size / edge) * stride;
    for (let y = 0; y < edge / stride; y++)
      for (let x = 0; x < edge / stride; x++, i += 85) {
        const score = data[i + 4] * data[i + 5];
        if (score < 0.16) continue;
        const w = Math.exp(data[i + 2]) * scale,
          h = Math.exp(data[i + 3]) * scale;
        const cx = (x + data[i]) * scale,
          cy = (y + data[i + 1]) * scale;
        if (
          cx < w * 0.42 ||
          cx > size - w * 0.42 ||
          cy < h * 0.44 ||
          cy > size - h * 0.44
        )
          continue;
        boxes.push({ x: left + cx, y: top + cy, w, h, score });
      }
  }
  return boxes;
}
function overlap(a, b) {
  const width = Math.min(a.w, b.w, (a.w + b.w) / 2 - Math.abs(a.x - b.x));
  const height = Math.min(a.h, b.h, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
  if (width <= 0 || height <= 0) return 0;
  return (width * height) / (a.w * a.h + b.w * b.h - width * height);
}
self.onmessage = async ({ data: { frame, tiles, id, extra = [] } }) => {
  try {
    if (!model) model = await init();
    const start = performance.now(),
      boxes = [];
    for (const tile of tiles) boxes.push(...(await detect(frame, ...tile)));
    const unique = [];
    for (const b of boxes.sort((a, b) => b.score - a.score)) {
      if (!unique.some((a) => overlap(a, b) > 0.4)) unique.push(b);
    }
    if (extra.length) {
      const supplements = [];
      for (const tile of extra)
        supplements.push(...(await detect(frame, ...tile)));
      for (const b of supplements.sort((a, b) => b.score - a.score)) {
        if (
          b.score < 0.4 ||
          unique.some(
            (a) =>
              overlap(a, b) > 0.48 ||
              Math.hypot(a.x - b.x, a.y - b.y) < Math.min(a.h, b.h) * 0.26,
          )
        )
          continue;
        unique.push(b);
      }
    }
    postMessage({
      id,
      boxes: unique,
      ms: Math.round(performance.now() - start),
    });
  } catch (e) {
    postMessage({ id, error: String(e) });
  } finally {
    frame.close();
  }
};
