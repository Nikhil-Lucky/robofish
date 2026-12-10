# Python backend (Update 33)

Run from the repository root (Python 3.11 or 3.12 recommended):

```powershell
py -3.12 -m venv backend/.venv
& backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
& backend/.venv/Scripts/python.exe -m unittest backend.test_backend -v
& backend/.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal, run `npm run dev`. Open the dashboard and click **Start Python processing**. Vite proxies `/robofish-api` to the local Python service. Open `http://127.0.0.1:8000/docs` for interactive API documentation and `/health` for service health. Stop processing or close the browser to stop sending requests. The panel resets when the mission resets.

The API receives virtual sensor telemetry and (when available) a JPEG of the virtual raw camera. OpenCV decodes, denoises and applies CLAHE to the luminance channel. It computes relative Laplacian edge energy, which is not detection accuracy. The optional ONNX Runtime CPU inference uses the existing `public/models/yolox_nano.onnx` model and decodes its COCO output with class-specific NMS. If the file is missing or inference fails, the API reports this explicitly, without generating detections. A different local model path can be supplied via `ROBOFISH_MODEL` before starting the service. A failed model load requires a service restart after repair. No model weights are redistributed in this patch.

`POST /analyze` returns actual processing duration, request ID, timestamp, stages, advisory threat level, mission statistics, water readings and optional image/inference results. The browser's real-time simulation, image settings, sensor-guided and browser YOLO navigation, and protective controls are unchanged. Python output is advisory, not connected to the real-time motor controller. Python OpenCV uses a separate processing pipeline from the browser's configurable enhancement controls. COCO does not provide shark-specific recognition. Proximity inputs are simulated; no physical sensors or robot are involved.

Python is optional and local by default. The production Vercel frontend continues working without it. For a future deployment, run the backend on an HTTPS Python host, set `ROBOFISH_ORIGINS` to the exact allowed frontend origin, and set `VITE_ROBOFISH_API_URL` to the HTTPS API base URL before rebuilding the frontend. CORS is not authentication; configure authentication/rate limits and request size limits at the public host before exposing it. Do not expose the local development server directly to the internet. No new paid hosting or API keys are needed for local use. Remote deployment is not included in Update 33.

## Update 34 - Live system monitor

Restart Uvicorn after applying the patch, then start the frontend and click **Start Python processing** in the full-width monitor above Mission statistics. It shows the actual OpenCV output JPEG and COCO bounding boxes returned by Python, latest confidence scores, measured stage durations, advisory decision, virtual sensor payload summary, and actual API request/response byte counts and client round-trip time (including local serialization/parsing). Python stage durations include preprocessing and decoding where indicated, not exclusively neural-network compute. A cold model load is included in the inference pipeline duration. An unavailable model or missing camera frame is labeled explicitly. No fabricated detections or logs are generated.

The browser retains only the last successful result and 24 request outcome messages in memory; clear activity or reset the mission to clear the corresponding session display. Stopping processing retains the last successful result as a labeled snapshot. No frame or payload history is stored. The monitor samples about every four seconds after each response, rather than streaming every rendered frame. Python still does not command the simulated robot. The actual hardware safety/efficacy and underwater detection accuracy are not established. Local setup only; remote deployment is a separate step.
