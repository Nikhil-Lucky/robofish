# Object detection baseline

RoboFish uses the pretrained YOLOX Nano (416 × 416 ONNX, COCO) model by Megvii. The official model release is available at https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx . Reference preprocessing: https://github.com/Megvii-BaseDetection/YOLOX/tree/main/demo/ONNXRuntime . Confirm applicable pretrained-weight redistribution terms before redistribution.

Place the valid model at `public/models/yolox_nano.onnx` if it is missing. The worker uses ONNX Runtime Web WASM assets from `https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/` and does not require an AI API key. The current dashboard starts the baseline COCO worker automatically. A clear bottle photo can be uploaded for inference testing. Use the live camera for navigation evidence; a photo test never controls the robot.

Only suitably matched live forward-camera bottle detections may influence target priority. General COCO classes are not proof of underwater pollution. Simulated sensing remains available when the model does not detect waste. See [navigation details](VISION_NAVIGATION.md).

The optional custom-model evaluation pipeline expects `public/models/robofish_marine.onnx` with the compatible custom model output. The training pipeline is documented in `training/README.md` at the repository root. Custom weights are not provided by this documentation update, training is not needed for the current PBL demo, and the model option is evaluation-only. Underwater-specific precision, recall and mAP have not been measured. Synthetic decoder tests are not inference tests.

Python also uses the baseline ONNX model on CPU. See [Python backend](PYTHON_BACKEND.md). The camera overlays are approximate simulator metadata, not trained underwater model predictions. The raw browser and Python COCO detections remain separate diagnostics.
