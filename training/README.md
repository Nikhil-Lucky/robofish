# RoboFish - Underwater model training

This update provides a training pipeline and a second browser detector. No trained underwater checkpoint or measured accuracy is included. The existing COCO detector remains the default. The custom detector is evaluation-only; it does not control the robot.

## Dataset

SeaClear Marine Debris Detection & Segmentation Dataset (8,610 underwater images, 40 annotated categories, CC BY 4.0). Download from https://doi.org/10.4121/4f1dff25-e157-4399-a5d4-478055461689 or the official repository https://github.com/adjuras/seaclear-dataset. Cite the associated paper https://doi.org/10.1038/s41597-024-03759-2. Do not commit the dataset, credentials or checkpoints to Git. Dataset authors retain attribution; the prepared annotation mapping changes all selected debris labels to `marine debris`.

Extract the archive into a directory on the GPU machine. Locate its COCO JSON and the image root relative to the JSON `file_name` entries. The converter uses source category `supercategory=debris`, not animal/robot categories. If the actual JSON lacks this metadata, inspect the paper taxonomy and provide a JSON list of exact debris category names via `--debris-names`. Never guess categories. It requires paths containing a site-camera folder and fails on missing paths rather than silently skipping images. The seeded split keeps each site-camera folder in only one partition; the partitions are not necessarily exactly 70/15/15 by image count or disjoint by geographic site. Retain the split summary for evaluation. Negative images remain in the split.

## GPU training (Linux or Colab)

The notebook `RoboFish_Training.ipynb` contains the steps. Free GPU availability is not guaranteed. Use a clean GPU runtime and the official YOLOX repository, which is Apache-2.0 licensed. The trainer APIs follow its main branch. Dependency installation and the real dataset have not been exercised in the offline authoring environment. If installation or data conversion fails, inspect the error before proceeding.

Example shell commands, after cloning your updated RoboFish repo to `/content/robofish`:

```bash
cd /content
 git clone https://github.com/Megvii-BaseDetection/YOLOX.git
cd /content/YOLOX
python -m pip install -r requirements.txt
python -m pip install -v -e . --no-build-isolation
python -m pip install onnx onnxruntime
python /content/robofish/training/prepare.py --annotations /content/seaclear/dataset.json --images /content/seaclear --output /content/robofish_data
export ROBOFISH_DATA=/content/robofish_data
wget -O /content/yolox_nano.pth https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.pth
# Trust only this official checkpoint and your own generated checkpoints.
TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1 python tools/train.py -f /content/robofish/training/robofish_exp.py -d 1 -b 8 --fp16 -c /content/yolox_nano.pth
```

Default: Nano architecture, 416x416, one class, 30 epochs, batch 8. The official COCO checkpoint initializes compatible layers; the one-class head is trained on debris. Record exact YOLOX commit (`git rev-parse HEAD`), Python/PyTorch versions, dataset version, training logs and `split_summary.json`. Use the validation split during training. Reduce batch size if GPU runs out of memory. Training may be interrupted on free runtimes; retain checkpoints privately in Drive if needed. Never publish a partially trained model as validated.

## Export and use

```bash
cd /content/YOLOX
export ROBOFISH_DATA=/content/robofish_data
python /content/robofish/training/export_model.py --checkpoint YOLOX_outputs/robofish_marine/best_ckpt.pth --output /content/robofish_marine.onnx
```

The export verifies the raw grid output shape `[1,3549,6]`, finite outputs and agreement between PyTorch and ONNX Runtime on a constant input. This is a format check, not accuracy validation. The browser uses the same BGR 0-255 / top-left padded 416 input as the existing YOLOX decoder. Download the ONNX file, place it at `public/models/robofish_marine.onnx`, and use AI object detection > Underwater > Start detection. COCO remains the default and works without that file. To switch models stop detection first. Do not overwrite `yolox_nano.onnx`. The underwater model is deliberately evaluation-only until validated; navigation uses simulated sensors when custom detection is selected. Test-image uploads never control the robot.

For held-out evaluation (after selecting the checkpoint on validation), run normal YOLOX eval with `ROBOFISH_EVAL_SPLIT=test` (do not pass `--test` because upstream testdev mode bypasses COCO metrics). Record AP50 and AP50:95; compare COCO candidates mapped to the same single debris class on the same held-out images in the next update. Do not report synthetic tensor checks as detection accuracy.

## Local tests (no GPU)

`python -B training/test_prepare.py` runs the synthetic dataset conversion check. `node scripts/verify-marine-model.cjs` checks decoding, shape rejection, thresholding and custom model navigation isolation using fabricated model tensors. Full browser and training verification remain pending.
