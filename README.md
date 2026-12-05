# RoboFish

**An Intelligent Underwater Waste Detection and Cleaning System using Computer Vision**

![Status](https://img.shields.io/badge/status-in%20development-0891b2) ![Type](https://img.shields.io/badge/prototype-3D%20simulation-2563eb) ![PBL](https://img.shields.io/badge/PBL-Computer%20Vision-64748b)

## Overview

RoboFish is a fifth-semester Project-Based Learning (PBL) project that explores how an intelligent underwater robotic fish can detect, classify, locate and collect submerged solid waste. Conventional water-cleaning methods often focus on surface waste, leaving submerged plastic and other debris difficult to locate and remove.

Our first prototype will be an interactive 3D underwater simulation. It will connect a virtual robotic fish and its onboard camera to computer vision, autonomous navigation and a simulated waste collection mechanism. The aim is to demonstrate the complete workflow before attempting a physical robotic implementation.

## Problem statement

Underwater waste is difficult to identify because of low light, colour distortion, suspended particles, poor visibility and obstacles. RoboFish proposes a targeted cleaning system that combines image enhancement, object detection and robotic movement to address these challenges.

## Proposed features

| Module | Planned functionality |
| --- | --- |
| Underwater environment | 3D scene with water, rocks, plants and submerged waste |
| Robotic fish | Swimming, turning, diving and manual movement controls |
| Obstacles and collision detection | Simulated distance sensing and collision avoidance |
| Virtual camera | Live first-person underwater image acquisition |
| Image processing | OpenCV preprocessing, noise reduction and colour enhancement |
| YOLO object detection | Detect and classify waste with bounding boxes and model confidence |
| Autonomous navigation | Search for waste, plan a safe route and approach a detected target |
| Waste collection and dashboard | Simulate collection and track mission statistics, detected waste and collected waste |

Potential future extensions include water-quality monitoring using sensors and, subject to further feasibility and safety evaluation, controlled chemical treatment for specific contaminants.

## System workflow

```mermaid
flowchart TD
    A[Underwater environment] --> B[Robotic fish virtual camera]
    B --> C[Image preprocessing and enhancement]
    C --> D[YOLO waste detection and classification]
    D --> E[Target localisation and robotic controller]
    F[Simulated proximity sensors] --> E
    E --> G[Autonomous navigation and obstacle avoidance]
    G --> H[Simulated waste collection]
    D --> I[Live monitoring dashboard]
    H --> I
    H --> B
```

The camera captures frames, image processing improves visibility and the object detector identifies visible waste. A navigation controller will combine visual detections with simulated distance information to approach targets safely. The collection mechanism will then simulate capturing the waste, and the dashboard will update mission statistics. The cycle repeats until the mission ends.

## Technology stack

| Technology | Role |
| --- | --- |
| React, TypeScript, Vite | Web application and dashboard |
| Three.js | Planned 3D simulation |
| Python, OpenCV | Planned image processing |
| YOLO | Planned object detection model |
| A* path planning | Proposed autonomous navigation approach |
| GitHub and Vercel | Version control and planned frontend deployment |

The AI runtime and deployment architecture will be selected during integration. The project will distinguish actual model inference from simulated sensor and collection outputs.

## Getting started

```bash
git clone https://github.com/Nikhil-Lucky/robofish.git
cd robofish
npm install
npm run dev
```

Development checks:

```bash
npm run lint
npm run build
```

## Project team

**Dayananda Sagar Academy of Technology & Management (DSATM)**
Department of Computer Science and Engineering (Artificial Intelligence)
Project-Based Learning – Computer Vision (BCA506), 5th Semester
**Faculty guide:** Dr Sahana Sharma M

- Nikhil K
- Suhas PR
- Sunay Venkatesh Naik
- Syed Masood Ahmed

## Development status

The initial web application has been scaffolded. The underwater simulation, image processing, YOLO integration, autonomous navigation and collection modules are planned and have not yet been implemented or validated. A public deployment link will be added once Vercel setup is complete.

## Concept demo

The animation below illustrates the intended mission: search, detect a bottle, navigate around an obstacle, collect the waste and update the dashboard.

**Illustrative concept animation only** — detection, navigation and collection shown here are scripted visualisations, not actual YOLO inference or a recording of the finished prototype.

![RoboFish concept animation showing underwater waste detection, obstacle avoidance and collection](docs/robofish-concept-demo.gif)
