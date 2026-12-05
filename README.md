# RoboFish

**An Intelligent Underwater Waste Detection and Cleaning System using Computer Vision**

[![Live prototype](https://img.shields.io/badge/Live%20prototype-Vercel-0d9488)](https://robofish.vercel.app/) ![PBL](https://img.shields.io/badge/PBL-Computer%20Vision-64748b) ![Type](https://img.shields.io/badge/Type-3D%20simulation-2563eb)

[Open the live prototype](https://robofish.vercel.app/)

## Overview

RoboFish is a fifth-semester Project-Based Learning (PBL) project that explores detection, classification, localisation and collection of submerged solid waste. Poor underwater visibility, colour distortion, suspended particles and obstacles make conventional visual inspection challenging. This browser-based prototype combines a virtual robotic fish with computer vision, autonomous navigation and a simulated collection mechanism.

## Implemented modules

| Module | Implementation |
| --- | --- |
| Underwater environment | Three.js scene with a 180 × 180 m bounded exploration area, procedural reef, marine life, 36 rocks and 48 waste objects across six categories |
| Robotic movement | Manual, Auto and Cruise modes; simultaneous keyboard and touch controls |
| Collision protection | Simulated rock-distance checks and obstacle-aware movement |
| Virtual camera | Forward-facing camera and automatic collection view; raw, enhanced and comparison modes |
| Image processing | Browser pixel processing: colour correction, edge-aware noise reduction and contrast enhancement |
| Object detection | YOLOX Nano ONNX inference in a browser worker; bounding boxes and confidence scores |
| Autonomous navigation | Safe ascent, crossing and descent with horizontal A* fallback, simulated range sensing and optional YOLO-assisted target prioritisation |
| Waste collection | Simulated grabber animation, individual pickup tracking and onboard item-count storage |
| Water quality | Simulated pH, turbidity, temperature and dissolved oxygen readings with trend charts |
| Mission reporting | CSV and JSON export of full active-session sensor history, movement, collection events and totals |

## System architecture

```mermaid
flowchart TD
    A[3D underwater simulation] --> B[Virtual onboard camera]
    B --> C[Pixel processing]
    C --> D[YOLOX Nano inference]
    D --> E[Validated bottle match]
    E --> G[Target selection]
    F[Simulated range and position sensing] --> G
    G --> H[A-star planning and collision checks]
    H --> I[Simulated grabber and storage]
    I --> A
    I --> J[Dashboard and mission log]
    K[Simulated water-quality sensors] --> J
    H --> J
    J --> L[CSV and JSON export]
```

The detector processes actual rendered camera pixels. YOLO-assisted navigation matches suitable live bottle detections to simulated scene positions; simulated sensor-based targeting remains available when no valid AI match exists. Neither the robot nor its sensors are physical hardware.

## Demonstration

1. Open the live prototype and select **Manual**, then **Start**.
2. Use W/A/S/D/Q/E or the touch buttons to move, turn and change depth. Hold multiple keys together to combine movements.
3. Swim near debris and press **C** or **Collect**. The robot pauses for pickup, switches its onboard camera to the collection view and updates the storage counter once the item is stored.
4. Select **Auto** and **Sensor guided** to demonstrate automatic searching, path planning and collection.
5. Start AI detection. Test a real bottle photograph through the upload option or return to the live camera and select **YOLO assisted**. Check the target-source label; simulated-sensor fallback is not an AI detection.
6. Adjust visibility and image enhancement; compare raw and processed frames.
7. Observe the virtual water-quality charts, then use **Export data** to save the CSV or JSON mission record before resetting or refreshing.

## Controls

| Key | Action |
| --- | --- |
| W / S | Forward / reverse |
| A / D | Turn left / right |
| Q / E | Ascend / descend |
| C | Collect reachable waste in Manual mode |

Orbit, Follow and Top views control the main simulation camera independently of the onboard camera.

## Technology stack

- React, TypeScript and Vite: interface and application build
- Three.js: 3D rendering and virtual cameras
- TypeScript pixel-processing algorithms: frame enhancement (not OpenCV)
- YOLOX Nano and ONNX Runtime Web: object detection
- A*: grid-based route planning and obstacle clearance
- GitHub and Vercel: source control and deployment

## Getting started

Use a Node.js version supported by the project's Vite dependency.

```bash
git clone https://github.com/Nikhil-Lucky/robofish.git
cd robofish
npm ci
npm run dev
```

The configured development server supports local network access. The terminal displays its local and network addresses.

The AI model is expected at `public/models/yolox_nano.onnx`. See [model details](docs/YOLO.md) if it is missing or cannot load. Browser inference also requires the runtime assets to be reachable.

### Verification

```bash
npm run lint
npm run build
node scripts/verify-prototype.cjs
```

The standalone regression suite checks world generation, combined controls, image processing, detection matching, navigation, collection, synthetic sensor readings and report generation. Follow the [browser demonstration checklist](docs/DEMO_CHECKLIST.md) for end-to-end verification. Passing algorithm tests does not establish underwater model accuracy or physical robot feasibility.

## Mission data

The top-level export provides summary information, category totals, individual collected items with their target source and time, and sensor/telemetry samples recorded about once per active simulation second. CSV uses a `record_type` column to distinguish the different records. JSON preserves structured mission data. The live water chart retains the latest 120 readings independently of the full mission log. Export before a reset or page refresh; the history is not persisted to a database.

## Limitations and future scope

- The environment, hardware, sensors and collection mechanism are simulated. Storage is measured by item count, not physical volume.
- The world is large but finite. The path planner uses simulated positions and obstacle geometry.
- YOLOX Nano uses general COCO classes, not a trained underwater waste dataset. Navigation matching is limited to bottles, and reliable detection of all six waste categories has not been demonstrated.
- No fabricated AI confidence values are used. Uploaded images are for inference testing only and cannot guide the robot.
- Water-quality data is synthetic and is not calibrated or evidence of water safety. Solid debris collection does not directly change the simulated water chemistry.
- Physical prototyping, underwater-specific model training and real sensor calibration are future work. Controlled chemical treatment is not implemented.

## Project team

Dayananda Sagar Academy of Technology & Management (DSATM)

Department of Computer Science and Engineering (Artificial Intelligence)

Project-Based Learning - Computer Vision (BCA506), 5th Semester

**Faculty guide:** Dr Sahana Sharma M

- Nikhil K
- Suhas PR
- Sunay Venkatesh Naik
- Syed Masood Ahmed

## Concept animation

The original concept animation illustrates the planned search, detection, avoidance and collection workflow. It is not a screen recording of the current prototype or evidence of actual YOLO inference. Use the live link above to try the implemented simulation.

![RoboFish concept animation](docs/robofish-concept-demo.gif)
