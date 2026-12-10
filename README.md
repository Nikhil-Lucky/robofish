# RoboFish - V2.0

**An Intelligent Underwater Waste Detection and Cleaning System using Computer Vision**

[![Live prototype](https://img.shields.io/badge/Live%20prototype-Vercel-0d9488)](https://robofish.vercel.app/) ![PBL](https://img.shields.io/badge/PBL-Computer%20Vision-64748b) ![Release](https://img.shields.io/badge/Prototype-V2.0-2563eb)

[Live demonstration](https://robofish.vercel.app/) | [Source code](https://github.com/Nikhil-Lucky/robofish) | [Architecture](docs/ARCHITECTURE.md) | [Demo guide](docs/DEMO_CHECKLIST.md) | [Python API](docs/PYTHON_BACKEND.md) | [Release notes](docs/RELEASE_V2.md)

## Overview

RoboFish is a browser-based 3D simulation of an autonomous underwater waste-cleaning robot. It combines real image processing and automatic browser YOLOX object inference and sampled Python analysis with simulated underwater sensors, route planning, waste collection, docking and mission analytics. The purpose is to demonstrate how a computer vision system can assist a robotic cleaning workflow, not to claim a deployed physical robot.

Developed for fifth-semester Computer Vision PBL (BCA506), DSATM, December 2026.

## Features

| Module | Implemented capability |
| --- | --- |
| Environment | Ocean, River and Lake presets; 180 × 180 m exploration area; 36 rocks, 48 waste items across six categories and a nominal 12 m water depth |
| Rendering | Procedural reef, rock materials, animated caustics, kelp, marine life and adjustable visibility; fish swim even in standby |
| Controls | Manual, Auto and Cruise; keyboard, mobile joystick, depth controls; Orbit, Follow and Top views |
| Computer vision | 640 × 360 virtual onboard feed; raw/enhanced comparison, colour correction, noise reduction, contrast enhancement, sharpening and simulated blur |
| Object detection | Pretrained YOLOX Nano (COCO), ONNX Runtime Web worker, actual inference on rendered frames or uploaded images |
| Navigation | Simulated range sensing, known-waste prioritisation, safe vertical crossing and horizontal A* fallback; optional matched YOLO bottle priority |
| Marine safety | Large reef sharks, freshwater catfish and pike; predictive approach checks, protective holds, checked retreat, emergency docking, simulated hull damage and deterrent |
| Collection | Animated grabber, collection camera, 12-item storage, individual pickup history |
| Docking | Automatic return at 30% battery or full storage; unloading, charging, automatic resumption and final return; animated transfer pipe |
| Water currents | Adjustable flow, bounded debris drift, propulsion resistance and navigation compensation |
| Monitoring | Simulated pH, turbidity, temperature and dissolved oxygen; discovered-waste heatmap |
| Mission data | CSV/JSON export, 2D route replay, eight live graphs, waste categories, battery, hull and threat history |
| Python backend | FastAPI, OpenCV and ONNX Runtime CPU inference, actual sampled JPEGs, measured stage timings and recent API outcomes |
| Dashboard | Four responsive views: Mission control, Navigation & sensors, Marine safety and Statistics; vision and Python inside Mission control |

## Workflow

```mermaid
flowchart TD
    A[Virtual onboard camera] --> B[Image enhancement]
    B --> C[YOLOX Nano inference]
    C --> D[Validated live bottle matches]
    S[Simulated range sensing] --> E[Target selection]
    D --> E
    E --> F[3D clearance and A-star fallback]
    F --> G[Marine safety checks]
    G --> H[Waste pickup and storage]
    H --> I{Storage full or low battery?}
    I -->|No| E
    I -->|Yes| J[Return to dock]
    J --> K[Unload and recharge]
    K --> E
    H --> L[Mission log]
    J --> L
    M[Simulated water quality] --> L
    L --> N[Dashboard, replay and CSV/JSON]
    A --> P[Python API: OpenCV and YOLOX]
    S --> P
    M --> P
    L --> P
    P --> Q[Measured stages and advisory monitor]
    G --> R[Threat protection and simulated hull]
    R --> L
```

A completed mission returns to the dock for final servicing rather than starting another mission. A manual docking request holds the robot until the operator resumes. See [architecture](docs/ARCHITECTURE.md) and [vision navigation](docs/VISION_NAVIGATION.md) for details.

## Quick start

```bash
git clone https://github.com/Nikhil-Lucky/robofish.git
cd robofish
npm ci
npm run dev
```

Use a Node.js version compatible with the repository's installed Vite version. Open the address printed by Vite (normally `http://localhost:5173`). For mobile testing on the same network, use the network address printed by Vite and allow the development server through the local firewall if necessary.

For AI inference, the baseline model must be available at `public/models/yolox_nano.onnx`. See [model setup](docs/YOLO.md). The app does not require a paid AI API. WASM runtime assets are fetched from a CDN; network access may be needed when starting detection.

For full local functionality, run the Python service in a second terminal (Python 3.12):

```powershell
py -3.12 -m venv backend/.venv
& backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
& backend/.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

The production frontend is hosted on Vercel and the Python API on Render. The public [health endpoint](https://robofish-python.onrender.com/health) and [API docs](https://robofish-python.onrender.com/docs) are separate from the simulation. The free service may sleep or be unavailable; browser control continues independently. See [Python setup and deployment](docs/PYTHON_BACKEND.md).

## Controls

| Key | Action |
| --- | --- |
| W / S | Forward / reverse |
| A / D | Turn left / right |
| Q / E | Ascend / descend |
| C | Collect reachable waste in Manual mode |

On mobile, start Manual mode and use the onscreen joystick, depth buttons and Collect button. Auto uses the selected navigation source. Changing environments resets the mission (confirmation when a mission is active or has recorded activity); export first.

## Demonstration

1. Open Mission control; browser AI and Python start automatically. Start/Pause controls the robot, not the AI pipeline.
2. Show the underwater environment, onboard camera, manual movement and environment sliders.
3. Select Auto to collect debris. Show real browser inference diagnostics separately from simulator scene labels.
4. Open Marine safety to explain proximity, predictive threat response, simulated deterrent and emergency docking.
5. Return to dock to demonstrate unloading and charging.
6. Scroll to the Python monitor in Mission control; show the processed snapshot, measured stages, navigation advisory and API details.
7. Open Statistics and Navigation & sensors to show mission trends, water readings, discovered-waste map, replay and exports.

## Technology stack

React, TypeScript, Vite, Three.js, CSS, ONNX Runtime Web, YOLOX Nano, Python 3.12, FastAPI, OpenCV, ONNX Runtime CPU, Uvicorn, GitHub, Vercel and Render. Browser control is authoritative; Python calculates advisory results from virtual telemetry and camera snapshots.

## Verification

```bash
npm run lint
npm run build
node scripts/verify-all.cjs
```

The Update 41 local log reports 24/24 standalone suites passing. The consolidated runner covers navigation, docking, currents, marine safety, environment missions, rendering-budget logic, replay and other modules. [Testing and release notes](docs/RELEASE_V2.md) explain the distinction between logic tests, real inference and browser/device validation. Run the [browser checklist](docs/DEMO_CHECKLIST.md) on the demonstration device.

Python checks (run with the backend started for the live check):

```powershell
& backend/.venv/Scripts/python.exe -m unittest backend.test_backend -v
& backend/.venv/Scripts/python.exe -m backend.check_live --require-model
```

## Limitations and future scope

- All robot hardware, battery, underwater chemistry, waste handling and proximity measurements are simulated. No physical water treatment or purification is implemented.
- The pretrained COCO model is not an underwater-specific waste model. Only valid matched live bottle detections can prioritise navigation; other waste collection may be sensor guided. No measured underwater mAP, precision or recall is claimed.
- An optional underwater model training pipeline exists in `training/`, but training is not required for this demonstration and no trained custom model is included in this release. The optional custom model path is an evaluation/training facility, not an active trained underwater model in the current dashboard.
- Underwater camera labels are approximate projected simulator objects, not YOLO classifications. Raw COCO predictions are shown separately and can be wrong. Python camera output is sampled, not continuous video.
- The electric-field deterrent, shark avoidance response, hull damage and recovery are simulated concepts, not validated physical safety or effectiveness.
- Python monitor results are advisory; its last successful response and latest 24 request outcomes are session-local, not a persistent backend log or separately downloadable log file.
- The heatmap represents discovered solid debris, not chemical pollution or proof that unexplored areas are clean.
- Mission history is session-local. Export before reload, reset or environment change. Replay is a reconstruction of sampled positions, not a video recording.
- Rendering performance depends on the browser and device. Physical implementation, calibrated sensors and underwater-specific AI evaluation remain future work.

## Project team

**Dayananda Sagar Academy of Technology and Management (DSATM)**
Department of CSE (Artificial Intelligence) - Computer Vision (BCA506)
5th Semester PBL - December 2026
Faculty guide: Dr Sahana Sharma M

| Team member | USN |
| --- | --- |
| Nikhil K | 1DT24CA035 |
| Suhas PR | 1DT24CA048 |
| Sunay Venkatesh Naik | 1DT24CA049 |
| Syed Masood Ahmed | 1DT24CA050 |

## Original concept animation

The animation below illustrates the original concept; it is not a screen recording of the final simulation or evidence of real AI accuracy.

![RoboFish concept animation](docs/robofish-concept-demo.gif)
