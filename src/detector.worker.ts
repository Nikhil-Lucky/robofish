import * as ort from 'onnxruntime-web/wasm'
import { decode, SIZE } from './detection'
import type { DetectorModel } from './detection'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
let model: DetectorModel = 'coco'
let session: ort.InferenceSession | undefined
self.onmessage = async (event: MessageEvent<{ kind: 'init'; model?: DetectorModel } | {kind:'scan';pixels:Float32Array;width:number;height:number;threshold:number}>) => {
  try {
    if(event.data.kind==='init') {
      model=event.data.model ?? 'coco'
      session=await ort.InferenceSession.create(model==='marine'?'/models/robofish_marine.onnx':'/models/yolox_nano.onnx',{executionProviders:['wasm']})
      self.postMessage({kind:'ready'})
      return
    }
    if(!session) throw new Error('Model not initialized')
    const {pixels,width,height,threshold}=event.data
    const start=performance.now()
    const outputs=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',pixels,[1,3,SIZE,SIZE])})
    const result=outputs[session.outputNames[0]]
    if(!(result.data instanceof Float32Array)) throw new Error('Unexpected model output type')
    self.postMessage({kind:'result',detections:decode(result.data,width,height,threshold,model),ms:performance.now()-start})
  } catch(error) { self.postMessage({kind:'error',message:error instanceof Error?error.message:String(error)}) }
}
