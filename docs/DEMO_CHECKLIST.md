# RoboFish - final browser verification

Record actual results on the deployed site and on the local build. Check each item only after observing the expected behaviour. The standalone regression suite is not a substitute for these checks.

## Desktop and mobile

- [ ] Live Vercel page loads, no uncaught errors in browser console.
- [ ] Main simulation, onboard camera and lower panels fit desktop width without horizontal overflow.
- [ ] Mobile layout is readable and touch controls work without horizontal overflow.
- [ ] Orbit, Follow and Top camera modes work; main camera and onboard camera are independent.
- [ ] Reset restores initial waste and robot position.

## Movement and collection

- [ ] Manual W+A and W+D turn while moving; W+Q and W+E change depth while moving; releasing one key preserves the other held commands.
- [ ] Simultaneous touch controls work; losing focus stops held movement.
- [ ] A rock blocks unsafe movement and updates safety stops.
- [ ] Auto mode ascends, crosses above a rock when clearance permits, and descends before pickup. Tall or unsafe crossings use the horizontal A* fallback. Check the depth and navigation status.
- [ ] Press C/Collect near reachable waste: arm deploys, collection camera activates, item is removed only when stored, count increments exactly once.
- [ ] Collection out of reach does not increment storage.
- [ ] Auto / Sensor guided: observe at least three complete pickups; run a full mission to verify all 48 items can be collected in the browser.
- [ ] Auto / YOLO assisted with AI disabled: collection continues with simulated-sensor source displayed.
- [ ] Pause and resume during pickup; verify no duplicate or lost items.

## Camera and AI

- [ ] Raw, Enhanced and Compare show the live scene; enhancement options change actual rendered pixels.
- [ ] Pause/resume feed and save raw/enhanced images.
- [ ] Start detection; verify successful model and WASM loading. Upload a clear bottle photo and inspect the actual output.
- [ ] Switch back to live camera; test whether a visible simulated bottle yields a valid YOLO match. Mark as unverified if not observed; do not count simulated-sensor pickup as AI-guided success.
- [ ] Uploaded image detections do not control the robot.
- [ ] During pickup, onboard camera shows the arm and returns to forward view afterward.

## Water quality and data

- [ ] Simulated pH, turbidity, temperature and dissolved oxygen appear; visibility changes turbidity.
- [ ] Run a mission for more than two minutes, collect several items, then export CSV and JSON.
- [ ] CSV contains summary, sensor_sample, category_total and collected_item records; JSON contains missionSamples and collectedItems.
- [ ] Verify collected + remaining = 48; sum of category totals = collected; each collected ID occurs once; exported readings cover the active mission beyond the 120-sample chart limit.
- [ ] Export before reset; verify reset clears previous session data.

## PBL demonstration order

Show the main environment, manual movement, live camera and enhancement, AI inference on a test image, automatic sensor-guided collection, simulated water sensors, then full mission export. Explain YOLO-assisted mode as an optional hybrid with sensor fallback and disclose any live AI matching limitations.

Record device/browser, date, commit, pass/fail and any observed issue separately. Do not claim full browser verification until completed.
