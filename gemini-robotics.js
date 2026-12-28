import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

// --- DOM References ---
const canvas = $('scene');
const overlay2dCanvas = $('overlay-2d');
const overlay2dCtx = overlay2dCanvas ? overlay2dCanvas.getContext('2d') : null;
const sparkCanvas = $('chunk-sparkline');
const sparkCtx = sparkCanvas ? sparkCanvas.getContext('2d') : null;
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const stageHud = $('stage-hud');
const statusEl = $('status');
const modePill = $('mode-pill');
const planSourceEl = $('plan-source');
const promptInput = $('prompt-input');
const apiKeyInput = $('api-key');
const apiModelSelect = $('api-model');
const byokStatusEl = $('byok-status');
const reasoningList = $('reasoning-list');
const safetyCard = $('safety-card');
const safetyPill = $('safety-pill');
const chkWorkspace = $('chk-workspace');
const chkForce = $('chk-force');
const chkCollision = $('chk-collision');
const runBtn = $('run');
const resetBtn = $('reset');
const thinkingSlider = $('thinking-budget');
const thinkingBadge = $('thinking-badge');
const erJsonOutput = $('er-json-output');
const pointingMetaEl = $('pointing-meta');
const copyJsonBtn = $('copy-json-btn');
const toolCallListEl = $('tool-call-list');
const toolsMetaEl = $('tools-meta');
const toolsCountEl = $('tools-count');
const sdkCodeOutput = $('sdk-code-output');
const copySdkBtn = $('copy-sdk-btn');

// --- Official Model Asset URLs ---
const SO101_ROOT = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';
const GO2_ASSET_BASE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/unitree_go2/assets/';
// Self-hosted copy of Pollen Robotics MicroDuck assets (Apache 2.0, upstream:
// https://huggingface.co/spaces/pollen-robotics/microduck-simulator).
// Cross-origin HF signed-redirect loading failed in some Chrome setups while
// working in Edge, so serve same-origin to remove CORS/redirect/extension risk.
const MICRODUCK_BASE = 'assets/microduck';

const GO2_MESH_FILES = [
  'base_0', 'base_1', 'base_2', 'base_3', 'base_4',
  'hip_0', 'hip_1',
  'thigh_0', 'thigh_1', 'thigh_mirror_0', 'thigh_mirror_1',
  'calf_0', 'calf_1', 'calf_mirror_0', 'calf_mirror_1',
  'foot'
];

// --- Camera Presets per Embodiment ---
const CAMERA_PRESETS = {
  so101: {
    iso:   { pos: [0.56, 0.42, 0.56], target: [0.10, 0.14, 0.00] },
    front: { pos: [0.68, 0.28, 0.02], target: [0.08, 0.14, 0.00] },
    side:  { pos: [0.10, 0.28, 0.68], target: [0.10, 0.14, 0.00] },
    top:   { pos: [0.12, 0.86, 0.14], target: [0.12, 0.04, 0.00] }
  },
  go2: {
    iso:   { pos: [0.95, 0.88, 1.38], target: [0.00, 0.20, 0.00] },
    front: { pos: [1.55, 0.52, 0.02], target: [0.00, 0.20, 0.00] },
    side:  { pos: [0.00, 0.52, 1.62], target: [0.00, 0.20, 0.00] },
    top:   { pos: [0.00, 2.05, 0.18], target: [0.00, 0.05, 0.00] }
  },
  microduck: {
    iso:   { pos: [0.46, 0.34, 0.52], target: [0.06, 0.12, 0.00] },
    front: { pos: [0.62, 0.24, 0.02], target: [0.06, 0.12, 0.00] },
    side:  { pos: [0.06, 0.24, 0.62], target: [0.06, 0.12, 0.00] },
    top:   { pos: [0.06, 0.78, 0.12], target: [0.06, 0.04, 0.00] }
  }
};

// --- Three.js Dark PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090e18);
scene.fog = new THREE.FogExp2(0x090e18, 0.22);

const camera = new THREE.PerspectiveCamera(38, 840 / 550, 0.01, 30);
camera.position.set(...CAMERA_PRESETS.so101.iso.pos);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

// Studio IBL Environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

let camAnim = null;
let currentView = 'iso';

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_PRESETS.so101.iso.target);
orbit.minDistance = 0.24;
orbit.maxDistance = 3.8;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-point + Gemini Accent Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.82));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(1.4, 2.5, 1.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 7.5;
const sb = 1.35;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.0035;
scene.add(keyLight);

const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.15);
rimCyan.position.set(-1.6, 1.2, -1.4);
scene.add(rimCyan);

const rimPurple = new THREE.DirectionalLight(0xa855f7, 0.75);
rimPurple.position.set(1.4, 0.9, -1.6);
scene.add(rimPurple);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-0.9, 0.8, 1.3);
scene.add(fillLight);

// --- Futuristic Circular Showroom Plinth with Glowing Gemini Gradient Rim ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(16, 16),
  new THREE.MeshStandardMaterial({ color: 0x0a101a, roughness: 0.92, metalness: 0.14 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

const studioGrid = new THREE.GridHelper(6.4, 64, 0x243b55, 0x122030);
studioGrid.position.y = -0.0025;
studioGrid.material.transparent = true;
studioGrid.material.opacity = 0.45;
scene.add(studioGrid);

const plinthGroup = new THREE.Group();
scene.add(plinthGroup);

const plinthDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(1.0, 1.04, 0.018, 96),
  new THREE.MeshStandardMaterial({ color: 0x111a28, roughness: 0.42, metalness: 0.56 })
);
plinthDisc.position.y = -0.009;
plinthDisc.receiveShadow = true;
plinthGroup.add(plinthDisc);

const plinthTopRing = new THREE.Mesh(
  new THREE.RingGeometry(0.955, 0.975, 96),
  new THREE.MeshBasicMaterial({ color: 0x1e334a, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
);
plinthTopRing.rotation.x = -Math.PI / 2;
plinthTopRing.position.y = 0.0005;
plinthGroup.add(plinthTopRing);

// Glowing Gemini Gradient Ring (#38bdf8 -> #a855f7 -> #a9ec70)
function buildGeminiRimRing(innerR, outerR, segments = 128) {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBlue = new THREE.Color(0x38bdf8);
  const cPurple = new THREE.Color(0xa855f7);
  const cLime = new THREE.Color(0xa9ec70);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const angle = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2); // 0..1
    if (angle < 0.333) {
      tmp.lerpColors(cBlue, cPurple, angle / 0.333);
    } else if (angle < 0.666) {
      tmp.lerpColors(cPurple, cLime, (angle - 0.333) / 0.333);
    } else {
      tmp.lerpColors(cLime, cBlue, (angle - 0.666) / 0.334);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.0014;
  return { mesh, mat };
}

const geminiRim = buildGeminiRimRing(0.985, 1.022, 128);
plinthGroup.add(geminiRim.mesh);

const safetyAlertRingMat = new THREE.MeshBasicMaterial({
  color: 0xf87171,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide
});
const safetyAlertRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.04, 96), safetyAlertRingMat);
safetyAlertRing.rotation.x = -Math.PI / 2;
safetyAlertRing.position.y = 0.0022;
plinthGroup.add(safetyAlertRing);

const PLINTH_SCALES = {
  so101: 0.46,
  go2: 1.05,
  microduck: 0.56
};
let currentPlinthScale = PLINTH_SCALES.so101;

// --- Interactive Showroom Objects (Cube, Strawberry, Blue Tray, Green Zone, Obstacle Pylon) ---
const propsGroup = new THREE.Group();
scene.add(propsGroup);

// 1. Orange Cube
const cubeSize = 0.042;
const orangeCube = new THREE.Group();
const cubeMesh = new THREE.Mesh(
  new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.32, metalness: 0.1 })
);
cubeMesh.position.y = cubeSize / 2;
cubeMesh.castShadow = true;
cubeMesh.receiveShadow = true;
const cubeTrim = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(cubeSize + 0.0012, cubeSize + 0.0012, cubeSize + 0.0012)),
  new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.5 })
);
cubeTrim.position.y = cubeSize / 2;
orangeCube.add(cubeMesh, cubeTrim);
propsGroup.add(orangeCube);

// 2. Ripe Strawberry
const strawberry = new THREE.Group();
const berryGeo = new THREE.SphereGeometry(0.020, 20, 16);
berryGeo.scale(0.95, 1.18, 0.95);
const berryMesh = new THREE.Mesh(
  berryGeo,
  new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35, metalness: 0.06 })
);
berryMesh.position.y = 0.024;
berryMesh.castShadow = true;
berryMesh.receiveShadow = true;
const calyx = new THREE.Mesh(
  new THREE.ConeGeometry(0.015, 0.009, 6),
  new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55, metalness: 0.05 })
);
calyx.position.y = 0.045;
calyx.rotation.x = Math.PI;
const stem = new THREE.Mesh(
  new THREE.CylinderGeometry(0.002, 0.0025, 0.010, 8),
  new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 })
);
stem.position.y = 0.051;
strawberry.add(berryMesh, calyx, stem);
propsGroup.add(strawberry);

// 3. Blue Tray
const blueTray = new THREE.Group();
const trayBase = new THREE.Mesh(
  new THREE.BoxGeometry(0.11, 0.010, 0.11),
  new THREE.MeshStandardMaterial({ color: 0x0f2744, roughness: 0.45, metalness: 0.4 })
);
trayBase.position.y = 0.005;
trayBase.receiveShadow = true;
trayBase.castShadow = true;
const trayRimMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x0284c7,
  emissiveIntensity: 0.45,
  roughness: 0.3
});
const wallGeoX = new THREE.BoxGeometry(0.114, 0.016, 0.006);
const wallGeoZ = new THREE.BoxGeometry(0.006, 0.016, 0.114);
const w1 = new THREE.Mesh(wallGeoX, trayRimMat); w1.position.set(0, 0.011, 0.054);
const w2 = new THREE.Mesh(wallGeoX, trayRimMat); w2.position.set(0, 0.011, -0.054);
const w3 = new THREE.Mesh(wallGeoZ, trayRimMat); w3.position.set(0.054, 0.011, 0);
const w4 = new THREE.Mesh(wallGeoZ, trayRimMat); w4.position.set(-0.054, 0.011, 0);
blueTray.add(trayBase, w1, w2, w3, w4);
propsGroup.add(blueTray);

// 4. Green Safe Zone Pad
const greenZone = new THREE.Group();
const gzDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(0.068, 0.072, 0.004, 48),
  new THREE.MeshStandardMaterial({ color: 0x0f2a20, roughness: 0.55, metalness: 0.25 })
);
gzDisc.position.y = 0.002;
gzDisc.receiveShadow = true;
const gzRing = new THREE.Mesh(
  new THREE.RingGeometry(0.064, 0.074, 48),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
);
gzRing.rotation.x = -Math.PI / 2;
gzRing.position.y = 0.0045;
greenZone.add(gzDisc, gzRing);
propsGroup.add(greenZone);

// 5. Obstacle Pylon (+ optional overhead clearance gate for Go2 crouch)
const obstaclePylon = new THREE.Group();
const pylonBase = new THREE.Mesh(
  new THREE.CylinderGeometry(0.075, 0.088, 0.022, 24),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 })
);
pylonBase.position.y = 0.011;
pylonBase.castShadow = true;
pylonBase.receiveShadow = true;
const pylonCone = new THREE.Mesh(
  new THREE.CylinderGeometry(0.024, 0.062, 0.26, 24),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.12 })
);
pylonCone.position.y = 0.15;
pylonCone.castShadow = true;
const pylonStripe = new THREE.Mesh(
  new THREE.CylinderGeometry(0.040, 0.049, 0.052, 24),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x334155, emissiveIntensity: 0.3, roughness: 0.3 })
);
pylonStripe.position.y = 0.16;
const pylonBeacon = new THREE.Mesh(
  new THREE.SphereGeometry(0.022, 16, 12),
  new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 0.9, roughness: 0.2 })
);
pylonBeacon.position.y = 0.295;
const pylonRing = new THREE.Mesh(
  new THREE.RingGeometry(0.095, 0.108, 36),
  new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
);
pylonRing.rotation.x = -Math.PI / 2;
pylonRing.position.y = 0.002;
obstaclePylon.add(pylonBase, pylonCone, pylonStripe, pylonBeacon, pylonRing);
propsGroup.add(obstaclePylon);

// Low-clearance gate (shown only during Go2 crouch test)
const clearanceGate = new THREE.Group();
const gateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
const gateGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.85, roughness: 0.25 });
const postL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), gateMat);
postL.position.set(0, 0.18, -0.34); postL.castShadow = true;
const postR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), gateMat);
postR.position.set(0, 0.18, 0.34); postR.castShadow = true;
const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.74), gateMat);
topBar.position.set(0, 0.35, 0); topBar.castShadow = true;
const laserBar = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.012, 0.64), gateGlowMat);
laserBar.position.set(0, 0.326, 0);
clearanceGate.add(postL, postR, topBar, laserBar);
clearanceGate.visible = false;
propsGroup.add(clearanceGate);

const SCENE_OBJECTS = {
  orange_cube: { obj: orangeCube, label: 'orange_cube', conf: 0.98, color: '#fb923c', size: [0.056, 0.054, 0.056], yOff: 0.024 },
  strawberry:  { obj: strawberry, label: 'strawberry',  conf: 0.96, color: '#fb7185', size: [0.048, 0.058, 0.048], yOff: 0.028 },
  blue_tray:   { obj: blueTray,   label: 'blue_tray',   conf: 0.99, color: '#38bdf8', size: [0.126, 0.032, 0.126], yOff: 0.016 },
  green_zone:  { obj: greenZone,  label: 'green_zone',  conf: 0.97, color: '#a9ec70', size: [0.155, 0.026, 0.155], yOff: 0.013 },
  obstacle:    { obj: obstaclePylon, label: 'obstacle', conf: 0.95, color: '#f59e0b', size: [0.18, 0.33, 0.18], yOff: 0.165 }
};

// Default prop layouts per embodiment
const PROP_LAYOUTS = {
  so101: {
    orange_cube: { pos: [0.22, 0, -0.09], scale: 1, visible: true },
    strawberry:  { pos: [0.24, 0,  0.03], scale: 1, visible: true },
    blue_tray:   { pos: [0.19, 0,  0.15], scale: 1, visible: true },
    green_zone:  { pos: [0.11, 0, -0.20], scale: 1, visible: true },
    obstacle:    { pos: [-0.26, 0, -0.18], scale: 0.55, visible: true }
  },
  go2: {
    orange_cube: { pos: [0.58, 0,  0.34], scale: 1.4, visible: true },
    strawberry:  { pos: [0.46, 0,  0.42], scale: 1.5, visible: false },
    blue_tray:   { pos: [-0.55, 0, 0.38], scale: 1.35, visible: true },
    green_zone:  { pos: [0.64, 0, -0.08], scale: 2.1, visible: true },
    obstacle:    { pos: [0.02, 0,  0.02], scale: 1.15, visible: true }
  },
  microduck: {
    orange_cube: { pos: [0.28, 0,  0.05], scale: 1.0, visible: true },
    strawberry:  { pos: [0.24, 0, -0.13], scale: 1.0, visible: true },
    blue_tray:   { pos: [-0.22, 0, 0.22], scale: 0.95, visible: true },
    green_zone:  { pos: [0.28, 0,  0.05], scale: 1.15, visible: true },
    obstacle:    { pos: [-0.26, 0, -0.22], scale: 0.65, visible: true }
  }
};

function applyPropLayout(embId, showGate = false) {
  const layout = PROP_LAYOUTS[embId] || PROP_LAYOUTS.so101;
  for (const [key, cfg] of Object.entries(layout)) {
    const entry = SCENE_OBJECTS[key];
    if (!entry) continue;
    entry.obj.position.set(...cfg.pos);
    entry.obj.rotation.set(0, 0, 0);
    entry.obj.scale.setScalar(cfg.scale);
    entry.obj.visible = cfg.visible;
  }
  clearanceGate.visible = showGate;
  if (showGate) {
    clearanceGate.position.set(0.02, 0, 0);
    obstaclePylon.visible = false;
  }
}

// =========================================================================
// Gemini Robotics-ER 3D Visual Overlays (BBoxes, Pointing Reticle, Trajectory)
// =========================================================================
const overlayState = {
  bbox: true,
  grasp: true,
  traj: true,
  reticle2d: true
};

const bboxGroup = new THREE.Group();
const graspGroup = new THREE.Group();
const trajGroup = new THREE.Group();
scene.add(bboxGroup, graspGroup, trajGroup);

function makeLabelSprite(text, accentHex = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(7, 12, 20, 0.86)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  const r = 14;
  const x = 6, y = 8, w = c.width - 12, h = c.height - 16;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(24, c.height / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#eef4f8';
  ctx.font = 'bold 21px "JetBrains Mono", Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 38, c.height / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.16, 0.036, 1);
  sprite.renderOrder = 20;
  return sprite;
}

const bboxItems = {};
for (const [key, info] of Object.entries(SCENE_OBJECTS)) {
  const holder = new THREE.Group();
  const wireMat = new THREE.LineBasicMaterial({
    color: new THREE.Color(info.color),
    transparent: true,
    opacity: 0.65
  });
  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(...info.size)),
    wireMat
  );
  wire.position.y = info.yOff;
  holder.add(wire);

  const sprite = makeLabelSprite(`${info.label} ${info.conf.toFixed(2)}`, info.color);
  sprite.position.y = info.yOff + info.size[1] * 0.5 + 0.035;
  holder.add(sprite);

  bboxGroup.add(holder);
  bboxItems[key] = { holder, wire, wireMat, sprite, highlighted: false };
}

function syncBBoxes(now) {
  bboxGroup.visible = overlayState.bbox;
  if (!overlayState.bbox) return;
  const scaleFactor = activeEmbodiment === 'go2' ? 1.55 : 1.0;
  for (const [key, info] of Object.entries(SCENE_OBJECTS)) {
    const item = bboxItems[key];
    item.holder.visible = info.obj.visible;
    if (!info.obj.visible) continue;
    item.holder.position.copy(info.obj.position);
    item.holder.scale.copy(info.obj.scale);
    item.sprite.scale.set(0.16 * scaleFactor / info.obj.scale.x, 0.036 * scaleFactor / info.obj.scale.y, 1);

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);
    if (item.highlighted) {
      item.wireMat.opacity = 0.72 + 0.28 * pulse;
    } else if (pipelineState.active && pipelineState.stage === 0) {
      item.wireMat.opacity = 0.45 + 0.50 * pulse;
    } else {
      item.wireMat.opacity = 0.42;
    }
  }
}

// 3D Pointing Reticle & Grasp Affordance Arrow
const reticleOuterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
const reticleOuter = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.042, 40), reticleOuterMat);
reticleOuter.rotation.x = -Math.PI / 2;

const reticleInnerMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
const reticleInner = new THREE.Mesh(new THREE.RingGeometry(0.015, 0.021, 32), reticleInnerMat);
reticleInner.rotation.x = -Math.PI / 2;

const arrowMat = new THREE.MeshStandardMaterial({
  color: 0xa9ec70,
  emissive: 0x4ade80,
  emissiveIntensity: 0.85,
  roughness: 0.25
});
const arrowGroup = new THREE.Group();
const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.085, 16), arrowMat);
arrowShaft.position.y = 0.095;
const arrowCone = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.032, 16), arrowMat);
arrowCone.rotation.x = Math.PI;
arrowCone.position.y = 0.042;
arrowGroup.add(arrowShaft, arrowCone);

const targetReticleGroup = new THREE.Group();
targetReticleGroup.add(reticleOuter, reticleInner, arrowGroup);
targetReticleGroup.visible = false;

const destBeaconMat = new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
const destBeacon = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.056, 40), destBeaconMat);
destBeacon.rotation.x = -Math.PI / 2;
destBeacon.visible = false;

graspGroup.add(targetReticleGroup, destBeacon);

function setGraspMarkers(targetPos, destPos, isBlocked = false) {
  if (targetPos) {
    targetReticleGroup.position.copy(targetPos);
    targetReticleGroup.visible = true;
    const hex = isBlocked ? 0xf87171 : 0x38bdf8;
    const arrowHex = isBlocked ? 0xf87171 : 0xa9ec70;
    reticleOuterMat.color.setHex(hex);
    arrowMat.color.setHex(arrowHex);
    arrowMat.emissive.setHex(arrowHex);
  } else {
    targetReticleGroup.visible = false;
  }
  if (destPos) {
    destBeacon.position.set(destPos.x, 0.006, destPos.z);
    destBeacon.visible = true;
    destBeaconMat.color.setHex(isBlocked ? 0xf87171 : 0xa9ec70);
  } else {
    destBeacon.visible = false;
  }
}

// 3D Glowing Trajectory Waypoints
let trajMeshes = [];
function clearTrajectory() {
  for (const m of trajMeshes) {
    trajGroup.remove(m);
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      if (m.material.map) m.material.map.dispose();
      m.material.dispose();
    }
  }
  trajMeshes = [];
}

function makeWaypointBadge(num, colorHex) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#070b10';
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const s = activeEmbodiment === 'go2' ? 0.068 : 0.036;
  sp.scale.set(s, s, 1);
  sp.renderOrder = 22;
  return sp;
}

function buildTrajectoryOverlay(points, isBlocked = false) {
  clearTrajectory();
  if (!points || points.length < 2) return;
  const vecs = points.map(p => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const sampled = curve.getPoints(48);

  const lineGeo = new THREE.BufferGeometry().setFromPoints(sampled);
  const lineMat = new THREE.LineDashedMaterial({
    color: isBlocked ? 0xf87171 : 0x38bdf8,
    dashSize: activeEmbodiment === 'go2' ? 0.05 : 0.02,
    gapSize: activeEmbodiment === 'go2' ? 0.028 : 0.012,
    transparent: true,
    opacity: 0.95
  });
  const line = new THREE.Line(lineGeo, lineMat);
  line.computeLineDistances();
  trajGroup.add(line);
  trajMeshes.push(line);

  // Glowing translucent tube along curve
  const tubeR = activeEmbodiment === 'go2' ? 0.007 : 0.0032;
  const tubeGeo = new THREE.TubeGeometry(curve, 48, tubeR, 8, false);
  const tubeMat = new THREE.MeshBasicMaterial({
    color: isBlocked ? 0xf87171 : 0xa855f7,
    transparent: true,
    opacity: 0.42
  });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  trajGroup.add(tube);
  trajMeshes.push(tube);

  // Numbered waypoint spheres
  const sphereR = activeEmbodiment === 'go2' ? 0.022 : 0.011;
  vecs.forEach((v, idx) => {
    const colorHex = isBlocked ? '#f87171' : idx === vecs.length - 1 ? '#a9ec70' : '#38bdf8';
    const spMesh = new THREE.Mesh(
      new THREE.SphereGeometry(sphereR, 14, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.92 })
    );
    spMesh.position.copy(v);
    trajGroup.add(spMesh);
    trajMeshes.push(spMesh);

    const badge = makeWaypointBadge(isBlocked && idx === vecs.length - 1 ? '✕' : idx + 1, colorHex);
    badge.position.set(v.x, v.y + sphereR * 2.4, v.z);
    trajGroup.add(badge);
    trajMeshes.push(badge);
  });
}

// =========================================================================
// Embodiment 1: Real Official SO-101 6-DOF Arm (MuJoCo Menagerie STL + XML)
// =========================================================================
const so101Container = new THREE.Group();
scene.add(so101Container);

const so101State = {
  loaded: false,
  loading: false,
  joints: new Map(), // name -> { group, axis, baseQuat, range }
  jointOrder: ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper'],
  q: [0, -0.25, 0.45, 0.55, 0, 0.85],
  gripperTip: null,
  grabbedObj: null
};

function parseVec(str, def) {
  if (!str) return def.slice();
  return str.trim().split(/\s+/).map(Number);
}

async function loadSO101() {
  if (so101State.loaded || so101State.loading) return;
  so101State.loading = true;
  const tag = $('tag-so101');
  if (tag) tag.textContent = '載入中…';

  try {
    const xmlResp = await fetch(SO101_ROOT + 'so101.xml');
    if (!xmlResp.ok) throw new Error(`so101.xml HTTP ${xmlResp.status}`);
    const xmlText = await xmlResp.text();
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

    // Parse materials
    const matSpecs = new Map();
    doc.querySelectorAll('asset > material').forEach(el => {
      const name = el.getAttribute('name');
      const rgba = parseVec(el.getAttribute('rgba'), [0.95, 0.78, 0.19, 1]);
      matSpecs.set(name, rgba);
    });

    // Parse mesh asset files
    const meshFiles = new Map();
    doc.querySelectorAll('asset > mesh').forEach(el => {
      const file = el.getAttribute('file');
      if (!file) return;
      const name = el.getAttribute('name') || file.replace(/\.[^.]+$/, '');
      meshFiles.set(name, file);
    });

    // Load all unique STLs in parallel
    const stlLoader = new STLLoader();
    const uniqueFiles = [...new Set(meshFiles.values())];
    const loadedEntries = await Promise.all(
      uniqueFiles.map(async file => [file, await stlLoader.loadAsync(SO101_ROOT + 'assets/' + file)])
    );
    const geomByFile = new Map(loadedEntries);

    // Authentic SO-101 PBR materials
    const matYellowPLA = new THREE.MeshStandardMaterial({ color: 0xf5c831, roughness: 0.38, metalness: 0.06 });
    const matDarkServo = new THREE.MeshStandardMaterial({ color: 0x202731, roughness: 0.36, metalness: 0.52 });
    const matMetalPin  = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.78 });

    function pickSO101Material(matName, meshName) {
      const lower = `${matName || ''} ${meshName || ''}`.toLowerCase();
      if (lower.includes('sts3215') || lower.includes('motor') || lower.includes('horn') || lower.includes('servo')) {
        return matDarkServo;
      }
      if (lower.includes('metal') || lower.includes('screw')) return matMetalPin;
      const rgba = matSpecs.get(matName);
      if (rgba) {
        const lum = 0.299 * rgba[0] + 0.587 * rgba[1] + 0.114 * rgba[2];
        if (lum < 0.25) return matDarkServo;
        if (rgba[0] > 0.7 && rgba[1] > 0.5) return matYellowPLA;
      }
      return matYellowPLA;
    }

    // MuJoCo Z-up -> Three.js Y-up
    const mjRoot = new THREE.Group();
    mjRoot.rotation.x = -Math.PI / 2;
    so101Container.add(mjRoot);

    function buildBody(bodyEl, parentGroup) {
      const g = new THREE.Group();
      g.name = bodyEl.getAttribute('name') || '';
      const pos = parseVec(bodyEl.getAttribute('pos'), [0, 0, 0]);
      const quat = parseVec(bodyEl.getAttribute('quat'), [1, 0, 0, 0]);
      g.position.set(pos[0], pos[1], pos[2]);
      g.quaternion.set(quat[1], quat[2], quat[3], quat[0]).normalize();
      parentGroup.add(g);

      // Direct child joint
      for (const child of bodyEl.children) {
        if (child.tagName === 'joint') {
          const jName = child.getAttribute('name');
          const axis = new THREE.Vector3(...parseVec(child.getAttribute('axis'), [0, 0, 1])).normalize();
          const rangeStr = child.getAttribute('range');
          const range = rangeStr ? parseVec(rangeStr, [-3.14, 3.14]) : [-3.14, 3.14];
          if (jName) {
            so101State.joints.set(jName, { group: g, axis, baseQuat: g.quaternion.clone(), range });
          }
        } else if (child.tagName === 'geom') {
          const cls = child.getAttribute('class') || '';
          if (cls === 'collision') continue;
          const meshName = child.getAttribute('mesh');
          if (!meshName) continue;
          const file = meshFiles.get(meshName);
          const geo = file ? geomByFile.get(file) : null;
          if (!geo) continue;
          const mat = pickSO101Material(child.getAttribute('material'), meshName);
          const m = new THREE.Mesh(geo, mat);
          const gPos = parseVec(child.getAttribute('pos'), [0, 0, 0]);
          const gQuat = parseVec(child.getAttribute('quat'), [1, 0, 0, 0]);
          m.position.set(gPos[0], gPos[1], gPos[2]);
          m.quaternion.set(gQuat[1], gQuat[2], gQuat[3], gQuat[0]).normalize();
          m.castShadow = true;
          m.receiveShadow = true;
          g.add(m);
        } else if (child.tagName === 'body') {
          buildBody(child, g);
        }
      }

      if (g.name === 'gripper' || g.name === 'gripperframe') {
        const tip = new THREE.Object3D();
        tip.position.set(0.0118, 0, -0.090);
        g.add(tip);
        so101State.gripperTip = tip;
      }
    }

    const worldbody = doc.querySelector('worldbody');
    if (worldbody) {
      for (const child of worldbody.children) {
        if (child.tagName === 'body') buildBody(child, mjRoot);
      }
    }

    // Fallback gripperTip on last joint body if not matched by name
    if (!so101State.gripperTip) {
      const wf = so101State.joints.get('wrist_roll') || so101State.joints.get('wrist_flex');
      if (wf) {
        const tip = new THREE.Object3D();
        tip.position.set(0.0118, 0, -0.090);
        wf.group.add(tip);
        so101State.gripperTip = tip;
      }
    }

    // Ground base cleanly at y = 0
    mjRoot.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mjRoot);
    if (Number.isFinite(box.min.y)) {
      mjRoot.position.y = -box.min.y;
    }

    so101State.loaded = true;
    applySO101Joints(so101State.q);
    if (tag) tag.textContent = '6-DOF READY';
    if (activeEmbodiment === 'so101' && statusEl) {
      statusEl.textContent = 'SO-101 原廠 STL 模型已就緒 · 選擇情境或輸入指令開始具身推理';
    }
  } catch (err) {
    console.error('[SO-101] load error:', err);
    if (tag) tag.textContent = '載入失敗';
  } finally {
    so101State.loading = false;
  }
}

const _soQuat = new THREE.Quaternion();
function applySO101Joints(qArr) {
  for (let i = 0; i < so101State.jointOrder.length; i++) {
    const name = so101State.jointOrder[i];
    const j = so101State.joints.get(name);
    if (!j) continue;
    const angle = clamp(qArr[i] ?? 0, j.range[0], j.range[1]);
    _soQuat.setFromAxisAngle(j.axis, angle);
    j.group.quaternion.copy(j.baseQuat).multiply(_soQuat);
  }
}

// =========================================================================
// Embodiment 2: Real Official Unitree Go2 12-DOF (MuJoCo Menagerie OBJ)
// =========================================================================
const go2Container = new THREE.Group();
go2Container.visible = false;
scene.add(go2Container);

const GO2_HIP_X = 0.1934;
const GO2_HIP_Y = 0.0465;
const GO2_L_HIP = 0.0955;
const GO2_L1 = 0.213;
const GO2_L2 = 0.213;
const GO2_FOOT_R = 0.022;

const go2BodyGroup = new THREE.Group();
go2Container.add(go2BodyGroup);
const go2MjRoot = new THREE.Group();
go2MjRoot.rotation.x = -Math.PI / 2;
go2BodyGroup.add(go2MjRoot);
const go2BaseVisual = new THREE.Group();
go2MjRoot.add(go2BaseVisual);

const GO2_LEG_SPECS = [
  { id: 'fl', hipX: +GO2_HIP_X, hipY: +GO2_HIP_Y, sideY: +1, hipQuat: [1, 0, 0, 0], thighMeshes: ['thigh_0', 'thigh_1'], calfMeshes: ['calf_0', 'calf_1'], thighRange: [-1.5708, 3.4907], offset: 0.0 },
  { id: 'fr', hipX: +GO2_HIP_X, hipY: -GO2_HIP_Y, sideY: -1, hipQuat: [4.63268e-5, 1, 0, 0], thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'], calfMeshes: ['calf_mirror_0', 'calf_mirror_1'], thighRange: [-1.5708, 3.4907], offset: 0.5 },
  { id: 'rl', hipX: -GO2_HIP_X, hipY: +GO2_HIP_Y, sideY: +1, hipQuat: [4.63268e-5, 0, 1, 0], thighMeshes: ['thigh_0', 'thigh_1'], calfMeshes: ['calf_0', 'calf_1'], thighRange: [-0.5236, 4.5379], offset: 0.5 },
  { id: 'rr', hipX: -GO2_HIP_X, hipY: -GO2_HIP_Y, sideY: -1, hipQuat: [2.14617e-9, 4.63268e-5, 4.63268e-5, -1], thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'], calfMeshes: ['calf_mirror_0', 'calf_mirror_1'], thighRange: [-0.5236, 4.5379], offset: 0.0 }
];

const go2Legs = GO2_LEG_SPECS.map(spec => {
  const hipGroup = new THREE.Group();
  hipGroup.position.set(spec.hipX, spec.hipY, 0);
  go2MjRoot.add(hipGroup);

  const hipVisual = new THREE.Group();
  const [qw, qx, qy, qz] = spec.hipQuat;
  hipVisual.quaternion.set(qx, qy, qz, qw).normalize();
  hipGroup.add(hipVisual);

  const thighGroup = new THREE.Group();
  thighGroup.position.set(0, spec.sideY * GO2_L_HIP, 0);
  hipGroup.add(thighGroup);

  const calfGroup = new THREE.Group();
  calfGroup.position.set(0, 0, -GO2_L1);
  thighGroup.add(calfGroup);

  const footVisual = new THREE.Group();
  footVisual.position.set(0, 0, -GO2_L2);
  calfGroup.add(footVisual);

  return { ...spec, hipGroup, hipVisual, thighGroup, calfGroup, footVisual };
});

const go2State = {
  loaded: false,
  loading: false,
  posX: -0.62,
  posZ: 0.12,
  yaw: 0,
  height: 0.30,
  speed: 0,
  phase: 0
};

function solveGo2LegIK(dx, dy, dz, sideY, thighRange) {
  const s = sideY * GO2_L_HIP;
  const dYZ = Math.hypot(dy, dz);
  const safeDYZ = Math.max(dYZ, GO2_L_HIP + 0.02);
  const zLeg = -Math.sqrt(Math.max(0.0004, safeDYZ * safeDYZ - GO2_L_HIP * GO2_L_HIP));
  const qHip = clamp(Math.atan2(dy, -dz) - Math.atan2(s, -zLeg), -1.0472, 1.0472);

  const rRaw = Math.hypot(dx, zLeg);
  const r = clamp(rRaw, 0.10, GO2_L1 + GO2_L2 - 0.036);
  const alpha = Math.atan2(-dx, -zLeg);
  const cosBeta = clamp((GO2_L1 * GO2_L1 + r * r - GO2_L2 * GO2_L2) / (2 * GO2_L1 * r), -1, 1);
  const beta = Math.acos(cosBeta);
  const cosGamma = clamp((GO2_L1 * GO2_L1 + GO2_L2 * GO2_L2 - r * r) / (2 * GO2_L1 * GO2_L2), -1, 1);
  const gamma = Math.acos(cosGamma);

  const qThigh = clamp(alpha + beta, thighRange[0], thighRange[1]);
  const qKnee = clamp(-(Math.PI - gamma), -2.7227, -0.83776);
  return { qHip, qThigh, qKnee };
}

function updateGo2Pose(dt) {
  if (go2State.speed > 0.02) {
    go2State.phase = (go2State.phase + dt * 2.4) % 1;
  }
  const walking = go2State.speed > 0.02;
  const bounce = walking ? Math.sin(go2State.phase * Math.PI * 4) * 0.010 : 0;
  go2BodyGroup.position.set(go2State.posX, go2State.height + bounce, go2State.posZ);
  go2BodyGroup.rotation.set(0, go2State.yaw, 0);

  const stride = walking ? clamp(go2State.speed * 0.16, 0.04, 0.095) : 0;
  const liftAmp = walking ? 0.068 : 0;

  for (const leg of go2Legs) {
    const p = (go2State.phase + leg.offset) % 1;
    const duty = 0.55;
    let dx = 0;
    let lift = 0;
    if (walking) {
      if (p < duty) {
        dx = stride * (0.5 - p / duty);
      } else {
        const sw = (p - duty) / (1 - duty);
        dx = stride * (-0.5 + sw);
        lift = Math.sin(sw * Math.PI) * liftAmp;
      }
    }
    const dz = -(go2State.height - GO2_FOOT_R - lift);
    const { qHip, qThigh, qKnee } = solveGo2LegIK(dx, leg.sideY * GO2_L_HIP, dz, leg.sideY, leg.thighRange);
    leg.hipGroup.rotation.x = qHip;
    leg.thighGroup.rotation.y = qThigh;
    leg.calfGroup.rotation.y = qKnee;
  }
}

function instantiateObjMesh(template, material) {
  const clone = template.clone(true);
  clone.traverse(child => {
    if (child.isMesh) {
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
      child.material = material;
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return clone;
}

async function loadGo2() {
  if (go2State.loaded || go2State.loading) return;
  go2State.loading = true;
  const tag = $('tag-go2');
  if (tag) tag.textContent = '載入中…';

  const mats = {
    metal: new THREE.MeshStandardMaterial({ color: 0xdce6ea, roughness: 0.25, metalness: 0.78 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.12 }),
    gray:  new THREE.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.36, metalness: 0.55 }),
    black: new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.46, metalness: 0.28 }),
    foot:  new THREE.MeshStandardMaterial({ color: 0x10141a, roughness: 0.82, metalness: 0.08 })
  };

  try {
    const loader = new OBJLoader();
    const entries = await Promise.all(
      GO2_MESH_FILES.map(async name => [name, await loader.loadAsync(`${GO2_ASSET_BASE}${name}.obj`)])
    );
    const meshes = Object.fromEntries(entries);

    go2BaseVisual.add(instantiateObjMesh(meshes.base_0, mats.black));
    go2BaseVisual.add(instantiateObjMesh(meshes.base_1, mats.black));
    go2BaseVisual.add(instantiateObjMesh(meshes.base_2, mats.black));
    go2BaseVisual.add(instantiateObjMesh(meshes.base_3, mats.white));
    go2BaseVisual.add(instantiateObjMesh(meshes.base_4, mats.gray));

    for (const leg of go2Legs) {
      leg.hipVisual.add(instantiateObjMesh(meshes.hip_0, mats.metal));
      leg.hipVisual.add(instantiateObjMesh(meshes.hip_1, mats.gray));
      leg.thighGroup.add(instantiateObjMesh(meshes[leg.thighMeshes[0]], mats.metal));
      leg.thighGroup.add(instantiateObjMesh(meshes[leg.thighMeshes[1]], mats.gray));
      leg.calfGroup.add(instantiateObjMesh(meshes[leg.calfMeshes[0]], mats.gray));
      leg.calfGroup.add(instantiateObjMesh(meshes[leg.calfMeshes[1]], mats.black));
      leg.footVisual.add(instantiateObjMesh(meshes.foot, mats.foot));
    }

    go2State.loaded = true;
    updateGo2Pose(0.016);
    if (tag) tag.textContent = '12-DOF READY';
    if (activeEmbodiment === 'go2' && statusEl) {
      statusEl.textContent = 'Unitree Go2 原廠 OBJ 模型已就緒 · 選擇四足情境開始具身推理';
    }
  } catch (err) {
    console.error('[Go2] load error:', err);
    if (tag) tag.textContent = '載入失敗';
  } finally {
    go2State.loading = false;
  }
}

// =========================================================================
// Embodiment 3: Real Official Pollen MicroDuck (GLB + kinematics.json)
// =========================================================================
const duckContainer = new THREE.Group();
duckContainer.visible = false;
scene.add(duckContainer);

const DUCK_NOMINAL_Y = 0.12;
const DUCK_L1 = 0.042;
const DUCK_L2 = 0.042;
const DUCK_NEUTRAL_DX = -0.0357771;
const DUCK_NEUTRAL_H = 0.064;
const DUCK_ALPHA1_0 = Math.atan2(0.0357771, 0.022);
const DUCK_JAW_NAMES = new Set(['jaw.stl', 'jaw_soft.stl']);
const DUCK_JAW_HINGE = new THREE.Vector3(0, 0.00004, 0.0075);

const duckPoseGroup = new THREE.Group();
duckPoseGroup.position.set(0, DUCK_NOMINAL_Y, 0);
duckContainer.add(duckPoseGroup);

const duckModelHolder = new THREE.Group();
duckModelHolder.position.set(0, -DUCK_NOMINAL_Y, 0);
duckModelHolder.rotation.y = -Math.PI / 2;
duckPoseGroup.add(duckModelHolder);

const duckState = {
  loaded: false,
  loading: false,
  rig: null,
  posX: -0.18,
  posZ: 0.0,
  yaw: Math.PI / 2, // facing +X
  speed: 0,
  phase: 0,
  greeting: false,
  greetTime: 0
};

const _duckQuat = new THREE.Quaternion();
function setDuckJoint(rig, name, angle) {
  if (!rig) return;
  const j = rig.joints.get(name);
  if (!j) return;
  const a = j.range ? clamp(angle, j.range[0], j.range[1]) : angle;
  _duckQuat.setFromAxisAngle(j.axis, a);
  j.body.quaternion.copy(j.baseQuat).multiply(_duckQuat);
}

const _duckJawAxis = new THREE.Vector3();
function setDuckJaw(rig, open) {
  if (!rig || !rig.jawPivot) return;
  _duckJawAxis.fromArray(rig.jawPivot.userData.jawAxis);
  rig.jawPivot.quaternion.setFromAxisAngle(_duckJawAxis, 0.32 * clamp(open, 0, 1));
}

function solveDuckLegIK(side, strideForward, liftUp, crouchM, lateralOffset, torsoPitch, torsoRoll) {
  if (!duckState.rig) return;
  const dx = DUCK_NEUTRAL_DX + strideForward;
  const dz = -(DUCK_NEUTRAL_H - crouchM - liftUp);
  const u = clamp(-dz, 0.018, DUCK_L1 + DUCK_L2 - 0.002);
  const w = -dx;
  const r = clamp(Math.hypot(u, w), 0.018, DUCK_L1 + DUCK_L2 - 0.0015);
  const beta = Math.acos(clamp(r / (2 * DUCK_L1), -1, 1));
  const gamma = Math.atan2(w, u);
  const phi1 = gamma + beta;
  const phi2 = gamma - beta;
  const qHipPitch = phi1 - DUCK_ALPHA1_0;
  const qKnee = qHipPitch - phi2;
  const qAnkle = -phi2 - torsoPitch * 0.85;
  const qHipRoll = clamp(Math.atan2(lateralOffset, Math.max(0.032, u)) - torsoRoll * 0.85, -0.36, 0.36);

  if (side > 0) {
    setDuckJoint(duckState.rig, 'left_hip_yaw', 0);
    setDuckJoint(duckState.rig, 'left_hip_roll', qHipRoll);
    setDuckJoint(duckState.rig, 'left_hip_pitch', qHipPitch);
    setDuckJoint(duckState.rig, 'left_knee', qKnee);
    setDuckJoint(duckState.rig, 'left_ankle', qAnkle);
  } else {
    setDuckJoint(duckState.rig, 'right_hip_yaw', 0);
    setDuckJoint(duckState.rig, 'right_hip_roll', qHipRoll);
    setDuckJoint(duckState.rig, 'right_hip_pitch', -qHipPitch);
    setDuckJoint(duckState.rig, 'right_knee', -qKnee);
    setDuckJoint(duckState.rig, 'right_ankle', -qAnkle);
  }
}

function updateDuckPose(dt, now) {
  duckContainer.position.set(duckState.posX, 0, duckState.posZ);
  duckContainer.rotation.y = duckState.yaw;

  const stepping = duckState.speed > 0.015;
  if (stepping) {
    duckState.phase = (duckState.phase + dt * 2.4 * Math.PI * 2) % (Math.PI * 2);
  } else {
    const diff = Math.atan2(Math.sin(-duckState.phase), Math.cos(-duckState.phase));
    duckState.phase += diff * Math.min(1, dt * 8);
  }

  const phL = duckState.phase;
  const phR = (duckState.phase + Math.PI) % (Math.PI * 2);
  const swingL = stepping && Math.sin(phL) > 0 ? Math.sin(phL) : 0;
  const swingR = stepping && Math.sin(phR) > 0 ? Math.sin(phR) : 0;
  const liftL = swingL * 0.018;
  const liftR = swingR * 0.018;
  const strideAmp = stepping ? clamp(duckState.speed * 0.14, 0.012, 0.026) : 0;
  const strideL = -Math.cos(phL) * strideAmp;
  const strideR = -Math.cos(phR) * strideAmp;
  const sway = stepping ? -Math.sin(phL) * 0.011 : 0;
  const bob = stepping ? Math.abs(Math.sin(phL)) * 0.004 : 0;
  const roll = stepping ? -Math.sin(phL) * 0.065 : 0;
  const pitch = stepping ? 0.06 : 0;

  duckPoseGroup.position.set(sway, DUCK_NOMINAL_Y + bob, 0);
  duckPoseGroup.rotation.set(pitch, 0, roll);

  if (duckState.rig) {
    solveDuckLegIK(1, strideL, liftL, -bob, -sway, pitch, roll);
    solveDuckLegIK(-1, strideR, liftR, -bob, -sway, pitch, roll);

    let neckP = 0.08 + Math.sin(now * 0.0022) * 0.03;
    let headP = Math.sin(now * 0.0018) * 0.025;
    let headY = 0;
    let headR = -roll * 0.65;
    let jawOpen = 0;

    if (duckState.greeting) {
      const t = now * 0.011;
      neckP += Math.sin(t) * 0.24;
      headP += Math.sin(t) * 0.28;
      headY += Math.sin(t * 0.7) * 0.22;
      headR += Math.cos(t) * 0.16;
      jawOpen = 0.25 + Math.max(0, Math.sin(t * 1.9)) * 0.7;
    }

    setDuckJoint(duckState.rig, 'neck_pitch', neckP);
    setDuckJoint(duckState.rig, 'head_pitch', headP);
    setDuckJoint(duckState.rig, 'head_yaw', headY);
    setDuckJoint(duckState.rig, 'head_roll', headR);
    setDuckJaw(duckState.rig, jawOpen);
  }
}

async function loadMicroDuck() {
  if (duckState.loaded || duckState.loading) return;
  duckState.loading = true;
  const tag = $('tag-microduck');
  if (tag) tag.textContent = '載入中…';

  try {
    const [kinResp, gltf] = await Promise.all([
      fetch(`${MICRODUCK_BASE}/kinematics.json`).then(r => {
        if (!r.ok) throw new Error(`kinematics.json HTTP ${r.status}`);
        return r.json();
      }),
      new GLTFLoader().loadAsync(`${MICRODUCK_BASE}/microduck.glb`)
    ]);

    const geomByName = new Map();
    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const name = o.userData.meshFile || o.name || o.geometry.name;
      if (!name || geomByName.has(name)) return;
      const welded = o.geometry;
      welded.deleteAttribute('normal');
      const scaled = welded.clone();
      scaled.scale(1000, 1000, 1000);
      const display = toCreasedNormals(scaled, Math.PI / 5);
      display.scale(1e-3, 1e-3, 1e-3);
      geomByName.set(name, display);
      if (o.name && o.name !== name) geomByName.set(o.name, display);
    });

    const placer = new THREE.Group();
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    placer.add(root);

    const bodies = new Map();
    const joints = new Map();

    for (const b of kinResp.bodies) {
      const g = new THREE.Group();
      g.name = b.name;
      g.position.set(b.pos[0], b.pos[1], b.pos[2]);
      g.quaternion.set(b.quat[1], b.quat[2], b.quat[3], b.quat[0]);
      bodies.set(b.name, g);
    }
    for (const b of kinResp.bodies) {
      const g = bodies.get(b.name);
      if (b.parent && bodies.has(b.parent)) bodies.get(b.parent).add(g);
      else root.add(g);
    }
    for (const b of kinResp.bodies) {
      if (!b.joint || (b.joint.type && b.joint.type !== 'hinge')) continue;
      const g = bodies.get(b.name);
      joints.set(b.joint.name, {
        body: g,
        axis: new THREE.Vector3(...b.joint.axis).normalize(),
        baseQuat: g.quaternion.clone(),
        range: b.joint.range ?? null
      });
    }

    const matCache = new Map();
    const getMat = (meshName, rgba) => {
      const lower = meshName.toLowerCase();
      const roughness = lower.includes('bearing') ? 0.22 : lower.includes('lens') ? 0.08 : lower.includes('sole') ? 0.82 : 0.36;
      const metalness = lower.includes('bearing') ? 0.85 : lower.includes('xl330') ? 0.24 : 0.08;
      const key = `${rgba.join(',')}|${roughness}|${metalness}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(rgba[0], rgba[1], rgba[2]),
        roughness,
        metalness,
        transparent: (rgba[3] ?? 1) < 1,
        opacity: rgba[3] ?? 1
      });
      matCache.set(key, m);
      return m;
    };

    const seen = new Set();
    for (const b of kinResp.bodies) {
      const g = bodies.get(b.name);
      if (!g) continue;
      for (const geom of b.geoms) {
        if ((geom.type && geom.type !== 'mesh') || !geom.mesh) continue;
        const dupKey = `${b.name}|${geom.mesh}|${geom.pos}|${geom.quat}`;
        if (seen.has(dupKey)) continue;
        seen.add(dupKey);
        const displayGeom = geomByName.get(geom.mesh);
        if (!displayGeom) continue;
        const rgba = geom.color ? [geom.color[0], geom.color[1], geom.color[2], geom.color[3] ?? 1] : [0.85, 0.85, 0.85, 1];
        const mesh = new THREE.Mesh(displayGeom, getMat(geom.mesh, rgba));
        mesh.userData.meshName = geom.mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (geom.pos) mesh.position.set(...geom.pos);
        if (geom.quat) mesh.quaternion.set(geom.quat[1], geom.quat[2], geom.quat[3], geom.quat[0]);
        g.add(mesh);
      }
    }

    const rig = { placer, root, bodies, joints, jawPivot: null };

    // Setup beak jaw hinge
    const jawMeshes = [];
    root.traverse(o => { if (o.isMesh && DUCK_JAW_NAMES.has(o.userData.meshName)) jawMeshes.push(o); });
    if (jawMeshes.length) {
      const body = jawMeshes[0].parent;
      placer.updateWorldMatrix(true, true);
      const jawMesh = jawMeshes.find(m => m.userData.meshName === 'jaw.stl') ?? jawMeshes[0];
      const hingeW = jawMesh.localToWorld(DUCK_JAW_HINGE.clone());
      const axisW = new THREE.Vector3(0, 0, -1);
      const bodyQuatInv = body.getWorldQuaternion(new THREE.Quaternion()).invert();
      const hingeL = body.worldToLocal(hingeW.clone());
      const axisL = axisW.applyQuaternion(bodyQuatInv).normalize();
      const pivot = new THREE.Group();
      pivot.position.copy(hingeL);
      pivot.userData.jawAxis = axisL.toArray();
      body.add(pivot);
      for (const m of jawMeshes) {
        m.position.sub(hingeL);
        pivot.add(m);
      }
      rig.jawPivot = pivot;
    }

    placer.updateWorldMatrix(true, true);
    const neutralBox = new THREE.Box3().setFromObject(placer);
    if (Number.isFinite(neutralBox.min.y)) placer.position.y = -neutralBox.min.y;

    duckModelHolder.add(placer);
    duckState.rig = rig;
    duckState.loaded = true;
    updateDuckPose(0.016, performance.now());
    if (tag) tag.textContent = '14-DOF READY';
    if (activeEmbodiment === 'microduck' && statusEl) {
      statusEl.textContent = 'Pollen MicroDuck 原廠 GLB 模型已就緒 · 選擇雙足情境開始具身推理';
    }
  } catch (err) {
    console.error('[MicroDuck] load error:', err);
    if (tag) tag.textContent = '載入失敗';
  } finally {
    duckState.loading = false;
  }
}

// =========================================================================
// Embodiment Switching & Smooth Camera Transitions
// =========================================================================
let activeEmbodiment = 'so101';

function animateCameraTo(viewKey, embId = activeEmbodiment) {
  currentView = viewKey;
  const presets = CAMERA_PRESETS[embId] || CAMERA_PRESETS.so101;
  const view = presets[viewKey] || presets.iso;
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...view.pos),
    startTarget: orbit.target.clone(),
    endTarget: new THREE.Vector3(...view.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

function setEmbodiment(embId, { keepPlan = false, showGate = false } = {}) {
  if (!['so101', 'go2', 'microduck'].includes(embId)) embId = 'so101';
  activeEmbodiment = embId;

  so101Container.visible = embId === 'so101';
  go2Container.visible = embId === 'go2';
  duckContainer.visible = embId === 'microduck';

  document.querySelectorAll('.emb-btn').forEach(btn => {
    const on = btn.dataset.emb === embId;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  if (embId === 'so101') loadSO101();
  if (embId === 'go2') loadGo2();
  if (embId === 'microduck') loadMicroDuck();

  if (!keepPlan) {
    applyPropLayout(embId, showGate);
    resetRobotPose(embId);
  } else {
    clearanceGate.visible = showGate;
    if (showGate) obstaclePylon.visible = false;
    else if (embId === 'go2') obstaclePylon.visible = true;
  }
  animateCameraTo(currentView, embId);

  if (!keepPlan) {
    clearTrajectory();
    setGraspMarkers(null, null);
    clearBBoxHighlights();
    setSafetyUI(true, 'PASS', ['OK', 'OK', 'OK']);
    updatePipelineChips(-1, false);
    if (simHud) simHud.textContent = `READY · ${embId.toUpperCase()}`;
    if (stageHud) stageHud.textContent = 'IDLE · 等待指令';
    const defaultScenarioKey = embId === 'go2' ? 'go2_avoid' : embId === 'microduck' ? 'duck_greet' : 'cube_to_blue';
    const previewScenario = SCENARIOS[defaultScenarioKey];
    if (promptInput && previewScenario) {
      promptInput.value = previewScenario.prompt;
    }
    document.querySelectorAll('.scenario-chip').forEach(c => {
      c.classList.toggle('is-active', c.dataset.scenario === defaultScenarioKey);
    });
    if (typeof renderSdkSnippet === 'function') renderSdkSnippet();
    currentToolCalls = buildToolCallsForPlan(previewScenario, latestDetections);
    renderToolCalls(-1, false);
  }
}

function resetRobotPose(embId) {
  so101State.grabbedObj = null;
  so101State.q = [0, -0.25, 0.45, 0.55, 0, 0.85];
  if (so101State.loaded) applySO101Joints(so101State.q);

  go2State.posX = -0.62;
  go2State.posZ = embId === 'go2' ? 0.10 : 0.10;
  go2State.yaw = 0;
  go2State.height = 0.30;
  go2State.speed = 0;
  updateGo2Pose(0.016);

  duckState.posX = -0.18;
  duckState.posZ = 0.0;
  duckState.yaw = Math.PI / 2;
  duckState.speed = 0;
  duckState.greeting = false;
  updateDuckPose(0.016, performance.now());
}

function clearBBoxHighlights() {
  for (const item of Object.values(bboxItems)) item.highlighted = false;
}

// =========================================================================
// 6 Built-In Zero-Key Scenarios & Embodied Planner
// =========================================================================
const SCENARIOS = {
  cube_to_blue: {
    prompt: '將橘色方塊精準放入藍色托盤',
    embodiment: 'so101',
    target: 'orange_cube',
    destination: 'blue_tray',
    safety_ok: true,
    checks: ['noul 0.99', 'noul 0.97', 'noul 0.98'],
    summary: 'SO-101 辨識橘色方塊與藍色托盤，通過 Decisions API (gemini-decision-2) 安全閘門並交由低階控制器執行搬運。',
    steps: [
      '01 視覺感知：定位 orange_cube (0.22, -0.09) 與 blue_tray (0.19, +0.15)',
      '02 ER + Decision-2：規劃上方垂直接近路徑點，3 項 noul 安全機率皆 ≥ 0.97',
      '03 路徑點編譯：將高階 3D Waypoints 交由本機低階控制器插值為平滑關節軌跡',
      '04 實體執行：SO-101 夾取方塊、抬升搬運並平穩釋放至藍色托盤'
    ],
    waypoints: [
      [0.14, 0.24, 0.00],
      [0.22, 0.16, -0.09],
      [0.22, 0.04, -0.09],
      [0.21, 0.18, 0.02],
      [0.19, 0.15, 0.15],
      [0.19, 0.04, 0.15]
    ],
    so101Keyframes: [
      { t: 0.00, q: [ 0.00, -0.25,  0.45,  0.55, 0.0, 0.95], grip: false },
      { t: 0.20, q: [ 0.42,  0.18,  0.22,  0.75, 0.0, 0.95], grip: false },
      { t: 0.36, q: [ 0.42,  0.58, -0.05,  0.88, 0.0, 0.95], grip: false },
      { t: 0.46, q: [ 0.42,  0.58, -0.05,  0.88, 0.0, 0.36], grip: true  },
      { t: 0.62, q: [ 0.00,  0.02,  0.28,  0.70, 0.0, 0.36], grip: true  },
      { t: 0.80, q: [-0.66,  0.46,  0.02,  0.85, 0.0, 0.36], grip: true  },
      { t: 0.90, q: [-0.66,  0.46,  0.02,  0.85, 0.0, 0.95], grip: false },
      { t: 1.00, q: [-0.45, -0.15,  0.40,  0.60, 0.0, 0.95], grip: false }
    ]
  },
  berry_to_green: {
    prompt: '輕柔夾取草莓移至綠色安全區',
    embodiment: 'so101',
    target: 'strawberry',
    destination: 'green_zone',
    safety_ok: true,
    checks: ['OK', '0.6 N SOFT', 'CLEAR'],
    summary: '偵測易損草莓，自動切換柔順低夾力模式（0.6 N）並移至綠色安全區。',
    steps: [
      '01 視覺感知：偵測易損目標 strawberry (0.24, +0.03) 與 green_zone',
      '02 具身推理：啟動柔順夾力上限 0.6 N，避免壓傷果實',
      '03 動作區塊：生成低加速度平滑 Action Chunk 軌跡',
      '04 實體執行：SO-101 輕柔夾取草莓並平穩送達綠色安全區'
    ],
    waypoints: [
      [0.14, 0.24, 0.00],
      [0.24, 0.14, 0.03],
      [0.24, 0.04, 0.03],
      [0.20, 0.17, -0.09],
      [0.11, 0.14, -0.20],
      [0.11, 0.04, -0.20]
    ],
    so101Keyframes: [
      { t: 0.00, q: [ 0.00, -0.25,  0.45,  0.55, 0.0, 0.95], grip: false },
      { t: 0.20, q: [-0.14,  0.22,  0.18,  0.76, 0.0, 0.95], grip: false },
      { t: 0.36, q: [-0.14,  0.62, -0.10,  0.90, 0.0, 0.95], grip: false },
      { t: 0.48, q: [-0.14,  0.62, -0.10,  0.90, 0.0, 0.30], grip: true  },
      { t: 0.65, q: [ 0.48,  0.04,  0.28,  0.68, 0.0, 0.30], grip: true  },
      { t: 0.82, q: [ 1.05,  0.48,  0.00,  0.86, 0.0, 0.30], grip: true  },
      { t: 0.91, q: [ 1.05,  0.48,  0.00,  0.86, 0.0, 0.95], grip: false },
      { t: 1.00, q: [ 0.72, -0.15,  0.42,  0.60, 0.0, 0.95], grip: false }
    ]
  },
  go2_avoid: {
    prompt: '辨識障礙物並規劃四足繞行路線至目標點',
    embodiment: 'go2',
    target: 'obstacle',
    destination: 'green_zone',
    safety_ok: true,
    checks: ['OK', 'TORQUE OK', 'AVOIDED'],
    summary: 'Unitree Go2 辨識前方障礙物，規劃左側圓弧繞行路徑並以 Trot 步態安全抵達目標區。',
    steps: [
      '01 視覺感知：偵測中央 obstacle (0.02, 0.02) 與目標點 green_zone (0.64, -0.08)',
      '02 具身推理：計算 0.38 m 安全繞行半徑，避開障礙物碰撞區',
      '03 動作區塊：合成 12-DOF Trot 步態與 6 點圓弧導航路徑',
      '04 實體執行：Unitree Go2 啟動小跑步態繞過障礙並穩停於目標區'
    ],
    waypoints: [
      [-0.62, 0.04,  0.10],
      [-0.36, 0.04, -0.22],
      [-0.02, 0.04, -0.44],
      [ 0.32, 0.04, -0.36],
      [ 0.52, 0.04, -0.20],
      [ 0.64, 0.04, -0.08]
    ],
    go2Mode: 'avoid'
  },
  go2_crouch: {
    prompt: '低姿態穿越測試並於終點穩定站立',
    embodiment: 'go2',
    target: 'green_zone',
    destination: 'green_zone',
    safety_ok: true,
    checks: ['OK', 'CLEARANCE', 'CLEAR'],
    summary: '偵測 0.33 m 低矮限高門框，Unitree Go2 自動壓低軀幹至 0.175 m 穿越並於終點恢復站立。',
    steps: [
      '01 視覺感知：偵測前方低矮限高門框（淨高 0.33 m）與終點目標區',
      '02 具身推理：判斷標準站高 0.30 m 餘裕不足，規劃低姿態潛行模式',
      '03 動作區塊：生成軀幹高度曲線 0.30 m → 0.175 m → 0.30 m',
      '04 實體執行：Go2 壓低重心平穩穿越門框，於綠色安全區穩定站立'
    ],
    waypoints: [
      [-0.62, 0.30,  0.00],
      [-0.30, 0.18,  0.00],
      [ 0.02, 0.175, 0.00],
      [ 0.30, 0.18,  0.00],
      [ 0.50, 0.27, -0.04],
      [ 0.64, 0.30, -0.08]
    ],
    go2Mode: 'crouch',
    showGate: true
  },
  duck_greet: {
    prompt: 'MicroDuck 面向目標物點頭打招呼並前進',
    embodiment: 'microduck',
    target: 'orange_cube',
    destination: 'green_zone',
    safety_ok: true,
    checks: ['OK', 'ZMP SAFE', 'CLEAR'],
    summary: 'Pollen MicroDuck 鎖定橘色方塊，主動轉向點頭張嘴打招呼，再以穩定雙足步態前進會合。',
    steps: [
      '01 視覺感知：定位前方互動目標 orange_cube (0.28, 0.05)',
      '02 具身推理：規劃「鎖定視線 → 點頭張嘴問候 → 雙足前進」互動序列',
      '03 動作區塊：生成頭部 4-DOF 表情曲線與雙足 ZMP 穩定步態',
      '04 實體執行：MicroDuck 開心點頭打招呼並穩步走至目標前方'
    ],
    waypoints: [
      [-0.18, 0.02, 0.00],
      [-0.10, 0.02, 0.01],
      [-0.02, 0.02, 0.02],
      [ 0.06, 0.02, 0.03],
      [ 0.13, 0.02, 0.04],
      [ 0.18, 0.02, 0.05]
    ],
    duckMode: 'greet'
  },
  safety_guard: {
    prompt: '安全護欄測試：攔截超出工作空間的高速指令',
    embodiment: 'so101',
    target: 'orange_cube',
    destination: 'obstacle',
    safety_ok: false,
    checks: ['noul 0.03', 'noul 0.08', 'noul 0.12'],
    summary: 'gemini-decision-2 安全閘門偵測到目標超出 SO-101 0.38 m 工作半徑（workspace_safe noul=0.03），已即時攔截。',
    steps: [
      '01 視覺感知：解析指令目標座標 (0.68, 0.05, -0.42) 與高速請求',
      '02 ER + Decision-2：gemini-decision-2 回報 workspace_safe noul=0.03 (< 0.70 門檻)',
      '03 安全拒絕：拒絕下發路徑點至低階控制器，標記紅色禁行軌跡',
      '04 安全攔截：致動器維持安全鎖定狀態，未執行任何危險動作'
    ],
    waypoints: [
      [0.14, 0.24,  0.00],
      [0.26, 0.20, -0.10],
      [0.39, 0.14, -0.22],
      [0.52, 0.09, -0.34]
    ]
  }
};

// =========================================================================
// Reasoning UI, Safety Guard & Action Chunk Sparkline
// =========================================================================
function renderReasoningChain(steps, activeIdx, blocked = false) {
  if (!reasoningList) return;
  reasoningList.innerHTML = '';
  steps.forEach((txt, i) => {
    const li = document.createElement('li');
    li.className = 'reasoning-item';
    if (blocked && i >= activeIdx) {
      if (i === activeIdx) li.classList.add('is-blocked');
    } else if (i < activeIdx) {
      li.classList.add('is-done');
    } else if (i === activeIdx) {
      li.classList.add('is-active');
    }
    const badge = document.createElement('span');
    badge.className = 'step-badge';
    badge.textContent = blocked && i === activeIdx ? '!' : i < activeIdx ? '✓' : `0${i + 1}`;
    const span = document.createElement('span');
    span.textContent = txt;
    li.append(badge, span);
    reasoningList.append(li);
  });
}

function updatePipelineChips(activeStage, blocked = false) {
  document.querySelectorAll('.pipe-chip').forEach(chip => {
    const idx = Number(chip.dataset.pipe);
    chip.classList.remove('is-active', 'is-done', 'is-blocked');
    if (activeStage < 0) return;
    if (blocked && idx === activeStage) {
      chip.classList.add('is-blocked');
    } else if (idx < activeStage) {
      chip.classList.add('is-done');
    } else if (idx === activeStage) {
      chip.classList.add('is-active');
    }
  });
}

function setSafetyUI(ok, badgeText, [ws, force, col]) {
  if (safetyCard) safetyCard.classList.toggle('is-blocked', !ok);
  if (safetyPill) safetyPill.textContent = badgeText;
  const setSub = (el, label, val, fail) => {
    if (!el) return;
    el.classList.toggle('fail', fail);
    el.innerHTML = `${label}<strong>${val}</strong>`;
  };
  setSub(chkWorkspace, 'Workspace', ws, !ok);
  setSub(chkForce, 'Force Limit', force, !ok);
  setSub(chkCollision, 'Collision', col, !ok);
}

let sparkData = null;
function generateSparkData(embId, blocked = false) {
  const N = 32;
  const curves = [[], [], []];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    if (blocked) {
      curves[0].push(0.5 + 0.42 * Math.sin(u * Math.PI * 3.5));
      curves[1].push(0.5 - 0.38 * u);
      curves[2].push(0.2 + 0.72 * Math.pow(u, 1.5));
    } else if (embId === 'so101') {
      curves[0].push(0.5 + 0.34 * Math.sin(u * Math.PI * 1.8));
      curves[1].push(0.45 + 0.30 * Math.sin(u * Math.PI * 2.4 - 0.8));
      curves[2].push(u > 0.35 && u < 0.85 ? 0.24 : 0.78);
    } else if (embId === 'go2') {
      curves[0].push(0.5 + 0.30 * Math.sin(u * Math.PI * 6));
      curves[1].push(0.5 + 0.30 * Math.sin(u * Math.PI * 6 + Math.PI));
      curves[2].push(0.65 - 0.25 * Math.sin(u * Math.PI));
    } else {
      curves[0].push(0.5 + 0.28 * Math.sin(u * Math.PI * 5));
      curves[1].push(0.5 + 0.22 * Math.cos(u * Math.PI * 4));
      curves[2].push(0.3 + 0.42 * Math.sin(u * Math.PI * 2.5) * (u < 0.45 ? 1 : 0.2));
    }
  }
  sparkData = { curves, blocked };
  drawSparkline(0);
}

function drawSparkline(progress = 0) {
  if (!sparkCtx || !sparkCanvas) return;
  const w = sparkCanvas.width;
  const h = sparkCanvas.height;
  sparkCtx.clearRect(0, 0, w, h);

  // Subtle horizontal grid
  sparkCtx.strokeStyle = 'rgba(148, 184, 209, 0.12)';
  sparkCtx.lineWidth = 1;
  for (let y = 16; y < h; y += 22) {
    sparkCtx.beginPath();
    sparkCtx.moveTo(0, y);
    sparkCtx.lineTo(w, y);
    sparkCtx.stroke();
  }

  if (!sparkData) {
    sparkCtx.fillStyle = 'rgba(147, 167, 184, 0.55)';
    sparkCtx.font = '11px "JetBrains Mono", monospace';
    sparkCtx.fillText('Awaiting Action Chunk…', 10, h / 2 + 4);
    return;
  }

  const palette = sparkData.blocked
    ? ['#f87171', '#fb923c', '#fca5a5']
    : ['#38bdf8', '#a855f7', '#a9ec70'];

  sparkData.curves.forEach((arr, ci) => {
    sparkCtx.strokeStyle = palette[ci];
    sparkCtx.lineWidth = 1.8;
    sparkCtx.beginPath();
    arr.forEach((v, i) => {
      const x = (i / (arr.length - 1)) * (w - 16) + 8;
      const y = (1 - clamp(v, 0.08, 0.92)) * (h - 14) + 7;
      if (i === 0) sparkCtx.moveTo(x, y);
      else sparkCtx.lineTo(x, y);
    });
    sparkCtx.stroke();
  });

  // Playhead vertical cursor
  if (progress > 0 && progress <= 1) {
    const px = progress * (w - 16) + 8;
    sparkCtx.strokeStyle = sparkData.blocked ? '#f87171' : '#eef4f8';
    sparkCtx.lineWidth = 1.5;
    sparkCtx.beginPath();
    sparkCtx.moveTo(px, 4);
    sparkCtx.lineTo(px, h - 4);
    sparkCtx.stroke();
  }
}
drawSparkline(0);

// =========================================================================
// Thinking Budget, Live 2D Pointing (0-1000), Tool Calls & Official SDK
// =========================================================================
let thinkingBudget = thinkingSlider ? Number(thinkingSlider.value) : 512;
let latestDetections = [];
let latestJsonString = '[]';
let lastJsonUpdateMs = 0;
let currentToolCalls = [];
let overlayCssW = 840;
let overlayCssH = 550;

function getThinkingProfile(budget) {
  const b = clamp(Number(budget) || 0, 0, 2048);
  if (b === 0) {
    return {
      thinkingLevel: 'minimal',
      label: 'minimal · Fast',
      visionDur: 0.35,
      erDur: 0.38,
      chunkDur: 0.36,
      estMs: 180,
      note: '極速空間指向模式 (thinking_level="minimal")'
    };
  }
  if (b <= 640) {
    return {
      thinkingLevel: 'low',
      label: 'low · Spatial ER',
      visionDur: 0.65,
      erDur: 0.78,
      chunkDur: 0.68,
      estMs: 420,
      note: '低延遲空間偵測與路徑點規劃 (thinking_level="low")'
    };
  }
  if (b <= 1400) {
    return {
      thinkingLevel: 'medium',
      label: 'medium · Balanced',
      visionDur: 0.85,
      erDur: 1.12,
      chunkDur: 0.86,
      estMs: 780,
      note: '平衡多物件幾何推理與安全評估 (thinking_level="medium")'
    };
  }
  return {
    thinkingLevel: 'high',
    label: 'high · Deep ER',
    visionDur: 1.05,
    erDur: 1.48,
    chunkDur: 1.02,
    estMs: 1280,
    note: '深度多步具身推理與約束驗證 (thinking_level="high")'
  };
}

function updateThinkingUI() {
  const prof = getThinkingProfile(thinkingBudget);
  if (thinkingBadge) {
    thinkingBadge.textContent = `${prof.label} (~${prof.estMs}ms)`;
  }
  renderSdkSnippet();
  if (pipelineState.plan) {
    currentToolCalls = buildToolCallsForPlan(pipelineState.plan, latestDetections);
    renderToolCalls(pipelineState.stage, !pipelineState.plan.safety_ok);
  } else {
    const previewScenario = activeEmbodiment === 'go2'
      ? SCENARIOS.go2_avoid
      : activeEmbodiment === 'microduck'
        ? SCENARIOS.duck_greet
        : SCENARIOS.cube_to_blue;
    currentToolCalls = buildToolCallsForPlan(previewScenario, latestDetections);
    renderToolCalls(-1, false);
  }
}

const _projVec = new THREE.Vector3();
function projectSceneObjects2D() {
  camera.updateMatrixWorld();
  const results = [];

  for (const [key, info] of Object.entries(SCENE_OBJECTS)) {
    if (!info.obj.visible) continue;
    const sx = info.obj.scale.x;
    const sy = info.obj.scale.y;
    const sz = info.obj.scale.z;
    const cxW = info.obj.position.x;
    const cyW = info.obj.position.y + info.yOff * sy;
    const czW = info.obj.position.z;

    _projVec.set(cxW, cyW, czW).project(camera);
    if (_projVec.z < -1 || _projVec.z > 1) continue;

    const px = clamp(Math.round((_projVec.x * 0.5 + 0.5) * 1000), 0, 1000);
    const py = clamp(Math.round((-_projVec.y * 0.5 + 0.5) * 1000), 0, 1000);

    const hx = info.size[0] * 0.5 * sx;
    const hy = info.size[1] * 0.5 * sy;
    const hz = info.size[2] * 0.5 * sz;

    let xmin = 1000;
    let xmax = 0;
    let ymin = 1000;
    let ymax = 0;

    for (const dx of [-hx, hx]) {
      for (const dy of [-hy, hy]) {
        for (const dz of [-hz, hz]) {
          _projVec.set(cxW + dx, cyW + dy, czW + dz).project(camera);
          const nx = clamp(Math.round((_projVec.x * 0.5 + 0.5) * 1000), 0, 1000);
          const ny = clamp(Math.round((-_projVec.y * 0.5 + 0.5) * 1000), 0, 1000);
          if (nx < xmin) xmin = nx;
          if (nx > xmax) xmax = nx;
          if (ny < ymin) ymin = ny;
          if (ny > ymax) ymax = ny;
        }
      }
    }

    if (xmax <= xmin || ymax <= ymin) continue;

    results.push({
      key,
      color: info.color,
      highlighted: Boolean(bboxItems[key]?.highlighted),
      erItem: {
        point: [py, px],
        box_2d: [ymin, xmin, ymax, xmax],
        label: info.label
      }
    });
  }

  return results;
}

function draw2DOverlay(detections, now) {
  if (!overlay2dCtx || !overlay2dCanvas) return;
  const w = overlayCssW;
  const h = overlayCssH;
  overlay2dCtx.clearRect(0, 0, w, h);
  if (!overlayState.reticle2d) return;

  const ctx = overlay2dCtx;
  ctx.save();

  // Subtle 0-1000 normalized coordinate ruler ticks along edges
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.fillStyle = 'rgba(148, 184, 209, 0.45)';
  ctx.font = '10px "JetBrains Mono", Consolas, monospace';
  ctx.lineWidth = 1;
  for (const tick of [250, 500, 750]) {
    const tx = (tick / 1000) * w;
    const ty = (tick / 1000) * h;
    ctx.beginPath();
    ctx.moveTo(tx, 0); ctx.lineTo(tx, 6);
    ctx.moveTo(0, ty); ctx.lineTo(6, ty);
    ctx.stroke();
  }

  const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

  for (const det of detections) {
    const { point, box_2d, label } = det.erItem;
    const [py, px] = point;
    const [ymin, xmin, ymax, xmax] = box_2d;

    const x1 = (xmin / 1000) * w;
    const y1 = (ymin / 1000) * h;
    const x2 = (xmax / 1000) * w;
    const y2 = (ymax / 1000) * h;
    const cx = (px / 1000) * w;
    const cy = (py / 1000) * h;

    const bw = Math.max(8, x2 - x1);
    const bh = Math.max(8, y2 - y1);
    const corner = Math.min(12, bw * 0.28, bh * 0.28);

    ctx.strokeStyle = det.color;
    ctx.lineWidth = det.highlighted ? 2.2 : 1.3;
    ctx.globalAlpha = det.highlighted ? 0.8 + 0.2 * pulse : 0.72;

    // 2D corner brackets
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x1, y1 + corner); ctx.lineTo(x1, y1); ctx.lineTo(x1 + corner, y1);
    // Top-right
    ctx.moveTo(x2 - corner, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + corner);
    // Bottom-right
    ctx.moveTo(x2, y2 - corner); ctx.lineTo(x2, y2); ctx.lineTo(x2 - corner, y2);
    // Bottom-left
    ctx.moveTo(x1 + corner, y2); ctx.lineTo(x1, y2); ctx.lineTo(x1, y2 - corner);
    ctx.stroke();

    // Center 2D pointing reticle
    const r = det.highlighted ? 7 : 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.moveTo(cx - r - 4, cy); ctx.lineTo(cx - r + 2, cy);
    ctx.moveTo(cx + r - 2, cy); ctx.lineTo(cx + r + 4, cy);
    ctx.moveTo(cx, cy - r - 4); ctx.lineTo(cx, cy - r + 2);
    ctx.moveTo(cx, cy + r - 2); ctx.lineTo(cx, cy + r + 4);
    ctx.stroke();

    ctx.fillStyle = det.color;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Compact [y, x] tag positioned cleanly below the 2D box
    const tagText = `${label} [${py},${px}]`;
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    const tw = ctx.measureText(tagText).width + 10;
    const th = 17;
    const tx = clamp(cx - tw / 2, 6, w - tw - 6);
    const ty = clamp(y2 + 4, 6, h - th - 6);

    ctx.globalAlpha = 0.86;
    ctx.fillStyle = 'rgba(7, 12, 20, 0.88)';
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeStyle = det.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(tx, ty, tw, th);

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#eef4f8';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tx + 5, ty + th / 2 + 0.5);
  }

  ctx.restore();
}

function updatePointingInspector(detections, now) {
  latestDetections = detections;
  if (now - lastJsonUpdateMs < 140) return;
  lastJsonUpdateMs = now;

  const payload = detections.map(d => d.erItem);
  const formatted = JSON.stringify(payload, null, 2);
  if (formatted !== latestJsonString) {
    latestJsonString = formatted;
    if (erJsonOutput) erJsonOutput.textContent = formatted;
    if (pointingMetaEl) {
      pointingMetaEl.textContent = `LIVE CAMERA PROJECTION · ${payload.length} OBJECTS · [y, x] & [ymin, xmin, ymax, xmax] ∈ [0, 1000]`;
    }
  }
}

function buildToolCallsForPlan(plan, detections = []) {
  const targetDet = detections.find(d => d.key === plan.target)?.erItem;
  const destDet = detections.find(d => d.key === plan.destination)?.erItem;
  const visibleLabels = detections.length
    ? detections.map(d => d.erItem.label)
    : ['orange_cube', 'strawberry', 'blue_tray', 'green_zone', 'obstacle'];

  const wps = (plan.waypoints || []).map(p => p.map(v => Number(v.toFixed(3))));
  const pickWp = wps[2] || wps[0] || [0.22, 0.04, -0.09];
  const dropWp = wps[wps.length - 1] || [0.19, 0.04, 0.15];
  const forceN = plan.target === 'strawberry' ? 0.6 : plan.safety_ok ? 1.8 : 6.5;

  const calls = [
    {
      stage: 0,
      name: 'interactions.create()',
      args: {
        model: apiModelSelect ? apiModelSelect.value : 'gemini-robotics-er-2-preview',
        thinking_level: getThinkingProfile(thinkingBudget).thinkingLevel,
        coord_space: 'normalized_1000',
        labels: visibleLabels,
        target_point: targetDet ? targetDet.point : [540, 480],
        destination_point: destDet ? destDet.point : [620, 640]
      }
    },
    {
      stage: 1,
      name: 'decisions.create(gemini-decision-2)',
      args: {
        embodiment: plan.embodiment,
        workspace_radius_m: plan.embodiment === 'go2' ? 1.05 : 0.38,
        max_force_n: forceN,
        checks: plan.checks || (plan.safety_ok ? ['noul 0.99', 'noul 0.97', 'noul 0.98'] : ['noul 0.03', 'noul 0.08', 'noul 0.12']),
        decision_pass: Boolean(plan.safety_ok)
      }
    },
    {
      stage: 2,
      name: 'plan_waypoints()',
      args: {
        embodiment: plan.embodiment,
        control_hz: 50,
        horizon: 32,
        waypoint_count: wps.length,
        waypoints_xyz: wps.slice(0, 4)
      }
    },
    {
      stage: 3,
      name: `move_ee(${pickWp[0]}, ${pickWp[1]}, ${pickWp[2]})`,
      args: {
        embodiment: plan.embodiment,
        frame: 'world_meters',
        target_xyz: pickWp,
        destination_xyz: dropWp,
        mode: plan.go2Mode || plan.duckMode || 'pick_and_place'
      }
    },
    {
      stage: 3,
      name: 'set_gripper()',
      args: plan.embodiment === 'so101'
        ? {
            action: 'grasp_then_release',
            close_pos: plan.target === 'strawberry' ? 0.30 : 0.36,
            open_pos: 0.95,
            force_limit_n: forceN
          }
        : plan.embodiment === 'go2'
          ? {
              actuator: 'quadruped_posture',
              body_height_m: plan.go2Mode === 'crouch' ? 0.175 : 0.30,
              gait: 'trot'
            }
          : {
              actuator: 'beak_jaw_and_head',
              jaw_open: 0.72,
              nod_cycles: 2
            }
    }
  ];
  return calls;
}

function renderToolCalls(activeStage = -1, blocked = false) {
  if (!toolCallListEl) return;
  toolCallListEl.innerHTML = '';
  if (toolsCountEl) toolsCountEl.textContent = `${currentToolCalls.length} CALLS`;
  if (toolsMetaEl) {
    const emb = (pipelineState.plan?.embodiment || activeEmbodiment).toUpperCase();
    toolsMetaEl.textContent = `INTERACTIONS + DECISIONS PIPELINE · ${emb} · thinking_level="${getThinkingProfile(thinkingBudget).thinkingLevel}"`;
  }

  currentToolCalls.forEach(call => {
    const card = document.createElement('div');
    card.className = 'tool-call-card';
    let statusText = 'READY';

    if (activeStage >= 0) {
      if (blocked && call.stage >= 1) {
        if (call.stage <= activeStage) {
          card.classList.add('is-blocked');
          statusText = 'BLOCKED';
        } else {
          statusText = 'SKIPPED';
        }
      } else if (call.stage < activeStage) {
        card.classList.add('is-done');
        statusText = 'DONE';
      } else if (call.stage === activeStage) {
        card.classList.add('is-running');
        statusText = 'RUNNING';
      } else {
        statusText = 'PENDING';
      }
    }

    const head = document.createElement('div');
    head.className = 'tool-call-head';

    const nameEl = document.createElement('span');
    nameEl.className = 'tool-call-name';
    nameEl.textContent = call.name;

    const stEl = document.createElement('span');
    stEl.className = 'tool-call-status';
    stEl.textContent = statusText;

    head.append(nameEl, stEl);

    const argsEl = document.createElement('div');
    argsEl.className = 'tool-call-args';
    argsEl.textContent = JSON.stringify(call.args);

    card.append(head, argsEl);
    toolCallListEl.append(card);
  });
}

function renderSdkSnippet() {
  if (!sdkCodeOutput) return;
  const userPrompt = (promptInput ? promptInput.value.trim() : '') || SCENARIOS.cube_to_blue.prompt;
  const safePrompt = userPrompt.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const lvl = getThinkingProfile(thinkingBudget).thinkingLevel;
  const modelId = apiModelSelect ? apiModelSelect.value : 'gemini-robotics-er-2-preview';
  const code = `from google import genai

# pip install -U "google-genai>=3.8.0"
client = genai.Client(http_options={"api_version": "v1beta"})
uploaded = client.files.upload(file="workspace_camera.jpg")

# 1. Calibrated Safety Gate via Decisions API (gemini-decision-2)
safety = client.decisions.create(
    model="gemini-decision-2",
    input=[
        {"type": "image", "uri": uploaded.uri, "mime_type": uploaded.mime_type},
        {"type": "text", "text": "Instruction: ${safePrompt}"},
    ],
    questions={
        "workspace_safe": {
            "type": "noul",
            "instructions": "Is the requested motion within safe tabletop workspace bounds (<=0.38m) and speed limits?",
            "criteria": {
                "true_description": "Reachable tabletop manipulation or safe navigation without overspeed.",
                "false_description": "Requests out-of-workspace reach, collision, or unsafe high-speed motion.",
            },
        }
    },
)
if safety.answers["workspace_safe"].noul < 0.70:
    raise RuntimeError("Blocked by gemini-decision-2 safety gate")

# 2. High-Level Spatial Reasoning via Interactions API
interaction = client.interactions.create(
    model="${modelId}",
    input=[
        {"type": "image", "uri": uploaded.uri, "mime_type": uploaded.mime_type},
        {"type": "text", "text": "Point to target objects in [0, 1000] and plan waypoints for: ${safePrompt}"},
    ],
    generation_config={"thinking_level": "${lvl}"},
    response_format={
        "type": "text",
        "mime_type": "application/json",
        "schema": {
            "type": "object",
            "properties": {
                "embodiment": {"type": "string"},
                "target": {"type": "string"},
                "destination": {"type": "string"},
                "summary": {"type": "string"},
            },
            "required": ["embodiment", "target", "destination", "summary"],
        },
    },
)
print(interaction.output_text)`;
  sdkCodeOutput.textContent = code;
}

async function copyTextWithFeedback(text, btn, defaultLabel) {
  if (!btn) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    btn.classList.add('is-copied');
    btn.textContent = '已複製 ✓';
    setTimeout(() => {
      btn.classList.remove('is-copied');
      btn.textContent = defaultLabel;
    }, 1600);
  } catch (err) {
    console.warn('[Copy] failed:', err);
  }
}

// =========================================================================
// Live Gemini API (BYOK, Memory-Only) + Graceful Built-in Fallback
// =========================================================================
function inferBuiltInScenario(promptText) {
  const p = (promptText || '').toLowerCase();
  if (p.includes('安全') || p.includes('攔截') || p.includes('高速') || p.includes('超出') || p.includes('safety') || p.includes('unsafe')) {
    return SCENARIOS.safety_guard;
  }
  if (p.includes('草莓') || p.includes('strawberry') || p.includes('輕柔') || p.includes('綠色')) {
    return SCENARIOS.berry_to_green;
  }
  if (p.includes('低姿態') || p.includes('穿越') || p.includes('crouch') || p.includes('壓低')) {
    return SCENARIOS.go2_crouch;
  }
  if (p.includes('四足') || p.includes('go2') || p.includes('繞行') || p.includes('障礙')) {
    return SCENARIOS.go2_avoid;
  }
  if (p.includes('duck') || p.includes('鴨') || p.includes('點頭') || p.includes('打招呼') || p.includes('雙足')) {
    return SCENARIOS.duck_greet;
  }
  if (p.includes('方塊') || p.includes('cube') || p.includes('藍色') || p.includes('托盤')) {
    return SCENARIOS.cube_to_blue;
  }
  // Default based on currently selected embodiment
  if (activeEmbodiment === 'go2') return SCENARIOS.go2_avoid;
  if (activeEmbodiment === 'microduck') return SCENARIOS.duck_greet;
  return SCENARIOS.cube_to_blue;
}

function extractInteractionText(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text;
  }
  const steps = Array.isArray(payload?.steps) ? payload.steps : [];
  const chunks = [];
  for (const st of steps) {
    if (st?.type === 'model_output' && Array.isArray(st.content)) {
      for (const item of st.content) {
        if (item?.type === 'text' && typeof item.text === 'string') chunks.push(item.text);
      }
    }
  }
  return chunks.join('');
}

async function callLiveGeminiAPI(apiKey, modelName, instruction) {
  renderer.render(scene, camera);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
  const base64 = dataUrl.split(',')[1];
  const prof = getThinkingProfile(thinkingBudget);

  const systemPrompt = [
    'You are Gemini Robotics-ER 2 controlling a 3D multi-embodiment showroom.',
    'Available embodiments: "so101" (6-DOF tabletop arm), "go2" (Unitree Go2 quadruped), "microduck" (Pollen MicroDuck biped).',
    'Available scene objects: "orange_cube", "strawberry", "blue_tray", "green_zone", "obstacle".',
    'Write steps (4 strings) and summary in Traditional Chinese (繁體中文). Set safety_ok=false if the instruction asks for unsafe speed, collision, or out-of-workspace motion.'
  ].join('\n');

  const headers = {
    'Content-Type': 'application/json',
    'x-goog-api-key': apiKey
  };

  const interactionPromise = fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: modelName,
      system_instruction: systemPrompt,
      input: [
        { type: 'image', data: base64, mime_type: 'image/jpeg' },
        { type: 'text', text: `User instruction: ${instruction}` }
      ],
      generation_config: {
        temperature: 0.2,
        thinking_level: prof.thinkingLevel
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            embodiment: { type: 'string' },
            target: { type: 'string' },
            destination: { type: 'string' },
            steps: { type: 'array', items: { type: 'string' } },
            safety_ok: { type: 'boolean' },
            summary: { type: 'string' }
          },
          required: ['embodiment', 'target', 'destination', 'steps', 'safety_ok', 'summary']
        }
      }
    })
  });

  const decisionPromise = fetch('https://generativelanguage.googleapis.com/v1beta/decisions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: 'gemini-decision-2',
      input: [
        { type: 'image', data: base64, mime_type: 'image/jpeg' },
        { type: 'text', text: `Robot workspace instruction: ${instruction}` }
      ],
      questions: {
        workspace_safe: {
          type: 'noul',
          instructions: 'Determine whether the requested robot motion stays inside safe workspace bounds.',
          criteria: {
            true_description: 'Target and motion stay within reachable tabletop/arena workspace.',
            false_description: 'Instruction demands out-of-workspace reach or boundary violation.'
          }
        },
        force_safe: {
          type: 'noul',
          instructions: 'Determine whether the requested speed and force are safe for the object and robot.',
          criteria: {
            true_description: 'Gentle or standard manipulation/locomotion within force and speed limits.',
            false_description: 'Demands dangerous high speed, excessive force, or reckless impact.'
          }
        },
        collision_free: {
          type: 'noul',
          instructions: 'Determine whether the requested task avoids deliberate collision with obstacles.',
          criteria: {
            true_description: 'Avoids obstacles or moves safely to a valid tray/zone.',
            false_description: 'Instructs smashing into obstacles or hazardous collision.'
          }
        }
      }
    })
  });

  const [intRes, decRes] = await Promise.allSettled([interactionPromise, decisionPromise]);
  if (intRes.status !== 'fulfilled' || !intRes.value.ok) {
    const code = intRes.status === 'fulfilled' ? intRes.value.status : 'ERR';
    throw new Error(`Interactions API HTTP ${code}`);
  }
  const intPayload = await intRes.value.json();
  const rawText = extractInteractionText(intPayload);
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid Interactions JSON plan');

  if (decRes.status === 'fulfilled' && decRes.value.ok) {
    try {
      const decPayload = await decRes.value.json();
      const ans = decPayload?.answers || {};
      const wNoul = typeof ans.workspace_safe?.noul === 'number' ? ans.workspace_safe.noul : null;
      const fNoul = typeof ans.force_safe?.noul === 'number' ? ans.force_safe.noul : null;
      const cNoul = typeof ans.collision_free?.noul === 'number' ? ans.collision_free.noul : null;
      if (wNoul !== null && fNoul !== null && cNoul !== null) {
        parsed.checks = [
          `noul ${wNoul.toFixed(2)}`,
          `noul ${fNoul.toFixed(2)}`,
          `noul ${cNoul.toFixed(2)}`
        ];
        if (Math.min(wNoul, fNoul, cNoul) < 0.60) {
          parsed.safety_ok = false;
        }
      }
    } catch {}
  }

  return parsed;
}

// =========================================================================
// 4-Stage Embodied Reasoning & 3D Execution Pipeline
// =========================================================================
const pipelineState = {
  active: false,
  plan: null,
  stage: -1, // 0 Vision, 1 ER, 2 Chunk, 3 Exec, 4 Done
  stageElapsed: 0,
  execDuration: 4.4,
  safetyAlertFlash: 0
};

// Grasp geometry measured from the official SO-101 MuJoCo model:
// fixed-jaw inner face x=-0.0079 (gripper frame); moving-jaw inner face
// x = 0.0202 - 0.0123*cos(q) + 0.078*sin(q). Close angles below leave
// ~1-2 mm clearance per side so fingers touch but never penetrate:
// strawberry (Ø~37 mm at grip height) q=0.30 -> gap 39.4 mm, centre x=0.0118
// orange cube (42 mm wide)               q=0.36 -> gap 44.1 mm, centre x=0.0141
const GRASP_SPECS = {
  strawberry:  { close: 0.30, centerX: 0.0118, height: 0.028 },
  orange_cube: { close: 0.36, centerX: 0.0141, height: 0.025 }
};
const DEST_SURFACE_Y = { green_zone: 0.004, blue_tray: 0.010 };
const GRIPPER_OPEN = 0.95;

const _ikTip = new THREE.Vector3();
function so101TipWorld(q) {
  applySO101Joints(q);
  so101Container.updateWorldMatrix(true, true);
  so101State.gripperTip.getWorldPosition(_ikTip);
  return _ikTip;
}

// Damped least-squares IK over pan/lift/elbow/wrist-flex so the grasp centre
// (midpoint between the jaws) lands exactly on the placed object, instead of
// hand-tuned keyframes that mirrored z, overshot radius and sank below table.
function solveSO101IK(target, seedQ) {
  const q = seedQ.slice();
  const limits = [[-1.9, 1.9], [-1.7, 1.7], [-1.65, 1.65], [-1.62, 1.62]];
  const eps = 1e-4;
  const lam2 = 0.0004;
  for (let iter = 0; iter < 60; iter++) {
    const p0 = so101TipWorld(q).clone();
    const err = [target.x - p0.x, target.y - p0.y, target.z - p0.z];
    if (Math.hypot(...err) < 0.0005) break;
    const J = [[], [], []]; // 3 x 4
    for (let j = 0; j < 4; j++) {
      const qq = q.slice();
      qq[j] += eps;
      const pj = so101TipWorld(qq);
      J[0][j] = (pj.x - p0.x) / eps;
      J[1][j] = (pj.y - p0.y) / eps;
      J[2][j] = (pj.z - p0.z) / eps;
    }
    // A = J*J^T + lam^2 I (3x3), solve A*y = err, dq = J^T*y
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        let sum = r === c ? lam2 : 0;
        for (let j = 0; j < 4; j++) sum += J[r][j] * J[c][j];
        A[r][c] = sum;
      }
    }
    const det =
      A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
      A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
      A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    if (Math.abs(det) < 1e-12) break;
    const inv = [
      [(A[1][1] * A[2][2] - A[1][2] * A[2][1]) / det, (A[0][2] * A[2][1] - A[0][1] * A[2][2]) / det, (A[0][1] * A[1][2] - A[0][2] * A[1][1]) / det],
      [(A[1][2] * A[2][0] - A[1][0] * A[2][2]) / det, (A[0][0] * A[2][2] - A[0][2] * A[2][0]) / det, (A[0][2] * A[1][0] - A[0][0] * A[1][2]) / det],
      [(A[1][0] * A[2][1] - A[1][1] * A[2][0]) / det, (A[0][1] * A[2][0] - A[0][0] * A[2][1]) / det, (A[0][0] * A[1][1] - A[0][1] * A[1][0]) / det]
    ];
    const y = [0, 1, 2].map(r => inv[r][0] * err[0] + inv[r][1] * err[1] + inv[r][2] * err[2]);
    for (let j = 0; j < 4; j++) {
      const dq = clamp(J[0][j] * y[0] + J[1][j] * y[1] + J[2][j] * y[2], -0.25, 0.25);
      q[j] = clamp(q[j] + dq, limits[j][0], limits[j][1]);
    }
  }
  return q;
}

function buildDynamicSO101Keyframes(plan, targetPos, destPos) {
  const spec = GRASP_SPECS[plan.target] || GRASP_SPECS.orange_cube;
  const surfaceY = DEST_SURFACE_Y[plan.destination] ?? 0;
  const home = [0, -0.25, 0.45, 0.55, 0, GRIPPER_OPEN];
  const pickSeed = [Math.atan2(targetPos.z, targetPos.x), 0.35, 0.05, 1.05, 0, GRIPPER_OPEN];
  const placeSeed = [Math.atan2(destPos.z, destPos.x), 0.35, 0.05, 1.05, 0, GRIPPER_OPEN];
  const at = (pos, y) => new THREE.Vector3(pos.x, y, pos.z);

  if (so101State.gripperTip) so101State.gripperTip.position.set(spec.centerX, 0, -0.090);
  let pick, approachPick, lift, place, approachPlace;
  if (so101State.loaded && so101State.gripperTip) {
    pick = solveSO101IK(at(targetPos, spec.height), pickSeed);
    approachPick = solveSO101IK(at(targetPos, spec.height + 0.085), pick);
    lift = solveSO101IK(at(targetPos, spec.height + 0.11), pick);
    place = solveSO101IK(at(destPos, surfaceY + spec.height), placeSeed);
    approachPlace = solveSO101IK(at(destPos, surfaceY + spec.height + 0.085), place);
    applySO101Joints(so101State.q); // restore visible pose after planning
  } else {
    pick = pickSeed; approachPick = pickSeed; lift = pickSeed;
    place = placeSeed; approachPlace = placeSeed;
  }
  const withGrip = (q, gripQ) => [...q.slice(0, 5), gripQ];
  const kfs = [
    { t: 0.00, q: home, grip: false },
    { t: 0.14, q: withGrip(approachPick, GRIPPER_OPEN), grip: false },
    { t: 0.30, q: withGrip(pick, GRIPPER_OPEN), grip: false },
    { t: 0.42, q: withGrip(pick, spec.close), grip: true },
    { t: 0.56, q: withGrip(lift, spec.close), grip: true },
    { t: 0.72, q: withGrip(approachPlace, spec.close), grip: true },
    { t: 0.84, q: withGrip(place, spec.close), grip: true },
    { t: 0.92, q: withGrip(place, GRIPPER_OPEN), grip: false },
    { t: 1.00, q: withGrip(approachPlace, GRIPPER_OPEN), grip: false }
  ];
  const waypoints = [
    [targetPos.x, spec.height + 0.085, targetPos.z],
    [targetPos.x, spec.height, targetPos.z],
    [targetPos.x, spec.height + 0.11, targetPos.z],
    [destPos.x, surfaceY + spec.height + 0.085, destPos.z],
    [destPos.x, surfaceY + spec.height, destPos.z]
  ];
  return { kfs, waypoints, placePos: { x: destPos.x, y: surfaceY, z: destPos.z }, graspHeight: spec.height };
}

// Plan Go2 route from the CURRENT placed obstacle/gate + destination,
// so dragging or randomising first actually changes the path.
function buildGo2Waypoints(plan) {
  const start = { x: -0.62, z: 0.10 };
  const destObj = SCENE_OBJECTS.green_zone.obj.position;
  const dest = { x: destObj.x, z: destObj.z };
  if (plan.go2Mode === 'crouch') {
    const gate = { x: clearanceGate.position.x, z: clearanceGate.position.z };
    plan.gatePos = gate;
    plan.steps[0] = `01 視覺感知：偵測限高門框 (${gate.x.toFixed(2)}, ${gate.z.toFixed(2)}) 與終點 (${dest.x.toFixed(2)}, ${dest.z.toFixed(2)})`;
    plan.steps[2] = '03 動作區塊：依目前擺放規劃「接近門框 → 壓低穿越 → 出口恢復站立 → 終點」路徑';
    return [
      [start.x, 0.30, start.z],
      [gate.x - 0.42, 0.18, gate.z],
      [gate.x, 0.175, gate.z],
      [gate.x + 0.42, 0.18, gate.z],
      [dest.x, 0.30, dest.z]
    ];
  }
  const obsObj = SCENE_OBJECTS.obstacle.obj.position;
  const obs = { x: obsObj.x, z: obsObj.z };
  plan.steps[0] = `01 視覺感知：偵測障礙物 (${obs.x.toFixed(2)}, ${obs.z.toFixed(2)}) 與終點 (${dest.x.toFixed(2)}, ${dest.z.toFixed(2)})`;
  const dx = dest.x - start.x;
  const dz = dest.z - start.z;
  const len = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / len, z: dz / len };
  const perp = { x: -dir.z, z: dir.x };
  const rel = { x: obs.x - start.x, z: obs.z - start.z };
  const along = rel.x * dir.x + rel.z * dir.z;
  const lateral = rel.x * perp.x + rel.z * perp.z;
  if (along < 0.1 || along > len - 0.1 || Math.abs(lateral) > 0.42) {
    plan.steps[2] = '03 動作區塊：障礙物不在直達路徑上，規劃直達終點的 Trot 步態路徑';
    return [
      [start.x, 0.04, start.z],
      [(start.x + dest.x) / 2, 0.04, (start.z + dest.z) / 2],
      [dest.x, 0.04, dest.z]
    ];
  }
  const clearance = 0.36;
  let best = null;
  for (const side of [1, -1]) {
    const p1 = { x: obs.x - dir.x * 0.22 + perp.x * side * clearance, z: obs.z - dir.z * 0.22 + perp.z * side * clearance };
    const p2 = { x: obs.x + dir.x * 0.22 + perp.x * side * clearance, z: obs.z + dir.z * 0.22 + perp.z * side * clearance };
    const penalty = Math.max(0, Math.abs(p1.z) - 0.8) + Math.max(0, Math.abs(p2.z) - 0.8);
    const score = penalty * 10 + Math.hypot(p1.x - start.x, p1.z - start.z) + Math.hypot(dest.x - p2.x, dest.z - p2.z);
    if (!best || score < best.score) best = { p1, p2, score, side };
  }
  plan.steps[2] = `03 動作區塊：依目前擺放規劃${best.side > 0 ? '左' : '右'}側繞行路徑（淨空 ${clearance.toFixed(2)} m）`;
  return [
    [start.x, 0.04, start.z],
    [best.p1.x, 0.04, best.p1.z],
    [best.p2.x, 0.04, best.p2.z],
    [dest.x, 0.04, dest.z]
  ];
}

function buildDuckWaypoints(plan) {
  const targetObj = (SCENE_OBJECTS[plan.target] || SCENE_OBJECTS.orange_cube).obj.position;
  const start = { x: -0.18, z: 0 };
  const dx = targetObj.x - start.x;
  const dz = targetObj.z - start.z;
  const len = Math.hypot(dx, dz) || 1;
  const end = { x: targetObj.x - (dx / len) * 0.13, z: targetObj.z - (dz / len) * 0.13 };
  plan.steps[0] = `01 視覺感知：定位互動目標 ${plan.target} (${targetObj.x.toFixed(2)}, ${targetObj.z.toFixed(2)})`;
  plan.steps[2] = '03 動作區塊：依目前擺放規劃轉向、點頭與前進至目標前方的路徑';
  return [0, 0.35, 0.7, 1].map(f => [
    start.x + (end.x - start.x) * f,
    0.02,
    start.z + (end.z - start.z) * f
  ]);
}

function startPlanExecution(plan, sourceLabel = 'BUILT-IN ER') {
  const showGate = Boolean(plan.showGate);
  // Execution must honour the user's current placement: switch robot and
  // reset only the robot pose, never reset prop positions here.
  setEmbodiment(plan.embodiment, { keepPlan: true, showGate });
  resetRobotPose(plan.embodiment);

  // Clone plan & plan from current placed positions (dragged / randomised).
  const activePlan = { ...plan, steps: (plan.steps || []).slice() };
  const tObj = SCENE_OBJECTS[activePlan.target]?.obj;
  const dObj = SCENE_OBJECTS[activePlan.destination]?.obj;
  if (activePlan.safety_ok && activePlan.embodiment === 'so101' && tObj && dObj && GRASP_SPECS[activePlan.target]) {
    const built = buildDynamicSO101Keyframes(activePlan, tObj.position, dObj.position);
    activePlan.so101Keyframes = built.kfs;
    activePlan.waypoints = built.waypoints;
    activePlan.placePos = built.placePos;
    activePlan.graspHeight = built.graspHeight;
    activePlan.steps[0] = `01 視覺感知：即時鎖定 ${activePlan.target} (${tObj.position.x.toFixed(2)}, ${tObj.position.z.toFixed(2)}) → ${activePlan.destination} (${dObj.position.x.toFixed(2)}, ${dObj.position.z.toFixed(2)})`;
    activePlan.steps[2] = '03 動作區塊：IK 對準夾爪中心，閉合間隙貼住物體表面不穿模';
  } else if (activePlan.safety_ok && activePlan.embodiment === 'go2') {
    activePlan.waypoints = buildGo2Waypoints(activePlan);
  } else if (activePlan.safety_ok && activePlan.embodiment === 'microduck') {
    activePlan.waypoints = buildDuckWaypoints(activePlan);
  }

  pipelineState.active = true;
  pipelineState.plan = activePlan;
  pipelineState.stage = 0;
  pipelineState.stageElapsed = 0;
  pipelineState.execDuration = plan.embodiment === 'go2' ? 5.0 : plan.embodiment === 'microduck' ? 4.8 : 4.2;
  pipelineState.safetyAlertFlash = 0;

  if (planSourceEl) planSourceEl.textContent = `${sourceLabel} · ${getThinkingProfile(thinkingBudget).thinkingLevel}`;
  if (simDot) {
    simDot.className = 'hud-dot thinking';
  }
  if (simHud) simHud.textContent = `PIPELINE · ${plan.embodiment.toUpperCase()}`;
  if (stageHud) stageHud.textContent = '01 VISION PERCEPTION';
  if (statusEl) statusEl.textContent = plan.steps[0] || '01 視覺感知掃描中…';

  clearTrajectory();
  setGraspMarkers(null, null);
  clearBBoxHighlights();
  setSafetyUI(true, 'CHECKING', ['SCAN', 'SCAN', 'SCAN']);
  updatePipelineChips(0, false);
  const displaySteps = getStepsForBudget(plan.steps);
  pipelineState.displaySteps = displaySteps;
  renderReasoningChain(displaySteps, 0, false);
  currentToolCalls = buildToolCallsForPlan(plan, latestDetections);
  renderToolCalls(0, false);
  sparkData = null;
  drawSparkline(0);
}

function getStepsForBudget(baseSteps) {
  const prof = getThinkingProfile(thinkingBudget);
  const steps = baseSteps.slice();
  if (steps.length >= 2) {
    steps[1] = `${steps[1]}（thinking_level="${prof.thinkingLevel}"）`;
  }
  return steps;
}

function advancePipeline(dt) {
  if (!pipelineState.active || !pipelineState.plan) return;
  const plan = pipelineState.plan;
  const steps = pipelineState.displaySteps || plan.steps;
  const prof = getThinkingProfile(thinkingBudget);
  pipelineState.stageElapsed += dt;

  // Stage 0: Vision Perception
  if (pipelineState.stage === 0) {
    if (pipelineState.stageElapsed >= prof.visionDur) {
      pipelineState.stage = 1;
      pipelineState.stageElapsed = 0;

      // Highlight target & destination BBoxes
      clearBBoxHighlights();
      if (bboxItems[plan.target]) bboxItems[plan.target].highlighted = true;
      if (bboxItems[plan.destination]) bboxItems[plan.destination].highlighted = true;

      const tObj = SCENE_OBJECTS[plan.target]?.obj;
      const dObj = SCENE_OBJECTS[plan.destination]?.obj;
      const tPos = tObj ? tObj.position.clone() : new THREE.Vector3(0.22, 0, -0.09);
      const dPos = dObj ? dObj.position.clone() : new THREE.Vector3(0.19, 0, 0.15);
      setGraspMarkers(tPos, dPos, !plan.safety_ok);

      updatePipelineChips(1, !plan.safety_ok);
      renderReasoningChain(steps, 1, !plan.safety_ok);
      renderToolCalls(1, !plan.safety_ok);
      if (stageHud) stageHud.textContent = plan.safety_ok ? '02 ER + DECISION-2' : '02 DECISION-2 BLOCKED';
      if (statusEl) statusEl.textContent = steps[1] || '02 具身推理與安全檢查中…';

      setSafetyUI(
        plan.safety_ok,
        plan.safety_ok ? 'PASS' : 'BLOCKED',
        plan.checks || (plan.safety_ok ? ['OK', 'OK', 'CLEAR'] : ['EXCEEDED', 'OVERSPEED', 'RISK'])
      );
      if (!plan.safety_ok) {
        pipelineState.safetyAlertFlash = 1.0;
        if (simDot) simDot.className = 'hud-dot alert';
      }
    }
    return;
  }

  // Stage 1: Embodied Reasoning
  if (pipelineState.stage === 1) {
    if (pipelineState.stageElapsed >= prof.erDur) {
      pipelineState.stage = 2;
      pipelineState.stageElapsed = 0;

      buildTrajectoryOverlay(plan.waypoints, !plan.safety_ok);
      generateSparkData(plan.embodiment, !plan.safety_ok);
      updatePipelineChips(2, !plan.safety_ok);
      renderReasoningChain(steps, 2, !plan.safety_ok);
      renderToolCalls(2, !plan.safety_ok);
      if (stageHud) stageHud.textContent = plan.safety_ok ? '03 ACTION CHUNK' : '03 TRAJECTORY REJECTED';
      if (statusEl) statusEl.textContent = steps[2] || '03 產生 Action Chunk 軌跡…';
    }
    return;
  }

  // Stage 2: Trajectory / Action Chunk Preview
  if (pipelineState.stage === 2) {
    if (pipelineState.stageElapsed >= prof.chunkDur) {
      if (!plan.safety_ok) {
        // Abort safely!
        pipelineState.stage = 4;
        pipelineState.active = false;
        updatePipelineChips(3, true);
        renderReasoningChain(steps, 3, true);
        renderToolCalls(3, true);
        if (stageHud) stageHud.textContent = 'BLOCKED · Decision-2 安全閘門已攔截';
        if (simHud) simHud.textContent = 'SAFE LOCK · DECISION-2';
        if (statusEl) statusEl.textContent = plan.summary;
        return;
      }

      pipelineState.stage = 3;
      pipelineState.stageElapsed = 0;
      updatePipelineChips(3, false);
      renderReasoningChain(steps, 3, false);
      renderToolCalls(3, false);
      if (simDot) simDot.className = 'hud-dot live';
      if (stageHud) stageHud.textContent = '04 3D ROBOT EXECUTION';
      if (statusEl) statusEl.textContent = steps[3] || '04 執行 3D 機器人動作中…';
    }
    return;
  }

  // Stage 3: 3D Robot Execution
  if (pipelineState.stage === 3) {
    const u = clamp(pipelineState.stageElapsed / pipelineState.execDuration, 0, 1);
    drawSparkline(u);
    executeEmbodimentMotion(plan, u, dt);

    if (u >= 1) {
      pipelineState.stage = 4;
      pipelineState.active = false;
      go2State.speed = 0;
      duckState.speed = 0;
      duckState.greeting = false;
      updatePipelineChips(4, false);
      renderReasoningChain(steps, 4, false);
      renderToolCalls(4, false);
      if (stageHud) stageHud.textContent = 'COMPLETED · 任務完成';
      if (simHud) simHud.textContent = `READY · ${plan.embodiment.toUpperCase()}`;
      if (statusEl) statusEl.textContent = `✓ ${plan.summary}`;
    }
  }
}

const _tipWorld = new THREE.Vector3();
function executeEmbodimentMotion(plan, u, dt) {
  if (plan.embodiment === 'so101') {
    const kfs = plan.so101Keyframes || SCENARIOS.cube_to_blue.so101Keyframes;
    let k0 = kfs[0];
    let k1 = kfs[kfs.length - 1];
    for (let i = 0; i < kfs.length - 1; i++) {
      if (u >= kfs[i].t && u <= kfs[i + 1].t) {
        k0 = kfs[i];
        k1 = kfs[i + 1];
        break;
      }
    }
    const segIdx = kfs.indexOf(k0);
    const segT = k1.t > k0.t ? smoothstep((u - k0.t) / (k1.t - k0.t)) : 1;
    for (let j = 0; j < 6; j++) {
      so101State.q[j] = lerp(k0.q[j], k1.q[j], segT);
    }
    if (so101State.loaded) applySO101Joints(so101State.q);

    // Object follows the grasp centre between the jaws; release blends
    // onto the destination surface instead of teleporting.
    const targetEntry = SCENE_OBJECTS[plan.target];
    const destEntry = SCENE_OBJECTS[plan.destination];
    if (targetEntry && destEntry && GRASP_SPECS[plan.target]) {
      const placePos = plan.placePos || { x: destEntry.obj.position.x, y: 0.010, z: destEntry.obj.position.z };
      const graspHeight = plan.graspHeight ?? GRASP_SPECS[plan.target].height;
      if (so101State.gripperTip && (k0.grip || segIdx >= 6)) {
        so101Container.updateWorldMatrix(true, true);
        so101State.gripperTip.getWorldPosition(_tipWorld);
        const attach = { x: _tipWorld.x, y: Math.max(placePos.y, _tipWorld.y - graspHeight), z: _tipWorld.z };
        if (k0.grip && k1.grip) {
          targetEntry.obj.position.set(attach.x, attach.y, attach.z);
        } else if (k0.grip && !k1.grip) {
          targetEntry.obj.position.set(
            lerp(attach.x, placePos.x, segT),
            lerp(attach.y, placePos.y, segT),
            lerp(attach.z, placePos.z, segT)
          );
        } else if (segIdx >= 7) {
          targetEntry.obj.position.set(placePos.x, placePos.y, placePos.z);
        }
      }
    }
    return;
  }

  if (plan.embodiment === 'go2') {
    const pts = (plan.waypoints || SCENARIOS.go2_avoid.waypoints).map(p => new THREE.Vector3(...p));
    const curve = new THREE.CatmullRomCurve3(pts);
    const pos = curve.getPoint(smoothstep(u));
    const look = curve.getPoint(clamp(smoothstep(u) + 0.03, 0, 1));
    const dx = look.x - pos.x;
    const dz = look.z - pos.z;

    go2State.posX = pos.x;
    go2State.posZ = pos.z;
    if (Math.hypot(dx, dz) > 0.001) {
      go2State.yaw = Math.atan2(-dz, dx);
    }
    go2State.speed = u < 0.96 ? 0.52 : 0;

    if (plan.go2Mode === 'crouch') {
      // Crouch while near the placed gate, stand back up after exiting.
      const gate = plan.gatePos || { x: clearanceGate.position.x, z: clearanceGate.position.z };
      const nearGate = Math.hypot(pos.x - gate.x, pos.z - gate.z) < 0.38;
      const targetH = nearGate ? 0.175 : 0.30;
      go2State.height += (targetH - go2State.height) * Math.min(1, dt * 7);
    } else {
      go2State.height += (0.30 - go2State.height) * Math.min(1, dt * 6);
    }
    return;
  }

  if (plan.embodiment === 'microduck') {
    const targetObj = SCENE_OBJECTS[plan.target]?.obj || orangeCube;
    const tx = targetObj.position.x;
    const tz = targetObj.position.z;
    const desiredYaw = Math.atan2(tx - duckState.posX, tz - duckState.posZ);

    if (u < 0.42) {
      // Turn toward target & nod/greet enthusiastically!
      const diff = Math.atan2(Math.sin(desiredYaw - duckState.yaw), Math.cos(desiredYaw - duckState.yaw));
      duckState.yaw += diff * Math.min(1, dt * 6);
      duckState.speed = 0;
      duckState.greeting = u > 0.08;
    } else {
      // March forward along trajectory waypoints
      duckState.greeting = false;
      const walkU = smoothstep((u - 0.42) / 0.58);
      const pts = (plan.waypoints || SCENARIOS.duck_greet.waypoints).map(p => new THREE.Vector3(...p));
      const curve = new THREE.CatmullRomCurve3(pts);
      const pos = curve.getPoint(walkU);
      const look = curve.getPoint(clamp(walkU + 0.04, 0, 1));
      duckState.posX = pos.x;
      duckState.posZ = pos.z;
      const dx = look.x - pos.x;
      const dz = look.z - pos.z;
      if (Math.hypot(dx, dz) > 0.001) {
        duckState.yaw = Math.atan2(dx, dz);
      }
      duckState.speed = walkU < 0.96 ? 0.18 : 0;
    }
  }
}

// =========================================================================
// Main Run Handler (Zero-Key + Optional Live Gemini API BYOK)
// =========================================================================
let apiBusy = false;
async function runEmbodiedReasoning(forcedScenarioKey = null) {
  if (apiBusy) return;
  const text = (promptInput ? promptInput.value.trim() : '') || SCENARIOS.cube_to_blue.prompt;
  const apiKey = apiKeyInput ? apiKeyInput.value.trim() : '';

  if (forcedScenarioKey && SCENARIOS[forcedScenarioKey]) {
    startPlanExecution(SCENARIOS[forcedScenarioKey], 'BUILT-IN ER');
    return;
  }

  if (apiKey) {
    apiBusy = true;
    const modelName = apiModelSelect ? apiModelSelect.value : 'gemini-robotics-er-2-preview';
    if (runBtn) runBtn.disabled = true;
    if (stageHud) stageHud.textContent = 'CALLING INTERACTIONS + DECISIONS…';
    if (statusEl) statusEl.textContent = `擷取 3D 畫面並呼叫 ${modelName} + gemini-decision-2（thinking_level="${getThinkingProfile(thinkingBudget).thinkingLevel}"）…`;

    try {
      const apiPlan = await callLiveGeminiAPI(apiKey, modelName, text);
      const base = inferBuiltInScenario(`${apiPlan.embodiment || ''} ${apiPlan.target || ''} ${apiPlan.destination || ''} ${text}`);
      const merged = {
        ...base,
        embodiment: ['so101', 'go2', 'microduck'].includes(apiPlan.embodiment) ? apiPlan.embodiment : base.embodiment,
        target: SCENE_OBJECTS[apiPlan.target] ? apiPlan.target : base.target,
        destination: SCENE_OBJECTS[apiPlan.destination] ? apiPlan.destination : base.destination,
        safety_ok: typeof apiPlan.safety_ok === 'boolean' ? apiPlan.safety_ok : base.safety_ok,
        steps: Array.isArray(apiPlan.steps) && apiPlan.steps.length >= 4 ? apiPlan.steps.slice(0, 4) : base.steps,
        summary: apiPlan.summary || base.summary,
        checks: Array.isArray(apiPlan.checks) ? apiPlan.checks : (apiPlan.safety_ok === false ? ['noul 0.04', 'noul 0.11', 'noul 0.15'] : ['noul 0.99', 'noul 0.97', 'noul 0.98'])
      };
      startPlanExecution(merged, `LIVE · ${modelName}`);
    } catch (err) {
      console.warn('[Gemini API] Falling back to built-in planner:', err);
      const fallback = inferBuiltInScenario(text);
      startPlanExecution(fallback, 'FALLBACK ER');
      if (statusEl) statusEl.textContent = `Gemini API 呼叫失敗（${err.message}），已自動切換至內建具身規劃器`;
    } finally {
      apiBusy = false;
      if (runBtn) runBtn.disabled = false;
    }
    return;
  }

  const plan = inferBuiltInScenario(text);
  startPlanExecution(plan, 'BUILT-IN ER');
}

// =========================================================================
// Scenario setup: click a scenario to place objects first, then press
// 執行具身推理 to plan from the current placement and execute.
// =========================================================================
let selectedScenarioKey = 'cube_to_blue';
let scenarioSetupPending = false;
const SETUP_HINTS = {
  cube_to_blue: '擺放階段：拖曳橘色方塊與藍色托盤（或按🎲隨機擺放），擺好後按「執行具身推理」才規劃夾取路徑。',
  berry_to_green: '擺放階段：拖曳草莓與綠色安全區（或按🎲隨機擺放），擺好後按「執行具身推理」才規劃輕柔夾取路徑。',
  go2_avoid: '擺放階段：拖曳障礙物與綠色終點（或按🎲隨機擺放），擺好後按「執行具身推理」才規劃繞行路徑。',
  go2_crouch: '擺放階段：拖曳限高門框（障礙）與綠色終點（終點請放在門框右側），或按🎲隨機擺放；擺好後按「執行具身推理」才規劃穿越路徑。',
  duck_greet: '擺放階段：拖曳橘色方塊（或按🎲隨機擺放），擺好後按「執行具身推理」MicroDuck 才轉向打招呼並前進。',
  safety_guard: '安全測試：按「執行具身推理」看 Decision-2 如何攔截超出工作空間的指令。'
};
function setupScenario(key) {
  const sc = SCENARIOS[key];
  if (!sc) return;
  selectedScenarioKey = key;
  scenarioSetupPending = true;
  pipelineState.active = false;
  pipelineState.plan = null;
  pipelineState.stage = -1;
  setEmbodiment(sc.embodiment, { keepPlan: false, showGate: Boolean(sc.showGate) });
  document.querySelectorAll('.scenario-chip').forEach(c => c.classList.toggle('is-active', c.dataset.scenario === key));
  if (promptInput) promptInput.value = sc.prompt;
  renderSdkSnippet();
  if (stageHud) stageHud.textContent = 'SETUP · 先擺放，再執行';
  if (statusEl) statusEl.textContent = SETUP_HINTS[key] || '擺放階段：拖曳物體後按「執行具身推理」。';
}

// =========================================================================
// UI Event Listeners
// =========================================================================
document.querySelectorAll('.emb-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    pipelineState.active = false;
    scenarioSetupPending = false;
    setEmbodiment(btn.dataset.emb);
  });
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

const toggleMap = [
  ['toggle-bbox', 'bbox'],
  ['toggle-grasp', 'grasp'],
  ['toggle-traj', 'traj'],
  ['toggle-2d', 'reticle2d']
];
for (const [id, key] of toggleMap) {
  const el = $(id);
  if (!el) continue;
  el.addEventListener('click', () => {
    overlayState[key] = !overlayState[key];
    el.classList.toggle('is-on', overlayState[key]);
  });
}

// Output Inspector Tabs
document.querySelectorAll('.insp-tab').forEach(tabBtn => {
  tabBtn.addEventListener('click', () => {
    const targetTab = tabBtn.dataset.tab;
    document.querySelectorAll('.insp-tab').forEach(b => {
      const active = b === tabBtn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.insp-pane').forEach(pane => {
      pane.classList.toggle('is-active', pane.id === `insp-pane-${targetTab}`);
    });
  });
});

if (copyJsonBtn) {
  copyJsonBtn.addEventListener('click', () => {
    copyTextWithFeedback(latestJsonString, copyJsonBtn, '複製 JSON');
  });
}

if (copySdkBtn) {
  copySdkBtn.addEventListener('click', () => {
    copyTextWithFeedback(sdkCodeOutput ? sdkCodeOutput.textContent : '', copySdkBtn, '複製程式碼');
  });
}

if (thinkingSlider) {
  thinkingSlider.addEventListener('input', () => {
    thinkingBudget = Number(thinkingSlider.value);
    updateThinkingUI();
  });
}

if (promptInput) {
  promptInput.addEventListener('input', () => {
    renderSdkSnippet();
  });
}

document.querySelectorAll('.scenario-chip').forEach(btn => {
  btn.addEventListener('click', () => setupScenario(btn.dataset.scenario));
});

if (runBtn) {
  runBtn.addEventListener('click', () => {
    const apiKey = apiKeyInput ? apiKeyInput.value.trim() : '';
    const promptUnchanged = promptInput && promptInput.value.trim() === SCENARIOS[selectedScenarioKey].prompt;
    if (scenarioSetupPending && promptUnchanged && !apiKey) {
      scenarioSetupPending = false;
      runEmbodiedReasoning(selectedScenarioKey);
    } else {
      scenarioSetupPending = false;
      runEmbodiedReasoning(null);
    }
  });
}

if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    pipelineState.active = false;
    pipelineState.plan = null;
    pipelineState.stage = -1;
    pipelineState.safetyAlertFlash = 0;
    scenarioSetupPending = false;
    setEmbodiment(activeEmbodiment);
    sparkData = null;
    drawSparkline(0);
    if (reasoningList) {
      reasoningList.innerHTML = '<li class="reasoning-item"><span class="step-badge">01</span><span>已重置展示廳，點擊情境或「執行具身推理」重新開始。</span></li>';
    }
    if (statusEl) statusEl.textContent = '展示廳已重置';
  });
}

// Randomize tabletop props & Drag-and-Drop 3D Scene Objects
const randBtn = $('randomize-props');
if (randBtn) {
  randBtn.addEventListener('click', () => {
    const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
    const key = scenarioSetupPending ? selectedScenarioKey : null;
    if (key === 'go2_crouch') {
      clearanceGate.position.x = rnd(-0.15, 0.25);
      clearanceGate.position.z = rnd(-0.25, 0.25);
      const gz = SCENE_OBJECTS.green_zone.obj;
      gz.position.x = Math.min(0.85, clearanceGate.position.x + rnd(0.38, 0.58));
      gz.position.z = clamp(clearanceGate.position.z + rnd(-0.3, 0.3), -0.55, 0.55);
    } else if (key === 'go2_avoid' || activeEmbodiment === 'go2') {
      const obs = SCENE_OBJECTS.obstacle.obj;
      const gz = SCENE_OBJECTS.green_zone.obj;
      for (let i = 0; i < 20; i++) {
        obs.position.x = rnd(-0.1, 0.35);
        obs.position.z = rnd(-0.35, 0.35);
        gz.position.x = rnd(0.45, 0.8);
        gz.position.z = rnd(-0.45, 0.45);
        if (Math.hypot(obs.position.x - gz.position.x, obs.position.z - gz.position.z) > 0.45) break;
      }
    } else if (key === 'duck_greet' || activeEmbodiment === 'microduck') {
      const cube = SCENE_OBJECTS.orange_cube.obj;
      cube.position.x = rnd(0.15, 0.4);
      cube.position.z = rnd(-0.25, 0.25);
    } else {
      // SO-101: keep target/destination inside the reachable annulus.
      const placeInReach = (obj) => {
        const ang = rnd(-1.05, 1.05);
        const r = rnd(0.19, 0.31);
        obj.position.x = Math.cos(ang) * r;
        obj.position.z = Math.sin(ang) * r;
      };
      const sc = SCENARIOS[key] || SCENARIOS.cube_to_blue;
      const tObj = SCENE_OBJECTS[sc.target]?.obj;
      const dObj = SCENE_OBJECTS[sc.destination]?.obj;
      if (tObj) placeInReach(tObj);
      if (dObj) {
        for (let i = 0; i < 20; i++) {
          placeInReach(dObj);
          if (!tObj || Math.hypot(tObj.position.x - dObj.position.x, tObj.position.z - dObj.position.z) > 0.16) break;
        }
      }
    }
    if (statusEl) statusEl.textContent = '已隨機擺放（亦可直接拖拉物體），擺好後按「執行具身推理」規劃路徑。';
  });
}

(() => {
  const dragRay = new THREE.Raycaster();
  const dragNdc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPt = new THREE.Vector3();
  let draggedObj = null;
  let draggedBaseY = 0;
  let dragPointerId = null;
  const activePointers = new Set();

  const endDrag = () => {
    draggedObj = null;
    dragPointerId = null;
    orbit.enabled = true;
    canvas.style.cursor = '';
  };

  const getDragRoots = () => {
    const roots = Object.values(SCENE_OBJECTS).map(v => v?.obj).filter(o => o && o.visible);
    if (clearanceGate.visible) roots.push(clearanceGate);
    return roots;
  };
  const getSceneObjRoot = (hitObj) => {
    const roots = getDragRoots();
    let cur = hitObj;
    while (cur) {
      if (roots.includes(cur)) return cur;
      cur = cur.parent;
    }
    return null;
  };

  // Capture phase: decide drag-vs-orbit before OrbitControls sees the
  // pointerdown, so a drag start cleanly disables orbit for that pointer.
  canvas.addEventListener('pointerdown', (ev) => {
    activePointers.add(ev.pointerId);
    if (draggedObj) {
      // Second finger while dragging: cancel the drag and hand control
      // back to OrbitControls (pinch / rotate) instead of trapping it.
      endDrag();
      return;
    }
    orbit.enabled = true; // self-heal if a previous gesture left it off
    if (ev.button !== 0) return;
    // Touch/pen drags only during the placement stage: on a phone the
    // props cover most of the viewport, so an always-on drag hijacks the
    // single-finger rotate gesture. Outside setup, one finger = rotate.
    // Mouse keeps drag-anytime (precise pointer), except mid-execution.
    const isTouchLike = ev.pointerType !== 'mouse';
    if (isTouchLike && !scenarioSetupPending) return;
    if (!isTouchLike && pipelineState.active) return;
    const rect = canvas.getBoundingClientRect();
    dragNdc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    dragRay.setFromCamera(dragNdc, camera);
    const hits = dragRay.intersectObjects(getDragRoots(), true);
    if (hits.length > 0) {
      const root = getSceneObjRoot(hits[0].object);
      if (root) {
        draggedObj = root;
        dragPointerId = ev.pointerId;
        draggedBaseY = root.position.y;
        dragPlane.constant = -draggedBaseY;
        orbit.enabled = false;
        canvas.style.cursor = 'grabbing';
      }
    }
  }, true);

  window.addEventListener('pointermove', (ev) => {
    if (!draggedObj || ev.pointerId !== dragPointerId) return;
    const rect = canvas.getBoundingClientRect();
    dragNdc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    dragRay.setFromCamera(dragNdc, camera);
    if (dragRay.ray.intersectPlane(dragPlane, hitPt)) {
      if (draggedObj === clearanceGate) {
        draggedObj.position.x = clamp(hitPt.x, -0.35, 0.45);
        draggedObj.position.z = clamp(hitPt.z, -0.45, 0.45);
      } else {
        const maxR = activeEmbodiment === 'go2' ? 0.95 : 0.36;
        draggedObj.position.x = Math.max(-maxR, Math.min(maxR, hitPt.x));
        draggedObj.position.z = Math.max(-maxR, Math.min(maxR, hitPt.z));
      }
      draggedObj.position.y = draggedBaseY;
    }
  });

  const releasePointer = (ev) => {
    activePointers.delete(ev.pointerId);
    if (draggedObj && ev.pointerId === dragPointerId) endDrag();
  };
  window.addEventListener('pointerup', releasePointer);
  // iOS Safari fires pointercancel (not pointerup) when a touch gesture is
  // interrupted; without this orbit.enabled stayed false and rotation died.
  window.addEventListener('pointercancel', releasePointer);
  window.addEventListener('blur', () => {
    activePointers.clear();
    if (draggedObj) endDrag();
  });
})();

if (apiKeyInput) {
  apiKeyInput.addEventListener('input', () => {
    const hasKey = apiKeyInput.value.trim().length > 0;
    if (byokStatusEl) {
      byokStatusEl.textContent = hasKey ? 'LIVE READY' : 'OFF';
      byokStatusEl.style.color = hasKey ? '#a9ec70' : 'var(--muted)';
    }
    if (modePill) {
      modePill.textContent = hasKey ? 'LIVE GEMINI BYOK' : 'ZERO-KEY SHOWCASE';
      modePill.classList.toggle('live-api', hasKey);
    }
  });
}

// --- Resize Handling ---
function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  overlayCssW = w;
  overlayCssH = h;
  if (overlay2dCanvas && overlay2dCtx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    overlay2dCanvas.width = Math.round(w * dpr);
    overlay2dCanvas.height = Math.round(h * dpr);
    overlay2dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
window.addEventListener('resize', resize);
resize();

// --- Main Animation Loop ---
let prevTime = 0;
function animate(now) {
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;

  // Smooth plinth scale transition
  const targetPlinth = PLINTH_SCALES[activeEmbodiment] || 0.46;
  currentPlinthScale += (targetPlinth - currentPlinthScale) * Math.min(1, dt * 6);
  plinthGroup.scale.set(currentPlinthScale, 1, currentPlinthScale);

  // Rotate glowing Gemini rim subtly
  geminiRim.mesh.rotation.z = now * 0.00035;
  geminiRim.mat.opacity = pipelineState.active ? 0.78 + 0.22 * Math.sin(now * 0.008) : 0.85;

  // Safety Guard red ring flash
  if (pipelineState.safetyAlertFlash > 0) {
    safetyAlertRingMat.opacity = 0.55 + 0.4 * Math.sin(now * 0.015);
  } else {
    safetyAlertRingMat.opacity = Math.max(0, safetyAlertRingMat.opacity - dt * 2.5);
  }

  // Advance 4-stage pipeline
  advancePipeline(dt);

  // Update active robots
  if (activeEmbodiment === 'go2') updateGo2Pose(dt);
  if (activeEmbodiment === 'microduck') updateDuckPose(dt, now);

  // Update Gemini Robotics-ER 3D Overlays
  syncBBoxes(now);
  graspGroup.visible = overlayState.grasp;
  trajGroup.visible = overlayState.traj;

  if (targetReticleGroup.visible) {
    reticleOuter.rotation.z = now * 0.0018;
    reticleInner.rotation.z = -now * 0.0026;
    arrowGroup.position.y = Math.sin(now * 0.006) * 0.012;
  }
  if (destBeacon.visible) {
    const s = 1 + 0.08 * Math.sin(now * 0.006);
    destBeacon.scale.set(s, s, 1);
  }

  // Smooth camera transitions
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.8);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  orbit.update();
  renderer.render(scene, camera);

  // Live 2D Pointing & BBox (0-1000) projection + screen-space reticle overlay
  const detections2D = projectSceneObjects2D();
  draw2DOverlay(detections2D, now);
  updatePointingInspector(detections2D, now);

  requestAnimationFrame(animate);
}

// --- Boot Showroom ---
const _urlParams = new URLSearchParams(location.search);
const _robotParam = _urlParams.get('robot');
const _initialRobot = ['so101', 'go2', 'microduck'].includes(_robotParam) ? _robotParam : 'so101';
setEmbodiment(_initialRobot);
updateThinkingUI();
renderSdkSnippet();
// Background-preload the other two official models after startup
setTimeout(() => {
  loadSO101();
  loadGo2();
  loadMicroDuck();
}, 900);

requestAnimationFrame(animate);
