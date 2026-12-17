import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = t => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const radToDegStr = r => {
  const d = Math.round((r * 180) / Math.PI);
  return `${d >= 0 ? '+' : ''}${d}°`;
};
// MuJoCo uses (w, x, y, z); Three.js Quaternion uses (x, y, z, w)
const mjQuat = (w, x, y, z) => new THREE.Quaternion(x, y, z, w).normalize();

// --- Official SO-101 MuJoCo Menagerie Asset URLs & Exact Kinematics ---
const SO101_ASSETS_URL =
  'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/assets/';

const SO101_STL_FILES = [
  'base_motor_holder_so101_v1.stl',
  'base_so101_v2.stl',
  'sts3215_03a_v1.stl',
  'waveshare_mounting_plate_so101_v2.stl',
  'motor_holder_so101_base_v1.stl',
  'rotation_pitch_so101_v1.stl',
  'upper_arm_so101_v1.stl',
  'under_arm_so101_v1.stl',
  'motor_holder_so101_wrist_v1.stl',
  'sts3215_03a_no_horn_v1.stl',
  'wrist_roll_pitch_so101_v2.stl',
  'wrist_roll_follower_so101_v1.stl',
  'wrist_roll_follower_so101_camera_mount.stl',
  'moving_jaw_so101_v1.stl'
];

// Exact kinematic parameters from robotstudio_so101/so101.xml (meters)
const BASE_X = 0.29;
const PEDESTAL_H = 0.012;
const SHOULDER_X = 0.0388353;
const R0 = 0.0303992;
const Z0 = 0.1166;
const L1 = Math.hypot(0.028, 0.11257);
const ALPHA1 = Math.atan2(0.11257, 0.028);
const L2 = Math.hypot(0.1349, 0.0052);
const ALPHA2 = Math.atan2(0.0052, 0.1349);
const EE_PINCH_Z = -0.090;
const L_WRIST = 0.0611 + Math.abs(EE_PINCH_Z);

const CUBE_SIZE = 0.038;
const PICK_POS = new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.13);
const DROP_POS = new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.13);
const HANDOVER_POS = new THREE.Vector3(0.0, 0.23, 0.0);

const CAMERA_VIEWS = {
  iso:      { pos: [0.0, 0.56, 0.82], target: [0.0, 0.16, 0.0] },
  front:    { pos: [0.0, 0.28, 0.90], target: [0.0, 0.18, 0.0] },
  top:      { pos: [0.0, 0.98, 0.08], target: [0.0, 0.08, 0.0] },
  handover: { pos: [0.06, 0.34, 0.40], target: [0.0, 0.23, 0.0] }
};

// --- Three.js Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.44);

const camera = new THREE.PerspectiveCamera(38, 800 / 540, 0.01, 20);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Studio IBL environment map (identical to so101.html)
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.65;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.28;
orbit.maxDistance = 1.95;
orbit.maxPolarAngle = Math.PI * 0.492;
let camAnim = null;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-point lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(0.7, 1.4, 0.85);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 4.0;
const sb = 0.68;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.003;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
rimLight.position.set(-0.9, 0.75, -0.8);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.42);
fillLight.position.set(-0.5, 0.5, 0.8);
scene.add(fillLight);

// --- Shared Studio Workbench & Pedestals ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(5, 5),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.001;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(1.8, 36, 0x2c465c, 0x162634);
grid.position.y = 0.0;
grid.material.transparent = true;
grid.material.opacity = 0.55;
scene.add(grid);

// Dual circular robot pedestals (cyan ring = Arm L, lime ring = Arm R)
function addPedestal(x, accentHex) {
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.092, 0.098, PEDESTAL_H, 56),
    new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.42, metalness: 0.58 })
  );
  pad.position.set(x, PEDESTAL_H / 2, 0);
  pad.receiveShadow = true;
  pad.castShadow = true;
  scene.add(pad);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.096, 0.102, 56),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.0012, 0);
  scene.add(ring);

  const topTrim = new THREE.Mesh(
    new THREE.RingGeometry(0.088, 0.092, 56),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  );
  topTrim.rotation.x = -Math.PI / 2;
  topTrim.position.set(x, PEDESTAL_H + 0.0005, 0);
  scene.add(topTrim);
}
addPedestal(-BASE_X, 0x38bdf8);
addPedestal(BASE_X, 0xa9ec70);

// Pick & Drop target pads
function addZonePad(pos, colorHex) {
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.046, 0.003, 36),
    new THREE.MeshStandardMaterial({ color: 0x13202e, roughness: 0.65, metalness: 0.3 })
  );
  disc.position.set(pos.x, 0.0015, pos.z);
  disc.receiveShadow = true;
  scene.add(disc);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.044, 0.050, 48),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.58, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(pos.x, 0.0032, pos.z);
  scene.add(ring);
}
addZonePad(PICK_POS, 0x38bdf8);
addZonePad(DROP_POS, 0xa9ec70);

// Subtle floating Mid-Air Handover Zone Reticle
const handoverRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.24,
  side: THREE.DoubleSide
});
const handoverRing = new THREE.Mesh(new THREE.RingGeometry(0.044, 0.049, 48), handoverRingMat);
handoverRing.position.copy(HANDOVER_POS);
handoverRing.rotation.y = Math.PI / 2;
scene.add(handoverRing);

// --- Target Cube ---
const cubeMat = new THREE.MeshStandardMaterial({
  color: 0xf97316,
  roughness: 0.34,
  metalness: 0.1
});
const targetCube = new THREE.Mesh(new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE), cubeMat);
targetCube.castShadow = true;
targetCube.receiveShadow = true;
targetCube.position.copy(PICK_POS);
const cubeEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE_SIZE + 0.001, CUBE_SIZE + 0.001, CUBE_SIZE + 0.001)),
  new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.55 })
);
targetCube.add(cubeEdge);
scene.add(targetCube);

// --- Authentic SO-101 PBR Materials (exact match to so101.html) ---
const matYellowPLA = new THREE.MeshStandardMaterial({
  color: new THREE.Color().setRGB(1.0, 0.82, 0.12, THREE.SRGBColorSpace),
  roughness: 0.38,
  metalness: 0.08
});
const matServoDark = new THREE.MeshStandardMaterial({
  color: new THREE.Color().setRGB(0.14, 0.16, 0.20, THREE.SRGBColorSpace),
  roughness: 0.32,
  metalness: 0.42
});

// Shared geometry cache for all 14 official SO-101 STL meshes + camera primitives
const stlCache = new Map();
const camPcbGeo = new THREE.BoxGeometry(0.038, 0.038, 0.001);
const camLensGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.0095, 24);
camLensGeo.rotateX(Math.PI / 2); // MuJoCo cylinder axis is Z

// Exact visual geometry table transcribed verbatim from robotstudio_so101/so101.xml
const SO101_VISUAL_PARTS = {
  base: [
    { file: 'base_motor_holder_so101_v1.stl',      pos: [-0.006365, -9.9e-5, -0.0024],   quat: [1, 1, 1, 1],   mat: matYellowPLA },
    { file: 'base_so101_v2.stl',                   pos: [-0.006365, 0, -0.0024],         quat: [1, 1, 1, 1],   mat: matYellowPLA },
    { file: 'sts3215_03a_v1.stl',                  pos: [0.0263353, 0, 0.0437],          quat: [1, 0, 0, 0],   mat: matServoDark },
    { file: 'waveshare_mounting_plate_so101_v2.stl', pos: [-0.0309827, -0.000199, 0.0474], quat: [1, 1, 1, 1], mat: matYellowPLA }
  ],
  shoulder: [
    { file: 'sts3215_03a_v1.stl',                  pos: [-0.030399, 0.000422, -0.0417],  quat: [1, 1, 1, -1],  mat: matServoDark },
    { file: 'motor_holder_so101_base_v1.stl',      pos: [-0.067599, -0.0001778, 0.01585], quat: [1, 1, -1, 1], mat: matYellowPLA },
    { file: 'rotation_pitch_so101_v1.stl',         pos: [0.012201, 2.2e-5, 0.0464],      quat: [1, -1, 0, 0],  mat: matYellowPLA }
  ],
  upper_arm: [
    { file: 'sts3215_03a_v1.stl',                  pos: [-0.11257, -0.0155, 0.0187],     quat: [0, -1, 1, 0],  mat: matServoDark },
    { file: 'upper_arm_so101_v1.stl',              pos: [-0.065085, 0.012, 0.0182],      quat: [0, 1, 0, 0],   mat: matYellowPLA }
  ],
  lower_arm: [
    { file: 'under_arm_so101_v1.stl',              pos: [-0.06485, -0.032, 0.0182],      quat: [0, 1, 0, 0],   mat: matYellowPLA },
    { file: 'motor_holder_so101_wrist_v1.stl',     pos: [-0.06485, -0.032, 0.018],       quat: [0, -1, 0, 0],  mat: matYellowPLA },
    { file: 'sts3215_03a_v1.stl',                  pos: [-0.1224, 0.0052, 0.0187],       quat: [0, 0, 1, 0],   mat: matServoDark }
  ],
  wrist: [
    { file: 'sts3215_03a_no_horn_v1.stl',          pos: [0, -0.0424, 0.0306],            quat: [1, 1, 1, -1],  mat: matServoDark },
    { file: 'wrist_roll_pitch_so101_v2.stl',       pos: [0, -0.028, 0.0181],             quat: [1, -1, -1, -1], mat: matYellowPLA }
  ],
  gripper: [
    { file: 'sts3215_03a_v1.stl',                  pos: [0.0077, 0.0001, -0.0234],       quat: [1, -1, 0, 0],  mat: matServoDark },
    { file: 'wrist_roll_follower_so101_v1.stl',    pos: [0, -0.000218, 0.00095],         quat: [0, 1, 0, 0],   mat: matYellowPLA },
    { file: 'wrist_roll_follower_so101_camera_mount.stl', pos: [0, -0.000218, 0.00095],  quat: [0, 1, 0, 0],   mat: matYellowPLA },
    { geo: camPcbGeo,  pos: [-0.00101, 0.05958, -0.04515], quat: [0.95828, -0.285792, -0.001556, 0.004547], mat: matServoDark },
    { geo: camLensGeo, pos: [-0.00298, 0.05669, -0.04954], quat: [0.95828, -0.285792, -0.001556, 0.004547], mat: matServoDark }
  ],
  moving_jaw: [
    { file: 'moving_jaw_so101_v1.stl',             pos: [0, 0, 0.0189],                  quat: [1, 0, 0, 0],   mat: matYellowPLA }
  ]
};

// --- Official 6-DOF SO-101 Kinematic Tree Builder ---
function createSO101Arm(baseX, facingYaw) {
  const root = new THREE.Group();
  root.position.set(baseX, PEDESTAL_H, 0);
  root.rotation.y = facingYaw;
  scene.add(root);

  // MuJoCo Z-up -> Three.js Y-up container
  const mjRoot = new THREE.Group();
  mjRoot.rotation.x = -Math.PI / 2;
  root.add(mjRoot);

  function makeJointBody(parent, pos, quat) {
    const frame = new THREE.Group();
    frame.position.set(...pos);
    frame.quaternion.copy(mjQuat(...quat));
    parent.add(frame);

    const joint = new THREE.Group();
    frame.add(joint);
    return joint;
  }

  const base = new THREE.Group();
  mjRoot.add(base);

  const shoulder  = makeJointBody(base,      [0.0388353, 0, 0.0624],            [0, 0, -1, 0]);
  const upper_arm = makeJointBody(shoulder,  [-0.0303992, -0.0182778, -0.0542], [1, -1, -1, -1]);
  const lower_arm = makeJointBody(upper_arm, [-0.11257, -0.028, 0],             [1, 0, 0, 1]);
  const wrist     = makeJointBody(lower_arm, [-0.1349, 0.0052, 0],              [1, 0, 0, -1]);
  const gripper   = makeJointBody(wrist,     [5.55112e-17, -0.0611, 0.0181],    [0.0172091, -0.0172091, 0.706897, 0.706897]);
  const moving_jaw = makeJointBody(gripper,  [0.0202, 0.0188, -0.0234],         [1, 1, 0, 0]);

  const linkNodes = { base, shoulder, upper_arm, lower_arm, wrist, gripper, moving_jaw };

  // End-effector pinch-center anchor between fixed and moving jaws
  const eeAnchor = new THREE.Object3D();
  eeAnchor.position.set(0.008, 0, EE_PINCH_Z);
  gripper.add(eeAnchor);

  function attachMeshes(cache) {
    for (const [linkName, parts] of Object.entries(SO101_VISUAL_PARTS)) {
      const parent = linkNodes[linkName];
      for (const p of parts) {
        const geo = p.geo || cache.get(p.file);
        if (!geo) continue;
        const mesh = new THREE.Mesh(geo, p.mat);
        mesh.position.set(...p.pos);
        mesh.quaternion.copy(mjQuat(...p.quat));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
    }
  }

  const state = { j1: 0, j2: -0.55, j3: 0.75, j4: 0.2, j5: 0, grip: 1 };

  function applyJoints(q) {
    state.j1 = clamp(q.j1, -1.91986, 1.91986);
    state.j2 = clamp(q.j2, -1.74533, 1.74533);
    state.j3 = clamp(q.j3, -1.69, 1.69);
    state.j4 = clamp(q.j4, -1.65806, 1.65806);
    state.j5 = clamp(q.j5, -2.74385, 2.84121);
    state.grip = clamp(q.grip, 0, 1);

    shoulder.rotation.z = state.j1;
    upper_arm.rotation.z = state.j2;
    lower_arm.rotation.z = state.j3;
    wrist.rotation.z = state.j4;
    gripper.rotation.z = state.j5;
    // Snug 38mm cube grasp at grip=0 (0.28 rad), wide open at grip=1 (1.05 rad)
    moving_jaw.rotation.z = 0.28 + state.grip * 0.77;
  }

  return { root, baseX, facingYaw, eeAnchor, state, applyJoints, attachMeshes };
}

const leftArm = createSO101Arm(-BASE_X, 0);
const rightArm = createSO101Arm(BASE_X, Math.PI);

// Load all 14 official SO-101 STL meshes ONCE in parallel and populate both arms
let meshesLoaded = false;
async function loadOfficialSO101Meshes() {
  const loader = new STLLoader();
  let doneCount = 0;
  const tasks = SO101_STL_FILES.map(file =>
    loader.loadAsync(SO101_ASSETS_URL + file).then(geo => {
      stlCache.set(file, geo);
      doneCount++;
      if (!meshesLoaded && $('status')) {
        $('status').textContent = `載入原廠 SO-101 STL 模型中 (${doneCount}/${SO101_STL_FILES.length})...`;
      }
    })
  );
  try {
    await Promise.all(tasks);
    leftArm.attachMeshes(stlCache);
    rightArm.attachMeshes(stlCache);
    meshesLoaded = true;
    evaluateScene(0);
  } catch (err) {
    console.error('SO-101 STL load error:', err);
    if ($('status')) {
      $('status').textContent = '部分 SO-101 STL 模型載入失敗，請檢查網路連線';
    }
  }
}
loadOfficialSO101Meshes();

// --- Exact Analytical 6-DOF IK for Official SO-101 Kinematics ---
function solveArmIK(arm, targetWorld, pitchTarget, rollTarget = 0, grip = 1) {
  const wx = targetWorld.x - arm.baseX;
  const wz = targetWorld.z;
  const cosY = Math.cos(-arm.facingYaw);
  const sinY = Math.sin(-arm.facingYaw);
  const lx = wx * cosY + wz * sinY;
  const lz = -wx * sinY + wz * cosY;

  // Offset from base origin to shoulder_pan rotation center
  const sx = lx - SHOULDER_X;
  const sz = lz;

  const j1 = clamp(Math.atan2(sz, sx), -1.919, 1.919);
  const rEE = Math.hypot(sx, sz) - R0;
  const yEE = targetWorld.y - (PEDESTAL_H + Z0);

  const rW = rEE - L_WRIST * Math.cos(pitchTarget);
  const yW = yEE - L_WRIST * Math.sin(pitchTarget);

  const dist = clamp(Math.hypot(rW, yW), 0.03, L1 + L2 - 0.002);
  const cosBend = clamp((dist * dist - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  // Elbow-up configuration
  const bend = Math.acos(cosBend);
  const phi1 = Math.atan2(yW, rW) + Math.atan2(L2 * Math.sin(bend), L1 + L2 * Math.cos(bend));
  const phi2 = phi1 - bend;

  const j2 = clamp(ALPHA1 - phi1, -1.745, 1.745);
  const j3 = clamp(ALPHA2 - j2 - phi2, -1.69, 1.69);
  const j4 = clamp(-pitchTarget - j2 - j3, -1.658, 1.658);

  return { j1, j2, j3, j4, j5: rollTarget, grip };
}

// --- Glowing 3D End-Effector Trajectory Trails ---
const TRAIL_MAX = 150;
function createTrail(colorHex) {
  const positions = new Float32Array(TRAIL_MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setDrawRange(0, 0);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.82 });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  scene.add(line);

  let count = 0;
  const pts = [];
  function push(v) {
    if (pts.length > 0 && pts[pts.length - 1].distanceToSquared(v) < 0.000012) return;
    pts.push(v.clone());
    if (pts.length > TRAIL_MAX) pts.shift();
    count = pts.length;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pts[i].x;
      positions[i * 3 + 1] = pts[i].y;
      positions[i * 3 + 2] = pts[i].z;
    }
    geo.attributes.position.needsUpdate = true;
    geo.setDrawRange(0, count);
  }
  function clear() {
    pts.length = 0;
    count = 0;
    geo.setDrawRange(0, 0);
  }
  return { line, push, clear };
}

const leftTrail = createTrail(0x38bdf8);
const rightTrail = createTrail(0xa9ec70);

// Dynamic inter-arm clearance line between Left EE & Right EE
const clearGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const clearMat = new THREE.LineDashedMaterial({
  color: 0x38bdf8,
  dashSize: 0.014,
  gapSize: 0.010,
  transparent: true,
  opacity: 0.65
});
const clearLine = new THREE.Line(clearGeo, clearMat);
scene.add(clearLine);

// --- Bimanual Choreography State Machine ---
const P = {
  L_READY:      { pos: new THREE.Vector3(-0.11, 0.22, 0.02), pitch: -0.25, roll: 0, grip: 1 },
  L_ABOVE_PICK: { pos: new THREE.Vector3(-0.13, 0.115, 0.13), pitch: -1.25, roll: 0, grip: 1 },
  L_AT_PICK:    { pos: new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.13), pitch: -Math.PI / 2, roll: 0, grip: 1 },
  L_GRASP_PICK: { pos: new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.13), pitch: -Math.PI / 2, roll: 0, grip: 0 },
  L_HANDOVER:   { pos: HANDOVER_POS.clone(), pitch: 0, roll: 0, grip: 0 },
  L_RELEASE:    { pos: HANDOVER_POS.clone(), pitch: 0, roll: 0, grip: 1 },
  L_RETRACT:    { pos: new THREE.Vector3(-0.085, 0.23, 0.0), pitch: 0, roll: 0, grip: 1 },

  R_READY:      { pos: new THREE.Vector3(0.11, 0.22, -0.02), pitch: -0.25, roll: 0, grip: 1 },
  R_PRE_HAND:   { pos: new THREE.Vector3(0.075, 0.23, 0.0), pitch: 0, roll: Math.PI / 2, grip: 1 },
  R_AT_HAND:    { pos: HANDOVER_POS.clone(), pitch: 0, roll: Math.PI / 2, grip: 1 },
  R_GRASP_HAND: { pos: HANDOVER_POS.clone(), pitch: 0, roll: Math.PI / 2, grip: 0 },
  R_ABOVE_DROP: { pos: new THREE.Vector3(0.13, 0.115, -0.13), pitch: -1.25, roll: 0, grip: 0 },
  R_AT_DROP:    { pos: new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.13), pitch: -Math.PI / 2, roll: 0, grip: 0 },
  R_OPEN_DROP:  { pos: new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.13), pitch: -Math.PI / 2, roll: 0, grip: 1 },
  R_LIFT_DROP:  { pos: new THREE.Vector3(0.13, 0.115, -0.13), pitch: -1.25, roll: 0, grip: 1 }
};

const PHASES = [
  { name: 'APPROACH_PICK',    stage: 'pick',     dur: 0.95, owner: 'pick',  label: '左臂前往拾取區上方',           l0: P.L_READY,      l1: P.L_ABOVE_PICK, r0: P.R_READY,      r1: P.R_READY },
  { name: 'DESCEND_PICK',     stage: 'pick',     dur: 0.65, owner: 'pick',  label: '左臂下降對準目標方塊',         l0: P.L_ABOVE_PICK, l1: P.L_AT_PICK,    r0: P.R_READY,      r1: P.R_READY },
  { name: 'GRASP_LEFT',       stage: 'pick',     dur: 0.45, owner: 'left',  label: '左臂夾爪閉合夾取方塊',         l0: P.L_AT_PICK,    l1: P.L_GRASP_PICK, r0: P.R_READY,      r1: P.R_READY },
  { name: 'LIFT_TO_HANDOVER', stage: 'handover', dur: 1.15, owner: 'left',  label: '左臂抬升至空中交接點、右臂預備', l0: P.L_GRASP_PICK, l1: P.L_HANDOVER,   r0: P.R_READY,      r1: P.R_PRE_HAND },
  { name: 'HANDOVER_ENGAGE',  stage: 'handover', dur: 0.65, owner: 'left',  label: '右臂 90° 正交切入交接點',       l0: P.L_HANDOVER,   l1: P.L_HANDOVER,   r0: P.R_PRE_HAND,   r1: P.R_AT_HAND },
  { name: 'HANDOVER_GRASP',   stage: 'handover', dur: 0.50, owner: 'dual',  label: '雙臂同步夾持確認交接',         l0: P.L_HANDOVER,   l1: P.L_HANDOVER,   r0: P.R_AT_HAND,    r1: P.R_GRASP_HAND },
  { name: 'HANDOVER_RELEASE', stage: 'handover', dur: 0.55, owner: 'right', label: '左臂釋放並退離，右臂接手',      l0: P.L_RELEASE,    l1: P.L_RETRACT,    r0: P.R_GRASP_HAND, r1: P.R_GRASP_HAND },
  { name: 'CARRY_TO_DROP',    stage: 'place',    dur: 1.15, owner: 'right', label: '右臂搬運方塊至目標放置區',      l0: P.L_RETRACT,    l1: P.L_READY,      r0: P.R_GRASP_HAND, r1: P.R_ABOVE_DROP },
  { name: 'DESCEND_PLACE',    stage: 'place',    dur: 0.65, owner: 'right', label: '右臂緩降放置方塊',             l0: P.L_READY,      l1: P.L_READY,      r0: P.R_ABOVE_DROP, r1: P.R_AT_DROP },
  { name: 'RELEASE_DROP',     stage: 'place',    dur: 0.55, owner: 'drop',  label: '右臂放開方塊並抬升',           l0: P.L_READY,      l1: P.L_READY,      r0: P.R_OPEN_DROP,  r1: P.R_LIFT_DROP },
  { name: 'RETURN_HOME',      stage: 'return',   dur: 0.85, owner: 'drop',  label: '雙臂歸位準備下一輪循環',        l0: P.L_READY,      l1: P.L_READY,      r0: P.R_LIFT_DROP,  r1: P.R_READY }
];

let phaseIdx = 0;
let phaseT = 0;
let playing = true;
let manualMode = false;
let cycles = 0;
let prevNow = 0;

const tmpPosL = new THREE.Vector3();
const tmpPosR = new THREE.Vector3();
const eeWorldL = new THREE.Vector3();
const eeWorldR = new THREE.Vector3();
const eeQuat = new THREE.Quaternion();

function lerpPose(a, b, k, outPos) {
  outPos.lerpVectors(a.pos, b.pos, k);
  return {
    pos: outPos,
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    roll: a.roll + (b.roll - a.roll) * k,
    grip: a.grip + (b.grip - a.grip) * k
  };
}

function syncManualSlidersFromArms() {
  $('lBase').value = clamp(leftArm.state.j1, -1.4, 1.4).toFixed(2);
  $('lShoulder').value = clamp(leftArm.state.j2, -1.65, 1.65).toFixed(2);
  $('lGrip').value = leftArm.state.grip.toFixed(2);
  $('rBase').value = clamp(rightArm.state.j1, -1.4, 1.4).toFixed(2);
  $('rShoulder').value = clamp(rightArm.state.j2, -1.65, 1.65).toFixed(2);
  $('rGrip').value = rightArm.state.grip.toFixed(2);
  updateSliderLabels();
}

function updateSliderLabels() {
  $('speedVal').textContent = `${parseFloat($('speed').value).toFixed(2)}×`;
  $('lBaseVal').textContent = radToDegStr(parseFloat($('lBase').value));
  $('lShoulderVal').textContent = radToDegStr(parseFloat($('lShoulder').value));
  $('lGripVal').textContent = parseFloat($('lGrip').value) < 0.3 ? 'CLOSED' : 'OPEN';
  $('rBaseVal').textContent = radToDegStr(parseFloat($('rBase').value));
  $('rShoulderVal').textContent = radToDegStr(parseFloat($('rShoulder').value));
  $('rGripVal').textContent = parseFloat($('rGrip').value) < 0.3 ? 'CLOSED' : 'OPEN';
}

function updatePhaseBar(stage) {
  const order = ['pick', 'handover', 'place', 'return'];
  const idx = order.indexOf(stage);
  document.querySelectorAll('.phase-step').forEach(el => {
    const sIdx = order.indexOf(el.dataset.stage);
    el.classList.toggle('is-active', sIdx === idx);
    el.classList.toggle('is-done', sIdx < idx);
  });
}

function updateHudAndTelemetry(owner, distMm) {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const pill = $('mode-pill');
  const clearPill = $('clearance-pill');
  const clearHud = $('clearance-hud');

  if (manualMode) {
    dot.className = 'hud-dot manual';
    hud.textContent = 'MANUAL · OVERRIDE';
    pill.textContent = '手動覆寫';
    pill.classList.add('manual');
  } else if (playing) {
    dot.className = 'hud-dot live';
    hud.textContent = `AUTO · ${PHASES[phaseIdx].stage.toUpperCase()}`;
    pill.textContent = '自動協作';
    pill.classList.remove('manual');
  } else {
    dot.className = 'hud-dot paused';
    hud.textContent = `PAUSED · ${PHASES[phaseIdx].stage.toUpperCase()}`;
    pill.textContent = '已暫停';
    pill.classList.remove('manual');
  }

  const mmText = `${Math.round(distMm)} mm`;
  clearHud.textContent = mmText;
  $('stat-clearance').textContent = mmText;
  $('stat-cycles').textContent = `${cycles}`;

  const ownerMap = {
    pick: 'Pick Pad',
    left: 'Arm L (左臂)',
    dual: 'Dual Grasp (交接)',
    right: 'Arm R (右臂)',
    drop: 'Drop Pad'
  };
  $('stat-owner').textContent = manualMode ? 'Manual Hold' : (ownerMap[owner] || 'Pick Pad');

  clearPill.classList.remove('clearance-safe', 'clearance-handover', 'clearance-caution');
  if (distMm < 45) {
    clearPill.classList.add('clearance-caution');
    clearMat.color.setHex(0xf59e0b);
  } else if (distMm < 140) {
    clearPill.classList.add('clearance-handover');
    clearMat.color.setHex(0x38bdf8);
  } else {
    clearPill.classList.add('clearance-safe');
    clearMat.color.setHex(0xa9ec70);
  }
}

function advanceChoreography(dt) {
  const speed = parseFloat($('speed').value);
  const ph = PHASES[phaseIdx];
  phaseT += dt * speed;
  if (phaseT >= ph.dur) {
    phaseT -= ph.dur;
    phaseIdx = (phaseIdx + 1) % PHASES.length;
    if (PHASES[phaseIdx].name === 'RELEASE_DROP') {
      cycles++;
    }
    if (phaseIdx === 0) {
      leftTrail.clear();
      rightTrail.clear();
    }
  }
}

function evaluateScene(dt) {
  if (!manualMode) {
    if (playing && dt > 0) advanceChoreography(dt);
    const cur = PHASES[phaseIdx];
    const k = smoothstep(phaseT / cur.dur);
    const poseL = lerpPose(cur.l0, cur.l1, k, tmpPosL);
    const poseR = lerpPose(cur.r0, cur.r1, k, tmpPosR);

    leftArm.applyJoints(solveArmIK(leftArm, poseL.pos, poseL.pitch, poseL.roll, poseL.grip));
    rightArm.applyJoints(solveArmIK(rightArm, poseR.pos, poseR.pitch, poseR.roll, poseR.grip));
    syncManualSlidersFromArms();

    updatePhaseBar(cur.stage);
    if (meshesLoaded) {
      $('status').textContent = `${playing ? '協作執行中' : '已暫停'}：${cur.label}`;
    }
  } else {
    const lj1 = parseFloat($('lBase').value);
    const lj2 = parseFloat($('lShoulder').value);
    const lg = parseFloat($('lGrip').value);
    leftArm.applyJoints({ j1: lj1, j2: lj2, j3: 0.75, j4: clamp(-0.2 - lj2 - 0.75, -1.5, 1.5), j5: 0, grip: lg });

    const rj1 = parseFloat($('rBase').value);
    const rj2 = parseFloat($('rShoulder').value);
    const rg = parseFloat($('rGrip').value);
    rightArm.applyJoints({ j1: rj1, j2: rj2, j3: 0.75, j4: clamp(-0.2 - rj2 - 0.75, -1.5, 1.5), j5: Math.PI / 2, grip: rg });
  }

  scene.updateMatrixWorld(true);
  leftArm.eeAnchor.getWorldPosition(eeWorldL);
  rightArm.eeAnchor.getWorldPosition(eeWorldR);

  // Cube attachment & handover ownership
  const owner = PHASES[phaseIdx].owner;
  if (!manualMode) {
    if (owner === 'pick') {
      targetCube.position.copy(PICK_POS);
      targetCube.quaternion.identity();
    } else if (owner === 'left' || owner === 'dual') {
      targetCube.position.copy(eeWorldL);
      leftArm.eeAnchor.getWorldQuaternion(eeQuat);
      targetCube.quaternion.copy(eeQuat);
    } else if (owner === 'right') {
      targetCube.position.copy(eeWorldR);
      rightArm.eeAnchor.getWorldQuaternion(eeQuat);
      targetCube.quaternion.copy(eeQuat);
    } else if (owner === 'drop') {
      targetCube.position.copy(DROP_POS);
      targetCube.quaternion.identity();
    }
  }

  // Pulse mid-air handover reticle during handover stage
  const isHandover = !manualMode && PHASES[phaseIdx].stage === 'handover';
  handoverRingMat.opacity = isHandover ? 0.65 : 0.20;
  handoverRingMat.color.setHex(owner === 'dual' ? 0xa9ec70 : 0x38bdf8);

  // Update 3D end-effector trails
  const trailsOn = $('showTrails').checked;
  leftTrail.line.visible = trailsOn;
  rightTrail.line.visible = trailsOn;
  if (trailsOn && (playing || manualMode)) {
    leftTrail.push(eeWorldL);
    rightTrail.push(eeWorldR);
  }

  // Update inter-arm clearance line & telemetry
  const distMm = eeWorldL.distanceTo(eeWorldR) * 1000;
  const posAttr = clearGeo.attributes.position;
  posAttr.setXYZ(0, eeWorldL.x, eeWorldL.y, eeWorldL.z);
  posAttr.setXYZ(1, eeWorldR.x, eeWorldR.y, eeWorldR.z);
  posAttr.needsUpdate = true;
  clearLine.computeLineDistances();
  clearLine.visible = distMm < 360;

  updateHudAndTelemetry(owner, distMm);
}

// --- Camera Presets & UI Controls ---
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

$('play').addEventListener('click', () => {
  if (manualMode) {
    manualMode = false;
    $('manualMode').checked = false;
    playing = true;
  } else {
    playing = !playing;
  }
  $('play').textContent = playing ? '暫停協作' : '繼續協作';
});

$('step').addEventListener('click', () => {
  manualMode = false;
  $('manualMode').checked = false;
  playing = false;
  $('play').textContent = '繼續協作';
  phaseIdx = (phaseIdx + 1) % PHASES.length;
  phaseT = PHASES[phaseIdx].dur * 0.85;
  if (PHASES[phaseIdx].name === 'RELEASE_DROP') cycles++;
  evaluateScene(0);
});

$('reset').addEventListener('click', () => {
  manualMode = false;
  $('manualMode').checked = false;
  playing = true;
  $('play').textContent = '暫停協作';
  phaseIdx = 0;
  phaseT = 0;
  cycles = 0;
  leftTrail.clear();
  rightTrail.clear();
  animateCameraTo('iso');
  evaluateScene(0);
});

$('manualMode').addEventListener('change', e => {
  manualMode = e.target.checked;
  if (manualMode) {
    $('status').textContent = '手動覆寫模式：拖曳右側滑桿即時控制左右臂姿態';
  }
});

['lBase', 'lShoulder', 'lGrip', 'rBase', 'rShoulder', 'rGrip'].forEach(id => {
  $(id).addEventListener('input', () => {
    manualMode = true;
    $('manualMode').checked = true;
    updateSliderLabels();
    $('status').textContent = '手動覆寫模式：拖曳右側滑桿即時控制左右臂姿態';
  });
});

$('speed').addEventListener('input', updateSliderLabels);

function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas.parentElement);
window.addEventListener('resize', resize);
resize();

// --- Main Render Loop ---
function frame(now) {
  requestAnimationFrame(frame);
  const dt = prevNow ? Math.min(0.05, (now - prevNow) / 1000) : 0.016;
  prevNow = now;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  evaluateScene(dt);
  orbit.update();
  renderer.render(scene, camera);
}

evaluateScene(0);
requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  for (const geo of stlCache.values()) geo.dispose();
  camPcbGeo.dispose();
  camLensGeo.dispose();
  matYellowPLA.dispose();
  matServoDark.dispose();
  envRT.dispose();
  renderer.dispose();
});
