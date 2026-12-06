# RoboFish V1.0 - Prototype release notes

Release scope: completed demonstration feature set through Update 28; documentation added in Update 29. December 2026.

## Development milestones

| Updates | Scope |
| --- | --- |
| 01-08D | Concept, 3D scene, controls, virtual camera, image enhancement, YOLO and navigation |
| 09-16A | Waste pickup, water quality, mission history, vertical avoidance, blur and touch joystick |
| 17-23B | Battery, industrial docking, unloading, charging, heatmap, currents, marine safety and ambient animation; optional custom-model training pipeline |
| 24-25B | Reef geometry, material and lighting improvements, environment presets and sharp-rendering optimization |
| 26-28 | Mission replay, Windows compatibility, stability regression runner, environment buttons and footer |
| 29 | Final project documentation; no simulation source changes |

## Testing evidence and release gate

The Update 23 local console output supplied by the project owner showed successful lint, production build and all ten then-selected regression suites. Its simulated missions included 48/48 collected and unloaded at 35% and 100% currents. Subsequent development introduced environment-specific missions and a consolidated test runner with 18 suites. Re-run all current tests on the actual release checkout; earlier outputs are not proof that the final deployed build passes.

```bash
npm run lint
npm run build
node scripts/verify-all.cjs
```

The consolidated suite covers stability, prototype, vertical routes, joystick/vision, power, service, pollution, industrial dock, currents, marine safety, model decoding, ambient marine life, reef realism, rock geometry, reef lighting, environments, render budget and replay.

| Check | Release evidence required |
| --- | --- |
| Lint and build | Successful terminal output for the final commit |
| Standalone regression | 18/18 suites pass on final checkout |
| Browser verification | Complete `DEMO_CHECKLIST.md` on local and deployed site |
| Actual YOLO inference | Model loads; observe real detection results, record any failure |
| Live YOLO navigation | Observe a validated AI target if available; otherwise record as unverified |
| Mobile and performance | Observe joystick response, frame smoothness and canvas quality on actual devices |

No custom underwater weights or measured underwater AI accuracy are claimed. The training pipeline is optional future work. No physical robot, calibrated sensor or field test is included.

The V1.0 label describes the prototype release scope; a Git tag or published GitHub Release is a separate repository action. Record the final commit hash after the documentation update and only mark browser checks complete when observed.
