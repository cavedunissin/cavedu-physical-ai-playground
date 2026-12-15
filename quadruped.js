import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const canvas = $('scene');
const gaitCanvas = $('gait-diagram');
const gaitCtx = gaitCanvas ? gaitCanvas.getContext('2d') : null;
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const imuReadout = $('imu-readout');
const gaitPill = $('gait-pill');
const statusEl = $('status');

const CAMERA_VIEWS = {
  iso:   { pos: [1.18, 0.78, 1.18], target: [0.0, 0.24, 0.0] },
  front: { pos: [1.35, 0.48, 0.0],  target: [0.0, 0.24, 0.0] },
  side:  { pos: [0.05, 0.44, 1.38], target: [0.0, 0.24, 0.0] },
  top:   { pos: [0.05, 1.65, 0.12], target: [0.0, 0.12, 0.0] }
};

const GAITS = {
  trot:  { label: 'TROT',  zh: 'Trot 對角小跑', freq: 2.35, duty: 0.55, lift: 0.085, offsets: [0.0, 0.5, 0.5, 0.0], bounce: 0.012, pitchAmp: 0.015 },
  walk:  { label: 'WALK',  zh: 'Walk 四拍穩步', freq: 1.35, duty: 0.75, lift: 0.070, offsets: [0.0, 0.5, 0.75, 0.25], bounce: 0.006, pitchAmp: 0.010 },
  bound: { label: 'BOUND', zh: 'Bound 前後跳躍', freq: 2.65, duty: 0.48, lift: 0.105, offsets: [0.0, 0.0, 0.5, 0.5], bounce: 0.024, pitchAmp: 0.095 },
  stand: { label: 'STAND', zh: 'Stand 站立平衡', freq: 0.0,  duty: 1.00, lift: 0.0,   offsets: [0.0, 0.0, 0.0, 0.0], bounce: 0.0,   pitchAmp: 0.0 }
};

const TERRAINS = ['flat', 'ramp', 'step'];
const TERRAIN_LABELS = { flat: '平坦地面', ramp: '斜坡障礙', step: '階梯障礙' };

// Robot geometric constants (meters)
const HIP_X = 0.23;
const HIP_Z = 0.105;
const HIP_Y_OFF = -0.02;
const L_HIP = 0.068;
const L1 = 0.21;
const L2 = 0.21;
const TRACK_LOOP = 3.8;

// --- Three.js Dark PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.22);

const camera = new THREE.PerspectiveCamera(38, 800 / 520, 0.02, 30);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Studio IBL environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.65;
pmrem.dispose();

let camAnim = null;

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.55;
orbit.maxDistance = 3.6;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-point lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(1.8, 2.8, 1.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.4;
keyLight.shadow.camera.far = 8.0;
const sb = 1.35;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-1.9, 1.4, -1.6);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-1.1, 0.9, 1.6);
scene.add(fillLight);

// Matte workbench floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
scene.add(floor);

// Scrolling metric treadmill grid
const gridGroup = new THREE.Group();
scene.add(gridGroup);
const gridMain = new THREE.GridHelper(6.0, 30, 0x2c465c, 0x162634);
gridMain.material.transparent = true;
gridMain.material.opacity = 0.52;
gridGroup.add(gridMain);

// Subtle circular stage reference ring
const stageRing = new THREE.Mesh(
  new THREE.RingGeometry(0.56, 0.575, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
);
stageRing.rotation.x = -Math.PI / 2;
stageRing.position.y = 0.001;
scene.add(stageRing);

// --- Terrain Obstacles (Ramp & Step) ---
const terrainGroup = new THREE.Group();
scene.add(terrainGroup);

const matObstacle = new THREE.MeshStandardMaterial({ color: 0x1a2938, roughness: 0.65, metalness: 0.25 });
const matObstacleTrim = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0e4d6c, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.4 });

// Ramp geometry: x in [-0.75, +0.75], flat top in [-0.25, +0.25] at height 0.105m
function buildRampMesh() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.75, 0);
  shape.lineTo(-0.25, 0.105);
  shape.lineTo(0.25, 0.105);
  shape.lineTo(0.75, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.96, bevelEnabled: false });
  geo.translate(0, 0, -0.48);
  const mesh = new THREE.Mesh(geo, matObstacle);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Subtle glowing edge stripes on ramp sides
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.008, 0.97), matObstacleTrim);
  trim.position.set(0, 0.105, 0);
  g.add(trim);
  return g;
}

// Step geometry: 3-tier platform in [-0.66, +0.66]
function buildStepMesh() {
  const g = new THREE.Group();
  const tiers = [
    { w: 1.32, h: 0.042, y: 0.021 },
    { w: 0.72, h: 0.042, y: 0.063 }
  ];
  for (const t of tiers) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, 0.96), matObstacle);
    m.position.y = t.y;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.006, 0.97), matObstacleTrim);
  trim.position.set(0, 0.085, 0);
  g.add(trim);
  return g;
}

const rampMesh = buildRampMesh();
const stepMesh = buildStepMesh();
rampMesh.visible = false;
stepMesh.visible = false;
terrainGroup.add(rampMesh, stepMesh);

function wrapTrack(x) {
  let u = ((x + TRACK_LOOP * 0.5) % TRACK_LOOP + TRACK_LOOP) % TRACK_LOOP - TRACK_LOOP * 0.5;
  return u;
}

function terrainHeightAt(worldX, worldZ) {
  if (state.terrain === 'flat' || Math.abs(worldZ) > 0.48) return 0;
  const localX = wrapTrack(worldX - state.obstacleX);
  if (state.terrain === 'ramp') {
    const ax = Math.abs(localX);
    if (ax <= 0.25) return 0.105;
    if (ax < 0.75) return 0.105 * (1 - (ax - 0.25) / 0.5);
    return 0;
  }
  if (state.terrain === 'step') {
    const ax = Math.abs(localX);
    if (ax <= 0.36) return 0.084;
    if (ax <= 0.66) return 0.042;
    return 0;
  }
  return 0;
}

// --- Build 12-DOF Quadruped Robot (Go2 / Spot Style) ---
const matBody = new THREE.MeshStandardMaterial({ color: 0x1a222d, roughness: 0.34, metalness: 0.52 });
const matShell = new THREE.MeshStandardMaterial({ color: 0x283444, roughness: 0.30, metalness: 0.42 });
const matServo = new THREE.MeshStandardMaterial({ color: 0x121820, roughness: 0.28, metalness: 0.65 });
const matLimb = new THREE.MeshStandardMaterial({ color: 0x222d3b, roughness: 0.36, metalness: 0.46 });
const matShin = new THREE.MeshStandardMaterial({ color: 0x334457, roughness: 0.32, metalness: 0.52 });
const matAccent = new THREE.MeshStandardMaterial({ color: 0xa9ec70, emissive: 0x4d7c1e, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.2 });
const matCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.2 });
const matRubber = new THREE.MeshStandardMaterial({ color: 0x0c1015, roughness: 0.85, metalness: 0.08 });
const matGlass = new THREE.MeshStandardMaterial({ color: 0x09131e, roughness: 0.12, metalness: 0.85 });

const robotRoot = new THREE.Group();
scene.add(robotRoot);

const bodyGroup = new THREE.Group();
robotRoot.add(bodyGroup);

// Core chassis
const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.088, 0.20), matBody);
chassis.castShadow = true;
chassis.receiveShadow = true;
bodyGroup.add(chassis);

// Upper armored dorsal shell
const topShell = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.028, 0.175), matShell);
topShell.position.set(-0.01, 0.052, 0);
topShell.castShadow = true;
bodyGroup.add(topShell);

// Side lime racing stripes
for (const side of [-1, 1]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.012, 0.012), matAccent);
  rail.position.set(0, 0.026, side * 0.102);
  bodyGroup.add(rail);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.008, 0.008), matCyan);
  trim.position.set(0.06, -0.012, side * 0.102);
  bodyGroup.add(trim);
}

// Front sensor head + headlight bar
const snout = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.072, 0.155), matShell);
snout.position.set(0.285, -0.004, 0);
snout.castShadow = true;
bodyGroup.add(snout);

const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.12), matCyan);
headlight.position.set(0.33, 0.008, 0);
bodyGroup.add(headlight);

// Spinning LiDAR dome on front-top deck
const lidarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.024, 24), matServo);
lidarBase.position.set(0.21, 0.058, 0);
lidarBase.castShadow = true;
bodyGroup.add(lidarBase);

const lidarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.038, 24), matGlass);
lidarDome.position.set(0.21, 0.088, 0);
bodyGroup.add(lidarDome);

const lidarRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0035, 10, 32), matCyan);
lidarRing.rotation.x = Math.PI / 2;
lidarRing.position.set(0.21, 0.084, 0);
bodyGroup.add(lidarRing);

// Rear tail status bar
const tailLight = new THREE.Mesh(
  new THREE.BoxGeometry(0.012, 0.014, 0.11),
  new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 0.7, roughness: 0.3 })
);
tailLight.position.set(-0.264, 0.012, 0);
bodyGroup.add(tailLight);

// Push force indicator arrow (3D glowing arrow on robot side)
const pushArrowGroup = new THREE.Group();
const pushMat = new THREE.MeshStandardMaterial({
  color: 0xf59e0b,
  emissive: 0xf59e0b,
  emissiveIntensity: 1.1,
  transparent: true,
  opacity: 0
});
const pushShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 16), pushMat);
pushShaft.rotation.x = Math.PI / 2;
pushShaft.position.z = -0.18;
const pushHead = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.085, 16), pushMat);
pushHead.rotation.x = Math.PI / 2;
pushHead.position.z = -0.04;
pushArrowGroup.add(pushShaft, pushHead);
pushArrowGroup.visible = false;
bodyGroup.add(pushArrowGroup);

// Build 4 articulated 3-DOF legs: FL, FR, RL, RR
const LEG_SPECS = [
  { id: 'fl', name: 'FL', hipX: +HIP_X, hipZ: -HIP_Z, side: -1, color: '#a9ec70' },
  { id: 'fr', name: 'FR', hipX: +HIP_X, hipZ: +HIP_Z, side: +1, color: '#38bdf8' },
  { id: 'rl', name: 'RL', hipX: -HIP_X, hipZ: -HIP_Z, side: -1, color: '#38bdf8' },
  { id: 'rr', name: 'RR', hipX: -HIP_X, hipZ: +HIP_Z, side: +1, color: '#a9ec70' }
];

const legs = LEG_SPECS.map(spec => {
  const hipAbdGroup = new THREE.Group();
  hipAbdGroup.position.set(spec.hipX, HIP_Y_OFF, spec.hipZ);
  bodyGroup.add(hipAbdGroup);

  // Hip abduction servo drum
  const hipDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.056, 20), matServo);
  hipDrum.rotation.z = Math.PI / 2;
  hipDrum.castShadow = true;
  hipAbdGroup.add(hipDrum);

  // Lateral shoulder link
  const shoulderArm = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.044, L_HIP), matLimb);
  shoulderArm.position.set(0, 0, spec.side * L_HIP * 0.5);
  shoulderArm.castShadow = true;
  hipAbdGroup.add(shoulderArm);

  // Thigh joint group
  const thighGroup = new THREE.Group();
  thighGroup.position.set(0, 0, spec.side * L_HIP);
  hipAbdGroup.add(thighGroup);

  const thighDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.042, 20), matServo);
  thighDrum.rotation.x = Math.PI / 2;
  thighDrum.castShadow = true;
  thighGroup.add(thighDrum);

  const thighRing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.004, 10, 24), spec.side < 0 ? matAccent : matCyan);
  thighRing.position.z = spec.side * 0.022;
  thighGroup.add(thighRing);

  const thighLink = new THREE.Mesh(new THREE.BoxGeometry(0.042, L1, 0.032), matLimb);
  thighLink.position.set(0, -L1 * 0.5, 0);
  thighLink.castShadow = true;
  thighGroup.add(thighLink);

  // Knee joint group
  const kneeGroup = new THREE.Group();
  kneeGroup.position.set(0, -L1, 0);
  thighGroup.add(kneeGroup);

  const kneeDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.038, 16), matServo);
  kneeDrum.rotation.x = Math.PI / 2;
  kneeDrum.castShadow = true;
  kneeGroup.add(kneeDrum);

  const shinLink = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.011, L2, 14), matShin);
  shinLink.position.set(0, -L2 * 0.5, 0);
  shinLink.castShadow = true;
  kneeGroup.add(shinLink);

  const footPad = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), matRubber);
  footPad.position.set(0, -L2, 0);
  footPad.castShadow = true;
  kneeGroup.add(footPad);

  // Ground contact halo ring on floor under each foot
  const haloMat = new THREE.MeshBasicMaterial({
    color: spec.color,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide
  });
  const contactHalo = new THREE.Mesh(new THREE.RingGeometry(0.024, 0.042, 24), haloMat);
  contactHalo.rotation.x = -Math.PI / 2;
  scene.add(contactHalo);

  return {
    ...spec,
    hipAbdGroup,
    thighGroup,
    kneeGroup,
    contactHalo,
    haloMat,
    inStance: true,
    pillEl: $('pill-' + spec.id)
  };
});

// Analytical 3-DOF Leg IK (hip abduction + 2-link planar IK with backward knee)
function solveLegIK(dx, dy, dz, side) {
  const s = side * L_HIP;
  const dYZ = Math.hypot(dy, dz);
  const safeDYZ = Math.max(dYZ, L_HIP + 0.02);
  const yLeg = -Math.sqrt(Math.max(0.0004, safeDYZ * safeDYZ - L_HIP * L_HIP));
  const thetaHip = Math.atan2(dz, -dy) - Math.atan2(s, -yLeg);

  const rRaw = Math.hypot(dx, yLeg);
  const r = clamp(rRaw, 0.08, L1 + L2 - 0.006);
  const alpha = Math.atan2(dx, -yLeg);
  const cosBeta = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1);
  const beta = Math.acos(cosBeta);
  const cosK = clamp((L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2), -1, 1);

  const qThigh = alpha - beta;
  const qKnee = Math.PI - Math.acos(cosK);
  return { thetaHip, qThigh, qKnee };
}

// --- Simulation State ---
const state = {
  gait: 'trot',
  terrain: 'flat',
  running: true,
  speed: 0.45,
  turn: 0.0,
  height: 0.30,
  pitchDeg: 0,
  rollDeg: 0,
  phase: 0,
  trackOffset: 0,
  obstacleX: 0.15,
  // Lateral push disturbance spring-damper state
  sway: 0,
  swayVel: 0,
  rollDist: 0,
  rollVel: 0,
  pushTimer: 0,
  pushDir: 1,
  // Smoothed terrain adaptation
  terrainY: 0,
  terrainPitch: 0
};

const CONTACT_HISTORY_LEN = 180;
const contactHistory = [];

// Keyboard WASD / Arrow control
const keys = new Set();
window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
  }
});
window.addEventListener('keyup', e => {
  keys.delete(e.key.toLowerCase());
});

// --- UI Bindings ---
function syncSliderOutputs() {
  const fmtSigned = (v, d = 2) => (v >= 0 ? '+' : '') + v.toFixed(d);
  $('speed-val').value = fmtSigned(state.speed, 2);
  $('turn-val').value = fmtSigned(state.turn, 2);
  $('height-val').value = state.height.toFixed(2);
  $('pitch-val').value = `${state.pitchDeg >= 0 ? '+' : ''}${state.pitchDeg}°`;
  $('roll-val').value = `${state.rollDeg >= 0 ? '+' : ''}${state.rollDeg}°`;
}

function setGait(gaitKey) {
  if (!GAITS[gaitKey]) return;
  state.gait = gaitKey;
  document.querySelectorAll('[data-gait]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.gait === gaitKey);
  });
  if (gaitPill) gaitPill.textContent = GAITS[gaitKey].label;
  if (statusEl) statusEl.textContent = `步態：${GAITS[gaitKey].zh} · 地形：${TERRAIN_LABELS[state.terrain]}`;
}

function setTerrain(terrainKey) {
  if (!TERRAINS.includes(terrainKey)) return;
  state.terrain = terrainKey;
  rampMesh.visible = terrainKey === 'ramp';
  stepMesh.visible = terrainKey === 'step';
  state.obstacleX = 0.08;
  document.querySelectorAll('[data-terrain]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.terrain === terrainKey);
  });
  if (statusEl) statusEl.textContent = `步態：${GAITS[state.gait].zh} · 地形：${TERRAIN_LABELS[state.terrain]}`;
}

function animateCameraTo(viewKey) {
  const view = CAMERA_VIEWS[viewKey];
  if (!view) return;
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

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});
document.querySelectorAll('[data-gait]').forEach(btn => {
  btn.addEventListener('click', () => setGait(btn.dataset.gait));
});
document.querySelectorAll('[data-terrain]').forEach(btn => {
  btn.addEventListener('click', () => setTerrain(btn.dataset.terrain));
});

$('speed').addEventListener('input', e => { state.speed = +e.target.value; syncSliderOutputs(); });
$('turn').addEventListener('input', e => { state.turn = +e.target.value; syncSliderOutputs(); });
$('height').addEventListener('input', e => { state.height = +e.target.value; syncSliderOutputs(); });
$('pitch').addEventListener('input', e => { state.pitchDeg = +e.target.value; syncSliderOutputs(); });
$('roll').addEventListener('input', e => { state.rollDeg = +e.target.value; syncSliderOutputs(); });

$('push').addEventListener('click', () => {
  state.pushDir = -state.pushDir;
  state.swayVel += state.pushDir * 0.95;
  state.rollVel += state.pushDir * 3.6;
  state.pushTimer = 0.75;
  if (statusEl) {
    statusEl.textContent = `偵測到${state.pushDir > 0 ? '右側' : '左側'}推擠干擾！彈簧阻尼平衡控制器啟動回復中…`;
  }
});

$('toggle').addEventListener('click', () => {
  state.running = !state.running;
  $('toggle').textContent = state.running ? '暫停模擬' : '繼續模擬';
});

$('obstacle').addEventListener('click', () => {
  const nextIdx = (TERRAINS.indexOf(state.terrain) + 1) % TERRAINS.length;
  setTerrain(TERRAINS[nextIdx]);
});

$('reset').addEventListener('click', () => {
  state.speed = 0.45;
  state.turn = 0;
  state.height = 0.30;
  state.pitchDeg = 0;
  state.rollDeg = 0;
  state.sway = state.swayVel = state.rollDist = state.rollVel = state.pushTimer = 0;
  $('speed').value = state.speed;
  $('turn').value = state.turn;
  $('height').value = state.height;
  $('pitch').value = state.pitchDeg;
  $('roll').value = state.rollDeg;
  setGait('trot');
  setTerrain('flat');
  syncSliderOutputs();
  animateCameraTo('iso');
});

syncSliderOutputs();

// --- Live 4-Foot Contact Phase Diagram ---
function drawGaitDiagram() {
  if (!gaitCanvas || !gaitCtx) return;
  const w = gaitCanvas.width;
  const h = gaitCanvas.height;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 18;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const rowH = plotH / 4;

  gaitCtx.clearRect(0, 0, w, h);
  const bg = gaitCtx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c1520');
  bg.addColorStop(1, '#081018');
  gaitCtx.fillStyle = bg;
  gaitCtx.fillRect(0, 0, w, h);

  gaitCtx.save();
  gaitCtx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  gaitCtx.textBaseline = 'middle';

  // Vertical time gridlines
  for (let i = 0; i <= 6; i++) {
    const px = Math.round(padL + (plotW * i) / 6) + 0.5;
    gaitCtx.strokeStyle = i === 6 ? 'rgba(169, 236, 112, 0.35)' : 'rgba(148, 184, 209, 0.08)';
    gaitCtx.lineWidth = 1;
    gaitCtx.beginPath();
    gaitCtx.moveTo(px, padT);
    gaitCtx.lineTo(px, padT + plotH);
    gaitCtx.stroke();
  }

  const barStep = plotW / CONTACT_HISTORY_LEN;
  for (let row = 0; row < 4; row++) {
    const leg = legs[row];
    const cy = padT + row * rowH + rowH * 0.5;

    // Row divider
    if (row > 0) {
      const divY = Math.round(padT + row * rowH) + 0.5;
      gaitCtx.strokeStyle = 'rgba(148, 184, 209, 0.09)';
      gaitCtx.beginPath();
      gaitCtx.moveTo(padL, divY);
      gaitCtx.lineTo(w - padR, divY);
      gaitCtx.stroke();
    }

    // Leg label
    gaitCtx.fillStyle = leg.inStance ? leg.color : 'rgba(147, 167, 184, 0.65)';
    gaitCtx.textAlign = 'right';
    gaitCtx.fillText(leg.name, padL - 10, cy);

    // Contact bars
    const barH = Math.max(10, rowH * 0.46);
    const topY = cy - barH * 0.5;
    for (let i = 0; i < contactHistory.length; i++) {
      if (contactHistory[i][row]) {
        const x = padL + (CONTACT_HISTORY_LEN - contactHistory.length + i) * barStep;
        gaitCtx.fillStyle = leg.color;
        gaitCtx.fillRect(x, topY, Math.ceil(barStep) + 0.4, barH);
      }
    }

    // Live contact indicator dot at right edge
    gaitCtx.beginPath();
    gaitCtx.arc(w - padR, cy, 3.5, 0, Math.PI * 2);
    gaitCtx.fillStyle = leg.inStance ? leg.color : 'rgba(147, 167, 184, 0.25)';
    gaitCtx.fill();
  }

  // Footer caption
  gaitCtx.fillStyle = 'rgba(147, 167, 184, 0.65)';
  gaitCtx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  gaitCtx.textAlign = 'left';
  gaitCtx.fillText('實心條 = 支撐期 (Stance)   空白 = 擺動期 (Swing)', padL, h - 7);
  gaitCtx.restore();
}

// --- Step Simulation ---
let sampleTick = 0;

function stepSimulation(dt) {
  // Keyboard override for speed / turn
  let vCmd = state.speed;
  let wCmd = state.turn;
  if (keys.has('w') || keys.has('arrowup')) vCmd = clamp(vCmd + 0.55, -0.8, 1.2);
  if (keys.has('s') || keys.has('arrowdown')) vCmd = clamp(vCmd - 0.55, -0.8, 1.2);
  if (keys.has('a') || keys.has('arrowleft')) wCmd = clamp(wCmd + 0.85, -1.2, 1.2);
  if (keys.has('d') || keys.has('arrowright')) wCmd = clamp(wCmd - 0.85, -1.2, 1.2);

  const gaitCfg = GAITS[state.gait];

  // Spring-damper lateral push recovery dynamics
  const swayAcc = -38.0 * state.sway - 8.2 * state.swayVel;
  state.swayVel += swayAcc * dt;
  state.sway = clamp(state.sway + state.swayVel * dt, -0.14, 0.14);

  const rollAcc = -52.0 * state.rollDist - 8.8 * state.rollVel;
  state.rollVel += rollAcc * dt;
  state.rollDist = clamp(state.rollDist + state.rollVel * dt, -0.42, 0.42);

  if (state.pushTimer > 0) {
    state.pushTimer = Math.max(0, state.pushTimer - dt);
  }

  // Advance gait phase (also step reflexively during strong push recovery!)
  const speedMag = Math.abs(vCmd) + Math.abs(wCmd) * 0.4;
  const recovering = Math.abs(state.sway) > 0.015 || Math.abs(state.rollDist) > 0.04;
  const activeFreq = state.gait === 'stand'
    ? 0
    : gaitCfg.freq * clamp(0.65 + speedMag * 0.55 + (recovering ? 0.35 : 0), 0.65, 1.45);
  state.phase = (state.phase + activeFreq * dt) % 1.0;

  // Scroll treadmill grid & terrain obstacles smoothly
  if (state.gait !== 'stand') {
    state.trackOffset += vCmd * dt;
    state.obstacleX = wrapTrack(state.obstacleX - vCmd * dt);
  }
  gridGroup.position.x = -((state.trackOffset % 0.2) + 0.2) % 0.2;
  terrainGroup.position.x = state.obstacleX;

  // Spin LiDAR scanner ring
  lidarRing.rotation.z += dt * 5.0;

  // Compute terrain elevation under front & rear pairs for smooth body adaptation
  const hFront = 0.5 * (terrainHeightAt(HIP_X, -HIP_Z) + terrainHeightAt(HIP_X, HIP_Z));
  const hRear = 0.5 * (terrainHeightAt(-HIP_X, -HIP_Z) + terrainHeightAt(-HIP_X, HIP_Z));
  const targetTerrainY = 0.5 * (hFront + hRear);
  const targetTerrainPitch = Math.atan2(hFront - hRear, HIP_X * 2);
  state.terrainY += (targetTerrainY - state.terrainY) * Math.min(1, dt * 8);
  state.terrainPitch += (targetTerrainPitch - state.terrainPitch) * Math.min(1, dt * 8);

  // Body pose: height + gait bounce + user pitch/roll + terrain slope + push sway/roll
  const bounceY = state.gait === 'stand' ? 0 : Math.sin(state.phase * Math.PI * 4) * gaitCfg.bounce;
  const boundPitch = state.gait === 'bound' ? Math.sin(state.phase * Math.PI * 2) * gaitCfg.pitchAmp : 0;
  const totalPitch = (state.pitchDeg * Math.PI) / 180 + state.terrainPitch + boundPitch;
  const totalRoll = (state.rollDeg * Math.PI) / 180 + state.rollDist;
  const totalYaw = clamp(wCmd * 0.14, -0.22, 0.22);

  const bodyY = state.height + state.terrainY + bounceY;
  bodyGroup.position.set(0, bodyY, state.sway);
  bodyGroup.rotation.set(totalRoll, totalYaw, totalPitch);

  // Push arrow visual feedback
  if (state.pushTimer > 0) {
    pushArrowGroup.visible = true;
    pushMat.opacity = Math.min(1, state.pushTimer * 1.8);
    pushArrowGroup.position.set(0, 0.02, -state.pushDir * 0.14);
    pushArrowGroup.rotation.y = state.pushDir > 0 ? 0 : Math.PI;
  } else {
    pushArrowGroup.visible = false;
  }

  // Compute world-space foot targets & solve analytical 3-DOF IK per leg
  bodyGroup.updateMatrixWorld(true);
  const invBody = new THREE.Matrix4().copy(bodyGroup.matrixWorld).invert();
  const footWorld = new THREE.Vector3();
  const footInBody = new THREE.Vector3();

  const strideLen = state.gait === 'stand' ? 0 : clamp(vCmd * 0.17, -0.15, 0.18);
  const turnLat = state.gait === 'stand' ? 0 : clamp(wCmd * 0.06, -0.07, 0.07);
  const captureZ = clamp(state.swayVel * 0.14, -0.075, 0.075);

  const contactsNow = [];

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const p = (state.phase + gaitCfg.offsets[i]) % 1.0;
    const inStance = state.gait === 'stand' || p < gaitCfg.duty;
    leg.inStance = inStance;
    contactsNow.push(inStance ? 1 : 0);

    let fx = leg.hipX;
    let fz = leg.hipZ + leg.side * L_HIP;
    let fy = 0;

    if (state.gait === 'stand') {
      // Wide stable stance + capture-point lateral shift during disturbance
      fz += captureZ;
      fy = terrainHeightAt(fx, fz);
    } else if (inStance) {
      const sProg = p / gaitCfg.duty; // 0 -> 1
      fx += strideLen * (0.5 - sProg);
      const yawSign = leg.hipX > 0 ? 1 : -1;
      fz += yawSign * turnLat * (0.5 - sProg) + captureZ * 0.5;
      fy = terrainHeightAt(fx, fz);
    } else {
      const swProg = (p - gaitCfg.duty) / (1 - gaitCfg.duty); // 0 -> 1
      const smooth = 0.5 - 0.5 * Math.cos(swProg * Math.PI);
      fx += strideLen * (-0.5 + smooth);
      const yawSign = leg.hipX > 0 ? 1 : -1;
      fz += yawSign * turnLat * (-0.5 + smooth) + captureZ;
      const groundY = terrainHeightAt(fx, fz);
      const liftBoost = state.terrain === 'flat' ? 0 : 0.03;
      fy = groundY + Math.sin(swProg * Math.PI) * (gaitCfg.lift + liftBoost);
    }

    // Transform world foot target into hip-abduction local frame
    footWorld.set(fx, fy + 0.022, fz);
    footInBody.copy(footWorld).applyMatrix4(invBody);
    const dx = footInBody.x - leg.hipX;
    const dy = footInBody.y - HIP_Y_OFF;
    const dz = footInBody.z - leg.hipZ;

    const { thetaHip, qThigh, qKnee } = solveLegIK(dx, dy, dz, leg.side);
    leg.hipAbdGroup.rotation.x = -thetaHip;
    leg.thighGroup.rotation.z = qThigh;
    leg.kneeGroup.rotation.z = qKnee;

    // Update ground contact halo & pill badge
    const groundY = terrainHeightAt(fx, fz);
    leg.contactHalo.position.set(fx, groundY + 0.004, fz);
    leg.contactHalo.visible = inStance;
    leg.haloMat.opacity = inStance ? 0.65 : 0.0;
    if (leg.pillEl) leg.pillEl.classList.toggle('stance', inStance);
  }

  // Update IMU HUD
  if (imuReadout) {
    const rDeg = (totalRoll * 180) / Math.PI;
    const pDeg = (totalPitch * 180) / Math.PI;
    const fSign = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}°`;
    imuReadout.textContent = `ROLL ${fSign(rDeg)} · PITCH ${fSign(pDeg)}`;
  }
  if (simDot) simDot.classList.toggle('disturbed', recovering || state.pushTimer > 0);

  if (sampleTick++ % 2 === 0) {
    contactHistory.push(contactsNow);
    if (contactHistory.length > CONTACT_HISTORY_LEN) contactHistory.shift();
    drawGaitDiagram();
  }
}

// --- Resize & Render Loop ---
function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();

let prevTime = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;

function animate(now) {
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  if (state.running) {
    stepSimulation(dt);
  }

  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    fpsValue = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
    if (simHud) {
      simHud.textContent = `${state.running ? 'LIVE' : 'PAUSED'} · ${GAITS[state.gait].label} · ${fpsValue} FPS`;
    }
  }

  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
