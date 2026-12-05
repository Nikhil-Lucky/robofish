# YOLO-assisted navigation and automatic collection

- **Sensor guided:** simulated 360-degree range sensing discovers debris within range and with unobstructed line of sight. A* plans an approach; the grabber collects and stores the item.
- **YOLO assisted:** the same sensor-guided collection remains available, with actual matched YOLO bottle detections prioritized when choosing a new target. Start detection on the live camera to enable AI matches. If the model misses an object, sensor-guided collection continues. The navigation target displays its source; the AI panel only reports real inference results.

Positions and collision checks are simulated. No synthetic bounding boxes or AI confidence scores are generated. Uploaded test images and collection-camera frames cannot seed navigation. A match requires a sufficiently confident bottle detection and overlap with the simulated projection; stale and ambiguous matches are rejected. Underwater-specific model training remains pending.

## Test

1. Reset the simulation, choose Auto, and select Sensor guided or YOLO assisted. Press Start.
2. Watch the robot approach debris, pause, deploy its arm, switch to the collection camera and store the item. The collected counter must increase and the remaining count decrease only when the pickup animation finishes.
3. In YOLO assisted mode, leave detection off to check simulated sensor fallback. Then start detection and check the actual AI match counter and target source.
4. Pause during pickup and resume; reset clears all counters and restores waste.

Standalone logic tests do not verify browser rendering or actual model inference.
