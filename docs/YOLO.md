# Object detection baseline

RoboFish uses YOLOX Nano (416 × 416 ONNX, COCO) by Megvii. Official model release: https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx . Reference preprocessing: https://github.com/Megvii-BaseDetection/YOLOX/tree/main/demo/ONNXRuntime . YOLOX source is Apache-2.0; confirm upstream pretrained-weight redistribution terms separately. ONNX Runtime Web 1.22.0 runs inference in a Web Worker using WASM; runtime assets load from jsDelivr.

If the local model file is missing, obtain it from the upstream release and place it at `public/models/yolox_nano.onnx`, subject to its applicable terms. Verify that the file is a valid ONNX model and not an error page. No API key is needed for browser inference.

This is a general-purpose baseline, not an underwater debris-trained detector. Bottles and cups are candidate classes, not proof of pollution. YOLO-assisted navigation prioritises matched live bottle detections using simulated object positions. When no valid match exists, simulated range sensing guides collection. Uploaded images and collection-camera frames cannot seed navigation. See [navigation details](VISION_NAVIGATION.md).

Actual model accuracy and live YOLO-guided pickup are not established by standalone logic tests. Future work includes an underwater-specific dataset, training and evaluation with precision, recall and mAP, and validation on physical camera footage.
