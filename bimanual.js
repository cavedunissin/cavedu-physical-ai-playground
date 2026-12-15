import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

// --- Geometry & Kinematics Constants (meters) ---
const BASE_X = 0.27;
const SHOULDER_Y = 0.082;
const L1 = 0.165;
const L2 = 0.155;
const L_WRIST = 0.115; // 0.055 wrist housing + 0.060 gripper pinch center
const CUBE_SIZE = 0.042;
const PICK_POS = new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.14);
const DROP_POS = new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.14);
const HANDOVER_POS = new THREE.Vector3(0.0, 0.24, 0.0);

const CAMERA_VIEWS = {
  iso:      { pos: [0.0, 0.56, 0.78], target: [0.0, 0.16, 0.0] },
  front:    { pos: [0.0, 0.28, 0.88], target: [0.0, 0.18, 0.0] },
  top:      { pos: [0.0, 0.96, 0.08], target: [0.0, 0.08, 0.0] },
  handover: { pos: [0.06, 0.34, 0.38], target: [0.0, 0.23, 0.0] }
};

// --- Three.js Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.45);

const camera = new THREE.PerspectiveCamera(38, 800 / 540, 0.01, 20);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Studio IBL environment map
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
orbit.maxDistance = 1.9;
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
const sb = 0.65;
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

// --- Shared Studio Workbench & Pads ---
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

// Dual circular robot pedestals
function addPedestal(x, accentHex) {
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.088, 0.012, 48),
    new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.42, metalness: 0.58 })
  );
  pad.position.set(x, 0.006, 0);
  pad.receiveShadow = true;
  pad.castShadow = true;
  scene.add(pad);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.086, 0.091, 48),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.001, 0);
  scene.add(ring);
}
addPedestal(-BASE_X, 0x38bdf8);
addPedestal(BASE_X, 0xa9ec70);

// Pick & Drop target pads
function addZonePad(pos, colorHex) {
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.048, 0.003, 36),
    new THREE.MeshStandardMaterial({ color: 0x13202e, roughness: 0.65, metalness: 0.3 })
  );
  disc.position.set(pos.x, 0.0015, pos.z);
  disc.receiveShadow = true;
  scene.add(disc);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.046, 0.052, 48),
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
// Subtle orientation trim on cube
const cubeEdge = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE_SIZE + 0.001, CUBE_SIZE + 0.001, CUBE_SIZE + 0.001)),
  new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.55 })
);
targetCube.add(cubeEdge);
scene.add(targetCube);

// --- 6-DOF SO-101-Style Articulated Robot Arm Builder ---
const matYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.08 });
const matServo = new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.32, metalness: 0.48 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.72 });
const matRubber = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 });

function addBox(parent, w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function addCyl(parent, r, h, mat, x = 0, y = 0, z = 0, rotX = 0, rotZ = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), mat);
  m.position.set(x, y, z);
  m.rotation.set(rotX, 0, rotZ);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function createSO101Arm(baseX, facingYaw, accentHex) {
  const root = new THREE.Group();
  root.position.set(baseX, 0, 0);
  root.rotation.y = facingYaw;
  scene.add(root);

  // Fixed lower collar on pedestal
  addCyl(root, 0.048, 0.024, matServo, 0, 0.024, 0);

  // J1: Base Yaw Turret
  const j1 = new THREE.Group();
  j1.position.set(0, 0.036, 0);
  root.add(j1);
  addCyl(j1, 0.042, 0.028, matYellow, 0, 0.014, 0);
  addBox(j1, 0.044, 0.044, 0.052, matServo, 0, 0.036, 0);
  // Subtle LED accent strip on turret
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.005, 0.054),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  led.position.set(0.018, 0.042, 0);
  j1.add(led);

  // J2: Shoulder Pitch (at y = 0.082 world)
  const j2 = new THREE.Group();
  j2.position.set(0, SHOULDER_Y - 0.036, 0);
  j1.add(j2);
  addCyl(j2, 0.024, 0.058, matServo, 0, 0, 0, Math.PI / 2, 0);
  addCyl(j2, 0.012, 0.062, matMetal, 0, 0, 0, Math.PI / 2, 0);
  // Upper arm twin yellow PLA side rails + structural spine
  addBox(j2, L1, 0.026, 0.010, matYellow, L1 / 2, 0, 0.018);
  addBox(j2, L1, 0.026, 0.010, matYellow, L1 / 2, 0, -0.018);
  addBox(j2, L1 * 0.72, 0.014, 0.028, matServo, L1 * 0.48, 0, 0);

  // J3: Elbow Pitch
  const j3 = new THREE.Group();
  j3.position.set(L1, 0, 0);
  j2.add(j3);
  addCyl(j3, 0.021, 0.052, matServo, 0, 0, 0, Math.PI / 2, 0);
  addCyl(j3, 0.010, 0.056, matMetal, 0, 0, 0, Math.PI / 2, 0);
  // Forearm yellow contoured link
  addBox(j3, L2, 0.022, 0.028, matYellow, L2 / 2, 0, 0);
  addBox(j3, L2 * 0.55, 0.026, 0.018, matServo, L2 * 0.28, 0, 0);

  // J4: Wrist Pitch
  const j4 = new THREE.Group();
  j4.position.set(L2, 0, 0);
  j3.add(j4);
  addCyl(j4, 0.017, 0.042, matServo, 0, 0, 0, Math.PI / 2, 0);
  addBox(j4, 0.048, 0.024, 0.032, matYellow, 0.024, 0, 0);

  // J5: Wrist Roll
  const j5 = new THREE.Group();
  j5.position.set(0.055, 0, 0);
  j4.add(j5);
  addCyl(j5, 0.016, 0.022, matServo, 0.008, 0, 0, 0, Math.PI / 2);
  // Gripper palm crossbar
  addBox(j5, 0.014, 0.068, 0.026, matServo, 0.024, 0, 0);

  // J6: Articulated Parallel Gripper Jaws
  const jawTop = new THREE.Group();
  jawTop.position.set(0.031, 0.024, 0);
  j5.add(jawTop);
  addBox(jawTop, 0.044, 0.009, 0.018, matYellow, 0.022, 0, 0);
  addBox(jawTop, 0.024, 0.004, 0.016, matRubber, 0.030, -0.005, 0);

  const jawBot = new THREE.Group();
  jawBot.position.set(0.031, -0.024, 0);
  j5.add(jawBot);
  addBox(jawBot, 0.044, 0.009, 0.018, matYellow, 0.022, 0, 0);
  addBox(jawBot, 0.024, 0.004, 0.016, matRubber, 0.030, 0.005, 0);

  // Exact pinch-center End-Effector anchor (0.055 + 0.060 = 0.115 from J4)
  const eeAnchor = new THREE.Object3D();
  eeAnchor.position.set(0.060, 0, 0);
  j5.add(eeAnchor);

  const state = { j1: 0, j2: 0.78, j3: -1.1, j4: 0.32, j5: 0, grip: 1 };

  function applyJoints(q) {
    state.j1 = q.j1;
    state.j2 = q.j2;
    state.j3 = q.j3;
    state.j4 = q.j4;
    state.j5 = q.j5;
    state.grip = clamp(q.grip, 0, 1);

    j1.rotation.y = state.j1;
    j2.rotation.z = state.j2;
    j3.rotation.z = state.j3;
    j4.rotation.z = state.j4;
    j5.rotation.x = state.j5;

    // Jaw gap: closed = 0.0215 (snug on 0.042 cube), open = 0.036
    const offset = 0.0215 + state.grip * 0.0155;
    jawTop.position.y = offset;
    jawBot.position.y = -offset;
  }

  return { root, baseX, facingYaw, eeAnchor, state, applyJoints };
}

const leftArm = createSO101Arm(-BASE_X, 0, 0x38bdf8);
const rightArm = createSO101Arm(BASE_X, Math.PI, 0xa9ec70);

// --- Analytical 6-DOF Arm IK ---
function solveArmIK(arm, targetWorld, pitchTarget, rollTarget = 0, grip = 1) {
  // Transform world target into arm-local frame (accounting for baseX & facingYaw)
  const wx = targetWorld.x - arm.baseX;
  const wz = targetWorld.z;
  const cosY = Math.cos(-arm.facingYaw);
  const sinY = Math.sin(-arm.facingYaw);
  const lx = wx * cosY + wz * sinY;
  const lz = -wx * sinY + wz * cosY;

  const j1 = Math.atan2(-lz, lx);
  const rEE = Math.hypot(lx, lz);
  const yEE = targetWorld.y - SHOULDER_Y;

  const rW = rEE - L_WRIST * Math.cos(pitchTarget);
  const yW = yEE - L_WRIST * Math.sin(pitchTarget);

  const dist = clamp(Math.hypot(rW, yW), 0.04, L1 + L2 - 0.004);
  const cosElbow = clamp((dist * dist - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const j3 = -Math.acos(cosElbow); // Elbow-up configuration
  const j2 = Math.atan2(yW, rW) - Math.atan2(L2 * Math.sin(j3), L1 + L2 * Math.cos(j3));
  const j4 = pitchTarget - j2 - j3;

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
  L_READY:      { pos: new THREE.Vector3(-0.12, 0.21, 0.02), pitch: -0.25, roll: 0, grip: 1 },
  L_ABOVE_PICK: { pos: new THREE.Vector3(-0.13, 0.135, 0.14), pitch: -Math.PI / 2, roll: 0, grip: 1 },
  L_AT_PICK:    { pos: new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.14), pitch: -Math.PI / 2, roll: 0, grip: 1 },
  L_GRASP_PICK: { pos: new THREE.Vector3(-0.13, CUBE_SIZE / 2, 0.14), pitch: -Math.PI / 2, roll: 0, grip: 0 },
  L_LIFT_PICK:  { pos: new THREE.Vector3(-0.11, 0.19, 0.10), pitch: -0.65, roll: 0, grip: 0 },
  L_HANDOVER:   { pos: HANDOVER_POS.clone(), pitch: 0, roll: 0, grip: 0 },
  L_RELEASE:    { pos: HANDOVER_POS.clone(), pitch: 0, roll: 0, grip: 1 },
  L_RETRACT:    { pos: new THREE.Vector3(-0.085, 0.24, 0.0), pitch: 0, roll: 0, grip: 1 },

  R_READY:      { pos: new THREE.Vector3(0.12, 0.21, -0.02), pitch: -0.25, roll: 0, grip: 1 },
  R_PRE_HAND:   { pos: new THREE.Vector3(0.075, 0.24, 0.0), pitch: 0, roll: Math.PI / 2, grip: 1 },
  R_AT_HAND:    { pos: HANDOVER_POS.clone(), pitch: 0, roll: Math.PI / 2, grip: 1 },
  R_GRASP_HAND: { pos: HANDOVER_POS.clone(), pitch: 0, roll: Math.PI / 2, grip: 0 },
  R_PULL_BACK:  { pos: new THREE.Vector3(0.085, 0.24, -0.04), pitch: -0.35, roll: 0.4, grip: 0 },
  R_ABOVE_DROP: { pos: new THREE.Vector3(0.13, 0.135, -0.14), pitch: -Math.PI / 2, roll: 0, grip: 0 },
  R_AT_DROP:    { pos: new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.14), pitch: -Math.PI / 2, roll: 0, grip: 0 },
  R_OPEN_DROP:  { pos: new THREE.Vector3(0.13, CUBE_SIZE / 2, -0.14), pitch: -Math.PI / 2, roll: 0, grip: 1 },
  R_LIFT_DROP:  { pos: new THREE.Vector3(0.13, 0.145, -0.14), pitch: -Math.PI / 2, roll: 0, grip: 1 }
};

const PHASES = [
  { name: 'APPROACH_PICK',    stage: 'pick',     dur: 0.95, owner: 'pick',  label: '左臂前往拾取區上方',         l0: P.L_READY,      l1: P.L_ABOVE_PICK, r0: P.R_READY,      r1: P.R_READY },
  { name: 'DESCEND_PICK',     stage: 'pick',     dur: 0.65, owner: 'pick',  label: '左臂下降對準目標方塊',       l0: P.L_ABOVE_PICK, l1: P.L_AT_PICK,    r0: P.R_READY,      r1: P.R_READY },
  { name: 'GRASP_LEFT',       stage: 'pick',     dur: 0.45, owner: 'left',  label: '左臂夾爪閉合夾取方塊',       l0: P.L_AT_PICK,    l1: P.L_GRASP_PICK, r0: P.R_READY,      r1: P.R_READY },
  { name: 'LIFT_TO_HANDOVER', stage: 'handover', dur: 1.15, owner: 'left',  label: '左臂抬升至空中交接點、右臂預備', l0: P.L_GRASP_PICK, l1: P.L_HANDOVER,   r0: P.R_READY,      r1: P.R_PRE_HAND },
  { name: 'HANDOVER_ENGAGE',  stage: 'handover', dur: 0.65, owner: 'left',  label: '右臂 90° 正交切入交接點',     l0: P.L_HANDOVER,   l1: P.L_HANDOVER,   r0: P.R_PRE_HAND,   r1: P.R_AT_HAND },
  { name: 'HANDOVER_GRASP',   stage: 'handover', dur: 0.50, owner: 'dual',  label: '雙臂同步夾持確認交接',       l0: P.L_HANDOVER,   l1: P.L_HANDOVER,   r0: P.R_AT_HAND,    r1: P.R_GRASP_HAND },
  { name: 'HANDOVER_RELEASE', stage: 'handover', dur: 0.55, owner: 'right', label: '左臂釋放並退離，右臂接手',    l0: P.L_RELEASE,    l1: P.L_RETRACT,    r0: P.R_GRASP_HAND, r1: P.R_GRASP_HAND },
  { name: 'CARRY_TO_DROP',    stage: 'place',    dur: 1.15, owner: 'right', label: '右臂搬運方塊至目標放置區',    l0: P.L_RETRACT,    l1: P.L_READY,      r0: P.R_GRASP_HAND, r1: P.R_ABOVE_DROP },
  { name: 'DESCEND_PLACE',    stage: 'place',    dur: 0.65, owner: 'right', label: '右臂緩降放置方塊',           l0: P.L_READY,      l1: P.L_READY,      r0: P.R_ABOVE_DROP, r1: P.R_AT_DROP },
  { name: 'RELEASE_DROP',     stage: 'place',    dur: 0.55, owner: 'drop',  label: '右臂放開方塊並抬升',         l0: P.L_READY,      l1: P.L_READY,      r0: P.R_OPEN_DROP,  r1: P.R_LIFT_DROP },
  { name: 'RETURN_HOME',      stage: 'return',   dur: 0.85, owner: 'drop',  label: '雙臂歸位準備下一輪循環',      l0: P.L_READY,      l1: P.L_READY,      r0: P.R_LIFT_DROP,  r1: P.R_READY }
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
  $('lShoulder').value = clamp(leftArm.state.j2, -0.4, 1.65).toFixed(2);
  $('lGrip').value = leftArm.state.grip.toFixed(2);
  $('rBase').value = clamp(rightArm.state.j1, -1.4, 1.4).toFixed(2);
  $('rShoulder').value = clamp(rightArm.state.j2, -0.4, 1.65).toFixed(2);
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
      // Clear trails cleanly on fresh cycle start
      leftTrail.clear();
      rightTrail.clear();
    }
  }
}

function evaluateScene(dt) {
  const ph = PHASES[phaseIdx];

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
    $('status').textContent = `${playing ? '協作執行中' : '已暫停'}：${cur.label}`;
  } else {
    // Manual override applies J1, J2, J6 directly while keeping natural elbow/wrist posture
    const lj1 = parseFloat($('lBase').value);
    const lj2 = parseFloat($('lShoulder').value);
    const lg = parseFloat($('lGrip').value);
    leftArm.applyJoints({ j1: lj1, j2: lj2, j3: -1.15, j4: 1.15 - lj2, j5: 0, grip: lg });

    const rj1 = parseFloat($('rBase').value);
    const rj2 = parseFloat($('rShoulder').value);
    const rg = parseFloat($('rGrip').value);
    rightArm.applyJoints({ j1: rj1, j2: rj2, j3: -1.15, j4: 1.15 - rj2, j5: Math.PI / 2, grip: rg });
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
  envRT.dispose();
  renderer.dispose();
});
