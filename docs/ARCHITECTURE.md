# RoboFish - Technical architecture

V1.0 | Fifth-semester Computer Vision PBL | December 2026

## Components and responsibility

| Layer | Source modules | Responsibility |
| --- | --- | --- |
| Interface | `App.tsx`, panels, CSS, `Joystick.tsx` | Mission state, environment selection, controls, telemetry and camera output |
| Scene | `ocean.ts`, `worldLayout.ts`, `environments.ts`, `reef.ts`, `vegetationLayout.ts`, `rockReef.ts`, `reefLighting.ts`, `reefNoise.ts` | Procedural world, robot, onboard and main cameras, reef and water rendering |
| Marine environment | `marine.ts`, `marineSpawn.ts`, `currents.ts`, `marineSafety.ts` | Ambient fish motion, current effects, movement and pickup clearance |
| Vision | `vision.ts`, `DetectionPanel.tsx`, `detector.worker.ts`, `detection.ts`, `visionNavigation.ts` | Real pixel enhancement, ONNX inference, output decoding and validated AI evidence |
| Navigation | `navigation.ts`, `verticalRoute.ts`, `movement.ts` | Target discovery, known-waste priority, route planning and manual controls |
| Service cycle | `collection.ts`, `power.ts`, `dockMechanism.ts`, `industrialDock.ts` | Pickup bookkeeping, storage, return route, dock attachment, waste transfer and charging |
| Data | `waterQuality.ts`, `missionLog.ts`, `missionReport.ts`, `missionReplay.ts`, `MissionReplayPanel.tsx` | Simulated sensor readings, session log, exports, recorded route replay and analytics |
| Performance | `renderBudget.ts`, `ocean.ts` | Main canvas sizing, adaptive secondary-camera cadence and renderer lifecycle |

## Computer vision pipeline

1. Three.js renders a forward or collection camera into a 640 × 360 canvas.
2. The image processing code applies the selected blur simulation and enhancement options to actual pixel data. Raw and enhanced images can be compared and saved. Edge clarity scores are relative image measures, not detection accuracy.
3. The detection worker receives a 416 × 416 input for the YOLOX Nano ONNX model. The output decoder applies confidence filtering and class-aware non-maximum suppression to produce bounding boxes.
4. A live forward-camera bottle detection can be matched to a simulated debris projection. Fresh, unambiguous matches may seed target selection; uploaded photos and collection-camera frames are excluded.
5. Without a valid match, the robot uses simulated range sensing. This hybrid design permits a working demonstration even when the general-purpose model misses underwater debris.

## Navigation and servicing

The simulator generates a bounded world with 36 rocks and 48 debris items. The planner prioritises known debris by density and distance, with validated AI evidence taking precedence when enabled. It attempts safe vertical routes and falls back to horizontal A* when appropriate. Marine-life proximity checks can hold movement or interrupt an unsafe pickup. Only a completed pickup updates collected counts.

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
