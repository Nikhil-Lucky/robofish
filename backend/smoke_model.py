"""Verify the actual ONNX model executes, not its recognition accuracy."""
import numpy as np
from backend.processor import infer

def main():
    status, detections, elapsed = infer(np.zeros((360,640,3),dtype=np.uint8))
    if status!='ready':
        raise SystemExit(f'YOLOX model smoke failed: {status}')
    print(f'Actual YOLOX CPU inference passed: {elapsed} ms, {len(detections)} detections on blank input')

if __name__=='__main__': main()
