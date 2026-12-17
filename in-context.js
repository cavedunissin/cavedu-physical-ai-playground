import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const attnCanvas = $('attn-canvas');
const attnCtx = attnCanvas.getContext('2d');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const phaseHud = $('phase-hud');
const modePill = $('mode-pill');
const statusEl = $('status');
const outcomeBanner = $('outcome-banner');
const ctxTokensEl = $('ctx-tokens');
const attnPhaseLbl = $('attn-phase-lbl');
const obstacleCheckbox = $('toggle-obstacle');

const SO101_ROOT = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';
const SO101_ASSETS = SO101_ROOT + 'assets/';

const CAMERA_VIEWS = {
  iso: { pos: [0.52, 0.39, 0.48], target: [0.11, 0.11, 0.0] },
  front: { pos: [0.64, 0.25, 0.0], target: [0.10, 0.11, 0.0] },
  side: { pos: [0.14, 0.26, 0.60], target: [0.12, 0.11, 0.0] },
  top: { pos: [0.16, 0.74, 0.08], target: [0.15, 0.04, 0.0] }
};

const CANONICAL_JOINTS = [
  'shoulder_pan',
  'shoulder_lift',
  'elbow_flex',
  'wrist_flex',
  'wrist_roll',
  'gripper'
];

const DEFAULT_LIMITS = [
  [-1.91986, 1.91986],
  [-1.74533, 1.74533],
  [-1.69, 1.69],
  [-1.65806, 1.65806],
  [-2.74385, 2.84121],
  [-0.17453, 1.74533]
];

const READY_Q = [0.0, -0.38, 0.68, 0.88, 0.0, 0.9];
const PREF_Q = [0.0, -0.32, 0.72, 0.85, 0.0];

// --- Rule Definitions & Context Metadata ---
const RULES = {
  'color-invert': {
    name: '顏色反轉分類',
    short: '紅方塊 → Zone B · 藍長塊 → Zone A',
    autoObstacle: false,
    stats: {
      0: { conf: 34, acc: 34, outcome: '失敗：沿用預訓練先驗（紅→A）', badge: '0-SHOT · 規則誤判 (34%)', cls: 'fail' },
      1: { conf: 78, acc: 76, outcome: '部分適應：紅→B 但軌跡微偏', badge: '1-SHOT · 部分適應 (78%)', cls: 'partial' },
      2: { conf: 90, acc: 89, outcome: '高度適應：雙物反轉成功', badge: '2-SHOT · 快速適應 (90%)', cls: 'ok' },
      3: { conf: 97, acc: 97, outcome: '完美執行：零梯度更新 97%', badge: '3-SHOT · 零微調達 97%', cls: 'ok' }
    },
    demos: [
      { tag: 'DEMO #1', desc: '紅方塊夾取 → 轉向右側 Zone B 放置（覆寫紅→A 先驗）', tokens: 256 },
      { tag: 'DEMO #2', desc: '藍長塊夾取 → 轉向左側 Zone A 放置（確立對稱反轉）', tokens: 256 },
      { tag: 'DEMO #3', desc: '邊界位置紅/藍雙物精準對齊，穩定收斂投放點', tokens: 256 }
    ]
  },
  'high-arc': {
    name: '高弧線避障搬運',
    short: '抬高越過中央障礙柱 → Zone B',
    autoObstacle: true,
    stats: {
      0: { conf: 31, acc: 29, outcome: '碰撞失敗：低弧線撞擊障礙柱', badge: '0-SHOT · 撞擊障礙柱 (31%)', cls: 'fail' },
      1: { conf: 76, acc: 74, outcome: '部分適應：貼近障礙頂端掠過', badge: '1-SHOT · 驚險掠過 (76%)', cls: 'partial' },
      2: { conf: 89, acc: 88, outcome: '高度適應：穩定抬升避障', badge: '2-SHOT · 安全越障 (89%)', cls: 'ok' },
      3: { conf: 97, acc: 97, outcome: '完美高弧越障：零梯度更新 97%', badge: '3-SHOT · 高弧避障 97%', cls: 'ok' }
    },
    demos: [
      { tag: 'DEMO #1', desc: '夾起紅方塊後垂直抬升至 Z=20cm，避開中央障礙柱', tokens: 256 },
      { tag: 'DEMO #2', desc: '高空拋物線橫越障礙上方，維持夾爪水平穩定', tokens: 256 },
      { tag: 'DEMO #3', desc: '越過障礙後垂直緩降投入 Zone B，無碰撞裕度 > 5cm', tokens: 256 }
    ]
  },
  'height-stack': {
    name: '依高度排序堆疊',
    short: '綠色圓柱精準堆疊於紅色方塊上方',
    autoObstacle: false,
    stats: {
      0: { conf: 36, acc: 32, outcome: '失敗：誤判為分區搬運而非堆疊', badge: '0-SHOT · 堆疊失敗 (36%)', cls: 'fail' },
      1: { conf: 79, acc: 77, outcome: '部分適應：成功堆疊但略微偏心', badge: '1-SHOT · 偏心堆疊 (79%)', cls: 'partial' },
      2: { conf: 91, acc: 90, outcome: '高度適應：軸心對齊堆疊完成', badge: '2-SHOT · 穩定堆疊 (91%)', cls: 'ok' },
      3: { conf: 98, acc: 97, outcome: '完美垂直堆疊：零梯度更新 97%', badge: '3-SHOT · 精準堆疊 97%', cls: 'ok' }
    },
    demos: [
      { tag: 'DEMO #1', desc: '辨識最高物件（綠圓柱）並移動至紅方塊正上方', tokens: 256 },
      { tag: 'DEMO #2', desc: '對齊紅方塊頂面中心，緩慢垂直下降至接觸點', tokens: 256 },
      { tag: 'DEMO #3', desc: '平順張開夾爪並垂直抽離，確保堆疊塔不傾倒', tokens: 256 }
    ]
  }
};

// Cross-Attention profiles: rows = [Prior, Demo1, Demo2, Demo3], cols = [Approach, Grasp, Lift, Place]
const ATTN_PROFILES = {
  0: [
    [0.92, 0.94, 0.91, 0.93],
    [0.0, 0.0, 0.0, 0.0],
    [0.0, 0.0, 0.0, 0.0],
    [0.0, 0.0, 0.0, 0.0]
  ],
  1: [
    [0.28, 0.24, 0.26, 0.30],
    [0.72, 0.76, 0.74, 0.70],
    [0.0, 0.0, 0.0, 0.0],
    [0.0, 0.0, 0.0, 0.0]
  ],
  2: [
    [0.10, 0.08, 0.09, 0.08],
    [0.54, 0.46, 0.38, 0.34],
    [0.36, 0.46, 0.53, 0.58],
    [0.0, 0.0, 0.0, 0.0]
  ],
  3: [
    [0.04, 0.03, 0.03, 0.02],
    [0.62, 0.34, 0.16, 0.14],
    [0.20, 0.45, 0.58, 0.22],
    [0.14, 0.18, 0.23, 0.62]
  ]
};

const PHASE_NAMES = ['APPROACH', 'GRASP', 'LIFT', 'PLACE'];
const PHASE_LABELS_ZH = ['接近', '夾取', '抬升', '放置'];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// --- Application State ---
let currentRule = 'color-invert';
let contextShots = 0;
let obstacleEnabled = false;
let robotReady = false;
let camAnim = null;
let policyRunner = null;
let currentPhaseIdx = -1; // -1 = IDLE, 0..3 = Approach/Grasp/Lift/Place
let attnDisplayed = [0.95, 0, 0, 0];
let obstacleFlash = 0;
let prevTime = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;

// --- Three.js Studio 3D Scene (matching so101.js PBR aesthetic) ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0b121b);
threeScene.fog = new THREE.FogExp2(0x0b121b, 0.38);

const camera = new THREE.PerspectiveCamera(38, 800 / 540, 0.01, 20);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
threeScene.environment = envRT.texture;
threeScene.environmentIntensity = 0.68;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.22;
orbit.maxDistance = 1.85;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => {
  camAnim = null;
});
orbit.update();

// Studio 3-point lighting
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(0.85, 1.35, 0.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 3.6;
const shadowBound = 0.58;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.0035;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-0.9, 0.7, -0.8);
threeScene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.42);
fillLight.position.set(-0.55, 0.45, 0.7);
threeScene.add(fillLight);

// Matte workbench floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(5, 5),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.0012;
floor.receiveShadow = true;
threeScene.add(floor);

const grid = new THREE.GridHelper(1.6, 32, 0x2c465c, 0x162634);
grid.position.y = 0.0;
grid.material.transparent = true;
grid.material.opacity = 0.52;
threeScene.add(grid);

// Precision circular robotics turntable mat under SO-101 base
const basePad = new THREE.Mesh(
  new THREE.CylinderGeometry(0.105, 0.112, 0.004, 64),
  new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.45, metalness: 0.55 })
);
basePad.position.set(0.012, -0.0022, 0);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.108, 0.113, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.36, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.set(0.012, 0.0005, 0);
threeScene.add(baseRing);

// --- Target Bins (Zone A & Zone B) ---
const ZONE_A_POS = new THREE.Vector3(0.135, 0.0, -0.175);
const ZONE_B_POS = new THREE.Vector3(0.135, 0.0, 0.175);

function createLabelSprite(text, borderColor, textColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8, 14, 22, 0.85)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 68, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(0.092, 0.029, 1);
  return sprite;
}

function createTargetBin(center, labelText, accentHex, borderCss) {
  const group = new THREE.Group();
  group.position.copy(center);

  const w = 0.098;
  const h = 0.014;
  const wallT = 0.004;

  const padMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.22,
    roughness: 0.45,
    metalness: 0.2,
    transparent: true,
    opacity: 0.26
  });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.003, w), padMat);
  pad.position.y = 0.0015;
  pad.receiveShadow = true;
  group.add(pad);

  const wallMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.18,
    roughness: 0.35,
    metalness: 0.4,
    transparent: true,
    opacity: 0.65
  });
  const walls = [
    [w, h, wallT, 0, h / 2, -w / 2],
    [w, h, wallT, 0, h / 2, w / 2],
    [wallT, h, w, -w / 2, h / 2, 0],
    [wallT, h, w, w / 2, h / 2, 0]
  ];
  for (const [bw, bh, bd, x, y, z] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  const label = createLabelSprite(labelText, borderCss, '#eef4f8');
  label.position.set(0, 0.044, center.z < 0 ? -0.056 : 0.056);
  group.add(label);

  threeScene.add(group);
  return { group, padMat };
}

const zoneA = createTargetBin(ZONE_A_POS, 'ZONE A', 0xf87171, 'rgba(248, 113, 113, 0.8)');
const zoneB = createTargetBin(ZONE_B_POS, 'ZONE B', 0x38bdf8, 'rgba(56, 189, 248, 0.85)');

// --- 3 Colored Tabletop Objects ---
const OBJECT_SPECS = {
  red: {
    name: '紅色方塊',
    home: new THREE.Vector3(0.215, 0.015, -0.055),
    halfH: 0.015,
    geo: () => new THREE.BoxGeometry(0.030, 0.030, 0.030),
    color: 0xef4444
  },
  green: {
    name: '綠色圓柱',
    home: new THREE.Vector3(0.235, 0.021, 0.0),
    halfH: 0.021,
    geo: () => new THREE.CylinderGeometry(0.0135, 0.0135, 0.042, 28),
    color: 0x22c55e
  },
  blue: {
    name: '藍色長塊',
    home: new THREE.Vector3(0.215, 0.013, 0.055),
    halfH: 0.013,
    geo: () => new THREE.BoxGeometry(0.036, 0.026, 0.024),
    color: 0x3b82f6
  }
};

const objects = {};
for (const [key, spec] of Object.entries(OBJECT_SPECS)) {
  const mat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: 0.30,
    metalness: 0.10
  });
  const mesh = new THREE.Mesh(spec.geo(), mat);
  mesh.position.copy(spec.home);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  threeScene.add(mesh);

  // Subtle pick-up ring on table
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.019, 0.022, 32),
    new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(spec.home.x, 0.0006, spec.home.z);
  threeScene.add(ring);

  objects[key] = { mesh, spec, carried: false, falling: null };
}

// --- Dynamic Central Obstacle Pylon ---
const OBSTACLE_POS = new THREE.Vector3(0.180, 0.0, 0.068);
const obstacleGroup = new THREE.Group();
obstacleGroup.position.copy(OBSTACLE_POS);

const pylonMat = new THREE.MeshStandardMaterial({
  color: 0xf59e0b,
  emissive: 0xd97706,
  emissiveIntensity: 0.35,
  roughness: 0.32,
  metalness: 0.35,
  transparent: true,
  opacity: 0.88
});
const pylonBody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.128, 28), pylonMat);
pylonBody.position.y = 0.064;
pylonBody.castShadow = true;
pylonBody.receiveShadow = true;
obstacleGroup.add(pylonBody);

const pylonBase = new THREE.Mesh(
  new THREE.CylinderGeometry(0.026, 0.028, 0.008, 28),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 })
);
pylonBase.position.y = 0.004;
obstacleGroup.add(pylonBase);

const pylonBeaconMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 });
const pylonBeacon = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0028, 12, 32), pylonBeaconMat);
pylonBeacon.rotation.x = Math.PI / 2;
pylonBeacon.position.y = 0.126;
obstacleGroup.add(pylonBeacon);

const pylonHaloMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
const pylonHalo = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.036, 36), pylonHaloMat);
pylonHalo.rotation.x = -Math.PI / 2;
pylonHalo.position.y = 0.0012;
obstacleGroup.add(pylonHalo);

obstacleGroup.visible = false;
threeScene.add(obstacleGroup);

// --- Glowing 3D Trajectory Layer ---
const trajGroup = new THREE.Group();
threeScene.add(trajGroup);
const contextGhostGroup = new THREE.Group();
threeScene.add(contextGhostGroup);

function clearGroup(grp) {
  while (grp.children.length > 0) {
    const child = grp.children.pop();
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
      else child.material.dispose();
    }
  }
}

function addTrajectoryTube(targetGroup, points, colorHex, radius = 0.0028, opacity = 0.85, dashed = false) {
  if (!points || points.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(points);
  if (dashed) {
    const sampled = curve.getPoints(48);
    const geo = new THREE.BufferGeometry().setFromPoints(sampled);
    const mat = new THREE.LineDashedMaterial({
      color: colorHex,
      dashSize: 0.012,
      gapSize: 0.008,
      transparent: true,
      opacity
    });
    const line = new THREE.Line(geo, mat);
    line.computeLineDistances();
    targetGroup.add(line);
  } else {
    const geo = new THREE.TubeGeometry(curve, 52, radius, 10, false);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    targetGroup.add(new THREE.Mesh(geo, mat));
  }
}

// --- Official SO-101 Robot Arm (MuJoCo XML Kinematics + STLLoader) ---
const worldGroup = new THREE.Group();
worldGroup.rotation.x = -Math.PI / 2; // MuJoCo Z-up -> Three.js Y-up
threeScene.add(worldGroup);

const jointNodes = []; // length 6: { name, pivot, axis, limits, angle }
let eeMarker = null;
let eeApproachAxisLocal = new THREE.Vector3(0, 0, -1);
const currentQ = READY_Q.slice();

function parseNums(str, fallback) {
  if (!str) return fallback.slice();
  const arr = str.trim().split(/\s+/).map(Number);
  return arr.length ? arr : fallback.slice();
}

function parseQuatMJ(str) {
  if (!str) return new THREE.Quaternion();
  const [w, x, y, z] = parseNums(str, [1, 0, 0, 0]);
  return new THREE.Quaternion(x, y, z, w).normalize();
}

function parseEulerMJ(str) {
  if (!str) return new THREE.Quaternion();
  const [rx, ry, rz] = parseNums(str, [0, 0, 0]);
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
}

function makeRobotMaterial(rgba, matCache) {
  const [r, g, b, a] = rgba;
  const key = `${r.toFixed(2)},${g.toFixed(2)},${b.toFixed(2)},${a.toFixed(2)}`;
  if (matCache.has(key)) return matCache.get(key);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const isServoDark = lum < 0.2;
  const color = new THREE.Color();
  if (isServoDark) {
    color.setRGB(0.14, 0.16, 0.20, THREE.SRGBColorSpace);
  } else {
    color.setRGB(r, g, b, THREE.SRGBColorSpace);
  }
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isServoDark ? 0.32 : 0.38,
    metalness: isServoDark ? 0.42 : 0.08,
    transparent: a < 0.99,
    opacity: a
  });
  matCache.set(key, mat);
  return mat;
}

function setJointAngles(qArr) {
  for (let i = 0; i < Math.min(6, jointNodes.length); i++) {
    const j = jointNodes[i];
    const v = clamp(qArr[i], j.limits[0], j.limits[1]);
    j.angle = v;
    j.pivot.quaternion.setFromAxisAngle(j.axis, v);
  }
}

function calibrateEEAxis() {
  if (!eeMarker || jointNodes.length < 5) return;
  setJointAngles([0, 0, 0, 0, 0, 0.6]);
  worldGroup.updateMatrixWorld(true);
  const wristPos = new THREE.Vector3();
  const eePos = new THREE.Vector3();
  jointNodes[3].pivot.getWorldPosition(wristPos);
  eeMarker.getWorldPosition(eePos);
  const worldDir = eePos.sub(wristPos);
  if (worldDir.lengthSq() > 1e-6) {
    worldDir.normalize();
    const invQ = new THREE.Quaternion();
    eeMarker.getWorldQuaternion(invQ);
    invQ.invert();
    eeApproachAxisLocal.copy(worldDir).applyQuaternion(invQ).normalize();
  }
}

async function loadOfficialSO101() {
  const res = await fetch(SO101_ROOT + 'so101.xml');
  if (!res.ok) throw new Error(`無法下載 so101.xml (${res.status})`);
  const xmlText = await res.text();
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

  // Parse materials
  const materials = new Map();
  doc.querySelectorAll('asset > material').forEach(el => {
    const name = el.getAttribute('name');
    if (name) materials.set(name, parseNums(el.getAttribute('rgba'), [0.85, 0.85, 0.85, 1]));
  });

  // Parse defaults
  const defaultGeom = new Map();
  const defaultJoint = new Map();
  function walkDefaults(parentEl, inheritedGeom, inheritedJoint) {
    for (const child of parentEl.children) {
      if (child.tagName !== 'default') continue;
      const cls = child.getAttribute('class') || '';
      const gDef = { ...inheritedGeom };
      const jDef = { ...inheritedJoint };
      for (const sub of child.children) {
        if (sub.tagName === 'geom') {
          if (sub.hasAttribute('material')) gDef.material = sub.getAttribute('material');
          if (sub.hasAttribute('rgba')) gDef.rgba = parseNums(sub.getAttribute('rgba'), [0.85, 0.85, 0.85, 1]);
          if (sub.hasAttribute('group')) gDef.group = Number(sub.getAttribute('group'));
        } else if (sub.tagName === 'joint') {
          if (sub.hasAttribute('axis')) jDef.axis = parseNums(sub.getAttribute('axis'), [0, 0, 1]);
          if (sub.hasAttribute('range')) jDef.range = parseNums(sub.getAttribute('range'), [-3.14, 3.14]);
        }
      }
      if (cls) {
        defaultGeom.set(cls, gDef);
        defaultJoint.set(cls, jDef);
      }
      walkDefaults(child, gDef, jDef);
    }
  }
  const rootDefault = doc.querySelector('mujoco > default');
  if (rootDefault) walkDefaults(rootDefault, { group: 0 }, { axis: [0, 0, 1], range: [-3.14, 3.14] });

  // Parse mesh definitions & load STLs in parallel
  const meshDefs = new Map();
  const uniqueFiles = new Set();
  doc.querySelectorAll('asset > mesh').forEach(el => {
    const file = el.getAttribute('file');
    if (!file) return;
    const name = el.getAttribute('name') || file.replace(/\.[^.]+$/, '');
    const scale = parseNums(el.getAttribute('scale'), [1, 1, 1]);
    meshDefs.set(name, { file, scale });
    uniqueFiles.add(file);
  });

  const loader = new STLLoader();
  const stlCache = new Map();
  await Promise.all(
    [...uniqueFiles].map(async file => {
      const geo = await loader.loadAsync(SO101_ASSETS + file);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      stlCache.set(file, geo);
    })
  );

  const matCache = new Map();
  const discoveredJoints = new Map();
  let gripperBodyRef = null;

  function buildBody(bodyEl, parentObj, inheritedClass) {
    const bodyGroup = new THREE.Group();
    const bodyName = bodyEl.getAttribute('name') || '';
    bodyGroup.name = bodyName;
    const childClass = bodyEl.getAttribute('childclass') || inheritedClass;

    const pos = parseNums(bodyEl.getAttribute('pos'), [0, 0, 0]);
    bodyGroup.position.set(pos[0], pos[1], pos[2]);
    if (bodyEl.hasAttribute('quat')) {
      bodyGroup.quaternion.copy(parseQuatMJ(bodyEl.getAttribute('quat')));
    } else if (bodyEl.hasAttribute('euler')) {
      bodyGroup.quaternion.copy(parseEulerMJ(bodyEl.getAttribute('euler')));
    }
    parentObj.add(bodyGroup);

    let container = bodyGroup;
    const jointEl = [...bodyEl.children].find(c => c.tagName === 'joint');
    if (jointEl) {
      const jName = jointEl.getAttribute('name') || `joint_${discoveredJoints.size}`;
      const jCls = jointEl.getAttribute('class') || childClass;
      const jDef = defaultJoint.get(jCls) || {};
      const jPos = parseNums(jointEl.getAttribute('pos'), [0, 0, 0]);
      const jAxis = parseNums(jointEl.getAttribute('axis'), jDef.axis || [0, 0, 1]);
      const jRange = parseNums(jointEl.getAttribute('range'), jDef.range || [-3.14, 3.14]);

      const pivot = new THREE.Group();
      pivot.position.set(jPos[0], jPos[1], jPos[2]);
      const offset = new THREE.Group();
      offset.position.set(-jPos[0], -jPos[1], -jPos[2]);
      pivot.add(offset);
      bodyGroup.add(pivot);
      container = offset;

      discoveredJoints.set(jName, {
        name: jName,
        pivot,
        axis: new THREE.Vector3(jAxis[0], jAxis[1], jAxis[2]).normalize(),
        limits: [jRange[0], jRange[1]],
        angle: 0
      });
    }

    if (bodyName.toLowerCase().includes('gripper') && !bodyName.toLowerCase().includes('jaw')) {
      gripperBodyRef = container;
    }

    for (const child of bodyEl.children) {
      if (child.tagName === 'geom') {
        const gCls = child.getAttribute('class') || childClass || '';
        const gDef = defaultGeom.get(gCls) || {};
        const group = child.hasAttribute('group') ? Number(child.getAttribute('group')) : (gDef.group ?? 0);
        if (gCls.includes('collision') || group > 2) continue;

        const meshName = child.getAttribute('mesh');
        if (!meshName || !meshDefs.has(meshName)) continue;
        const mDef = meshDefs.get(meshName);
        const baseGeo = stlCache.get(mDef.file);
        if (!baseGeo) continue;

        const matName = child.getAttribute('material') || gDef.material;
        let rgba = [0.85, 0.85, 0.85, 1];
        if (child.hasAttribute('rgba')) rgba = parseNums(child.getAttribute('rgba'), rgba);
        else if (matName && materials.has(matName)) rgba = materials.get(matName);
        else if (gDef.rgba) rgba = gDef.rgba;

        const mesh = new THREE.Mesh(baseGeo, makeRobotMaterial(rgba, matCache));
        const gPos = parseNums(child.getAttribute('pos'), [0, 0, 0]);
        mesh.position.set(gPos[0], gPos[1], gPos[2]);
        if (child.hasAttribute('quat')) mesh.quaternion.copy(parseQuatMJ(child.getAttribute('quat')));
        else if (child.hasAttribute('euler')) mesh.quaternion.copy(parseEulerMJ(child.getAttribute('euler')));
        mesh.scale.set(mDef.scale[0], mDef.scale[1], mDef.scale[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        container.add(mesh);
      } else if (child.tagName === 'site') {
        const sName = (child.getAttribute('name') || '').toLowerCase();
        if (sName.includes('gripper') || sName.includes('tip') || sName.includes('ee')) {
          const siteObj = new THREE.Object3D();
          const sPos = parseNums(child.getAttribute('pos'), [0, 0, 0]);
          siteObj.position.set(sPos[0], sPos[1], sPos[2]);
          if (child.hasAttribute('quat')) siteObj.quaternion.copy(parseQuatMJ(child.getAttribute('quat')));
          container.add(siteObj);
          eeMarker = siteObj;
        }
      } else if (child.tagName === 'body') {
        buildBody(child, container, childClass);
      }
    }
  }

  const worldbody = doc.querySelector('worldbody');
  if (worldbody) {
    for (const child of worldbody.children) {
      if (child.tagName === 'body') buildBody(child, worldGroup, '');
    }
  }

  // Order joints canonically
  jointNodes.length = 0;
  for (let i = 0; i < CANONICAL_JOINTS.length; i++) {
    const name = CANONICAL_JOINTS[i];
    if (discoveredJoints.has(name)) {
      jointNodes.push(discoveredJoints.get(name));
    }
  }
  if (jointNodes.length < 6) {
    for (const j of discoveredJoints.values()) {
      if (!jointNodes.includes(j)) jointNodes.push(j);
    }
  }

  if (!eeMarker) {
    eeMarker = new THREE.Object3D();
    eeMarker.position.set(0, 0, -0.095);
    (gripperBodyRef || jointNodes[4]?.pivot || worldGroup).add(eeMarker);
  }

  calibrateEEAxis();
  setJointAngles(currentQ);
  worldGroup.updateMatrixWorld(true);
  return uniqueFiles.size;
}

function buildFallbackSO101() {
  // Articulated 6-DOF proxy arm matching SO-101 dimensions if offline
  const plaMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.08 });
  const servoMat = new THREE.MeshStandardMaterial({ color: 0x222731, roughness: 0.32, metalness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.15 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.055, 24), servoMat);
  base.rotation.x = Math.PI / 2;
  base.position.set(0, 0, 0.0275);
  base.castShadow = true;
  worldGroup.add(base);

  const addJoint = (parent, pos, axis, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(...pos);
    parent.add(pivot);
    jointNodes.push({
      name: CANONICAL_JOINTS[idx],
      pivot,
      axis: new THREE.Vector3(...axis).normalize(),
      limits: DEFAULT_LIMITS[idx].slice(),
      angle: 0
    });
    return pivot;
  };

  const j0 = addJoint(worldGroup, [0, 0, 0.055], [0, 0, 1], 0);
  const shoulderHousing = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.046, 0.052), plaMat);
  shoulderHousing.position.set(0.015, 0, 0.026);
  shoulderHousing.castShadow = true;
  j0.add(shoulderHousing);

  const j1 = addJoint(j0, [0.032, 0, 0.052], [0, 1, 0], 1);
  const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.118), accentMat);
  upperArm.position.set(0, 0, 0.059);
  upperArm.castShadow = true;
  j1.add(upperArm);

  const j2 = addJoint(j1, [0, 0, 0.116], [0, 1, 0], 2);
  const foreArm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.135), plaMat);
  foreArm.position.set(0, 0, 0.067);
  foreArm.castShadow = true;
  j2.add(foreArm);

  const j3 = addJoint(j2, [0, 0, 0.134], [0, 1, 0], 3);
  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.046), servoMat);
  wrist.position.set(0, 0, 0.023);
  wrist.castShadow = true;
  j3.add(wrist);

  const j4 = addJoint(j3, [0, 0, 0.048], [0, 0, 1], 4);
  const fixedJaw = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.062), plaMat);
  fixedJaw.position.set(-0.014, 0, 0.036);
  fixedJaw.castShadow = true;
  j4.add(fixedJaw);

  const j5 = addJoint(j4, [0.014, 0, 0.015], [0, 1, 0], 5);
  const movingJaw = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.058), accentMat);
  movingJaw.position.set(0.005, 0, 0.026);
  movingJaw.castShadow = true;
  j5.add(movingJaw);

  eeMarker = new THREE.Object3D();
  eeMarker.position.set(0, 0, 0.072);
  j4.add(eeMarker);

  calibrateEEAxis();
  setJointAngles(currentQ);
  worldGroup.updateMatrixWorld(true);
}

// --- 5-DOF Damped Least Squares Numerical IK ---
const _eePos = new THREE.Vector3();
const _eeQuat = new THREE.Quaternion();
const _eeDir = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _d0 = new THREE.Vector3();

function solve5x5(A, b) {
  const n = 5;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = M[col][col];
    if (Math.abs(diag) < 1e-10) continue;
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / diag;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = Math.abs(M[i][i]) > 1e-10 ? sum / M[i][i] : 0;
  }
  return x;
}

function evalEE(q5, gripAngle) {
  for (let i = 0; i < 5; i++) {
    jointNodes[i].pivot.quaternion.setFromAxisAngle(jointNodes[i].axis, q5[i]);
  }
  if (jointNodes[5]) {
    jointNodes[5].pivot.quaternion.setFromAxisAngle(jointNodes[5].axis, gripAngle);
  }
  worldGroup.updateMatrixWorld(true);
  eeMarker.getWorldPosition(_eePos);
  eeMarker.getWorldQuaternion(_eeQuat);
  _eeDir.copy(eeApproachAxisLocal).applyQuaternion(_eeQuat).normalize();
}

function solveIK(targetPos, gripAngle, iterations = 14, seedQ = null) {
  if (!eeMarker || jointNodes.length < 5) return currentQ.slice();
  const q = (seedQ || currentQ).slice(0, 5);
  const eps = 0.0012;
  const wOri = 0.048;
  const lambda2 = 0.0065;
  const postReg = 0.0018;

  const J = Array.from({ length: 6 }, () => new Float64Array(5));
  const err = new Float64Array(6);

  for (let iter = 0; iter < iterations; iter++) {
    evalEE(q, gripAngle);
    _p0.copy(_eePos);
    _d0.copy(_eeDir);

    err[0] = targetPos.x - _p0.x;
    err[1] = targetPos.y - _p0.y;
    err[2] = targetPos.z - _p0.z;
    // Encourage gripper to point downward (-Y)
    err[3] = (0 - _d0.x) * wOri;
    err[4] = (-1 - _d0.y) * wOri;
    err[5] = (0 - _d0.z) * wOri;

    const posErrSq = err[0] * err[0] + err[1] * err[1] + err[2] * err[2];
    if (posErrSq < 1.2e-6) break;

    for (let j = 0; j < 5; j++) {
      const orig = q[j];
      q[j] = orig + eps;
      evalEE(q, gripAngle);
      J[0][j] = (_eePos.x - _p0.x) / eps;
      J[1][j] = (_eePos.y - _p0.y) / eps;
      J[2][j] = (_eePos.z - _p0.z) / eps;
      J[3][j] = ((_eeDir.x - _d0.x) * wOri) / eps;
      J[4][j] = ((_eeDir.y - _d0.y) * wOri) / eps;
      J[5][j] = ((_eeDir.z - _d0.z) * wOri) / eps;
      q[j] = orig;
    }

    const A = Array.from({ length: 5 }, () => new Float64Array(5));
    const b = new Float64Array(5);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        let s = 0;
        for (let k = 0; k < 6; k++) s += J[k][r] * J[k][c];
        A[r][c] = s + (r === c ? lambda2 + postReg : 0);
      }
      let rhs = postReg * (PREF_Q[r] - q[r]);
      for (let k = 0; k < 6; k++) rhs += J[k][r] * err[k];
      b[r] = rhs;
    }

    const dq = solve5x5(A, b);
    for (let i = 0; i < 5; i++) {
      const lim = jointNodes[i].limits;
      q[i] = clamp(q[i] + clamp(dq[i], -0.24, 0.24), lim[0], lim[1]);
    }
  }

  return [q[0], q[1], q[2], q[3], q[4], gripAngle];
}

// --- Policy Trajectory Planner (0-Shot vs 1-Shot vs 2-Shot vs 3-Shot) ---
function getHomePos() {
  return new THREE.Vector3(0.18, 0.17, 0.0);
}

function buildContextGhostTrajectories() {
  clearGroup(contextGhostGroup);
  if (contextShots <= 0) return;

  const colors = [0x38bdf8, 0x22d3ee, 0xa9ec70];
  for (let d = 0; d < contextShots; d++) {
    const jitter = (d - 1) * 0.008;
    const col = colors[d % colors.length];
    if (currentRule === 'color-invert') {
      if (d % 2 === 0) {
        addTrajectoryTube(contextGhostGroup, [
          new THREE.Vector3(0.215, 0.025, -0.055),
          new THREE.Vector3(0.20, 0.13 + d * 0.01, -0.02 + jitter),
          new THREE.Vector3(0.17, 0.13 + d * 0.01, 0.09 + jitter),
          new THREE.Vector3(ZONE_B_POS.x, 0.03, ZONE_B_POS.z)
        ], col, 0.0018, 0.42, true);
      } else {
        addTrajectoryTube(contextGhostGroup, [
          new THREE.Vector3(0.215, 0.025, 0.055),
          new THREE.Vector3(0.20, 0.135, 0.02 + jitter),
          new THREE.Vector3(0.17, 0.135, -0.09 + jitter),
          new THREE.Vector3(ZONE_A_POS.x, 0.03, ZONE_A_POS.z)
        ], col, 0.0018, 0.42, true);
      }
    } else if (currentRule === 'high-arc') {
      addTrajectoryTube(contextGhostGroup, [
        new THREE.Vector3(0.215, 0.025, -0.055),
        new THREE.Vector3(0.20, 0.195 + d * 0.009, 0.01),
        new THREE.Vector3(OBSTACLE_POS.x, 0.215 + d * 0.009, OBSTACLE_POS.z),
        new THREE.Vector3(ZONE_B_POS.x, 0.03, ZONE_B_POS.z)
      ], col, 0.0018, 0.48, true);
    } else if (currentRule === 'height-stack') {
      addTrajectoryTube(contextGhostGroup, [
        new THREE.Vector3(0.235, 0.035, 0.0),
        new THREE.Vector3(0.228, 0.135 + d * 0.008, -0.025 + jitter * 0.5),
        new THREE.Vector3(0.215, 0.115 + d * 0.006, -0.055),
        new THREE.Vector3(0.215, 0.052, -0.055)
      ], col, 0.0018, 0.48, true);
    }
  }
}

function buildPickPlaceStages({ objKey, pickPos, liftH, transitPts, placePos, dropTilt = 0, clipObstacle = false, trajColor }) {
  const home = getHomePos();
  const hoverPick = new THREE.Vector3(pickPos.x, pickPos.y + 0.075, pickPos.z);
  const hoverPlace = new THREE.Vector3(placePos.x, Math.max(placePos.y + 0.075, liftH - 0.02), placePos.z);

  const stages = [
    {
      phaseIdx: 0,
      label: 'APPROACH',
      duration: 0.85,
      curve: new THREE.CatmullRomCurve3([home.clone(), hoverPick.clone(), pickPos.clone()]),
      gripFrom: 0.92,
      gripTo: 0.92
    },
    {
      phaseIdx: 1,
      label: 'GRASP',
      duration: 0.42,
      curve: new THREE.CatmullRomCurve3([pickPos.clone(), pickPos.clone()]),
      gripFrom: 0.92,
      gripTo: 0.16,
      onEnd: () => attachObject(objKey)
    }
  ];

  if (clipObstacle) {
    // 0-shot Rule 2: low trajectory collides directly with central obstacle pylon
    const impactPt = new THREE.Vector3(OBSTACLE_POS.x + 0.01, 0.088, OBSTACLE_POS.z - 0.015);
    const recoilPt = new THREE.Vector3(OBSTACLE_POS.x + 0.025, 0.11, OBSTACLE_POS.z - 0.045);
    stages.push({
      phaseIdx: 2,
      label: 'LIFT',
      duration: 0.78,
      curve: new THREE.CatmullRomCurve3([
        pickPos.clone(),
        new THREE.Vector3(pickPos.x, 0.082, pickPos.z),
        impactPt.clone()
      ]),
      gripFrom: 0.16,
      gripTo: 0.16,
      onEnd: () => {
        obstacleFlash = 1.0;
        releaseObject(objKey, new THREE.Vector3(OBSTACLE_POS.x + 0.022, OBJECT_SPECS[objKey].halfH, OBSTACLE_POS.z - 0.036), 0.35);
      }
    });
    stages.push({
      phaseIdx: 3,
      label: 'PLACE',
      duration: 0.65,
      curve: new THREE.CatmullRomCurve3([impactPt.clone(), recoilPt.clone(), home.clone()]),
      gripFrom: 0.16,
      gripTo: 0.92
    });
    addTrajectoryTube(trajGroup, [pickPos.clone(), new THREE.Vector3(pickPos.x, 0.082, pickPos.z), impactPt.clone()], trajColor, 0.0032, 0.9);
  } else {
    const liftPts = [
      pickPos.clone(),
      new THREE.Vector3(pickPos.x, liftH, pickPos.z),
      ...transitPts,
      hoverPlace.clone()
    ];
    stages.push({
      phaseIdx: 2,
      label: 'LIFT',
      duration: 1.15,
      curve: new THREE.CatmullRomCurve3(liftPts),
      gripFrom: 0.16,
      gripTo: 0.16
    });
    stages.push({
      phaseIdx: 3,
      label: 'PLACE',
      duration: 0.78,
      curve: new THREE.CatmullRomCurve3([hoverPlace.clone(), placePos.clone()]),
      gripFrom: 0.16,
      gripTo: 0.16,
      onEnd: () => releaseObject(objKey, placePos.clone(), dropTilt)
    });
    stages.push({
      phaseIdx: 3,
      label: 'PLACE',
      duration: 0.65,
      curve: new THREE.CatmullRomCurve3([
        placePos.clone(),
        new THREE.Vector3(placePos.x, placePos.y + 0.085, placePos.z),
        home.clone()
      ]),
      gripFrom: 0.92,
      gripTo: 0.92
    });
    addTrajectoryTube(trajGroup, [...liftPts, placePos.clone()], trajColor, 0.0032, 0.9);
  }
  return stages;
}

function buildPolicyPlan(rule, shots) {
  clearGroup(trajGroup);
  const trajColor = shots === 0 ? 0xf87171 : shots === 1 ? 0x38bdf8 : 0xa9ec70;
  const stages = [];

  if (rule === 'color-invert') {
    const redPick = OBJECT_SPECS.red.home.clone().add(new THREE.Vector3(0, 0.006, 0));
    const bluePick = OBJECT_SPECS.blue.home.clone().add(new THREE.Vector3(0, 0.006, 0));
    const clearH = obstacleEnabled ? 0.21 : 0.13;

    if (shots === 0) {
      // Base prior: puts Red Cube into WRONG bin (Zone A)
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: 0.125,
        transitPts: [new THREE.Vector3(0.18, 0.125, -0.115)],
        placePos: new THREE.Vector3(ZONE_A_POS.x, OBJECT_SPECS.red.halfH + 0.003, ZONE_A_POS.z),
        trajColor
      }));
    } else if (shots === 1) {
      // Partial adaptation: Red -> Zone B with slight wobble/edge placement
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: clearH,
        transitPts: [
          new THREE.Vector3(0.195, clearH + 0.015, 0.01),
          new THREE.Vector3(0.165, clearH - 0.01, 0.105)
        ],
        placePos: new THREE.Vector3(ZONE_B_POS.x + 0.022, OBJECT_SPECS.red.halfH + 0.003, ZONE_B_POS.z - 0.022),
        dropTilt: 0.08,
        trajColor
      }));
    } else {
      // 2-Shot / 3-Shot: Full rule — Red -> Zone B AND Blue -> Zone A!
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: clearH,
        transitPts: [
          new THREE.Vector3(0.19, clearH + 0.01, 0.02),
          new THREE.Vector3(0.16, clearH, 0.10)
        ],
        placePos: new THREE.Vector3(ZONE_B_POS.x, OBJECT_SPECS.red.halfH + 0.003, ZONE_B_POS.z),
        trajColor
      }));
      stages.push(...buildPickPlaceStages({
        objKey: 'blue',
        pickPos: bluePick,
        liftH: 0.135,
        transitPts: [
          new THREE.Vector3(0.19, 0.145, -0.02),
          new THREE.Vector3(0.16, 0.135, -0.105)
        ],
        placePos: new THREE.Vector3(ZONE_A_POS.x, OBJECT_SPECS.blue.halfH + 0.003, ZONE_A_POS.z),
        trajColor
      }));
    }
  } else if (rule === 'high-arc') {
    const redPick = OBJECT_SPECS.red.home.clone().add(new THREE.Vector3(0, 0.006, 0));
    if (shots === 0) {
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: 0.085,
        transitPts: [],
        placePos: new THREE.Vector3(ZONE_B_POS.x, OBJECT_SPECS.red.halfH + 0.003, ZONE_B_POS.z),
        clipObstacle: obstacleEnabled,
        trajColor
      }));
    } else if (shots === 1) {
      // Narrowly skims obstacle top
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: 0.162,
        transitPts: [
          new THREE.Vector3(0.192, 0.166, 0.02),
          new THREE.Vector3(OBSTACLE_POS.x, 0.168, OBSTACLE_POS.z),
          new THREE.Vector3(0.155, 0.155, 0.13)
        ],
        placePos: new THREE.Vector3(ZONE_B_POS.x + 0.014, OBJECT_SPECS.red.halfH + 0.003, ZONE_B_POS.z - 0.012),
        trajColor
      }));
    } else {
      // Smooth high-clearance parabolic arc well above pylon (y = 0.22m)
      stages.push(...buildPickPlaceStages({
        objKey: 'red',
        pickPos: redPick,
        liftH: 0.215,
        transitPts: [
          new THREE.Vector3(0.195, 0.22, 0.015),
          new THREE.Vector3(OBSTACLE_POS.x, 0.225, OBSTACLE_POS.z),
          new THREE.Vector3(0.155, 0.195, 0.135)
        ],
        placePos: new THREE.Vector3(ZONE_B_POS.x, OBJECT_SPECS.red.halfH + 0.003, ZONE_B_POS.z),
        trajColor
      }));
    }
  } else if (rule === 'height-stack') {
    const greenPick = OBJECT_SPECS.green.home.clone().add(new THREE.Vector3(0, 0.008, 0));
    const redTop = new THREE.Vector3(
      OBJECT_SPECS.red.home.x,
      OBJECT_SPECS.red.halfH * 2 + OBJECT_SPECS.green.halfH,
      OBJECT_SPECS.red.home.z
    );
    if (shots === 0) {
      // Base prior wrongly sorts Green Cylinder into Zone A instead of stacking
      stages.push(...buildPickPlaceStages({
        objKey: 'green',
        pickPos: greenPick,
        liftH: 0.13,
        transitPts: [new THREE.Vector3(0.185, 0.13, -0.095)],
        placePos: new THREE.Vector3(ZONE_A_POS.x, OBJECT_SPECS.green.halfH + 0.003, ZONE_A_POS.z),
        trajColor
      }));
    } else if (shots === 1) {
      // Partial adaptation: slightly off-center stack with minor lean
      stages.push(...buildPickPlaceStages({
        objKey: 'green',
        pickPos: greenPick,
        liftH: 0.135,
        transitPts: [new THREE.Vector3(0.225, 0.135, -0.032)],
        placePos: redTop.clone().add(new THREE.Vector3(0.009, 0.0, 0.006)),
        dropTilt: 0.14,
        trajColor
      }));
    } else {
      // 2-Shot / 3-Shot: Crisp centered vertical stack on top of Red Cube!
      stages.push(...buildPickPlaceStages({
        objKey: 'green',
        pickPos: greenPick,
        liftH: 0.14,
        transitPts: [
          new THREE.Vector3(0.228, 0.14, -0.028),
          new THREE.Vector3(redTop.x, 0.125, redTop.z)
        ],
        placePos: redTop,
        dropTilt: 0,
        trajColor
      }));
    }
  }

  return stages;
}

// --- Object Grasp / Release Helpers ---
let carriedKey = null;

function attachObject(key) {
  if (!objects[key]) return;
  carriedKey = key;
  objects[key].carried = true;
}

function releaseObject(key, finalPos, tilt = 0) {
  const obj = objects[key];
  if (!obj) return;
  obj.carried = false;
  if (carriedKey === key) carriedKey = null;
  obj.mesh.position.copy(finalPos);
  obj.mesh.rotation.set(tilt, 0, tilt * 0.7);
}

function resetObjects() {
  carriedKey = null;
  for (const obj of Object.values(objects)) {
    obj.carried = false;
    obj.mesh.position.copy(obj.spec.home);
    obj.mesh.rotation.set(0, 0, 0);
  }
}

// --- UI Sync & Context Window Rendering ---
function updateContextUI() {
  const ruleData = RULES[currentRule];
  const stat = ruleData.stats[contextShots];

  if (modePill) modePill.textContent = `${contextShots}-SHOT`;
  if (ctxTokensEl) ctxTokensEl.textContent = `${contextShots} SHOTS · ${contextShots * 256} TOKENS`;
  if ($('m-conf')) $('m-conf').textContent = `${stat.conf}%`;
  if ($('m-acc')) $('m-acc').textContent = `${stat.acc}%`;
  if ($('m-grad')) $('m-grad').textContent = '0 (Frozen)';

  const addBtn = $('add-demo');
  if (addBtn) {
    if (contextShots < 3) {
      addBtn.textContent = `加入示範到 Context (${contextShots} → ${contextShots + 1} Shot${contextShots + 1 > 1 ? 's' : ''})`;
      addBtn.disabled = false;
    } else {
      addBtn.textContent = 'Context 已滿 (3 / 3 Shots)';
      addBtn.disabled = true;
    }
  }

  document.querySelectorAll('.shot-btn').forEach(btn => {
    btn.classList.toggle('is-active', Number(btn.dataset.shots) === contextShots);
  });
  document.querySelectorAll('.rule-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.rule === currentRule);
  });

  const slots = document.querySelectorAll('.demo-slot');
  slots.forEach((slot, idx) => {
    const filled = idx < contextShots;
    slot.classList.toggle('filled', filled);
    const demo = ruleData.demos[idx];
    const descEl = slot.querySelector('.demo-slot-desc');
    const wEl = slot.querySelector('.slot-w');
    const fillEl = slot.querySelector('.demo-attn-fill');
    if (filled && demo) {
      if (descEl) descEl.textContent = demo.desc;
      if (wEl) wEl.textContent = `${demo.tokens} tok`;
    } else {
      if (descEl) descEl.textContent = '尚未放入示範軌跡';
      if (wEl) wEl.textContent = 'EMPTY';
      if (fillEl) fillEl.style.width = '0%';
      slot.classList.remove('active-attn');
    }
  });

  if (!policyRunner) {
    if (outcomeBanner) {
      outcomeBanner.className = 'outcome-banner';
      outcomeBanner.textContent = `${contextShots}-SHOT · 預期信心度 ${stat.conf}%（點擊執行推論）`;
    }
    if ($('m-result')) $('m-result').textContent = '待推論';
  }

  buildContextGhostTrajectories();
}

function setRule(ruleId) {
  if (!RULES[ruleId]) return;
  policyRunner = null;
  currentPhaseIdx = -1;
  currentRule = ruleId;
  obstacleEnabled = RULES[ruleId].autoObstacle;
  if (obstacleCheckbox) obstacleCheckbox.checked = obstacleEnabled;
  obstacleGroup.visible = obstacleEnabled;
  resetObjects();
  clearGroup(trajGroup);
  updateContextUI();
  if (statusEl) statusEl.textContent = `已切換規則：${RULES[ruleId].name}（${RULES[ruleId].short}）`;
}

function setShots(n) {
  contextShots = clamp(n, 0, 3);
  updateContextUI();
  if (statusEl) {
    statusEl.textContent = contextShots === 0
      ? 'Context 為空（0-Shot）：策略僅依賴預訓練先驗，零梯度更新'
      : `已載入 ${contextShots} 筆示範到 Context Window（${contextShots * 256} tokens · 權重更新 = 0）`;
  }
}

function runPolicy() {
  if (!robotReady) return;
  resetObjects();
  const stages = buildPolicyPlan(currentRule, contextShots);
  policyRunner = {
    stages,
    idx: 0,
    t: 0,
    rule: currentRule,
    shots: contextShots
  };
  currentPhaseIdx = stages[0]?.phaseIdx ?? 0;
  const stat = RULES[currentRule].stats[contextShots];
  if (simDot) {
    simDot.className = 'hud-dot live';
  }
  if (outcomeBanner) {
    outcomeBanner.className = 'outcome-banner';
    outcomeBanner.textContent = `推論中 · ${contextShots}-SHOT · 信心度 ${stat.conf}%`;
  }
  if (statusEl) {
    statusEl.textContent = `執行 ${contextShots}-Shot 推論（${RULES[currentRule].name}）… 權重更新 Δθ = 0`;
  }
}

// --- Live Cross-Attention Canvas Visualizer (#attn-canvas) ---
function drawAttentionVisualizer(now) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = attnCanvas.clientWidth || 320;
  const cssH = attnCanvas.clientHeight || 186;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (attnCanvas.width !== targetW || attnCanvas.height !== targetH) {
    attnCanvas.width = targetW;
    attnCanvas.height = targetH;
  }

  const ctx = attnCtx;
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  // Subtle background grid
  ctx.fillStyle = '#081018';
  ctx.fillRect(0, 0, cssW, cssH);

  const profile = ATTN_PROFILES[contextShots];
  const activeCol = currentPhaseIdx >= 0 ? currentPhaseIdx : Math.floor((now / 1400) % 4);

  // Smoothly interpolate live attention vector toward active phase column
  const targetWVec = [0, 0, 0, 0];
  let sum = 0;
  for (let r = 0; r < 4; r++) {
    const jitter = policyRunner ? Math.sin(now * 0.008 + r * 1.9) * 0.025 : 0;
    const base = profile[r][activeCol];
    targetWVec[r] = base > 0 ? clamp(base + jitter, 0.01, 0.99) : 0;
    sum += targetWVec[r];
  }
  for (let r = 0; r < 4; r++) {
    const norm = sum > 0 ? targetWVec[r] / sum : 0;
    attnDisplayed[r] = lerp(attnDisplayed[r], norm, 0.16);
  }

  // Sync bottom Context Slot bars
  const slots = document.querySelectorAll('.demo-slot');
  let maxDemoIdx = -1;
  let maxDemoVal = 0.15;
  for (let d = 0; d < 3; d++) {
    if (d < contextShots && attnDisplayed[d + 1] > maxDemoVal) {
      maxDemoVal = attnDisplayed[d + 1];
      maxDemoIdx = d;
    }
  }
  slots.forEach((slot, d) => {
    const filled = d < contextShots;
    const wVal = filled ? attnDisplayed[d + 1] : 0;
    const fillEl = slot.querySelector('.demo-attn-fill');
    if (fillEl) fillEl.style.width = `${Math.round(wVal * 100)}%`;
    slot.classList.toggle('active-attn', filled && d === maxDemoIdx && Boolean(policyRunner));
  });

  if (attnPhaseLbl) {
    attnPhaseLbl.textContent = currentPhaseIdx >= 0 ? PHASE_NAMES[currentPhaseIdx] : 'STANDBY';
  }
  if (phaseHud) {
    phaseHud.textContent = currentPhaseIdx >= 0 ? `PHASE · ${PHASE_NAMES[currentPhaseIdx]}` : 'PHASE · IDLE';
  }

  // --- Left: Live Bar Chart (Prior + Demo #1..#3) ---
  const rowLabels = ['Base Prior', 'Demo #1', 'Demo #2', 'Demo #3'];
  const rowColors = ['#94a3b8', '#38bdf8', '#22d3ee', '#a9ec70'];
  const padX = 10;
  const barSectionW = Math.floor(cssW * 0.52);

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#93a7b8';
  ctx.fillText('LIVE WEIGHTS', padX, 16);

  for (let r = 0; r < 4; r++) {
    const y = 26 + r * 36;
    const isEmpty = r > contextShots;
    const val = attnDisplayed[r];

    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = isEmpty ? 'rgba(147,167,184,0.38)' : '#eef4f8';
    ctx.fillText(rowLabels[r], padX, y + 9);

    ctx.textAlign = 'right';
    ctx.fillStyle = isEmpty ? 'rgba(147,167,184,0.35)' : rowColors[r];
    ctx.fillText(isEmpty ? 'EMPTY' : `${Math.round(val * 100)}%`, barSectionW - 6, y + 9);
    ctx.textAlign = 'left';

    const trackX = padX;
    const trackY = y + 15;
    const trackW = barSectionW - padX - 6;
    const trackH = 10;

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 4);
    ctx.fill();

    if (!isEmpty && val > 0.005) {
      const grad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
      grad.addColorStop(0, r === 0 ? '#64748b' : '#38bdf8');
      grad.addColorStop(1, rowColors[r]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(trackX, trackY, Math.max(4, trackW * val), trackH, 4);
      ctx.fill();
    }
  }

  // --- Right: 4-Phase × 4-Source Cross-Attention Heatmap ---
  const mapX = barSectionW + 8;
  const mapW = cssW - mapX - 10;
  const colW = mapW / 4;

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#93a7b8';
  ctx.fillText('PHASE HEATMAP', mapX, 16);

  for (let c = 0; c < 4; c++) {
    const cx = mapX + c * colW;
    const isActive = c === activeCol;

    // Active column highlight
    if (isActive) {
      ctx.fillStyle = policyRunner ? 'rgba(169, 236, 112, 0.08)' : 'rgba(56, 189, 248, 0.06)';
      ctx.fillRect(cx + 1, 22, colW - 2, 142);
    }

    for (let r = 0; r < 4; r++) {
      const cy = 28 + r * 36;
      const cellH = 26;
      const isEmpty = r > contextShots;
      const w = profile[r][c];

      if (isEmpty) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
      } else if (r === 0) {
        ctx.fillStyle = `rgba(148, 163, 184, ${0.12 + w * 0.72})`;
      } else {
        const g = Math.round(180 + w * 56);
        const b = Math.round(248 - w * 136);
        ctx.fillStyle = `rgba(56, ${g}, ${b}, ${0.12 + w * 0.82})`;
      }
      ctx.beginPath();
      ctx.roundRect(cx + 3, cy, colW - 6, cellH, 4);
      ctx.fill();

      if (isActive && !isEmpty && w > 0.25) {
        ctx.strokeStyle = policyRunner ? 'rgba(169, 236, 112, 0.8)' : 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    ctx.font = '600 9.5px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isActive ? '#a9ec70' : '#93a7b8';
    ctx.fillText(PHASE_LABELS_ZH[c], cx + colW / 2, 177);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}

// --- Camera & Event Handlers ---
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

document.querySelectorAll('.rule-btn').forEach(btn => {
  btn.addEventListener('click', () => setRule(btn.dataset.rule));
});

document.querySelectorAll('.shot-btn').forEach(btn => {
  btn.addEventListener('click', () => setShots(Number(btn.dataset.shots)));
});

$('add-demo').addEventListener('click', () => {
  if (contextShots < 3) setShots(contextShots + 1);
});

$('clear-ctx').addEventListener('click', () => {
  setShots(0);
});

$('run').addEventListener('click', runPolicy);

$('reset').addEventListener('click', () => {
  policyRunner = null;
  currentPhaseIdx = -1;
  obstacleFlash = 0;
  resetObjects();
  clearGroup(trajGroup);
  for (let i = 0; i < 6; i++) currentQ[i] = READY_Q[i];
  setJointAngles(currentQ);
  updateContextUI();
  animateCameraTo('iso');
  if (statusEl) statusEl.textContent = '場景與 SO-101 姿態已重置';
});

if (obstacleCheckbox) {
  obstacleCheckbox.addEventListener('change', () => {
    obstacleEnabled = obstacleCheckbox.checked;
    obstacleGroup.visible = obstacleEnabled;
    if (statusEl) {
      statusEl.textContent = obstacleEnabled ? '已啟用中央動態障礙柱' : '已隱藏中央動態障礙柱';
    }
  });
}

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

// --- Main Animation Loop ---
const _carriedPos = new THREE.Vector3();

function frame(now) {
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;

  // Camera preset smoothing
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Obstacle flash decay & gentle shake on collision
  if (obstacleFlash > 0) {
    obstacleFlash = Math.max(0, obstacleFlash - dt * 1.4);
    pylonMat.color.setHex(obstacleFlash > 0.15 ? 0xf87171 : 0xf59e0b);
    pylonMat.emissive.setHex(obstacleFlash > 0.15 ? 0xdc2626 : 0xd97706);
    pylonMat.emissiveIntensity = 0.35 + obstacleFlash * 1.4;
    pylonBeaconMat.color.setHex(obstacleFlash > 0.15 ? 0xfca5a5 : 0xfbbf24);
    obstacleGroup.position.x = OBSTACLE_POS.x + Math.sin(now * 0.06) * 0.004 * obstacleFlash;
  } else {
    obstacleGroup.position.x = OBSTACLE_POS.x;
  }

  // Policy rollout execution
  if (policyRunner && robotReady) {
    const stage = policyRunner.stages[policyRunner.idx];
    if (stage) {
      currentPhaseIdx = stage.phaseIdx;
      policyRunner.t += dt / stage.duration;
      const u = clamp(policyRunner.t, 0, 1);
      const eased = easeInOutCubic(u);

      const targetPt = stage.curve.getPoint(eased);
      const gripAngle = lerp(stage.gripFrom, stage.gripTo, eased);
      const nextQ = solveIK(targetPt, gripAngle, 10, currentQ);
      for (let i = 0; i < 6; i++) currentQ[i] = lerp(currentQ[i], nextQ[i], 0.65);
      setJointAngles(currentQ);

      if (policyRunner.t >= 1) {
        if (stage.onEnd) stage.onEnd();
        policyRunner.idx++;
        policyRunner.t = 0;
        if (policyRunner.idx >= policyRunner.stages.length) {
          const stat = RULES[policyRunner.rule].stats[policyRunner.shots];
          if (outcomeBanner) {
            outcomeBanner.className = `outcome-banner ${stat.cls}`;
            outcomeBanner.textContent = stat.badge;
          }
          if ($('m-result')) $('m-result').textContent = stat.outcome;
          if (simDot) {
            simDot.className = `hud-dot ${stat.cls === 'ok' ? 'live' : stat.cls === 'partial' ? 'warn' : 'fail'}`;
          }
          if (statusEl) {
            statusEl.textContent = `推論完成：${stat.outcome}（權重更新 Δθ = 0）`;
          }
          policyRunner = null;
          currentPhaseIdx = -1;
        }
      }
    }
  } else if (robotReady) {
    // Subtle idle breathing on ready pose
    const breathe = Math.sin(now * 0.0016) * 0.02;
    const idleQ = [
      READY_Q[0],
      READY_Q[1] + breathe,
      READY_Q[2] - breathe * 0.7,
      READY_Q[3],
      READY_Q[4],
      READY_Q[5]
    ];
    for (let i = 0; i < 6; i++) currentQ[i] = lerp(currentQ[i], idleQ[i], 0.05);
    setJointAngles(currentQ);
  }

  // Keep carried object locked to gripper pinch center
  if (carriedKey && eeMarker && objects[carriedKey]) {
    worldGroup.updateMatrixWorld(true);
    eeMarker.getWorldPosition(_carriedPos);
    objects[carriedKey].mesh.position.copy(_carriedPos);
  }

  // Gentle pulse on target bin pads
  const pulse = 0.20 + Math.sin(now * 0.003) * 0.05;
  zoneA.padMat.emissiveIntensity = pulse;
  zoneB.padMat.emissiveIntensity = pulse;

  // FPS HUD update
  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5 && robotReady) {
    fpsValue = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
    if (simHud) simHud.textContent = `LIVE · ${fpsValue} FPS · SO-101 STL`;
  }

  drawAttentionVisualizer(now);
  orbit.update();
  renderer.render(threeScene, camera);
  requestAnimationFrame(frame);
}

// --- Boot Official SO-101 STL Scene ---
(async function boot() {
  updateContextUI();
  const overlay = $('scene-overlay');
  try {
    const count = await loadOfficialSO101();
    robotReady = true;
    if (overlay) overlay.hidden = true;
    if (simDot) simDot.classList.add('live');
    if (simHud) simHud.textContent = 'LIVE · 60 FPS · SO-101 STL';
    if (statusEl) statusEl.textContent = `原廠 SO-101 載入完成（${count} 組 STL 網格）· 可直接點「執行推論」或加入示範`;
  } catch (err) {
    buildFallbackSO101();
    robotReady = true;
    if (overlay) overlay.hidden = true;
    if (simDot) simDot.classList.add('warn');
    if (simHud) simHud.textContent = 'LIVE · PROXY SO-101';
    if (statusEl) statusEl.textContent = `離線模式：已切換內建 SO-101 運動學代理模型（${err.message}）`;
  }
})();

requestAnimationFrame(frame);
addEventListener('pagehide', () => {
  clearGroup(trajGroup);
  clearGroup(contextGhostGroup);
  envRT.dispose();
  renderer.dispose();
});
