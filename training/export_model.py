"""Export raw YOLOX grid output; validate shape and actual ONNX inference."""
import argparse
from pathlib import Path
import numpy as np
import torch
import onnx
import onnxruntime as ort
from yolox.exp import get_exp

p=argparse.ArgumentParser(); p.add_argument('--checkpoint',required=True); p.add_argument('--output',required=True)
a=p.parse_args()
exp=get_exp(str(Path(__file__).with_name('robofish_exp.py')),None)
model=exp.get_model().cpu().eval()
# Only load a checkpoint created by your own training run.
checkpoint=torch.load(a.checkpoint,map_location='cpu',weights_only=False)
model.load_state_dict(checkpoint['model'] if 'model' in checkpoint else checkpoint)
model.head.decode_in_inference=False
x=torch.full((1,3,416,416),114.,dtype=torch.float32)
with torch.no_grad(): reference=model(x).numpy()
assert reference.shape==(1,3549,6),reference.shape
out=Path(a.output); out.parent.mkdir(parents=True,exist_ok=True)
torch.onnx.export(model,x,str(out),input_names=['images'],output_names=['output'],opset_version=17,dynamo=False)
onnx.checker.check_model(str(out))
session=ort.InferenceSession(str(out),providers=['CPUExecutionProvider'])
result=session.run(None,{'images':x.numpy()})[0]
assert result.shape==reference.shape and np.isfinite(result).all()
np.testing.assert_allclose(result,reference,atol=0.003,rtol=0.003)
print('ONNX validated:',out)
