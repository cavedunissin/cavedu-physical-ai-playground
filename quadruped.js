import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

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
  iso:   { pos: [1.08, 0.70, 1.08], target: [0.0, 0.24, 0.0] },
  front: { pos: [1.22, 0.44, 0.0],  target: [0.0, 0.24, 0.0] },
  side:  { pos: [0.04, 0.42, 1.25], target: [0.0, 0.24, 0.0] },
  top:   { pos: [0.04, 1.55, 0.10], target: [0.0, 0.12, 0.0] }
};

const GAITS = {
  trot:  { label: 'TROT',  zh: 'Trot 對角小跑', freq: 2.35, duty: 0.55, lift: 0.085, offsets: [0.0, 0.5, 0.5, 0.0], bounce: 0.012, pitchAmp: 0.015 },
  walk:  { label: 'WALK',  zh: 'Walk 四拍穩步', freq: 1.35, duty: 0.75, lift: 0.070, offsets: [0.0, 0.5, 0.75, 0.25], bounce: 0.006, pitchAmp: 0.010 },
  bound: { label: 'BOUND', zh: 'Bound 前後跳躍', freq: 2.65, duty: 0.48, lift: 0.105, offsets: [0.0, 0.0, 0.5, 0.5], bounce: 0.024, pitchAmp: 0.095 },
  stand: { label: 'STAND', zh: 'Stand 站立平衡', freq: 0.0,  duty: 1.00, lift: 0.0,   offsets: [0.0, 0.0, 0.0, 0.0], bounce: 0.0,   pitchAmp: 0.0 }
};

const TERRAINS = ['flat', 'ramp', 'step'];
const TERRAIN_LABELS = { flat: '平坦地面', ramp: '斜坡障礙', step: '階梯障礙' };

// Official Unitree Go2 geometric constants (meters, from MuJoCo Menagerie go2.xml)
const HIP_X = 0.1934;
const HIP_Y = 0.0465;
const L_HIP = 0.0955;
const L1 = 0.213;
const L2 = 0.213;
const FOOT_RADIUS = 0.022;
const TRACK_LOOP = 3.8;

const GO2_ASSET_BASE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/unitree_go2/assets/';
const GO2_MESH_FILES = [
  'base_0', 'base_1', 'base_2', 'base_3', 'base_4',
  'hip_0', 'hip_1',
  'thigh_0', 'thigh_1', 'thigh_mirror_0', 'thigh_mirror_1',
  'calf_0', 'calf_1', 'calf_mirror_0', 'calf_mirror_1',
  'foot'
];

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
keyLight.shadow.mapSize.set(1024, 1024);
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

// --- Build Official Unitree Go2 12-DOF Quadruped (MuJoCo Menagerie BSD-3-Clause) ---
const GO2_MATERIALS = {
  metal: new THREE.MeshStandardMaterial({ color: 0xdce6ea, roughness: 0.25, metalness: 0.78 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.12 }),
  gray:  new THREE.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.36, metalness: 0.55 }),
  black: new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.46, metalness: 0.28 }),
  foot:  new THREE.MeshStandardMaterial({ color: 0x10141a, roughness: 0.82, metalness: 0.08 })
};

const robotRoot = new THREE.Group();
scene.add(robotRoot);

// bodyGroup operates in Three.js Y-up space (+X forward, +Y up, +Z right)
const bodyGroup = new THREE.Group();
robotRoot.add(bodyGroup);

// go2Root converts MuJoCo Z-up (+X forward, +Y left, +Z up) -> Three.js Y-up
const go2Root = new THREE.Group();
go2Root.rotation.x = -Math.PI / 2;
bodyGroup.add(go2Root);

const baseVisualGroup = new THREE.Group();
go2Root.add(baseVisualGroup);

// Push force indicator arrow (3D glowing arrow on robot side, in Y-up bodyGroup)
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

// 3D Movement Direction Arrow on ground plane showing heading + velocity
const moveDirGroup = new THREE.Group();
const moveArrowMat = new THREE.MeshStandardMaterial({
  color: 0xa9ec70,
  emissive: 0x38bdf8,
  emissiveIntensity: 0.55,
  roughness: 0.25
});
const moveShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 12), moveArrowMat);
moveShaft.rotation.z = -Math.PI / 2;
moveShaft.position.set(0.14, 0, 0);
const moveHead = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.095, 16), moveArrowMat);
moveHead.rotation.z = -Math.PI / 2;
moveHead.position.set(0.32, 0, 0);
moveDirGroup.add(moveShaft, moveHead);
moveDirGroup.position.set(0.36, 0.025, 0);
robotRoot.add(moveDirGroup);

// Exact Unitree Go2 leg hierarchy specs from go2.xml (MuJoCo Z-up; quat = [w, x, y, z])
const LEG_SPECS = [
  {
    id: 'fl', name: 'FL', hipX: +HIP_X, hipY: +HIP_Y, sideY: +1, color: '#a9ec70',
    hipQuat: [1, 0, 0, 0],
    thighMeshes: ['thigh_0', 'thigh_1'],
    calfMeshes: ['calf_0', 'calf_1'],
    thighRange: [-1.5708, 3.4907]
  },
  {
    id: 'fr', name: 'FR', hipX: +HIP_X, hipY: -HIP_Y, sideY: -1, color: '#38bdf8',
    hipQuat: [4.63268e-5, 1, 0, 0],
    thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'],
    calfMeshes: ['calf_mirror_0', 'calf_mirror_1'],
    thighRange: [-1.5708, 3.4907]
  },
  {
    id: 'rl', name: 'RL', hipX: -HIP_X, hipY: +HIP_Y, sideY: +1, color: '#38bdf8',
    hipQuat: [4.63268e-5, 0, 1, 0],
    thighMeshes: ['thigh_0', 'thigh_1'],
    calfMeshes: ['calf_0', 'calf_1'],
    thighRange: [-0.5236, 4.5379]
  },
  {
    id: 'rr', name: 'RR', hipX: -HIP_X, hipY: -HIP_Y, sideY: -1, color: '#a9ec70',
    hipQuat: [2.14617e-9, 4.63268e-5, 4.63268e-5, -1],
    thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'],
    calfMeshes: ['calf_mirror_0', 'calf_mirror_1'],
    thighRange: [-0.5236, 4.5379]
  }
];

const legs = LEG_SPECS.map(spec => {
  // Hip abduction joint (axis = +X in MuJoCo)
  const hipGroup = new THREE.Group();
  hipGroup.position.set(spec.hipX, spec.hipY, 0);
  go2Root.add(hipGroup);

  const hipVisualGroup = new THREE.Group();
  const [qw, qx, qy, qz] = spec.hipQuat;
  hipVisualGroup.quaternion.set(qx, qy, qz, qw).normalize();
  hipGroup.add(hipVisualGroup);

  // Thigh joint (axis = +Y in MuJoCo)
  const thighGroup = new THREE.Group();
  thighGroup.position.set(0, spec.sideY * L_HIP, 0);
  hipGroup.add(thighGroup);

  // Calf / knee joint (axis = +Y in MuJoCo)
  const calfGroup = new THREE.Group();
  calfGroup.position.set(0, 0, -L1);
  thighGroup.add(calfGroup);

  // Foot visual mount at (0, 0, -L2) in calf frame
  const footVisualGroup = new THREE.Group();
  footVisualGroup.position.set(0, 0, -L2);
  calfGroup.add(footVisualGroup);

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
    hipGroup,
    hipVisualGroup,
    thighGroup,
    calfGroup,
    footVisualGroup,
    contactHalo,
    haloMat,
    inStance: true,
    pillEl: $('pill-' + spec.id)
  };
});

function instantiateObjMesh(template, material, castShadow = true) {
  const clone = template.clone(true);
  clone.traverse(child => {
    if (child.isMesh) {
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
      child.material = material;
      child.castShadow = castShadow;
      child.receiveShadow = false;
    }
  });
  return clone;
}

// Progressive parallel loader for all 16 official Unitree Go2 OBJ meshes
let go2MeshesLoaded = false;
function attachGo2Mesh(name, template) {
  // Base chassis geoms (exact go2.xml material assignments)
  if (name === 'base_0') { baseVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.black, true)); return; }
  if (name === 'base_1') { baseVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.black, false)); return; }
  if (name === 'base_2') { baseVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.black, false)); return; }
  if (name === 'base_3') { baseVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.white, true)); return; }
  if (name === 'base_4') { baseVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false)); return; }

  // Four legs: attach immediately to matching hip / thigh / calf / foot nodes
  for (const leg of legs) {
    if (name === 'hip_0') leg.hipVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.metal, false));
    else if (name === 'hip_1') leg.hipVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false));
    else if (name === leg.thighMeshes[0]) leg.thighGroup.add(instantiateObjMesh(template, GO2_MATERIALS.metal, true));
    else if (name === leg.thighMeshes[1]) leg.thighGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false));
    else if (name === leg.calfMeshes[0]) leg.calfGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, true));
    else if (name === leg.calfMeshes[1]) leg.calfGroup.add(instantiateObjMesh(template, GO2_MATERIALS.black, false));
    else if (name === 'foot') leg.footVisualGroup.add(instantiateObjMesh(template, GO2_MATERIALS.foot, true));
  }
}

async function loadGo2Meshes() {
  const loader = new OBJLoader();
  let loadedCount = 0;
  let failedCount = 0;
  const total = GO2_MESH_FILES.length;
  if (statusEl) {
    statusEl.textContent = `載入 Unitree Go2 原廠 3D 模型中 (0/${total})…`;
  }

  // Fetch all 16 OBJ files in parallel, parse & attach each immediately on arrival
  await Promise.all(
    GO2_MESH_FILES.map(async name => {
      try {
        const res = await fetch(`${GO2_ASSET_BASE}${name}.obj`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        const template = loader.parse(text);
        attachGo2Mesh(name, template);
        loadedCount++;
        if (statusEl && loadedCount < total) {
          statusEl.textContent = `載入 Unitree Go2 原廠 3D 模型中 (${loadedCount}/${total})…`;
        }
      } catch (err) {
        failedCount++;
        console.error(`Failed to load Unitree Go2 mesh ${name}.obj:`, err);
      }
    })
  );

  go2MeshesLoaded = loadedCount > 0;
  if (statusEl) {
    statusEl.textContent = failedCount === 0
      ? `Unitree Go2 原廠 12-DOF 模型就緒 · 步態：${GAITS[state.gait].zh}`
      : `Unitree Go2 模型部分載入 (${loadedCount}/${total}) · 步態：${GAITS[state.gait].zh}`;
  }
}

// Analytical 3-DOF Leg IK in MuJoCo Z-up frame (hip +X, thigh +Y, calf +Y, knee-backward)
function solveLegIK(dx, dy, dz, sideY, thighRange) {
  const s = sideY * L_HIP;
  const dYZ = Math.hypot(dy, dz);
  const safeDYZ = Math.max(dYZ, L_HIP + 0.02);
  const zLeg = -Math.sqrt(Math.max(0.0004, safeDYZ * safeDYZ - L_HIP * L_HIP));
  const qHip = clamp(Math.atan2(dy, -dz) - Math.atan2(s, -zLeg), -1.0472, 1.0472);

  const rRaw = Math.hypot(dx, zLeg);
  const r = clamp(rRaw, 0.10, L1 + L2 - 0.036);
  const alpha = Math.atan2(-dx, -zLeg);
  const cosBeta = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1);
  const beta = Math.acos(cosBeta);
  const cosGamma = clamp((L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2), -1, 1);
  const gamma = Math.acos(cosGamma);

  // Matches go2.xml home keyframe (q_hip=0, q_thigh=+0.9, q_calf=-1.8)
  const qThigh = clamp(alpha + beta, thighRange[0], thighRange[1]);
  const qKnee = clamp(-(Math.PI - gamma), -2.7227, -0.83776);
  return { qHip, qThigh, qKnee };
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

// Keyboard WASD / Arrow control (with Space emergency stop)
const keys = new Set();
window.addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
    e.preventDefault();
    if (k === ' ') {
      state.speed = 0;
      state.turn = 0;
      if ($('speed')) $('speed').value = 0;
      if ($('turn')) $('turn').value = 0;
      syncSliderOutputs();
      return;
    }
    keys.add(k);
    if (state.gait === 'stand') setGait('trot');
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

  // Update 3D Movement Direction Arrow
  if (Math.abs(vCmd) < 0.03 && Math.abs(wCmd) < 0.03) {
    moveDirGroup.visible = false;
  } else {
    moveDirGroup.visible = true;
    const isReverse = vCmd < -0.02;
    const yawAngle = (isReverse ? Math.PI : 0) + wCmd * 0.48;
    moveDirGroup.rotation.y = yawAngle;
    const dirSign = isReverse ? -1 : 1;
    moveDirGroup.position.set(dirSign * 0.36, 0.03, -wCmd * 0.12);
    const arrowLenScale = clamp(0.6 + Math.abs(vCmd) * 0.85, 0.55, 1.65);
    moveDirGroup.scale.set(arrowLenScale, 1, 1);
    moveArrowMat.color.setHex(isReverse ? 0xf59e0b : 0xa9ec70);
    moveArrowMat.emissive.setHex(isReverse ? 0xd97706 : 0x22c55e);
  }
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

  // Compute terrain elevation under front & rear pairs for smooth body adaptation
  const footLatZ = HIP_Y + L_HIP;
  const hFront = 0.5 * (terrainHeightAt(HIP_X, -footLatZ) + terrainHeightAt(HIP_X, footLatZ));
  const hRear = 0.5 * (terrainHeightAt(-HIP_X, -footLatZ) + terrainHeightAt(-HIP_X, footLatZ));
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

  // Compute world-space foot targets & solve analytical 3-DOF IK in MuJoCo go2Root frame
  bodyGroup.updateMatrixWorld(true);
  const invGo2 = new THREE.Matrix4().copy(go2Root.matrixWorld).invert();
  const footWorld = new THREE.Vector3();
  const footInGo2 = new THREE.Vector3();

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
    let fz = -(leg.hipY + leg.sideY * L_HIP);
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

    // Transform world foot target (Y-up) into MuJoCo base Z-up frame
    footWorld.set(fx, fy + FOOT_RADIUS, fz);
    footInGo2.copy(footWorld).applyMatrix4(invGo2);
    const dx = footInGo2.x - leg.hipX;
    const dy = footInGo2.y - leg.hipY;
    const dz = footInGo2.z;

    const { qHip, qThigh, qKnee } = solveLegIK(dx, dy, dz, leg.sideY, leg.thighRange);
    leg.hipGroup.rotation.x = qHip;
    leg.thighGroup.rotation.y = qThigh;
    leg.calfGroup.rotation.y = qKnee;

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

loadGo2Meshes();
requestAnimationFrame(animate);

// --- Fun Easter Egg Hook: Iron Man arc reactor + red/gold armor ---
(() => {
  let armor = null, activeState = false;
  window.__CAVEDU_FUN_HOOK__ = (active) => {
    activeState = typeof active === 'boolean' ? active : !activeState;
    if (!armor) {
      armor = new THREE.Group();
      const reactor = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 24),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2.2 }));
      reactor.rotation.z = Math.PI / 2; reactor.position.set(0.30, 0.02, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 10, 28),
        new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 0.9, roughness: 0.25 }));
      ring.rotation.y = Math.PI / 2; ring.position.copy(reactor.position);
      const red = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.75, roughness: 0.3 });
      const gold = new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 0.9, roughness: 0.25 });
      for (const side of [-1, 1]) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.05, 0.012), red);
        plate.position.set(0, 0.055, side * 0.085); armor.add(plate);
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.03), gold);
        fin.position.set(-0.05, 0.105, side * 0.05); fin.rotation.z = 0.18; armor.add(fin);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2 }));
        eye.position.set(0.325, 0.055, side * 0.035); armor.add(eye);
      }
      armor.add(reactor, ring);
      bodyGroup.add(armor);
    }
    armor.visible = activeState;
    return activeState;
  };
})();

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
