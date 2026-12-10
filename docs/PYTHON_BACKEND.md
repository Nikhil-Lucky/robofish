# Python backend - V2.0 (API 1.5)

Run from the repository root (Python 3.11 or 3.12 recommended):

```powershell
py -3.12 -m venv backend/.venv
& backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
& backend/.venv/Scripts/python.exe -m unittest backend.test_backend -v
& backend/.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal, run `npm run dev`. Open the dashboard; Python processing starts automatically. Vite proxies `/robofish-api` to the local Python service. Open `http://127.0.0.1:8000/docs` for interactive API documentation and `/health` for service health. Close the browser to stop sending requests; background browser tabs pause processing. The panel resets when the mission resets.

The API receives virtual sensor telemetry and (when available) a JPEG of the virtual raw camera. OpenCV decodes JPEG, applies blended LAB local contrast and light luminance sharpening (API 1.5). It computes relative Laplacian edge energy, which is not detection accuracy. The optional ONNX Runtime CPU inference uses the existing `public/models/yolox_nano.onnx` model and decodes its COCO output with class-specific NMS. If the file is missing or inference fails, the API reports this explicitly, without generating detections. A different local model path can be supplied via `ROBOFISH_MODEL` before starting the service. A failed model load requires a service restart after repair. No model weights are redistributed in this patch.

`POST /analyze` returns actual processing duration, request ID, timestamp, stages, advisory threat level, mission statistics, water readings and optional image/inference results. The browser's real-time simulation, image settings, sensor-guided and browser YOLO navigation, and protective controls are unchanged. Python output is advisory, not connected to the real-time motor controller. Python OpenCV uses a separate processing pipeline from the browser's configurable enhancement controls. COCO does not provide shark-specific recognition. Proximity inputs are simulated; no physical sensors or robot are involved.

Python is optional and uses local Uvicorn in development. The production Vercel frontend continues working without it. For a future deployment, run the backend on an HTTPS Python host, set `ROBOFISH_ORIGINS` to the exact allowed frontend origin, and set `VITE_ROBOFISH_API_URL` to the HTTPS API base URL before rebuilding the frontend. CORS is not authentication; configure authentication/rate limits and request size limits at the public host before exposing it. Do not expose the local development server directly to the internet. No new paid hosting or API keys are needed for local use. The hosted deployment was added in Update 35; see below.

## Update 34 - Live system monitor

Restart Uvicorn after backend changes, then start the frontend. The full-width monitor under Mission control starts automatically. It shows the actual OpenCV output JPEG with approximate simulator-scene annotations; raw COCO predictions and confidence scores are available separately as unverified diagnostics. It also shows measured stage durations, advisory decision, virtual sensor payload summary, and actual API request/response byte counts and client round-trip time (including local serialization/parsing). Python stage durations include preprocessing and decoding where indicated, not exclusively neural-network compute. A cold model load is included in the inference pipeline duration. An unavailable model or missing camera frame is labeled explicitly. No fabricated detections or logs are generated.

The browser retains only the last successful result and 24 request outcome messages in memory; clear activity or reset the mission to clear the corresponding session display. A failed request retains the last successful result as a labeled snapshot. No frame or payload history is stored. The monitor samples about every four seconds after each response, rather than streaming every rendered frame. Python still does not command the simulated robot. The actual hardware safety/efficacy and underwater detection accuracy are not established. Hosted deployment is covered below.

## Update 35 - Hosted Python service

The frontend remains on Vercel. Deploy the Python API on Render using the repository-root `render.yaml` Blueprint. The free instance is intended for a small demonstration, not an always-on production service. It may sleep, restart, run slowly, hit memory limits, or reach free usage limits. There is no automatic paid upgrade configured here; review your hosting account's usage and billing settings before enabling public traffic.

1. Push the patch to `main`. Verify that `render.yaml` appears in GitHub.
2. Sign into https://dashboard.render.com/ and choose New > Blueprint. Connect the `Nikhil-Lucky/robofish` repository and select `main`. Review the plan: one Free Python web service, no database. Deploy it.
3. The build uses Python 3.12.10, installs dependencies, downloads the official YOLOX Nano model from its release if not already present, runs the backend unit tests with public rate limiting disabled, and executes a real CPU ONNX smoke test on a blank frame. This test checks execution, not underwater detection accuracy. If the model download or inference fails, the deployment fails explicitly. Confirm applicable weight-use terms before deployment.
4. Copy the actual HTTPS service URL from the Render dashboard (do not guess the hostname). Visit `<service URL>/health`; expect `status: online`, with model `available` before first inference or `ready` after it. `/docs` is the API documentation. The Blueprint permits the existing production origin `https://robofish.vercel.app`; change `ROBOFISH_ORIGINS` in Render if the actual frontend origin changes.
5. In the RoboFish Vercel project, go to Settings > Environment Variables. Set `VITE_ROBOFISH_API_URL` to the HTTPS Render service base URL, without `/analyze` or `/health`. Choose Production. Redeploy the current deployment so Vite incorporates the variable into the built frontend. Do not put a secret in a `VITE_` variable.
6. Visit the production website; Python processing starts automatically. The first request may be delayed by cold startup. Confirm the status becomes Connected, an actual JPEG appears, stage timings are received, and model status is ready. A blank detection list is valid if no objects meet the threshold. Close the browser after the demo.

Local Vite always uses its existing local API proxy; run local Uvicorn separately. Production only accepts a configured HTTPS API endpoint. The hosted monitor polls roughly every eight seconds after a response, allows 90 seconds per request, and retries errors after 15 seconds. Hidden tabs do not initiate new samples. Browser control remains independent of remote processing. No client-side API secrets are used.

The API limits JSON requests to 500,000 bytes before parsing (including streaming bodies), accepts only JSON at `/analyze`, and in public mode rejects explicitly disallowed Origin headers. A process-wide token bucket permits an initial burst of three calls and refills one every two seconds, with at most two requests admitted concurrently and one actual analysis at a time. This is demo-level resource protection, not authentication or comprehensive denial-of-service protection. CORS is not authentication. Requests without Origin may still call the public endpoint. Disable the public service after the demonstration if needed; for broader production use add authenticated access and infrastructure-level abuse controls. Do not expose your local server directly. No database or external paid AI API is required. The actual hosted memory usage, latency, and model availability must be verified after deployment.

Local model smoke test (from repository root):

```powershell
& backend/.venv/Scripts/python.exe -m backend.smoke_model
```

### Update 37 - automatic vision and scene annotations

Both the browser COCO worker and Python sampling start automatically, including in standby; mission Start/Pause still controls robot movement. YOLO-assisted navigation is the default for Auto mode and still requires fresh, geometry-matched bottle predictions. Underwater labels in the main enhanced camera and Python preview are approximate projected scene metadata for known simulation objects, not predictions from a trained underwater model. They do not feed navigation or modify the original camera pixels sent to inference. The raw COCO diagnostic results remain available separately. Geometry visibility uses range, camera-frustum bounds and coarse rock occlusion, so labels are illustrative and not guaranteed pixel-accurate. Offscreen camera capture uses a lower cadence and browser AI samples roughly every two seconds; remote Python retains its existing rate limits and eight-second interval after each response.

## Update 38: preview troubleshooting
The updated `/health` reports `api_version: 1.4` and preview capabilities. Stop the previous Uvicorn process before starting the updated backend. In local development the Vite proxy uses port 8000; production uses `VITE_ROBOFISH_API_URL`. If the API is connected but no preview or stage durations are returned, check the active service version and redeploy/restart as appropriate. The monitor never substitutes a browser-rendered image for a missing Python preview. Legacy cumulative stage timings are explicitly labelled elapsed.

## Update 39 - clearer sampled camera
API 1.5 uses high-quality JPEG input (quality 94 preferred, bounded fallback) and output (94 preferred, bounded fallback). OpenCV uses blended LAB local contrast and light luminance sharpening rather than a median blur. The native 640 × 360 frame is preserved; inference still uses its existing 416-pixel model input. The monitor is limited to native preview width. The monitor requests samples about one second apart locally and four seconds apart on Render while in view; offscreen it retains the four/eight-second cadence. Request duration adds to these intervals. Public rate limits, single-inference concurrency, retries and hidden-tab behavior remain in place. The Python preview is a genuine processed snapshot, not streaming video; the main onboard feed is independent. These changes do not establish underwater detection accuracy. Restart Python and verify `/health` reports 1.5.

## Current deployment and UI (Updates 40-42)

- Production frontend: https://robofish.vercel.app/
- Hosted API: https://robofish-python.onrender.com
- Health: https://robofish-python.onrender.com/health
- Vercel Production config: `VITE_ROBOFISH_API_URL` = hosted API base URL.
- The pipeline is a compact timing table; stage details and API activity are expandable. There is no separate log download; mission CSV/JSON exports are distinct.
- A local HTTP 502 with Vite reporting `ECONNREFUSED 127.0.0.1:8000` means local Uvicorn is not listening. Start it in a separate terminal. Do not create a second Vercel project.
- Verify hosted version and preview using `python -m backend.check_live --url https://robofish-python.onrender.com --require-model` in the installed backend environment. Close idle demo tabs to avoid unnecessary requests.
