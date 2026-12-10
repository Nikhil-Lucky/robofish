# RoboFish V2.0 - release notes

December 2026 | Software simulation | Documentation update 43

## Changes since V1

- Updates 30-31A: large environment-specific aquatic creatures, improved swimming, predictive marine threat protection, simulated emergency deterrent and hull state.
- Update 32: live recorded mission statistics and graphs.
- Updates 33-35: Python FastAPI backend, OpenCV and CPU YOLOX, measured pipeline and online Render deployment.
- Updates 36-37: four-view dashboard, visibility-aware rendering, automatic browser and Python processing, separate simulator annotations.
- Updates 38-42: real Python preview, API version checks, high-quality sampled JPEGs, compact processing table, responsive control alignment and stable collection card height.
- Update 43: documentation only; no change to runtime, models, hosting or database.

## Evidence and outstanding validation

| Check | Evidence |
| --- | --- |
| Frontend lint and production build | Passed in supplied Update 41 terminal log |
| Standalone suites | 24/24 passed in supplied Update 41 terminal log; not browser or real-device tests |
| GitHub Update 42 | Commit `2a848ed` and green 1/1 check visible in supplied screenshot |
| Python monitor | Screenshot shows connected, YOLOX ready, actual processed preview, measured stage durations and 61 successful / 0 failed requests |
| API request | Screenshot shows HTTP 200, API 1.5, Python 3.12.10 / OpenCV 4.14.0 |
| Render / Vercel configuration | Earlier deployment screenshots show Render live and Vercel production ready; latest end-to-end hosted inference needs a fresh check |
| Final browser/device checks | Full mission, mobile layout, latest hosted inference and threat encounter demonstration to be verified on target device |

The screenshots do not establish underwater detection accuracy, physical effectiveness, or whether the latest monitor response was served by local or hosted Python. The fast one-second polling is consistent with local mode. Test the production URL separately. All quantitative mission logic tests concern simulated hardware.

## Release procedure

1. Commit the documentation patch after reviewing it.
2. Complete the remaining checks in [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md).
3. On GitHub, create a new release with tag `v2.0.0`, targeting the verified `main` commit. Use this document as the release notes. Do not overwrite an existing tag; if already present, review before creating another release.
4. Use https://robofish.vercel.app/ for the presentation. Keep the local backend available as a fallback.

## Known limitations

No physical robot, real water readings or custom-trained underwater detection model is included. Underwater labels are scene projections. Python outputs advisory decisions; browser controls remain authoritative. The simulated deterrent is experimental and does not establish safety or efficacy in aquatic animals. Render free instance availability and client performance vary. No gamification was added.
