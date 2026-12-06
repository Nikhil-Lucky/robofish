# RoboFish - V1.0

**An Intelligent Underwater Waste Detection and Cleaning System using Computer Vision**

[![Live prototype](https://img.shields.io/badge/Live%20prototype-Vercel-0d9488)](https://robofish.vercel.app/) ![PBL](https://img.shields.io/badge/PBL-Computer%20Vision-64748b) ![Release](https://img.shields.io/badge/Prototype-V1.0-2563eb)

[Live demonstration](https://robofish.vercel.app/) | [Source code](https://github.com/Nikhil-Lucky/robofish) | [Architecture](docs/ARCHITECTURE.md) | [Demo guide](docs/DEMO_CHECKLIST.md)

## Overview

RoboFish is a browser-based 3D simulation of an autonomous underwater waste-cleaning robot. It combines real image processing and optional YOLOX object inference with simulated underwater sensors, route planning, waste collection, docking and mission analytics. The purpose is to demonstrate how a computer vision system can assist a robotic cleaning workflow, not to claim a deployed physical robot.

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
| Marine safety | Simulated proximity checks, movement holds and cancellation of unsafe pickups |
| Collection | Animated grabber, collection camera, 12-item storage, individual pickup history |
| Docking | Automatic return at 30% battery or full storage; unloading, charging, automatic resumption and final return; animated transfer pipe |
| Water currents | Adjustable flow, bounded debris drift, propulsion resistance and navigation compensation |
| Monitoring | Simulated pH, turbidity, temperature and dissolved oxygen; discovered-waste heatmap |
| Mission data | CSV/JSON export, 2D route replay, pickup markers, battery and cleaning statistics |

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

## Controls

| Key | Action |
| --- | --- |
| W / S | Forward / reverse |
| A / D | Turn left / right |
| Q / E | Ascend / descend |
| C | Collect reachable waste in Manual mode |

On mobile, start Manual mode and use the onscreen joystick, depth buttons and Collect button. Auto uses the selected navigation source. Changing environments resets the mission (confirmation when a mission is active or has recorded activity); export first.

## Demonstration

1. Select Ocean and show the ambient fish, reef and dock while in Standby.
2. Start Manual mode and demonstrate movement, the onboard camera and image enhancement.
3. Start COCO detection and test a clear bottle image. Switch back to live camera for optional YOLO-assisted navigation.
4. Select Auto and Sensor guided; show navigation, waste collection and the changing heatmap.
5. Show Return to dock, unloading through the transfer pipe, charging and Resume mission. Automatic returns also occur on low battery or full storage.
6. Show the water-quality readings, mission replay and export. Switch to River or Lake only after saving the current mission.

## Technology stack

React, TypeScript, Vite, Three.js, CSS, ONNX Runtime Web, YOLOX Nano, GitHub and Vercel. Image enhancement is implemented in TypeScript on rendered pixel data, not OpenCV. Navigation uses simulated spatial data, safe vertical routes and A* grid planning.

## Verification

```bash
npm run lint
npm run build
node scripts/verify-all.cjs
```

The consolidated runner contains 18 standalone suites covering navigation, docking, currents, marine safety, environment missions, rendering-budget logic, replay and other modules. [Testing and release notes](docs/RELEASE_V1.md) explain the distinction between logic tests, real inference and browser/device validation. Run the [browser checklist](docs/DEMO_CHECKLIST.md) on the demonstration device.

## Limitations and future scope

- All robot hardware, battery, underwater chemistry, waste handling and proximity measurements are simulated. No physical water treatment or purification is implemented.
- The pretrained COCO model is not an underwater-specific waste model. Only valid matched live bottle detections can prioritise navigation; other waste collection may be sensor guided. No measured underwater mAP, precision or recall is claimed.
- An optional underwater model training pipeline exists in `training/`, but training is not required for this demonstration and no trained custom model is included in this release. The Underwater selector requires compatible weights and is evaluation-only.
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
