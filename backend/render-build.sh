#!/usr/bin/env bash
set -euo pipefail
python -m pip install -r backend/requirements.txt
mkdir -p public/models
if [ ! -s public/models/yolox_nano.onnx ]; then
  curl --fail --location --retry 2 --max-time 120 'https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx' -o public/models/yolox_nano.onnx.tmp
  mv public/models/yolox_nano.onnx.tmp public/models/yolox_nano.onnx
fi
ROBOFISH_PUBLIC=0 python -m unittest backend.test_backend -v
python -m backend.smoke_model
