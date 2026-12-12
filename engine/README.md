# Local video analysis dependencies

These assets are served with the application. The browser runs inference locally. No video frames are sent to a recognition service.

- [YOLOX Nano](https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx) from Megvii, release 0.1.1rc0, renamed nano.onnx. See LICENSE-yolox. The detector uses the COCO person class. It has no player identity labels.
- [ONNX Runtime Web 1.17.3](https://www.npmjs.com/package/onnxruntime-web/v/1.17.3) dist/ort.wasm.min.js and dist/ort-wasm-simd.wasm. The latter is compressed with `gzip -nc9` as simd.bin and decompressed in the detector worker. See LICENSE-ort and notices-ort.txt.
- [Tesseract.js](https://github.com/naptha/tesseract.js) 6.0.1 browser and worker bundles, [tesseract.js-core](https://www.npmjs.com/package/tesseract.js-core/v/6.1.2) 6.1.2 LSTM runtime and [English language data](https://www.npmjs.com/package/@tesseract.js-data/eng/v/1.0.0) 1.0.0, 4.0.0_best_int/eng.traineddata.gz. See LICENSE-tess and the accompanying bundle notices.
