# CAVEDU Physical AI Playground
Browser-first educational prototypes. Run `python -m http.server 8000` in this folder, then visit http://localhost:8000.

## Labs
World Forge is the earlier offline Canvas warehouse simulator; SimReady Studio reuses v0.4 and requires Three.js/Rapier CDN access. The ten new labs use Canvas and local JavaScript, without API keys. Robot Manipulation uses planar two-link IK; SLAM Explorer is known-pose occupancy mapping; Fleet uses local steering; Learning uses tabular Q-learning; Data Factory exports 2D shapes and boxes; Driving is a kinematic road follower; Humanoid is static COM; Drone and Sim2Real use vertical point masses; Factory uses production queues. These are educational approximations, not robotics-grade validation. No real robot or ROS connection. No SAM 3D reconstruction.

## GitHub Pages
Create repository, push contents to main, enable Settings > Pages > Source: GitHub Actions. Workflow packages site files. Do not commit secrets. Existing World Forge assets are nested under worldforge/. No deployment has been performed.

## Validation
Chromium inline-document smoke test: homepage rendered 12 cards; all 10 new experiments initialized, action/pause/reset controls exercised, and no uncaught JS errors observed. Direct navigation to localhost/file URLs was blocked by the execution environment, so the test inlines local JS/CSS and selects each experiment in code. It does not establish that GitHub deployment or external CDN imports work. The earlier World Forge and SimReady modules were not rerun in this test.
