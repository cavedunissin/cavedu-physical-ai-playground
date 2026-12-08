# WORLD FORGE / SIM v0.3

Text-to-warehouse simulation. Open `index.html` via a static server (`python -m http.server 8000`). Canvas navigation works without CDN; click WebGL 3D to load Three.js and Rapier WASM from jsDelivr. Drop cargo demonstrates dynamic rigid bodies; AMR motion remains kinematic with A* and circular collision checks. Cargo is not included in navigation occupancy or LiDAR. Arm movement is illustrative only. Benchmark runs five randomized 30-second trials and resets the scene; results are not statistically controlled.

## GitHub Pages
Create a public repository, upload index.html and engine.js at root, then Settings > Pages > Deploy from a branch > main / (root). Alternatively include .github/workflows/pages.yml and select GitHub Actions as source. No API key is required for the default local parser.

## Optional planner API
Set an HTTPS endpoint that accepts POST JSON `{prompt,current}` and returns `{w,d,n,a,r}` with numeric values. The browser sends prompt and parameters only, no credentials. Configure CORS for your Pages origin. This is a client interface, not a deployed LLM backend. No SAM 3D dependency.

## Export
JSON, USDA, and Isaac Sim Python are inherited from v0.2. USD exports static obstacles and rigid cylinders, not full AMR articulations or live sensors; Isaac Sim import has not been validated. Dynamic cargo is not exported. No ROS2 or Nav2 integration yet.

## v0.4 — Browser Asset & Physics Studio
Run `python -m http.server 8000` from this folder and visit http://localhost:8000. Internet access to jsDelivr is required. GitHub Pages deploys the static files via the included workflow; select GitHub Actions in Settings → Pages. No robot, ROS server or API key is required.

1. Enter Physics Lab, or stay in the warehouse.
2. Choose hollow cup, upload a cup photo (center color sampling only), or import GLB, self-contained glTF, OBJ or STL. OBJ external material files are not loaded.
3. Set model height in meters, mass in kg, friction, restitution, collider and drop height. Insert the asset. Toggle actual Rapier debug geometry. Drop a small test ball or push the latest asset.
4. Export GLB and separate physics JSON. The original scene export does not include imported assets yet. Reset or mode changes discard active assets. Compound colliders are handcrafted for the cup only; imported assets use box or convex hull.

Photo mode is a procedural approximation, NOT SAM 3D or general image reconstruction. AMR path planning and LiDAR do not yet include dynamically imported assets. Physics lab uses actual Rapier rigid bodies when dependencies load. Browser rendering and WASM runtime were not verified in the build environment because CDN DNS was unavailable. JavaScript syntax and DOM ID references were checked. Isaac Sim export remains unverified. Keep GitHub secrets out of client files.
