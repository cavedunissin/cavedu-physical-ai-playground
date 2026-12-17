import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG2RAD = Math.PI / 180;

const CAMERA_VIEWS = {
  iso:   { pos: [1.18, 0.92, 1.32], target: [0.04, 0.24, 0.02] },
  front: { pos: [0.02, 0.56, 1.58], target: [0.02, 0.24, 0.0] },
  top:   { pos: [0.02, 1.62, 0.36], target: [0.02, 0.10, 0.0] }
};

// --- Three.js Dark PBR Studio Scene ---
const scene = new T.Scene();
scene.background = new T.Color(0x0b121b);
scene.fog = new T.FogExp2(0x0b121b, 0.14);

const cam = new T.PerspectiveCamera(42, 1, 0.03, 40);
cam.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$('scene').append(renderer.domElement);

// Studio IBL
const pmrem = new T.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

let camAnim = null;
const controls = new OrbitControls(cam, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(...CAMERA_VIEWS.iso.target);
controls.minDistance = 0.45;
controls.maxDistance = 3.8;
controls.maxPolarAngle = Math.PI * 0.49;
controls.addEventListener('start', () => { camAnim = null; });
controls.update();

// Studio 3-point lighting
scene.add(new T.HemisphereLight(0xe0f2fe, 0x162230, 0.8));

const keyLight = new T.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(1.6, 2.8, 1.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 8;
const sb = 1.4;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

const rimLight = new T.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(-1.8, 1.4, -1.6);
scene.add(rimLight);

const fillLight = new T.DirectionalLight(0xcbd5e1, 0.5);
fillLight.position.set(-1.2, 1.0, 1.5);
scene.add(fillLight);

// --- Workbench & Workspace ---
const floor = new T.Mesh(
  new T.PlaneGeometry(10, 10),
  new T.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

const grid = new T.GridHelper(3.2, 32, 0x2c465c, 0x162634);
grid.position.y = -0.001;
grid.material.transparent = true;
grid.material.opacity = 0.52;
scene.add(grid);

// Tabletop workspace mat
const matMesh = new T.Mesh(
  new T.BoxGeometry(1.38, 0.012, 0.92),
  new T.MeshStandardMaterial({ color: 0x13202e, roughness: 0.72, metalness: 0.25 })
);
matMesh.position.set(0.02, -0.006, 0);
matMesh.receiveShadow = true;
scene.add(matMesh);

// Target Tray on right side
const TRAY_POS = new T.Vector3(0.32, 0.0, 0.0);
const trayGroup = new T.Group();
trayGroup.position.copy(TRAY_POS);
scene.add(trayGroup);

const trayMat = new T.MeshStandardMaterial({ color: 0x1e2c3b, roughness: 0.48, metalness: 0.52 });
const trayBase = new T.Mesh(new T.BoxGeometry(0.34, 0.014, 0.34), trayMat);
trayBase.position.y = 0.007;
trayBase.receiveShadow = true;
trayBase.castShadow = true;
trayGroup.add(trayBase);

const wallSpec = [
  [0.34, 0.036, 0.014, 0, 0.022, 0.163],
  [0.34, 0.036, 0.014, 0, 0.022, -0.163],
  [0.014, 0.036, 0.312, 0.163, 0.022, 0],
  [0.014, 0.036, 0.312, -0.163, 0.022, 0]
];
for (const [w, h, d, x, y, z] of wallSpec) {
  const wall = new T.Mesh(new T.BoxGeometry(w, h, d), trayMat);
  wall.position.set(x, y, z);
  wall.castShadow = true;
  wall.receiveShadow = true;
  trayGroup.add(wall);
}

const trayAccentMat = new T.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.45, side: T.DoubleSide });
const trayAccent = new T.Mesh(
  new T.RingGeometry(0.11, 0.128, 48),
  trayAccentMat
);
trayAccent.rotation.x = -Math.PI / 2;
trayAccent.position.y = 0.0155;
trayGroup.add(trayAccent);

// Handedness toggle (Right / Left hand UMI gripper orientation & X-mapping)
let handedness = 'right';
const handToggleBtn = $('handedness-toggle');
if (handToggleBtn) {
  handToggleBtn.addEventListener('click', () => {
    handedness = handedness === 'right' ? 'left' : 'right';
    wristStrap.scale.x = handedness === 'left' ? -1.0 : 1.0;
    handToggleBtn.textContent = handedness === 'left' ? '🖐️ 左手模式' : '🖐️ 右手模式';
    if ($('camstatus')) {
      $('camstatus').textContent = handedness === 'left'
        ? '已切換為左手慣用手（X 軸鏡像＋腕帶左側配置）'
        : '已切換為右手慣用手（預設右側配置）';
    }
  });
}

// Pickup zone subtle ring on left
const pickupRing = new T.Mesh(
  new T.RingGeometry(0.14, 0.156, 48),
  new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: T.DoubleSide })
);
pickupRing.rotation.x = -Math.PI / 2;
pickupRing.position.set(-0.22, 0.002, 0.0);
scene.add(pickupRing);

// --- Pickable Objects ---
const pickables = [];

function createPickable(id, label, geo, color, initPos, halfH, radius) {
  const mesh = new T.Mesh(
    geo,
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.25,
      clearcoatRoughness: 0.28
    })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.position.copy(initPos);
  scene.add(mesh);
  const item = {
    id,
    label,
    mesh,
    initPos: initPos.clone(),
    halfH,
    radius,
    velY: 0,
    held: false
  };
  pickables.push(item);
  return item;
}

createPickable(
  'orange_cube',
  '橘色方塊',
  new T.BoxGeometry(0.068, 0.068, 0.068),
  0xf97316,
  new T.Vector3(-0.22, 0.034, 0.0),
  0.034,
  0.038
);
createPickable(
  'cyan_cyl',
  '青色圓柱',
  new T.CylinderGeometry(0.032, 0.032, 0.084, 24),
  0x22d3ee,
  new T.Vector3(-0.18, 0.042, 0.16),
  0.042,
  0.034
);

// --- Procedural ArUco Marker CanvasTexture (4x4 bits + black border + white margin) ---
const ARUCO_BITS = {
  0: [
    [1, 0, 1, 1],
    [0, 1, 0, 1],
    [0, 0, 1, 1],
    [1, 1, 0, 0]
  ],
  1: [
    [0, 1, 1, 0],
    [1, 0, 1, 1],
    [1, 1, 0, 0],
    [0, 1, 0, 1]
  ],
  2: [
    [1, 1, 0, 1],
    [0, 0, 1, 0],
    [1, 0, 1, 1],
    [0, 1, 1, 0]
  ]
};

function makeArUcoTexture(id) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  // White quiet-zone border
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);
  // Outer black 6x6 ArUco border
  const margin = 12;
  const cell = (size - margin * 2) / 6;
  ctx.fillStyle = '#090d12';
  ctx.fillRect(margin, margin, size - margin * 2, size - margin * 2);
  // Inner 4x4 bit pattern
  const bits = ARUCO_BITS[id] || ARUCO_BITS[0];
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = bits[r][col] ? '#f8fafc' : '#090d12';
      ctx.fillRect(
        margin + (col + 1) * cell,
        margin + (r + 1) * cell,
        cell + 0.5,
        cell + 0.5
      );
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.magFilter = T.NearestFilter;
  return tex;
}

// --- Coiled Helix Return Spring Geometry ---
class HelixCurve extends T.Curve {
  constructor(radius = 0.011, turns = 9, length = 1.0) {
    super();
    this.radius = radius;
    this.turns = turns;
    this.length = length;
  }
  getPoint(t) {
    const ang = t * this.turns * Math.PI * 2;
    const x = (t - 0.5) * this.length;
    const y = Math.cos(ang) * this.radius;
    const z = Math.sin(ang) * this.radius;
    return new T.Vector3(x, y, z);
  }
}

// --- Build Authentic Stanford/REAL Lab UMI Handheld Gripper ---
function enableShadows(obj) {
  obj.traverse(ch => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });
}

const umiRoot = new T.Group();
scene.add(umiRoot);

const matBlackPLA = new T.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.52, metalness: 0.14 });
const matDarkCharcoal = new T.MeshStandardMaterial({ color: 0x141920, roughness: 0.62, metalness: 0.20 });
const matSteel = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.86 });
const matYellowTPU = new T.MeshPhysicalMaterial({
  color: 0xf2c529,
  roughness: 0.36,
  metalness: 0.06,
  clearcoat: 0.24,
  clearcoatRoughness: 0.32
});
const matGripPad = new T.MeshStandardMaterial({ color: 0x161a20, roughness: 0.92, metalness: 0.04 });
const matStrap = new T.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.78, metalness: 0.02 });
const matLensGlass = new T.MeshPhysicalMaterial({
  color: 0x0b1a2e,
  roughness: 0.06,
  metalness: 0.12,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05
});
const matRecLed = new T.MeshStandardMaterial({
  color: 0xef4444,
  emissive: 0xef4444,
  emissiveIntensity: 0.25,
  roughness: 0.2
});

// 1. Center Black 3D-Printed Parallel-Jaw Body (behind TCP at z = +0.16..+0.25)
const mainBody = new T.Mesh(new T.BoxGeometry(0.145, 0.064, 0.072), matBlackPLA);
mainBody.position.set(0, 0.012, 0.195);
umiRoot.add(mainBody);

// Twin stainless steel linear guide rails
for (const yOff of [-0.012, 0.026]) {
  const rail = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 0.185, 14), matSteel);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, yOff, 0.162);
  umiRoot.add(rail);
}

// 2. Coiled Helix Return Spring between the jaws (scales dynamically along X!)
const springGeo = new T.TubeGeometry(new HelixCurve(0.010, 9.5, 1.0), 110, 0.0022, 8, false);
const coilSpring = new T.Mesh(springGeo, matSteel);
coilSpring.position.set(0, 0.008, 0.144);
umiRoot.add(coilSpring);

// 3. Ergonomic Pistol-Grip Handle + Squeeze Trigger + White Wrist Strap
const handleUpper = new T.Mesh(new T.BoxGeometry(0.042, 0.052, 0.088), matBlackPLA);
handleUpper.position.set(0, 0.004, 0.268);
umiRoot.add(handleUpper);

const pistolGrip = new T.Mesh(new T.CylinderGeometry(0.020, 0.023, 0.155, 16), matDarkCharcoal);
pistolGrip.position.set(0, -0.076, 0.305);
pistolGrip.rotation.x = 0.26;
umiRoot.add(pistolGrip);

const triggerPivot = new T.Group();
triggerPivot.position.set(0, -0.015, 0.262);
umiRoot.add(triggerPivot);
const triggerBar = new T.Mesh(new T.BoxGeometry(0.018, 0.076, 0.016), matYellowTPU);
triggerBar.position.set(0, -0.036, -0.012);
triggerBar.rotation.x = -0.18;
triggerPivot.add(triggerBar);

// White woven wrist strap hanging from bottom of handle
const strapCurve = new T.CatmullRomCurve3([
  new T.Vector3(0.008, -0.148, 0.322),
  new T.Vector3(0.042, -0.205, 0.365),
  new T.Vector3(0.015, -0.245, 0.412),
  new T.Vector3(-0.032, -0.215, 0.375),
  new T.Vector3(-0.008, -0.148, 0.322)
]);
const wristStrap = new T.Mesh(new T.TubeGeometry(strapCurve, 36, 0.0075, 8, false), matStrap);
wristStrap.scale.set(1.0, 1.0, 0.72);
umiRoot.add(wristStrap);

// 4. Top-Mounted Fisheye Action Camera (GoPro-style) + Bracket
const camMount = new T.Mesh(new T.BoxGeometry(0.048, 0.056, 0.044), matBlackPLA);
camMount.position.set(0, 0.072, 0.198);
umiRoot.add(camMount);

const camUnit = new T.Group();
camUnit.position.set(0, 0.118, 0.182);
camUnit.rotation.x = -0.44; // Angled downward to frame jaws, ArUco markers, and tabletop!
umiRoot.add(camUnit);

const camChassis = new T.Mesh(new T.BoxGeometry(0.088, 0.062, 0.042), matDarkCharcoal);
camUnit.add(camChassis);

const lensBezel = new T.Mesh(new T.CylinderGeometry(0.022, 0.024, 0.018, 24), matBlackPLA);
lensBezel.rotation.x = Math.PI / 2;
lensBezel.position.set(-0.016, 0.004, -0.026);
camUnit.add(lensBezel);

const lensRing = new T.Mesh(new T.TorusGeometry(0.021, 0.0022, 10, 28), matSteel);
lensRing.position.set(-0.016, 0.004, -0.035);
camUnit.add(lensRing);

const fisheyeDome = new T.Mesh(new T.SphereGeometry(0.019, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), matLensGlass);
fisheyeDome.rotation.x = -Math.PI / 2;
fisheyeDome.position.set(-0.016, 0.004, -0.033);
camUnit.add(fisheyeDome);

const recLed = new T.Mesh(new T.SphereGeometry(0.0045, 10, 10), matRecLed);
recLed.position.set(0.028, 0.018, -0.022);
camUnit.add(recLed);

// Live 115-deg FOV Egocentric Wrist Camera mounted at the fisheye lens!
const wristCam = new T.PerspectiveCamera(115, 320 / 220, 0.035, 12);
wristCam.position.set(-0.016, 0.004, -0.042);
camUnit.add(wristCam);

// 5. Three Crisp ArUco Fiducial Markers (ID 0 on center body, ID 1 on left jaw, ID 2 on right jaw)
const arucoMarkers = [];

function createArUcoPlate(id, size = 0.028) {
  const plate = new T.Group();
  const backing = new T.Mesh(new T.BoxGeometry(size * 1.12, size * 1.12, 0.004), matBlackPLA);
  plate.add(backing);
  const face = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshStandardMaterial({ map: makeArUcoTexture(id), roughness: 0.45, metalness: 0.02 })
  );
  face.position.z = 0.0025;
  plate.add(face);

  // Store 4 local corners for real 3D->2D projection in wrist-cam overlay!
  const hs = size * 0.54;
  const corners = [
    new T.Vector3(-hs, hs, 0.003),
    new T.Vector3(hs, hs, 0.003),
    new T.Vector3(hs, -hs, 0.003),
    new T.Vector3(-hs, -hs, 0.003)
  ];
  arucoMarkers.push({ id, plate, corners });
  return plate;
}

// Center ArUco ID 0 mounted on front-top of center body, tilted slightly upward toward fisheye cam
const centerAruco = createArUcoPlate(0, 0.030);
centerAruco.position.set(0, 0.046, 0.145);
centerAruco.rotation.x = -Math.PI * 0.42;
umiRoot.add(centerAruco);

// 6. Left & Right Sliding Carriages + Contoured Yellow TPU Compliant Fingers + Black Textured Grip Pads
function buildUMIFinger(sign) {
  // sign = -1 (left), +1 (right)
  const jawGroup = new T.Group();
  umiRoot.add(jawGroup);

  // Black sliding carriage block on the twin rails
  const carriage = new T.Mesh(new T.BoxGeometry(0.034, 0.056, 0.052), matBlackPLA);
  carriage.position.set(sign * 0.017, 0.008, 0.158);
  jawGroup.add(carriage);

  // Contoured Yellow TPU Compliant Finger (extruded iconic Stanford UMI curved profile in X-Z plane)
  const shape = new T.Shape();
  // Local shape coords: x = outward width, y = forward extension toward -Z
  shape.moveTo(0.000, 0.000);
  shape.lineTo(0.026, 0.000);
  shape.quadraticCurveTo(0.038, 0.055, 0.022, 0.115);
  shape.quadraticCurveTo(0.016, 0.142, 0.014, 0.158);
  shape.lineTo(0.000, 0.158);
  shape.lineTo(0.000, 0.092);
  shape.quadraticCurveTo(0.006, 0.048, 0.000, 0.000);

  const fingerGeo = new T.ExtrudeGeometry(shape, {
    depth: 0.030,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.003,
    bevelSegments: 2
  });
  // Rotate so shape +Y points along -Z (forward to fingertip) and depth centers on Y
  fingerGeo.rotateX(-Math.PI / 2);
  fingerGeo.translate(0, -0.015, 0);
  if (sign === -1) {
    fingerGeo.scale(-1, 1, 1);
  }

  const yellowFinger = new T.Mesh(fingerGeo, matYellowTPU);
  yellowFinger.position.set(0, 0.004, 0.136);
  jawGroup.add(yellowFinger);

  // Black Textured Grip Pad on inner grasping face of fingertip (z = -0.020..+0.045)
  const pad = new T.Mesh(new T.BoxGeometry(0.007, 0.032, 0.066), matGripPad);
  pad.position.set(sign * 0.003, 0.004, 0.012);
  jawGroup.add(pad);

  // Subtle horizontal grip ridges on the black pad
  for (let r = 0; r < 5; r++) {
    const ridge = new T.Mesh(new T.BoxGeometry(0.003, 0.028, 0.004), matDarkCharcoal);
    ridge.position.set(-sign * 0.001, 0.004, -0.012 + r * 0.012);
    jawGroup.add(ridge);
  }

  // Left (ID 1) or Right (ID 2) ArUco marker on upper inner shoulder of jaw (visible to fisheye wrist-cam!)
  const markerId = sign === -1 ? 1 : 2;
  const jawAruco = createArUcoPlate(markerId, 0.024);
  jawAruco.position.set(sign * 0.016, 0.026, 0.088);
  jawAruco.rotation.set(-Math.PI * 0.36, -sign * 0.22, 0);
  jawGroup.add(jawAruco);

  return jawGroup;
}

const leftJaw = buildUMIFinger(-1);
const rightJaw = buildUMIFinger(1);
enableShadows(umiRoot);

// --- 3D Glowing SLAM 6-DoF Wrist Trajectory Ribbon ---
const MAX_TRAIL = 320;
const trailPositions = new Float32Array(MAX_TRAIL * 3);
const trailGeo = new T.BufferGeometry();
trailGeo.setAttribute('position', new T.BufferAttribute(trailPositions, 3));
trailGeo.setDrawRange(0, 0);
const trailLine = new T.Line(
  trailGeo,
  new T.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
);
scene.add(trailLine);

// Subtle glowing keyframe nodes along SLAM trajectory
const kfGeo = new T.SphereGeometry(0.0075, 8, 8);
const kfMat = new T.MeshBasicMaterial({ color: 0xa9ec70 });
const kfMesh = new T.InstancedMesh(kfGeo, kfMat, 64);
kfMesh.count = 0;
scene.add(kfMesh);
const kfDummy = new T.Object3D();

let trailPts = [];
function pushTrailPoint(pos) {
  if (trailPts.length > 0 && trailPts[trailPts.length - 1].distanceTo(pos) < 0.012) return;
  trailPts.push(pos.clone());
  if (trailPts.length > MAX_TRAIL) trailPts.shift();
  for (let i = 0; i < trailPts.length; i++) {
    trailPositions[i * 3] = trailPts[i].x;
    trailPositions[i * 3 + 1] = trailPts[i].y;
    trailPositions[i * 3 + 2] = trailPts[i].z;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.setDrawRange(0, trailPts.length);

  // Place keyframe dots every 6 trail samples
  let kCount = 0;
  for (let i = 0; i < trailPts.length && kCount < 64; i += 6) {
    kfDummy.position.copy(trailPts[i]);
    kfDummy.updateMatrix();
    kfMesh.setMatrixAt(kCount++, kfDummy.matrix);
  }
  kfMesh.count = kCount;
  kfMesh.instanceMatrix.needsUpdate = true;
}

function clearTrail() {
  trailPts = [];
  trailGeo.setDrawRange(0, 0);
  kfMesh.count = 0;
}

// --- UMI Pose, Grasp, Recorder & Replay State ---
const state = {
  x: -0.22,
  y: 0.34,
  z: 0.0,
  yaw: 0,
  pitch: -35,
  widthMm: 68,
  holding: null
};

let recording = false;
let replaying = false;
let episode = [];
let recStart = 0;
let lastRecSample = 0;
let replayIdx = 0;
let replayAcc = 0;

function syncSlidersFromState() {
  $('px').value = state.x.toFixed(2);
  $('py').value = state.y.toFixed(2);
  $('pz').value = state.z.toFixed(2);
  $('yaw').value = Math.round(state.yaw);
  $('pitch').value = Math.round(state.pitch);
  $('width').value = Math.round(state.widthMm);
  $('xv').value = state.x.toFixed(2);
  $('yv').value = state.y.toFixed(2);
  $('zv').value = state.z.toFixed(2);
  $('yawv').value = `${Math.round(state.yaw)}°`;
  $('pitchv').value = `${Math.round(state.pitch)}°`;
  $('wv').value = `${Math.round(state.widthMm)} mm`;
}

function syncStateFromSliders() {
  state.x = parseFloat($('px').value);
  state.y = parseFloat($('py').value);
  state.z = parseFloat($('pz').value);
  state.yaw = parseFloat($('yaw').value);
  state.pitch = parseFloat($('pitch').value);
  state.widthMm = parseFloat($('width').value);
  syncSlidersFromState();
}

for (const id of ['px', 'py', 'pz', 'yaw', 'pitch', 'width']) {
  $(id).addEventListener('input', () => {
    replaying = false;
    syncStateFromSliders();
  });
}

// Built-in UMI Pick-and-Place Demonstration Episode (used when clicking Replay with no custom recording)
function buildDemoEpisode() {
  const keyframes = [
    { t: 0.0, pos: [-0.22, 0.34, 0.00], rot: [-35, 0, 0], width_mm: 76 },
    { t: 0.9, pos: [-0.22, 0.10, 0.00], rot: [-45, 0, 0], width_mm: 76 },
    { t: 1.5, pos: [-0.22, 0.08, 0.00], rot: [-45, 0, 0], width_mm: 32 },
    { t: 2.3, pos: [-0.22, 0.34, 0.00], rot: [-35, 0, 0], width_mm: 32 },
    { t: 3.5, pos: [0.32, 0.34, 0.00], rot: [-35, 10, 0], width_mm: 32 },
    { t: 4.3, pos: [0.32, 0.11, 0.00], rot: [-45, 10, 0], width_mm: 32 },
    { t: 4.9, pos: [0.32, 0.11, 0.00], rot: [-45, 10, 0], width_mm: 76 },
    { t: 5.7, pos: [0.32, 0.34, 0.00], rot: [-35, 0, 0], width_mm: 76 }
  ];
  const frames = [];
  const fps = 30;
  const totalT = keyframes[keyframes.length - 1].t;
  for (let t = 0; t <= totalT; t += 1 / fps) {
    let k = 0;
    while (k < keyframes.length - 2 && keyframes[k + 1].t < t) k++;
    const a = keyframes[k];
    const b = keyframes[k + 1];
    const u = clamp((t - a.t) / Math.max(0.001, b.t - a.t), 0, 1);
    const s = u * u * (3 - 2 * u);
    frames.push({
      t: Number(t.toFixed(3)),
      pos: [
        a.pos[0] + (b.pos[0] - a.pos[0]) * s,
        a.pos[1] + (b.pos[1] - a.pos[1]) * s,
        a.pos[2] + (b.pos[2] - a.pos[2]) * s
      ],
      rot: [
        a.rot[0] + (b.rot[0] - a.rot[0]) * s,
        a.rot[1] + (b.rot[1] - a.rot[1]) * s,
        0
      ],
      width_mm: a.width_mm + (b.width_mm - a.width_mm) * s,
      holding: t >= 1.45 && t <= 4.75 ? 'orange_cube' : null
    });
  }
  return frames;
}

function resetScene() {
  recording = false;
  replaying = false;
  state.x = -0.22;
  state.y = 0.34;
  state.z = 0.0;
  state.yaw = 0;
  state.pitch = -35;
  state.widthMm = 68;
  state.holding = null;
  for (const item of pickables) {
    item.mesh.position.copy(item.initPos);
    item.mesh.rotation.set(0, 0, 0);
    item.velY = 0;
    item.held = false;
  }
  clearTrail();
  syncSlidersFromState();
  $('record').textContent = '開始錄製 Episode';
  $('metrics').textContent = '場景已重置：可調整右側 6-DoF 滑桿、Shift+拖曳，或點擊「重播軌跡」觀看 UMI 示範抓取。';
}

// --- Shift+Drag Pointer Teleop on 3D Canvas ---
let shiftDragging = false;
let dragPrev = { x: 0, y: 0 };

renderer.domElement.addEventListener('pointerdown', e => {
  if (e.shiftKey && e.button === 0) {
    shiftDragging = true;
    replaying = false;
    controls.enabled = false;
    dragPrev = { x: e.clientX, y: e.clientY };
    e.preventDefault();
  }
});

window.addEventListener('pointermove', e => {
  if (!shiftDragging) return;
  const dx = e.clientX - dragPrev.x;
  const dy = e.clientY - dragPrev.y;
  dragPrev = { x: e.clientX, y: e.clientY };
  state.x = clamp(state.x + dx * 0.0022, -0.55, 0.55);
  state.y = clamp(state.y - dy * 0.0022, 0.08, 0.62);
  syncSlidersFromState();
});

window.addEventListener('pointerup', () => {
  if (shiftDragging) {
    shiftDragging = false;
    controls.enabled = true;
  }
});

// --- Camera Preset Animation ---
function animateCameraTo(viewKey) {
  const view = CAMERA_VIEWS[viewKey];
  if (!view) return;
  camAnim = {
    startPos: cam.position.clone(),
    endPos: new T.Vector3(...view.pos),
    startTarget: controls.target.clone(),
    endTarget: new T.Vector3(...view.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

// --- Episode Recorder / Replay / Export Controls ---
$('record').onclick = () => {
  replaying = false;
  if (!recording) {
    episode = [];
    recording = true;
    recStart = performance.now();
    lastRecSample = 0;
    clearTrail();
    $('record').textContent = '停止錄製';
    $('metrics').textContent = '錄製中 (30 Hz)：正在記錄 6-DoF 姿態、夾爪寬度與抓取狀態…';
  } else {
    recording = false;
    $('record').textContent = '開始錄製 Episode';
    $('metrics').textContent = `錄製完成：共 ${episode.length} 幀（${((episode.at(-1)?.t) || 0).toFixed(1)}s），可點擊「重播軌跡」或「匯出 UMI JSON」。`;
  }
};

$('replay').onclick = () => {
  recording = false;
  $('record').textContent = '開始錄製 Episode';
  if (episode.length < 2) {
    episode = buildDemoEpisode();
  }
  // Reset objects before replay so pick-and-place replays cleanly
  state.holding = null;
  for (const item of pickables) {
    item.mesh.position.copy(item.initPos);
    item.mesh.rotation.set(0, 0, 0);
    item.velY = 0;
    item.held = false;
  }
  clearTrail();
  replayIdx = 0;
  replayAcc = 0;
  replaying = true;
  $('metrics').textContent = `正在重播 UMI Episode（共 ${episode.length} 幀）…`;
};

$('export').onclick = () => {
  const data = episode.length > 0 ? episode : buildDemoEpisode();
  const payload = {
    schema: 'cavedu-umi-episode-v1',
    hardware: 'UMI Handheld Parallel Gripper (Stanford/REAL Lab Reference)',
    camera_fov_deg: 115,
    aruco_ids: [0, 1, 2],
    fps: 30,
    frame_count: data.length,
    frames: data
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `umi_episode_${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  $('metrics').textContent = `已匯出 UMI JSON 資料集（${data.length} 幀，含 6-DoF Pose 與光學夾爪寬度）。`;
};

$('reset').onclick = () => {
  resetScene();
  animateCameraTo('iso');
};

// --- MediaPipe 21-Point Hand Tracking Teleoperation ---
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

const camWrap = $('cam-wrap');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas ? handCanvas.getContext('2d') : null;
const camBadge = $('cam-badge');
const modePill = $('mode-pill');

let handStream = null;
let handDetector = null;
let handEpoch = 0;
let handLastTime = -1;
let handRaf = 0;

function drawHandOverlay(landmarks, video, pinchRatio) {
  if (!handCanvas || !handCtx) return;
  const vw = video.videoWidth || 320;
  const vh = video.videoHeight || 240;
  if (handCanvas.width !== vw || handCanvas.height !== vh) {
    handCanvas.width = vw;
    handCanvas.height = vh;
  }
  handCtx.clearRect(0, 0, vw, vh);
  if (!landmarks) return;
  const px = i => (1 - landmarks[i].x) * vw;
  const py = i => landmarks[i].y * vh;
  const sc = Math.max(1, vw / 320);

  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
  handCtx.lineWidth = 2.2 * sc;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();

  handCtx.strokeStyle = pinchRatio < 0.35 ? '#a9ec70' : '#f59e0b';
  handCtx.lineWidth = 2.5 * sc;
  handCtx.setLineDash([4 * sc, 3 * sc]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  for (let i = 0; i < landmarks.length; i++) {
    handCtx.beginPath();
    handCtx.arc(px(i), py(i), (FINGERTIPS.has(i) ? 4.5 : 3.0) * sc, 0, Math.PI * 2);
    handCtx.fillStyle = FINGERTIPS.has(i) ? '#a9ec70' : '#eef4f8';
    handCtx.fill();
  }
  handCtx.restore();
}

async function stopHandCam() {
  handEpoch++;
  cancelAnimationFrame(handRaf);
  handStream?.getTracks().forEach(t => t.stop());
  handStream = null;
  handDetector?.close();
  handDetector = null;
  const v = $('handvideo');
  if (v) v.srcObject = null;
  if (handCtx) handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
  if (camWrap) {
    camWrap.hidden = true;
    camWrap.classList.remove('tracking');
  }
  if (modePill) {
    modePill.classList.remove('hand');
    modePill.textContent = '手動遙操作';
  }
  $('camstatus').textContent = '手勢遙操作已關閉';
}

$('stop').onclick = stopHandCam;

$('camera').onclick = async () => {
  await stopHandCam();
  const e = handEpoch;
  try {
    $('camstatus').textContent = '正在載入 MediaPipe 手部辨識模型…';
    const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
    const files = await lib.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');
    const det = await lib.HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
    if (e !== handEpoch) { det.close(); return; }
    handDetector = det;
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    if (e !== handEpoch) { st.getTracks().forEach(t => t.stop()); return; }
    handStream = st;
    const v = $('handvideo');
    v.srcObject = st;
    camWrap.hidden = false;
    await v.play();
    if (e !== handEpoch) return;
    handLastTime = -1;

    function handLoop(t) {
      if (e !== handEpoch) return;
      try {
        if (v.readyState >= 2 && v.currentTime !== handLastTime) {
          handLastTime = v.currentTime;
          const p = handDetector.detectForVideo(v, t).landmarks[0];
          if (p) {
            replaying = false;
            const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
            const palmSize = Math.max(0.001, dist(0, 9));
            const pinchRatio = dist(4, 8) / palmSize;
            drawHandOverlay(p, v, pinchRatio);

            // Map central comfortable camera zone (0.22..0.78) to full tabletop workspace so hand stays inside FOV!
            const handDir = handedness === 'left' ? -1 : 1;
            const normX = clamp((0.5 - p[9].x) / 0.28, -1, 1);
            const normY = clamp((0.55 - p[9].y) / 0.30, -1, 1);
            const targetX = clamp(normX * 0.50 * handDir, -0.55, 0.55);
            const targetY = clamp(0.32 + normY * 0.26, 0.08, 0.60);
            const targetZ = clamp((palmSize - 0.19) * -1.8, -0.32, 0.32);
            const targetW = clamp(((pinchRatio - 0.16) / 0.68) * 85, 6, 85);

            // Wrist Rotation Mapping (Yaw + Pitch + Roll)
            const wristYawDeg = clamp(Math.atan2(p[5].z - p[17].z, Math.abs(p[5].x - p[17].x) + 0.04) * (180 / Math.PI) * 1.45 * handDir, -145, 145);
            const wristPitchDeg = clamp(-35 + (p[0].y - p[9].y - 0.16) * 170, -80, 20);
            state.roll = (state.roll || 0) + (clamp((p[5].y - p[17].y) * 165 * handDir, -85, 85) - (state.roll || 0)) * 0.25;

            state.x += (targetX - state.x) * 0.25;
            state.y += (targetY - state.y) * 0.25;
            state.z += (targetZ - state.z) * 0.20;
            state.yaw += (wristYawDeg - state.yaw) * 0.24;
            state.pitch += (wristPitchDeg - state.pitch) * 0.24;
            state.widthMm += (targetW - state.widthMm) * 0.30;
            syncSlidersFromState();

            const nearEdge = p[9].x < 0.14 || p[9].x > 0.86 || p[9].y < 0.14 || p[9].y > 0.86;
            camWrap.classList.add('tracking');
            camBadge.textContent = nearEdge ? '⚠️ 手部接近鏡頭邊緣' : '21 點手勢＋手腕旋轉中';
            camBadge.classList.add('active');
            modePill.classList.add('hand');
            modePill.textContent = '手勢 6-DoF 控夾';
            $('camstatus').textContent = nearEdge
              ? '手部快超出視野囉，在畫面中央小幅度移動即可到達全桌面！'
              : '手勢追蹤中：在畫面中央移動、轉動手腕調整角度、捏合夾取方塊';
          } else {
            if (handCtx) handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
            camWrap.classList.remove('tracking');
            camBadge.textContent = '等待手部進入畫面…';
            camBadge.classList.remove('active');
          }
        }
      } catch (err) {
        $('camstatus').textContent = err.message;
      }
      handRaf = requestAnimationFrame(handLoop);
    }
    handRaf = requestAnimationFrame(handLoop);
  } catch (err) {
    if (e === handEpoch) {
      await stopHandCam();
      $('camstatus').textContent = '攝影機啟用失敗：' + err.message;
    }
  }
};

// --- Fisheye Wrist-Cam Live Render + ArUco 3D->2D Overlay ---
const fisheyeCanvas = $('fisheye-canvas');
const fisheyeCtx = fisheyeCanvas.getContext('2d');
const projTmp = new T.Vector3();

function renderFisheyeOverlay(mainW, mainH) {
  const fw = fisheyeCanvas.width;
  const fh = fisheyeCanvas.height;
  const dpr = renderer.getPixelRatio();
  const rw = Math.min(fw, Math.floor(mainW * dpr));
  const rh = Math.min(fh, Math.floor(mainH * dpr));
  if (rw < 4 || rh < 4) return;

  // 1. Render 115-deg wrist camera into bottom-left corner of main WebGL canvas (zero readPixels stall!)
  wristCam.aspect = fw / fh;
  wristCam.updateProjectionMatrix();

  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, fw / dpr, fh / dpr);
  renderer.setScissor(0, 0, fw / dpr, fh / dpr);
  renderer.render(scene, wristCam);
  renderer.setScissorTest(false);

  // 2. Copy rendered pixels into #fisheye-canvas via GPU-accelerated drawImage
  const srcY = renderer.domElement.height - Math.round(fh);
  fisheyeCtx.clearRect(0, 0, fw, fh);
  fisheyeCtx.drawImage(renderer.domElement, 0, srcY, Math.round(fw), Math.round(fh), 0, 0, fw, fh);

  // 3. Subtle wide-angle fisheye barrel vignette
  const vig = fisheyeCtx.createRadialGradient(fw * 0.5, fh * 0.5, fh * 0.34, fw * 0.5, fh * 0.5, fw * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.82, 'rgba(4,8,14,0.22)');
  vig.addColorStop(1, 'rgba(4,8,14,0.78)');
  fisheyeCtx.fillStyle = vig;
  fisheyeCtx.fillRect(0, 0, fw, fh);

  // 4. Project actual 3D ArUco markers into wristCam 2D pixel space
  const detectedIds = [];
  let leftCenterX = null;
  let rightCenterX = null;

  if ($('show-aruco').checked) {
    fisheyeCtx.save();
    fisheyeCtx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    for (const m of arucoMarkers) {
      let cx = 0, cy = 0;
      let visible = true;
      const pts2d = [];
      for (const localC of m.corners) {
        projTmp.copy(localC);
        m.plate.localToWorld(projTmp);
        projTmp.project(wristCam);
        if (projTmp.z > 1 || projTmp.z < -1) visible = false;
        const px = (projTmp.x * 0.5 + 0.5) * fw;
        const py = (-projTmp.y * 0.5 + 0.5) * fh;
        pts2d.push([px, py]);
        cx += px;
        cy += py;
      }
      cx /= 4;
      cy /= 4;
      if (visible && cx > 6 && cx < fw - 6 && cy > 6 && cy < fh - 6) {
        detectedIds.push(m.id);
        if (m.id === 1) leftCenterX = cx;
        if (m.id === 2) rightCenterX = cx;

        const col = m.id === 0 ? '#38bdf8' : '#a9ec70';
        fisheyeCtx.strokeStyle = col;
        fisheyeCtx.lineWidth = 1.8;
        fisheyeCtx.beginPath();
        pts2d.forEach(([x, y], idx) => {
          if (idx === 0) fisheyeCtx.moveTo(x, y);
          else fisheyeCtx.lineTo(x, y);
        });
        fisheyeCtx.closePath();
        fisheyeCtx.stroke();

        // Corner ID tag
        const label = `ID ${m.id}`;
        fisheyeCtx.fillStyle = 'rgba(7, 11, 16, 0.82)';
        fisheyeCtx.fillRect(pts2d[0][0] - 2, pts2d[0][1] - 14, 32, 13);
        fisheyeCtx.fillStyle = col;
        fisheyeCtx.fillText(label, pts2d[0][0] + 1, pts2d[0][1] - 4);
      }
    }

    // Optical width measurement line between ID 1 (left jaw) and ID 2 (right jaw)
    if (leftCenterX !== null && rightCenterX !== null) {
      const yLine = fh - 26;
      fisheyeCtx.strokeStyle = 'rgba(169, 236, 112, 0.85)';
      fisheyeCtx.lineWidth = 1.5;
      fisheyeCtx.setLineDash([4, 3]);
      fisheyeCtx.beginPath();
      fisheyeCtx.moveTo(leftCenterX, yLine);
      fisheyeCtx.lineTo(rightCenterX, yLine);
      fisheyeCtx.stroke();
      fisheyeCtx.setLineDash([]);
    }
    fisheyeCtx.restore();
  }

  // Top-left camera HUD overlay
  fisheyeCtx.save();
  fisheyeCtx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  fisheyeCtx.fillStyle = 'rgba(7, 11, 16, 0.72)';
  fisheyeCtx.fillRect(8, 8, 128, 19);
  fisheyeCtx.fillStyle = recording ? '#f87171' : '#a9ec70';
  fisheyeCtx.fillText(recording ? '● REC  GOPRO 115°' : '● LIVE GOPRO 115°', 14, 21);

  fisheyeCtx.fillStyle = 'rgba(7, 11, 16, 0.76)';
  fisheyeCtx.fillRect(fw - 108, fh - 24, 100, 18);
  fisheyeCtx.fillStyle = '#e2e8f0';
  fisheyeCtx.fillText(`W: ${state.widthMm.toFixed(1)} mm`, fw - 100, fh - 11);
  fisheyeCtx.restore();

  $('aruco-count').textContent = detectedIds.length ? detectedIds.map(i => `ID ${i}`).join(' / ') : '無';
  $('optical-width').textContent = `${state.widthMm.toFixed(1)} mm`;
}

// --- Physics & Kinematics Step ---
function stepSim(dt, now) {
  // Replay playback at 30 Hz
  if (replaying && episode.length > 0) {
    replayAcc += dt;
    while (replayAcc >= 1 / 30) {
      replayAcc -= 1 / 30;
      const fr = episode[replayIdx];
      state.x = fr.pos[0];
      state.y = fr.pos[1];
      state.z = fr.pos[2];
      state.pitch = fr.rot[0];
      state.yaw = fr.rot[1];
      state.widthMm = fr.width_mm;
      syncSlidersFromState();
      replayIdx++;
      if (replayIdx >= episode.length) {
        replaying = false;
        $('metrics').textContent = `Episode 重播完成（共 ${episode.length} 幀）。`;
        break;
      }
    }
  }

  // Update UMI 6-DoF pose
  umiRoot.position.set(state.x, state.y, state.z);
  umiRoot.rotation.set(state.pitch * DEG2RAD, state.yaw * DEG2RAD, (state.roll || 0) * DEG2RAD, 'YXZ');

  // Update parallel jaws, compressing coil spring, and squeeze trigger
  const halfGapM = (state.widthMm / 1000) * 0.5; // 0.002 .. 0.0425 m
  leftJaw.position.x = -halfGapM;
  rightJaw.position.x = halfGapM;
  coilSpring.scale.x = Math.max(0.018, halfGapM * 2 + 0.016);
  const squeezeFrac = clamp(1 - state.widthMm / 85, 0, 1);
  triggerPivot.rotation.x = squeezeFrac * 0.42;

  // Blinking REC LED
  matRecLed.emissiveIntensity = recording
    ? (Math.sin(now * 0.012) > 0 ? 2.4 : 0.2)
    : 0.22;

  // Update pickable object grasping & gravity
  const tcpWorld = umiRoot.position;
  if (!state.holding && state.widthMm < 52) {
    for (const item of pickables) {
      if (item.mesh.position.distanceTo(tcpWorld) < 0.075) {
        state.holding = item;
        item.held = true;
        item.velY = 0;
        break;
      }
    }
  } else if (state.holding && state.widthMm > 58) {
    state.holding.held = false;
    state.holding = null;
  }

  let anyPlacedInTray = false;
  for (const item of pickables) {
    if (item.held) {
      item.mesh.position.lerp(tcpWorld, 0.45);
      item.mesh.rotation.y = state.yaw * DEG2RAD;
    } else {
      const inTray =
        Math.abs(item.mesh.position.x - TRAY_POS.x) < 0.145 &&
        Math.abs(item.mesh.position.z - TRAY_POS.z) < 0.145;
      if (inTray) anyPlacedInTray = true;
      const floorY = (inTray ? 0.014 : 0.0) + item.halfH;
      if (item.mesh.position.y > floorY + 0.001) {
        item.velY -= 9.8 * dt;
        item.mesh.position.y += item.velY * dt;
        if (item.mesh.position.y <= floorY) {
          item.mesh.position.y = floorY;
          item.velY = 0;
        }
      } else {
        item.mesh.position.y = floorY;
        item.velY = 0;
      }
    }
  }

  // Light up target tray ring brightly when a cube is correctly placed inside!
  if (anyPlacedInTray) {
    trayAccentMat.color.setHex(0x34d399);
    trayAccentMat.opacity = 0.85 + 0.15 * Math.sin(now * 0.008);
    const pulse = 1.04 + 0.05 * Math.sin(now * 0.008);
    trayAccent.scale.set(pulse, pulse, 1);
  } else {
    trayAccentMat.color.setHex(0xa9ec70);
    trayAccentMat.opacity = 0.42;
    trayAccent.scale.set(1, 1, 1);
  }

  // Update 3D SLAM trajectory ribbon
  const showSlam = $('show-slam').checked;
  trailLine.visible = showSlam;
  kfMesh.visible = showSlam;
  pushTrailPoint(tcpWorld);

  // Sample episode at 30 Hz while recording
  if (recording && now - lastRecSample >= 33) {
    lastRecSample = now;
    episode.push({
      t: Number(((now - recStart) / 1000).toFixed(3)),
      pos: [Number(state.x.toFixed(4)), Number(state.y.toFixed(4)), Number(state.z.toFixed(4))],
      rot: [Number(state.pitch.toFixed(1)), Number(state.yaw.toFixed(1)), 0],
      width_mm: Number(state.widthMm.toFixed(1)),
      holding: state.holding ? state.holding.id : null
    });
  }

  // Telemetry & HUD updates
  const simDot = $('sim-dot');
  simDot.classList.toggle('rec', recording);
  simDot.classList.toggle('replay', replaying && !recording);
  $('sim-hud').textContent = recording
    ? 'RECORDING · UMI 30HZ'
    : replaying
      ? 'REPLAY · UMI EPISODE'
      : 'LIVE · UMI 6-DOF TELEOP';
  $('rec-hud').textContent = `REC ${episode.length} 幀`;
  $('pose-xyz').textContent = `${state.x.toFixed(2)}, ${state.y.toFixed(2)}, ${state.z.toFixed(2)}`;
  $('pose-rot').textContent = `${Math.round(state.yaw)}° / ${Math.round(state.pitch)}°`;
  $('pose-width').textContent = `${state.widthMm.toFixed(1)} mm`;
  const dur = episode.length ? episode[episode.length - 1].t : 0;
  $('ep-stat').textContent = `${episode.length} 幀 · ${dur.toFixed(1)}s`;
  $('grasp-badge').textContent = state.holding ? `HOLDING: ${state.holding.label}` : state.widthMm < 36 ? 'CLOSED' : 'OPEN';
}

// --- Resize & Animation Loop ---
let viewW = 1, viewH = 1;
function resize() {
  const el = $('scene');
  if (!el) return;
  viewW = Math.max(1, el.clientWidth);
  viewH = Math.max(1, el.clientHeight);
  renderer.setSize(viewW, viewH, false);
  cam.aspect = viewW / viewH;
  cam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
syncSlidersFromState();
resize();

let prevT = 0;
function frame(t) {
  const dt = prevT ? Math.min(0.05, Math.max(0.001, (t - prevT) / 1000)) : 1 / 60;
  prevT = t;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    cam.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  stepSim(dt, t);
  controls.update();

  // Render live 115-deg wrist-cam into #fisheye-canvas, then render full studio view
  umiRoot.updateMatrixWorld(true);
  renderFisheyeOverlay(viewW, viewH);

  renderer.setViewport(0, 0, viewW, viewH);
  renderer.render(scene, cam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  stopHandCam();
  envRT.dispose();
  renderer.dispose();
});
