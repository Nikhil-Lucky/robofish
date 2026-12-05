# YOLO-assisted navigation

RoboFish has two autonomous target-discovery modes:

- **Sensor guided (default):** simulated range and location sensors discover debris; A* guides the robot and the collector picks it up.
- **YOLO assisted:** start AI object detection with the live enhanced camera, select YOLO assisted under Autonomous navigation, choose Auto under Movement, and start the simulation. The existing COCO YOLOX Nano model must produce a bottle detection that matches a projected bottle in that captured frame before the target is added to the planner. The minimum navigation confidence is 25% (or the chosen detection threshold, if higher). Ambiguous overlaps and frames older than five seconds are discarded.

The camera projection and object position are obtained from the simulator, not estimated from a real depth camera. Obstacles, pickup mechanics and other sensors remain simulated. Uploaded images and the collection camera do not seed navigation targets. Previously located targets can remain in the planner after pausing or stopping detection. Changing the target-discovery mode clears uncollected target discoveries. The COCO model may miss synthetic bottles, especially in murky water. Other waste categories require custom training; sensor-guided mode remains available for the full collection demonstration. No synthetic detections or confidence scores are generated.

## Check on desktop and mobile

1. Confirm the camera feed and manual collection still work.
2. Start detection; confirm the model loads and the annotated preview updates. Test a photo of a bottle, then return to the live camera.
3. Choose YOLO assisted and Auto. Watch the latest-frame match count and navigation target. No match means the robot continues searching, rather than selecting hidden waste coordinates.
4. Switch to Sensor guided and confirm normal collection still works.
5. Reset and confirm counters and discovered targets clear.

Unit-level matching and navigation-source tests passed with synthetic inputs. Browser inference and production build must be verified separately.
