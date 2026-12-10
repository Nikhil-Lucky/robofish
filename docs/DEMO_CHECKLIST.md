# RoboFish - Live demonstration and final browser checklist

Use the COCO model for the demonstration. Underwater-specific model training is optional and not part of the current release. Keep the local build available in case the deployed page or model assets are unavailable.

## Before the presentation

- [ ] Record date, device/browser and Git commit. Run lint, production build and `node scripts/verify-all.cjs` (24 suites as of Update 41).
- [ ] Open local and deployed websites. Check console for errors, main canvas and onboard feed.
- [ ] Check desktop and mobile layout, environment buttons, battery header, direct docking controls, footer and GitHub link.
- [ ] Verify model and WASM assets load automatically; prepare a clear bottle image for testing.
- [ ] Check Ocean, River and Lake switching, reset behaviour, and sharp graphics/frame smoothness. Switching a recorded mission should ask for confirmation; export first.

## Suggested presentation (approximately 4-6 minutes)

| Stage | Action | Explain |
| --- | --- | --- |
| Introduction | Open Ocean in Standby | A virtual robotic fish for solid debris collection; ambient fish move independently |
| Manual control | Start, move and turn, change depth | Keyboard or joystick; simulated collision protection |
| Vision | Raw/Enhanced/Compare, visibility and blur | Actual image processing; edge clarity is not accuracy |
| AI | Inspect automatic COCO diagnostics; test a bottle photo | Actual inference if loaded; pretrained general-purpose detector, not custom underwater training |
| Auto | Select Sensor guided and Auto; observe a pickup | Known waste selection, safe routes, arm, storage and marine protection |
| Dock | Use Return to dock after collecting | Attachment, unloading, pipe transfer, charging and resume; simulated hardware |
| Results | Show heatmap, sensors, replay and export | Discovered debris only; synthetic water readings; recorded mission data |

A full 48-item mission may take longer than the presentation. Prepare a completed mission or exported report beforehand; never present a fabricated result as a live run. If showing live YOLO-assisted mode, explain fallback and inspect the target source.

## Functional verification

- [ ] Orbit, Follow, Top and onboard camera operate independently.
- [ ] W+A/W+D and W+Q/W+E combine inputs; key release and loss of focus clear the correct controls. Verify mobile joystick and multi-touch depth.
- [ ] Unsafe rock movement is stopped; Auto crosses or detours as clearance permits.
- [ ] Manual C/Collect picks up reachable waste; no unreachable or duplicate pickups. Collection camera changes and returns.
- [ ] Pause and resume mid-pickup without lost or duplicate waste. Marine safety holds and interrupted pickup recovery work when an encounter occurs.
- [ ] Auto completes a full mission; check collected + remaining = 48 and collected = onboard + unloaded.
- [ ] Full storage triggers automatic return; verify unloaded count, charge to 100% and automatic resumption. Manual return waits for Resume mission. Final mission return stays docked.
- [ ] Current settings change flow and debris movement; robot stays stationary when docked. Check all presets.
- [ ] Raw and enhanced feeds, simulated blur and saved images work.
- [ ] COCO starts and returns actual inference results on a suitable image. Uploaded images cannot control navigation. Record live bottle matches separately from sensor fallback.
- [ ] Heatmap distinguishes discovered, remaining and unknown zones; virtual water quality trends and data export work.
- [ ] CSV and JSON contain session data and individual pickups, including more than 120 mission samples when applicable. Replay timeline, playback speeds and recorded statistics work.
- [ ] Reset and environment switch clear prior mission state; data is exported before reset or reload.

## V2 backend and layout checks

- [ ] Confirm the latest production deployment is Ready and the actual public API `/health` reports version 1.5.
- [ ] Open Mission control and verify automatic browser AI and Python processing; no separate start buttons.
- [ ] Confirm a genuine Python camera preview, model ready, measured stages, successful requests and response timestamp. Raw COCO predictions may be empty or incorrect; simulator labels are not model detections.
- [ ] Run `& backend/.venv/Scripts/python.exe -m backend.check_live --url https://robofish-python.onrender.com --require-model` from the repository root for a hosted HTTP smoke check. This checks inference execution, not detection accuracy.
- [ ] Show Marine safety counters, hull integrity and actual encounter history if a threat occurs; do not invent an encounter.
- [ ] Show recorded statistics after starting a mission, and export before reset. Verify no-data state before starting.
- [ ] Verify matching Environment / Waste collection heights through active and inactive pickup, movement card alignment and expanded image settings at desktop and mobile sizes.
- [ ] Switch dashboard tabs while Auto runs; ensure mission continues, camera recovers and controls work on return.
- [ ] Verify backend-offline browser fallback and reconnection. Prepare local Uvicorn and Vite for an offline-from-Render demo; model/WASM assets may still need network access.

## Record actual results

| Date / device | Commit | Test | Pass / fail / unverified | Observation |
| --- | --- | --- | --- | --- |
| | | | | |

Do not mark checks passed based only on algorithm test output. Physical performance, real water chemistry and underwater detection accuracy remain outside this prototype's validated scope.
