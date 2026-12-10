# RoboFish - Technical architecture

V2.0 | Fifth-semester Computer Vision PBL | December 2026

## Components and responsibility

| Layer | Source modules | Responsibility |
| --- | --- | --- |
| Interface | `App.tsx`, panels, CSS, `Joystick.tsx` | Mission state, environment selection, controls, telemetry and camera output |
| Scene | `ocean.ts`, `worldLayout.ts`, `environments.ts`, `reef.ts`, `vegetationLayout.ts`, `rockReef.ts`, `reefLighting.ts`, `reefNoise.ts` | Procedural world, robot, onboard and main cameras, reef and water rendering |
| Marine environment | `marine.ts`, `marineSpawn.ts`, `currents.ts`, `marineSafety.ts`, `largeMarine.ts`, `largeMarineModel.ts`, `marineSteering.ts`, `threatProtection.ts` | Ambient fish motion, current effects, movement and pickup clearance, predictive threat assessment and simulated deterrent |
| Vision | `vision.ts`, `DetectionPanel.tsx`, `detector.worker.ts`, `detection.ts`, `visionNavigation.ts`, `sceneAnnotations.ts` | Real pixel enhancement, ONNX inference, output decoding and validated AI evidence and separate simulator annotations |
| Navigation | `navigation.ts`, `verticalRoute.ts`, `movement.ts` | Target discovery, known-waste priority, route planning and manual controls |
| Service cycle | `collection.ts`, `power.ts`, `dockMechanism.ts`, `industrialDock.ts` | Pickup bookkeeping, storage, return route, dock attachment, waste transfer and charging |
| Data | `waterQuality.ts`, `missionLog.ts`, `missionReport.ts`, `missionReplay.ts`, `MissionReplayPanel.tsx`, `missionStatistics.ts`, `MissionStatisticsPanel.tsx` | Simulated sensor readings, session log, exports, recorded route replay and analytics |
| Python API | `backend/main.py`, `backend/processor.py`, `backend/public_guard.py`, `PythonBackendPanel.tsx` | Actual sampled camera processing, CPU ONNX inference, advisory threat/mission analysis and measured stages |
| Performance | `renderBudget.ts`, `ocean.ts` | Main canvas sizing, adaptive secondary-camera cadence and renderer lifecycle |

## Computer vision pipeline

1. Three.js renders a forward or collection camera into a 640 × 360 canvas.
2. The image processing code applies the selected blur simulation and enhancement options to actual pixel data. Raw and enhanced images can be compared and saved. Edge clarity scores are relative image measures, not detection accuracy.
3. The detection worker receives a 416 × 416 input for the YOLOX Nano ONNX model. The output decoder applies confidence filtering and class-aware non-maximum suppression to produce bounding boxes.
4. A live forward-camera bottle detection can be matched to a simulated debris projection. Fresh, unambiguous matches may seed target selection; uploaded photos and collection-camera frames are excluded.
5. Without a valid match, the robot uses simulated range sensing. This hybrid design permits a working demonstration even when the general-purpose model misses underwater debris.

## Python processing and dashboard

The browser automatically sends virtual telemetry and a bounded JPEG frame to `POST /analyze`. FastAPI validates inputs, assesses risk, summarizes water readings and mission progress, and runs OpenCV (LAB contrast and light sharpening) and CPU YOLOX inference. The response carries an actual processed JPEG, inference results, request ID, timestamp and measured durations. `GET /health` reports API 1.5; `/docs` is the Swagger interface. The frontend shows the latest successful snapshot and up to 24 request outcomes. Python is advisory; it does not drive the real-time controller. The frontend still operates when the API is unavailable.

```mermaid
flowchart LR
  A[Three.js scene] --> B[Virtual camera and telemetry]
  B --> C[Browser controller and YOLO worker]
  B --> D[FastAPI analyze]
  D --> E[OpenCV and CPU YOLOX]
  D --> F[Risk and mission analysis]
  E --> G[Live Python monitor]
  F --> G
  C --> H[Robot movement and collection]
  H --> I[Session history and graphs]
```

The onboard camera uses browser rendering; the Python preview is a sampled image. Local monitor sampling is roughly 1 second after a response when visible and 4 seconds otherwise. Hosted sampling is 4/8 seconds respectively; hidden browser tabs pause new requests. Offscreen 3D rendering is skipped while mission simulation remains active. The Vercel frontend connects to Render via HTTPS; local Vite proxies to Uvicorn on port 8000. See [deployment and API details](PYTHON_BACKEND.md).

## Navigation and servicing

The simulator generates a bounded world with 36 rocks and 48 debris items. The planner prioritises known debris by density and distance, with validated AI evidence taking precedence when enabled. It attempts safe vertical routes and falls back to horizontal A* when appropriate. Marine-life proximity checks can hold movement or interrupt an unsafe pickup. Only a completed pickup updates collected counts. Larger animals trigger size-aware proximity and approach checks. High risk can interrupt collection, restrict movement to checked retreat routes, request emergency docking, or lock down when escape is unsafe. Simulated shark deterrent consumes battery; contact can reduce simulated hull integrity. These are software behaviours, not tested animal responses.

```mermaid
stateDiagram-v2
    [*] --> Operating
    Operating --> Returning: low battery / full storage / manual / complete
    Returning --> Docked: aligned at base
    Returning --> Blocked: no safe route
    Operating --> Depleted: battery exhausted
    Docked --> Unloading: onboard waste
    Docked --> Charging: no onboard waste
    Unloading --> Charging: transfer complete
    Charging --> Ready: 100 percent
    Ready --> Operating: automatic or permitted manual resume
    Ready --> [*]: mission complete
```

| Parameter | Simulation setting |
| --- | --- |
| Exploration bounds | ±90 m in X and Z |
| Nominal water surface | Y = 12 m |
| Pipe outlet | Y = 17 m |
| Dock reference | X = 0, Y = 2.8, Z = 2.6 |
| Storage capacity | 12 items |
| Low battery return | 30% |
| Unloading | 3 simulation seconds |
| Charging | 8 percentage points per simulation second |
| Heatmap | 20 × 20 m cells; hotspot at 3 or more known remaining items |

## Environment presets

| Preset | Default visibility | Default current strength |
| --- | ---: | ---: |
| Ocean | 85% | 35% |
| River | 55% | 75% |
| Lake | 75% | 15% |

These are configurable simulation values, not field measurements. Each preset changes environmental colours, habitat and debris placement; the rock layout, nominal depth and dock are shared. Fish spawn with random variation. Debris movement remains bounded to preserve reachability.

## Mission data and replay

The mission logger samples approximately once per active simulation second, with additional transition records. Individual pickups have unique IDs, category, position, time and source. The export includes totals, power/docking status, known-waste map and synthetic sensor history. Live water charts retain the last 120 samples independently of the active mission history. Replay uses recorded samples and a lightweight top-down route map, not another 3D scene or actual video.

## Validation boundaries

The system uses real computer vision computation but simulated spatial sensing and hardware. Algorithmic tests using synthetic tensors or simulated missions do not measure actual detection accuracy. Browser performance, real inference on representative images, mobile controls and physical feasibility must be evaluated separately.
