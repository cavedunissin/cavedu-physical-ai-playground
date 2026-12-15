import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

// --- DOM References ---
const canvas = $('scene');
const archCanvas = $('arch-canvas');
const archCtx = archCanvas ? archCanvas.getContext('2d') : null;
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const stageHud = $('stage-hud');
const statusEl = $('status');
const consoleTitle = $('console-title');
const modePill = $('mode-pill');
const taskListEl = $('task-list');
const taskCountEl = $('task-count');
const telemetryTag = $('telemetry-tag');
const archBadge = $('arch-badge');
const helixPromptWrap = $('helix-prompt-wrap');
const helixInput = $('helix-input');
const helixSendBtn = $('helix-send');

const runBtn = $('run');
const pushBtn = $('push');
const resetBtn = $('reset');

const vtHz = $('vt-hz');
const vtK1 = $('vt-k1');
const vtV1 = $('vt-v1');
const vtK2 = $('vt-k2');
const vtV2 = $('vt-v2');

const mLabels = [$('m1-label'), $('m2-label'), $('m3-label'), $('m4-label')];
const mVals = [$('m1-val'), $('m2-val'), $('m3-val'), $('m4-val')];
const mSubs = [$('m1-sub'), $('m2-sub'), $('m3-sub'), $('m4-sub')];

// --- Robot Metadata & Task Definitions ---
const ROBOT_CONFIG = {
  atlas: {
    name: 'Electric Atlas',
    consoleTitle: 'Electric Atlas 控制控制台',
    pill: 'WHOLE-BODY MPC',
    pillClass: '',
    hudLabel: 'ATLAS · 500 Hz MPC',
    telemetryTag: 'WHOLE-BODY MPC',
    archBadge: '500 Hz WB-MPC',
    accentHex: 0x38bdf8,
    accentCss: '#38bdf8',
    hzText: '500 Hz',
    vtK1: 'TORQUE',
    vtK2: 'ANG MOM',
    metricsMeta: [
      ['Peak Joint Torque', 'Hip / Waist Rotary'],
      ['Angular Momentum', 'Centroidal Balance'],
      ['ZMP Stability Margin', 'Support Polygon'],
      ['Control Loop', '2.0 ms QP Solve']
    ],
    tasks: [
      { id: 'standup_360', label: '1. 360° 軀幹旋轉站起', tag: '360° JOINT' },
      { id: 'box_transfer', label: '2. 工業料箱搬運 (Box Transfer)', tag: 'MPC PICK' },
      { id: 'push_recovery', label: '3. 外力推擠抗干擾', tag: 'BALANCE' }
    ],
    cameras: {
      iso:   { pos: [2.25, 1.85, 2.55], target: [0.0, 0.92, 0.0] },
      front: { pos: [0.05, 1.32, 3.05], target: [0.0, 0.92, 0.0] },
      side:  { pos: [3.05, 1.32, 0.05], target: [0.0, 0.92, 0.0] },
      top:   { pos: [0.05, 4.10, 0.55], target: [0.0, 0.65, 0.0] }
    }
  },
  figure: {
    name: 'Figure 02 × Helix',
    consoleTitle: 'Figure 02 × Helix VLA 控制台',
    pill: 'S2 7Hz + S1 200Hz',
    pillClass: 'figure',
    hudLabel: 'FIGURE 02 · HELIX VLA',
    telemetryTag: 'DUAL-SYSTEM VLA',
    archBadge: 'S2 7Hz → S1 200Hz',
    accentHex: 0xa855f7,
    accentCss: '#a855f7',
    hzText: '7 + 200 Hz',
    vtK1: 'S2 LATENT',
    vtK2: 'S1 ACTION',
    metricsMeta: [
      ['System 2 (VLM)', 'Semantic Latent Vector'],
      ['System 1 (Policy)', 'Visuomotor Continuous'],
      ['Bimanual Sync', 'Dual-Arm Coordination'],
      ['Language Priority', 'Zero-Shot Re-Tasking']
    ],
    tasks: [
      { id: 'helix_sort', label: '1. Helix 雙手物流分類', tag: 'BIMANUAL' },
      { id: 'helix_reassign', label: '2. 自然語言即時改派任務', tag: 'S2 RE-PLAN' }
    ],
    cameras: {
      iso:   { pos: [2.05, 1.82, 2.35], target: [0.0, 0.98, 0.25] },
      front: { pos: [0.0, 1.48, 2.75], target: [0.0, 0.98, 0.22] },
      side:  { pos: [2.75, 1.42, 0.35], target: [0.0, 0.98, 0.25] },
      top:   { pos: [0.0, 3.65, 0.72], target: [0.0, 0.75, 0.32] }
    }
  },
  optimus: {
    name: 'Optimus Gen 2',
    consoleTitle: 'Optimus Gen 2 視覺神經網路控制台',
    pill: 'E2E NEURAL NET',
    pillClass: 'optimus',
    hudLabel: 'OPTIMUS GEN 2 · 100 Hz E2E',
    telemetryTag: 'VISION-TO-ACTION',
    archBadge: '100 Hz E2E NN',
    accentHex: 0xf43f5e,
    accentCss: '#f43f5e',
    hzText: '100 Hz',
    vtK1: 'OCCUPANCY',
    vtK2: 'HAND DOF',
    metricsMeta: [
      ['Occupancy Voxels', 'Multi-Cam 3D Grid'],
      ['E2E Policy Latency', 'FSD-Derived Neural Net'],
      ['Dexterous Hands', '11-DoF Tactile Grip'],
      ['Whole-Body Gait', '28-DoF Smooth Actuation']
    ],
    tasks: [
      { id: 'battery_sort', label: '1. 4680 電池分揀 (End-to-End Vision)', tag: '11-DOF HAND' },
      { id: 'bipedal_walk', label: '2. 雙足流暢行走', tag: 'HUMAN GAIT' }
    ],
    cameras: {
      iso:   { pos: [2.05, 1.78, 2.40], target: [0.0, 0.96, 0.20] },
      front: { pos: [0.0, 1.42, 2.85], target: [0.0, 0.96, 0.18] },
      side:  { pos: [2.85, 1.38, 0.20], target: [0.0, 0.96, 0.18] },
      top:   { pos: [0.0, 3.75, 0.65], target: [0.0, 0.72, 0.22] }
    }
  }
};

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080d16);
scene.fog = new THREE.FogExp2(0x080d16, 0.085);

const camera = new THREE.PerspectiveCamera(38, 840 / 550, 0.05, 40);
camera.position.set(...ROBOT_CONFIG.atlas.cameras.iso.pos);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;

// Studio IBL Environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.78;
pmrem.dispose();

let camAnim = null;
let currentView = 'iso';

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...ROBOT_CONFIG.atlas.cameras.iso.target);
orbit.minDistance = 0.9;
orbit.maxDistance = 6.5;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-Point + Dynamic Accent Rim Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x152030, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.35);
keyLight.position.set(2.8, 4.8, 3.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 14;
const sb = 2.6;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.008;
scene.add(keyLight);

const accentRimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
accentRimLight.position.set(-2.8, 2.4, -2.5);
scene.add(accentRimLight);

const warmRimLight = new THREE.DirectionalLight(0xa855f7, 0.65);
warmRimLight.position.set(2.4, 1.8, -2.6);
scene.add(warmRimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-1.8, 1.6, 2.4);
scene.add(fillLight);

// --- Circular PBR Arena Plinth ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.MeshStandardMaterial({ color: 0x09101a, roughness: 0.9, metalness: 0.14 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

const studioGrid = new THREE.GridHelper(10, 40, 0x243b55, 0x122030);
studioGrid.position.y = -0.002;
studioGrid.material.transparent = true;
studioGrid.material.opacity = 0.42;
scene.add(studioGrid);

const plinthMat = new THREE.MeshStandardMaterial({
  color: 0x0f1926,
  roughness: 0.52,
  metalness: 0.35
});
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.82, 0.04, 64), plinthMat);
plinth.position.y = -0.02;
plinth.receiveShadow = true;
scene.add(plinth);

const plinthGlowMat = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 1.5,
  roughness: 0.2,
  metalness: 0.1
});
const plinthGlowRing = new THREE.Mesh(new THREE.TorusGeometry(1.73, 0.012, 16, 96), plinthGlowMat);
plinthGlowRing.rotation.x = Math.PI / 2;
plinthGlowRing.position.y = 0.002;
scene.add(plinthGlowRing);

// --- Shared Physics & Overlay Helpers ---
function makeShadowMesh(geom, mat) {
  const m = new THREE.Mesh(geom, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ZMP / CoM Ground Projection Overlay (shared, follows active robot)
const physicsOverlayGroup = new THREE.Group();
scene.add(physicsOverlayGroup);

const zmpOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.24, 0.265, 48),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
);
zmpOuter.rotation.x = -Math.PI / 2;
zmpOuter.position.y = 0.006;
physicsOverlayGroup.add(zmpOuter);

const zmpDot = new THREE.Mesh(
  new THREE.CircleGeometry(0.045, 24),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
zmpDot.rotation.x = -Math.PI / 2;
zmpDot.position.y = 0.009;
physicsOverlayGroup.add(zmpDot);

const comLineMat = new THREE.LineBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.6 });
const comLineGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.95, 0), new THREE.Vector3(0, 0.01, 0)]);
const comLine = new THREE.Line(comLineGeom, comLineMat);
physicsOverlayGroup.add(comLine);

// External Disturbance Force Arrow (shown on push)
const pushArrowGroup = new THREE.Group();
pushArrowGroup.visible = false;
const arrowShaft = new THREE.Mesh(
  new THREE.CylinderGeometry(0.018, 0.018, 0.55, 16),
  new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 1.4 })
);
arrowShaft.rotation.z = Math.PI / 2;
arrowShaft.position.x = -0.34;
const arrowHead = new THREE.Mesh(
  new THREE.ConeGeometry(0.055, 0.14, 16),
  new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xef4444, emissiveIntensity: 1.8 })
);
arrowHead.rotation.z = -Math.PI / 2;
arrowHead.position.x = -0.04;
pushArrowGroup.add(arrowShaft, arrowHead);
physicsOverlayGroup.add(pushArrowGroup);

// Vision / Semantic Overlay Group (per-robot visuals toggled cleanly)
const visionOverlayGroup = new THREE.Group();
scene.add(visionOverlayGroup);

// 3D Action Trajectory Arc Overlay
const trajOverlayGroup = new THREE.Group();
scene.add(trajOverlayGroup);

function buildTrajectoryArc(colorHex) {
  const pts = [];
  for (let i = 0; i <= 32; i++) pts.push(new THREE.Vector3(0, 0.5, 0));
  const geom = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
  const line = new THREE.Line(geom, mat);
  trajOverlayGroup.add(line);
  return line;
}

const leftTrajLine = buildTrajectoryArc(0x38bdf8);
const rightTrajLine = buildTrajectoryArc(0xa9ec70);

function updateArcLine(line, p0, p1, lift = 0.22) {
  const pos = line.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = i / (pos.count - 1);
    const x = lerp(p0.x, p1.x, t);
    const z = lerp(p0.z, p1.z, t);
    const y = lerp(p0.y, p1.y, t) + Math.sin(t * Math.PI) * lift;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
}

// =========================================================================
// ARTICULATED HUMANOID BUILDER FACTORY (PBR Studio Quality)
// =========================================================================
function createHumanoidRig(style) {
  const root = new THREE.Group();
  const joints = {};

  // Palette per manufacturer
  let primaryMat, secondaryMat, jointMat, accentEmissiveMat, visorMat;

  if (style === 'atlas') {
    primaryMat = new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.34, metalness: 0.25 });
    secondaryMat = new THREE.MeshStandardMaterial({ color: 0x1d2633, roughness: 0.42, metalness: 0.72 });
    jointMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.85 });
    accentEmissiveMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 2.2, roughness: 0.15 });
    visorMat = new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.1, metalness: 0.9 });
  } else if (style === 'figure') {
    primaryMat = new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.48, metalness: 0.55 });
    secondaryMat = new THREE.MeshStandardMaterial({ color: 0xb8c5d4, roughness: 0.26, metalness: 0.82 });
    jointMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.35, metalness: 0.78 });
    accentEmissiveMat = new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0xa855f7, emissiveIntensity: 2.0, roughness: 0.15 });
    visorMat = new THREE.MeshStandardMaterial({ color: 0x060910, roughness: 0.08, metalness: 0.92 });
  } else {
    // optimus
    primaryMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22, metalness: 0.18 });
    secondaryMat = new THREE.MeshStandardMaterial({ color: 0x111722, roughness: 0.42, metalness: 0.62 });
    jointMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 });
    accentEmissiveMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, emissive: 0xf43f5e, emissiveIntensity: 1.8, roughness: 0.18 });
    visorMat = new THREE.MeshStandardMaterial({ color: 0x05070c, roughness: 0.06, metalness: 0.96 });
  }

  // Pelvis / Root Body (y = 0.94 when standing)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);
  joints.pelvis = pelvis;

  const pelvisMesh = makeShadowMesh(new THREE.BoxGeometry(0.28, 0.13, 0.18), secondaryMat);
  pelvis.add(pelvisMesh);

  // Rotary Waist Actuator (360-degree yaw + pitch/roll)
  const waistYaw = new THREE.Group();
  waistYaw.position.set(0, 0.08, 0);
  pelvis.add(waistYaw);
  joints.waistYaw = waistYaw;

  const waistRing = makeShadowMesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 28), jointMat);
  waistYaw.add(waistRing);
  if (style === 'atlas') {
    const waistHalo = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 12, 36), accentEmissiveMat);
    waistHalo.rotation.x = Math.PI / 2;
    waistYaw.add(waistHalo);
  }

  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  waistYaw.add(torso);
  joints.torso = torso;

  // Torso Sculpting per manufacturer
  if (style === 'atlas') {
    const core = makeShadowMesh(new THREE.BoxGeometry(0.32, 0.42, 0.21), secondaryMat);
    core.position.y = 0.23;
    torso.add(core);
    const frontPlate = makeShadowMesh(new THREE.BoxGeometry(0.27, 0.34, 0.04), primaryMat);
    frontPlate.position.set(0, 0.25, 0.11);
    torso.add(frontPlate);
    const backPack = makeShadowMesh(new THREE.BoxGeometry(0.24, 0.34, 0.11), primaryMat);
    backPack.position.set(0, 0.25, -0.14);
    torso.add(backPack);
    const chestLed = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.016, 0.01), accentEmissiveMat);
    chestLed.position.set(0, 0.34, 0.132);
    torso.add(chestLed);
  } else if (style === 'figure') {
    const core = makeShadowMesh(new THREE.BoxGeometry(0.30, 0.41, 0.19), primaryMat);
    core.position.y = 0.23;
    torso.add(core);
    const chestArmor = makeShadowMesh(new THREE.BoxGeometry(0.29, 0.27, 0.21), secondaryMat);
    chestArmor.position.set(0, 0.28, 0.01);
    torso.add(chestArmor);
    const chestSlit = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.014, 0.01), accentEmissiveMat);
    chestSlit.position.set(0, 0.31, 0.118);
    torso.add(chestSlit);
  } else {
    // Optimus Gen 2 sculpted pearl-white chest over obsidian core
    const innerCore = makeShadowMesh(new THREE.BoxGeometry(0.27, 0.40, 0.18), secondaryMat);
    innerCore.position.y = 0.22;
    torso.add(innerCore);
    const whiteChest = makeShadowMesh(new THREE.BoxGeometry(0.32, 0.28, 0.21), primaryMat);
    whiteChest.position.set(0, 0.29, 0.015);
    torso.add(whiteChest);
    const collar = makeShadowMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 24), secondaryMat);
    collar.position.set(0, 0.44, 0);
    torso.add(collar);
  }

  // Neck & Signature Head
  const neck = new THREE.Group();
  neck.position.set(0, 0.47, 0);
  torso.add(neck);
  joints.neck = neck;

  const neckPost = makeShadowMesh(new THREE.CylinderGeometry(0.042, 0.048, 0.09, 20), jointMat);
  neckPost.position.y = 0.04;
  neck.add(neckPost);

  const head = new THREE.Group();
  head.position.set(0, 0.14, 0);
  neck.add(head);
  joints.head = head;

  if (style === 'atlas') {
    // Iconic Electric Atlas Circular Ring Head with Front LED Halo!
    const headHousing = makeShadowMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.085, 36), secondaryMat);
    headHousing.rotation.x = Math.PI / 2;
    head.add(headHousing);

    const outerRing = makeShadowMesh(new THREE.TorusGeometry(0.122, 0.016, 16, 48), primaryMat);
    outerRing.position.z = 0.036;
    head.add(outerRing);

    const ledHalo = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.011, 14, 48), accentEmissiveMat);
    ledHalo.position.z = 0.044;
    head.add(ledHalo);
    joints.headHalo = ledHalo;

    const lensCore = new THREE.Mesh(new THREE.CircleGeometry(0.075, 32), visorMat);
    lensCore.position.z = 0.044;
    head.add(lensCore);

    const backCap = makeShadowMesh(new THREE.CylinderGeometry(0.115, 0.115, 0.02, 32), primaryMat);
    backCap.rotation.x = Math.PI / 2;
    backCap.position.z = -0.045;
    head.add(backCap);
  } else if (style === 'figure') {
    // Figure 02 Sleek Matte-Black Curved Head + Glowing Visor Slit
    const skull = makeShadowMesh(new THREE.CapsuleGeometry(0.095, 0.07, 14, 24), primaryMat);
    skull.scale.set(0.95, 1.05, 1.1);
    head.add(skull);

    const faceShield = makeShadowMesh(new THREE.SphereGeometry(0.098, 24, 20, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.22, Math.PI * 0.56), visorMat);
    faceShield.rotation.y = Math.PI * 0.5;
    faceShield.position.z = 0.015;
    head.add(faceShield);

    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.018), accentEmissiveMat);
    visorSlit.position.set(0, 0.018, 0.105);
    head.add(visorSlit);
    joints.headHalo = visorSlit;
  } else {
    // Tesla Optimus Gen 2 Pearl-White Helmet + Curved Obsidian Black Glass Visor
    const helmet = makeShadowMesh(new THREE.SphereGeometry(0.105, 28, 24), primaryMat);
    helmet.scale.set(0.92, 1.12, 1.08);
    head.add(helmet);

    const visor = makeShadowMesh(new THREE.SphereGeometry(0.104, 28, 24, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.2, Math.PI * 0.62), visorMat);
    visor.rotation.y = Math.PI * 0.5;
    visor.scale.set(0.94, 1.08, 1.09);
    visor.position.z = 0.012;
    head.add(visor);

    const chinTrim = makeShadowMesh(new THREE.BoxGeometry(0.08, 0.012, 0.014), accentEmissiveMat);
    chinTrim.position.set(0, -0.055, 0.095);
    head.add(chinTrim);
    joints.headHalo = chinTrim;
  }

  // Arms Builder (Left & Right)
  function buildArm(side) {
    const s = side === 'L' ? 1 : -1;
    const shoulder = new THREE.Group();
    shoulder.position.set(s * 0.22, 0.38, 0);
    torso.add(shoulder);

    // Rotary shoulder housing
    const shHousing = makeShadowMesh(new THREE.CylinderGeometry(0.058, 0.058, 0.09, 24), jointMat);
    shHousing.rotation.z = Math.PI / 2;
    shoulder.add(shHousing);
    if (style === 'atlas') {
      const shRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 10, 28), accentEmissiveMat);
      shRing.rotation.y = Math.PI / 2;
      shRing.position.x = s * 0.045;
      shoulder.add(shRing);
    }

    const upperArmMesh = makeShadowMesh(
      new THREE.CapsuleGeometry(0.046, 0.22, 10, 18),
      style === 'figure' ? primaryMat : primaryMat
    );
    upperArmMesh.position.y = -0.15;
    shoulder.add(upperArmMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.30, 0);
    shoulder.add(elbow);

    const elJoint = makeShadowMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 20), jointMat);
    elJoint.rotation.z = Math.PI / 2;
    elbow.add(elJoint);

    const foreArmMesh = makeShadowMesh(
      new THREE.CapsuleGeometry(0.038, 0.20, 10, 18),
      style === 'optimus' ? secondaryMat : (style === 'figure' ? secondaryMat : secondaryMat)
    );
    foreArmMesh.position.y = -0.14;
    elbow.add(foreArmMesh);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.27, 0);
    elbow.add(wrist);

    const palm = makeShadowMesh(new THREE.BoxGeometry(0.058, 0.075, 0.028), jointMat);
    palm.position.y = -0.035;
    wrist.add(palm);

    // Fingers / Gripper
    const fingers = [];
    const fingerCount = style === 'atlas' ? 3 : 4;
    for (let i = 0; i < fingerCount; i++) {
      const fPivot = new THREE.Group();
      const fx = ((i / (fingerCount - 1)) - 0.5) * 0.048;
      fPivot.position.set(fx, -0.072, 0);
      const fMesh = makeShadowMesh(
        new THREE.CapsuleGeometry(0.0075, 0.042, 6, 10),
        style === 'optimus' ? primaryMat : jointMat
      );
      fMesh.position.y = -0.025;
      fPivot.add(fMesh);
      if (style === 'optimus') {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 10), accentEmissiveMat);
        tip.position.y = -0.052;
        fPivot.add(tip);
      }
      wrist.add(fPivot);
      fingers.push(fPivot);
    }

    // Thumb
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-s * 0.032, -0.042, 0.015);
    const thumbMesh = makeShadowMesh(new THREE.CapsuleGeometry(0.008, 0.036, 6, 10), jointMat);
    thumbMesh.position.y = -0.02;
    thumbPivot.add(thumbMesh);
    wrist.add(thumbPivot);

    // Hand attachment socket for props
    const grabSocket = new THREE.Group();
    grabSocket.position.set(0, -0.09, 0.04);
    wrist.add(grabSocket);

    joints[`shoulder${side}`] = shoulder;
    joints[`elbow${side}`] = elbow;
    joints[`wrist${side}`] = wrist;
    joints[`fingers${side}`] = fingers;
    joints[`thumb${side}`] = thumbPivot;
    joints[`socket${side}`] = grabSocket;
  }

  buildArm('L');
  buildArm('R');

  // Legs Builder (Left & Right)
  function buildLeg(side) {
    const s = side === 'L' ? 1 : -1;
    const hip = new THREE.Group();
    hip.position.set(s * 0.115, -0.05, 0);
    pelvis.add(hip);

    const hipJoint = makeShadowMesh(new THREE.CylinderGeometry(0.062, 0.062, 0.09, 24), jointMat);
    hipJoint.rotation.z = Math.PI / 2;
    hip.add(hipJoint);
    if (style === 'atlas') {
      const hipRing = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.006, 10, 28), accentEmissiveMat);
      hipRing.rotation.y = Math.PI / 2;
      hipRing.position.x = s * 0.046;
      hip.add(hipRing);
    }

    const thighMesh = makeShadowMesh(
      new THREE.CapsuleGeometry(0.062, 0.30, 12, 20),
      style === 'figure' ? primaryMat : primaryMat
    );
    thighMesh.position.y = -0.21;
    hip.add(thighMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const kneeJoint = makeShadowMesh(new THREE.CylinderGeometry(0.052, 0.052, 0.08, 22), jointMat);
    kneeJoint.rotation.z = Math.PI / 2;
    knee.add(kneeJoint);

    const shinMesh = makeShadowMesh(
      new THREE.CapsuleGeometry(0.048, 0.30, 12, 20),
      style === 'optimus' ? primaryMat : secondaryMat
    );
    shinMesh.position.y = -0.21;
    knee.add(shinMesh);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.42, 0);
    knee.add(ankle);

    const foot = makeShadowMesh(new THREE.BoxGeometry(0.105, 0.05, 0.22), secondaryMat);
    foot.position.set(0, -0.025, 0.045);
    ankle.add(foot);

    const sole = makeShadowMesh(new THREE.BoxGeometry(0.11, 0.014, 0.23), jointMat);
    sole.position.set(0, -0.052, 0.045);
    ankle.add(sole);

    joints[`hip${side}`] = hip;
    joints[`knee${side}`] = knee;
    joints[`ankle${side}`] = ankle;
  }

  buildLeg('L');
  buildLeg('R');

  return { root, joints };
}

function setHandGrip(joints, side, amount) {
  const fingers = joints[`fingers${side}`];
  const thumb = joints[`thumb${side}`];
  if (fingers) {
    for (const f of fingers) f.rotation.x = -amount * 1.15;
  }
  if (thumb) {
    thumb.rotation.x = -amount * 0.65;
    thumb.rotation.z = (side === 'L' ? -1 : 1) * amount * 0.45;
  }
}

function resetRigPose(joints) {
  joints.pelvis.position.set(0, 0.94, 0);
  joints.pelvis.rotation.set(0, 0, 0);
  joints.waistYaw.rotation.set(0, 0, 0);
  joints.torso.rotation.set(0, 0, 0);
  joints.neck.rotation.set(0, 0, 0);
  joints.head.rotation.set(0, 0, 0);
  for (const s of ['L', 'R']) {
    joints[`shoulder${s}`].rotation.set(0, 0, 0);
    joints[`elbow${s}`].rotation.set(-0.22, 0, 0);
    joints[`wrist${s}`].rotation.set(0, 0, 0);
    joints[`hip${s}`].rotation.set(0, 0, 0);
    joints[`knee${s}`].rotation.set(0, 0, 0);
    joints[`ankle${s}`].rotation.set(0, 0, 0);
    setHandGrip(joints, s, 0.15);
  }
}

// =========================================================================
// BUILD ALL 3 FLAGSHIP STUDIOS (Robots + Environment Props)
// =========================================================================
const studios = {
  atlas: new THREE.Group(),
  figure: new THREE.Group(),
  optimus: new THREE.Group()
};
scene.add(studios.atlas, studios.figure, studios.optimus);

const rigs = {
  atlas: createHumanoidRig('atlas'),
  figure: createHumanoidRig('figure'),
  optimus: createHumanoidRig('optimus')
};
studios.atlas.add(rigs.atlas.root);
studios.figure.add(rigs.figure.root);
studios.optimus.add(rigs.optimus.root);

// --- STUDIO 1 PROPS: Boston Dynamics Industrial Racks & Automotive Crate ---
const rackMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.45, metalness: 0.72 });
const rackTopMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 });

function makeIndustrialStand(x, z, accentColor) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const top = makeShadowMesh(new THREE.BoxGeometry(0.54, 0.04, 0.48), rackTopMat);
  top.position.y = 0.72;
  g.add(top);
  for (const lx of [-0.23, 0.23]) {
    for (const lz of [-0.20, 0.20]) {
      const leg = makeShadowMesh(new THREE.BoxGeometry(0.04, 0.72, 0.04), rackMat);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    }
  }
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.50, 0.015, 0.015),
    new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.2 })
  );
  strip.position.set(0, 0.74, 0.235);
  g.add(strip);
  return g;
}

const atlasLeftStand = makeIndustrialStand(-0.76, 0.32, 0x38bdf8);
const atlasRightStand = makeIndustrialStand(0.76, 0.32, 0xa9ec70);
studios.atlas.add(atlasLeftStand, atlasRightStand);

const atlasBox = new THREE.Group();
const boxBody = makeShadowMesh(
  new THREE.BoxGeometry(0.32, 0.20, 0.24),
  new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.22 })
);
const boxBand = makeShadowMesh(
  new THREE.BoxGeometry(0.33, 0.035, 0.25),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 })
);
atlasBox.add(boxBody, boxBand);
atlasBox.position.set(-0.76, 0.84, 0.32);
studios.atlas.add(atlasBox);

// --- STUDIO 2 PROPS: Figure 02 Logistics Sorting Table & Parcels ---
const figureTableGroup = new THREE.Group();
studios.figure.add(figureTableGroup);

const figTableTop = makeShadowMesh(
  new THREE.BoxGeometry(1.48, 0.05, 0.64),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.38 })
);
figTableTop.position.set(0, 0.80, 0.58);
figureTableGroup.add(figTableTop);

for (const lx of [-0.66, 0.66]) {
  for (const lz of [0.32, 0.84]) {
    const leg = makeShadowMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.80, 14), rackMat);
    leg.position.set(lx, 0.40, lz);
    figureTableGroup.add(leg);
  }
}

function makeSortBin(x, z, colorHex) {
  const g = new THREE.Group();
  g.position.set(x, 0.825, z);
  const base = makeShadowMesh(
    new THREE.BoxGeometry(0.36, 0.02, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
  );
  g.add(base);
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.37, 0.055, 0.33),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.55, transparent: true, opacity: 0.45 })
  );
  rim.position.y = 0.035;
  g.add(rim);
  return g;
}

const figBinA = makeSortBin(-0.50, 0.58, 0x38bdf8); // Left Bin A
const figBinB = makeSortBin(0.50, 0.58, 0xa855f7);  // Right Bin B
figureTableGroup.add(figBinA, figBinB);

const figParcels = [
  {
    name: '紅色急件',
    mesh: makeShadowMesh(new THREE.BoxGeometry(0.11, 0.085, 0.11), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15 })),
    home: new THREE.Vector3(0.08, 0.87, 0.48)
  },
  {
    name: '藍色醫療箱',
    mesh: makeShadowMesh(new THREE.BoxGeometry(0.12, 0.08, 0.10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.25 })),
    home: new THREE.Vector3(-0.12, 0.87, 0.54)
  },
  {
    name: '琥珀零件筒',
    mesh: makeShadowMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.45 })),
    home: new THREE.Vector3(0.02, 0.88, 0.68)
  }
];
for (const p of figParcels) {
  p.mesh.position.copy(p.home);
  figureTableGroup.add(p.mesh);
}

// Figure 02 Semantic Target Ring (inside visionOverlayGroup)
const figTargetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.09, 0.115, 32),
  new THREE.MeshBasicMaterial({ color: 0xd8b4fe, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
figTargetRing.rotation.x = -Math.PI / 2;
visionOverlayGroup.add(figTargetRing);

// --- STUDIO 3 PROPS: Tesla Optimus 4680 Battery Sorting Tray & Occupancy Voxels ---
const optimusTableGroup = new THREE.Group();
studios.optimus.add(optimusTableGroup);

const optTableTop = makeShadowMesh(
  new THREE.BoxGeometry(1.32, 0.045, 0.58),
  new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.45, metalness: 0.42 })
);
optTableTop.position.set(0, 0.82, 0.54);
optimusTableGroup.add(optTableTop);

for (const lx of [-0.58, 0.58]) {
  for (const lz of [0.30, 0.78]) {
    const leg = makeShadowMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.82, 14), rackMat);
    leg.position.set(lx, 0.41, lz);
    optimusTableGroup.add(leg);
  }
}

// Precision 4680 Slot Tray on Right
const batteryTray = makeShadowMesh(
  new THREE.BoxGeometry(0.38, 0.035, 0.28),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 })
);
batteryTray.position.set(0.28, 0.86, 0.54);
optimusTableGroup.add(batteryTray);

// 4680 Cylindrical Battery Cells
const cellMetalMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.18, metalness: 0.92 });
const cellCapMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.7, roughness: 0.25 });

function make4680Cell() {
  const g = new THREE.Group();
  const body = makeShadowMesh(new THREE.CylinderGeometry(0.023, 0.023, 0.082, 20), cellMetalMat);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.008, 20), cellCapMat);
  cap.position.y = 0.043;
  g.add(body, cap);
  return g;
}

const optCells = [];
const cellStarts = [
  new THREE.Vector3(-0.32, 0.885, 0.48),
  new THREE.Vector3(-0.22, 0.885, 0.54),
  new THREE.Vector3(-0.30, 0.885, 0.61),
  new THREE.Vector3(-0.18, 0.885, 0.47)
];
const cellSlots = [
  new THREE.Vector3(0.20, 0.905, 0.48),
  new THREE.Vector3(0.34, 0.905, 0.48),
  new THREE.Vector3(0.20, 0.905, 0.60),
  new THREE.Vector3(0.34, 0.905, 0.60)
];
for (let i = 0; i < cellStarts.length; i++) {
  const cell = make4680Cell();
  cell.position.copy(cellStarts[i]);
  optimusTableGroup.add(cell);
  optCells.push({ mesh: cell, start: cellStarts[i], slot: cellSlots[i] });
}

// 3D Occupancy Network Voxel Overlay (for Optimus)
const occupancyGroup = new THREE.Group();
const voxelGeom = new THREE.BoxGeometry(0.055, 0.055, 0.055);
const voxelMat = new THREE.MeshBasicMaterial({
  color: 0xf43f5e,
  wireframe: true,
  transparent: true,
  opacity: 0.42
});
const occupancyVoxels = [];
for (let gx = -4; gx <= 4; gx++) {
  for (let gz = -2; gz <= 2; gz++) {
    const v = new THREE.Mesh(voxelGeom, voxelMat.clone());
    v.position.set(gx * 0.11, 0.91 + ((gx + gz) % 2 === 0 ? 0.03 : 0), 0.54 + gz * 0.095);
    occupancyGroup.add(v);
    occupancyVoxels.push(v);
  }
}
visionOverlayGroup.add(occupancyGroup);

// Multi-Cam / Stereo Vision Frustum Cones (shared in visionOverlayGroup)
const frustumMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 });
const frustumGeom = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 1.56, 0.10), new THREE.Vector3(-0.55, 0.84, 0.78),
  new THREE.Vector3(0, 1.56, 0.10), new THREE.Vector3(0.55, 0.84, 0.78),
  new THREE.Vector3(0, 1.56, 0.10), new THREE.Vector3(-0.45, 0.84, 0.34),
  new THREE.Vector3(0, 1.56, 0.10), new THREE.Vector3(0.45, 0.84, 0.34)
]);
const visionFrustum = new THREE.LineSegments(frustumGeom, frustumMat);
visionOverlayGroup.add(visionFrustum);

// =========================================================================
// SIMULATION STATE & CONTROLS
// =========================================================================
let activeRobot = 'atlas';
let activeTask = 'standup_360';
let isRunning = true;
let taskTime = 0;

let showPhysics = true;
let showVision = true;
let showTraj = true;

// Disturbance / Push physics state
let disturbImpulse = 0;
let disturbPhase = 0;

// Helix Reassignment state
let helixSwapped = false;
let helixReassignFlash = 0;

// Live Telemetry Snapshot (for DOM + Architecture Canvas)
const telemetry = {
  torque: 62.0,
  angMom: 0.11,
  zmpMargin: 94.5,
  s2Pulse: 0,
  s1Rate: 200,
  voxelsActive: 28,
  latencyMs: 9.8,
  history: new Array(48).fill(0.35)
};

function setStatus(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function animateCameraTo(viewKey) {
  currentView = viewKey;
  const preset = ROBOT_CONFIG[activeRobot].cameras[viewKey] || ROBOT_CONFIG[activeRobot].cameras.iso;
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...preset.pos),
    startTarget: orbit.target.clone(),
    endTarget: new THREE.Vector3(...preset.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

function renderTaskButtons() {
  const cfg = ROBOT_CONFIG[activeRobot];
  taskCountEl.textContent = `${cfg.tasks.length} TASKS`;
  taskListEl.innerHTML = '';
  for (const t of cfg.tasks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'task-chip' + (t.id === activeTask ? ' is-active' : '');
    btn.dataset.task = t.id;
    btn.innerHTML = `<span>${t.label}</span><span class="task-tag">${t.tag}</span>`;
    btn.addEventListener('click', () => selectTask(t.id, true));
    taskListEl.appendChild(btn);
  }
}

function selectRobot(robotId) {
  activeRobot = robotId;
  const cfg = ROBOT_CONFIG[robotId];
  activeTask = cfg.tasks[0].id;
  taskTime = 0;
  disturbImpulse = 0;
  helixSwapped = false;
  helixReassignFlash = 0;

  // Toggle visibility of 3 studios
  studios.atlas.visible = robotId === 'atlas';
  studios.figure.visible = robotId === 'figure';
  studios.optimus.visible = robotId === 'optimus';

  // Reset rigs & props
  resetAllPropsAndRigs();

  // Update Studio Lighting & Plinth Glow
  accentRimLight.color.setHex(cfg.accentHex);
  plinthGlowMat.color.setHex(cfg.accentHex);
  plinthGlowMat.emissive.setHex(cfg.accentHex);
  zmpOuter.material.color.setHex(cfg.accentHex);

  // Update Switcher Tabs
  document.querySelectorAll('.emb-btn').forEach(btn => {
    const isAct = btn.dataset.robot === robotId;
    btn.classList.toggle('is-active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  // Update Comparison Table Highlight
  document.querySelectorAll('.cmp-table tbody tr').forEach(tr => {
    tr.classList.toggle('is-active', tr.dataset.cmp === robotId);
  });

  // Update Console UI
  consoleTitle.textContent = cfg.consoleTitle;
  modePill.textContent = cfg.pill;
  modePill.className = 'mode-pill' + (cfg.pillClass ? ` ${cfg.pillClass}` : '');
  simHud.textContent = cfg.hudLabel;
  telemetryTag.textContent = cfg.telemetryTag;
  archBadge.textContent = cfg.archBadge;
  vtHz.textContent = cfg.hzText;
  vtK1.firstChild.textContent = cfg.vtK1;
  vtK2.firstChild.textContent = cfg.vtK2;

  for (let i = 0; i < 4; i++) {
    mLabels[i].textContent = cfg.metricsMeta[i][0];
    mSubs[i].textContent = cfg.metricsMeta[i][1];
  }

  helixPromptWrap.hidden = robotId !== 'figure';
  renderTaskButtons();
  selectTask(activeTask, false);
  animateCameraTo('iso');
}

function resetAllPropsAndRigs() {
  for (const key of Object.keys(rigs)) {
    resetRigPose(rigs[key].joints);
  }
  atlasBox.position.set(-0.76, 0.84, 0.32);
  atlasBox.rotation.set(0, 0, 0);
  for (const p of figParcels) {
    p.mesh.position.copy(p.home);
    p.mesh.rotation.set(0, 0, 0);
  }
  for (const c of optCells) {
    c.mesh.position.copy(c.start);
    c.mesh.rotation.set(0, 0, 0);
  }
  optimusTableGroup.visible = true;
}

function selectTask(taskId, triggerPushIfBalance = false) {
  activeTask = taskId;
  taskTime = 0;
  isRunning = true;
  resetAllPropsAndRigs();

  const cfg = ROBOT_CONFIG[activeRobot];
  const taskObj = cfg.tasks.find(t => t.id === taskId) || cfg.tasks[0];
  stageHud.textContent = taskObj.label.replace(/^\d+\.\s*/, '');

  document.querySelectorAll('.task-chip').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.task === taskId);
  });

  if (activeRobot === 'optimus') {
    optimusTableGroup.visible = taskId !== 'bipedal_walk';
  }

  if (taskId === 'push_recovery' && triggerPushIfBalance) {
    triggerPushDisturbance();
  } else if (taskId === 'helix_reassign') {
    helixSwapped = true;
    helixReassignFlash = 1.0;
    setStatus(`Helix System 2 (7 Hz) 即時改派：「${helixInput.value}」→ System 1 (200 Hz) 平滑切換軌跡。`);
  } else {
    setStatus(`${cfg.name} 執行中：${stageHud.textContent}`);
  }
}

function triggerPushDisturbance() {
  disturbImpulse = 1.0;
  disturbPhase = 0;
  simDot.classList.remove('live');
  simDot.classList.add('disturb');
  setStatus(`${ROBOT_CONFIG[activeRobot].name} 偵測到側向外力衝擊 (185 N) — 啟動全身角動量與 ZMP 抗干擾回復！`);
}

// =========================================================================
// PER-ROBOT PROCEDURAL KINEMATICS & TASK CHOREOGRAPHY
// =========================================================================
function updateAtlas(dt) {
  const j = rigs.atlas.joints;
  const t = taskTime;

  if (activeTask === 'standup_360') {
    // Iconic Electric Atlas 360° hip/knee/waist swivel stand-up cycle (7.5s loop)
    const cycle = t % 7.5;
    if (cycle < 1.0) {
      // Folded low on floor
      const u = smoothstep(cycle / 1.0);
      j.pelvis.position.set(0, lerp(0.94, 0.34, u), 0);
      j.pelvis.rotation.set(lerp(0, -1.25, u), 0, 0);
      j.hipL.rotation.set(lerp(0, 1.45, u), 0, 0.25 * u);
      j.hipR.rotation.set(lerp(0, 1.45, u), 0, -0.25 * u);
      j.kneeL.rotation.set(lerp(0, -1.85, u), 0, 0);
      j.kneeR.rotation.set(lerp(0, -1.85, u), 0, 0);
      j.shoulderL.rotation.set(-0.9 * u, 0, 0.45 * u);
      j.shoulderR.rotation.set(-0.9 * u, 0, -0.45 * u);
      j.elbowL.rotation.set(-1.1 * u, 0, 0);
      j.elbowR.rotation.set(-1.1 * u, 0, 0);
      telemetry.torque = lerp(45, 118, u);
      telemetry.angMom = 0.22;
    } else if (cycle < 4.2) {
      // 360° swivel rise + iconic ring head spin!
      const u = smoothstep((cycle - 1.0) / 3.2);
      j.pelvis.position.set(0, lerp(0.34, 0.94, u), 0);
      j.pelvis.rotation.set(lerp(-1.25, 0, u), 0, 0);
      j.waistYaw.rotation.y = u * Math.PI * 2.0; // Full 360° rotary waist!
      j.neck.rotation.y = Math.sin(u * Math.PI) * Math.PI; // Head ring swivels independently
      j.hipL.rotation.set(lerp(1.45, 0, u), 0, lerp(0.25, 0, u));
      j.hipR.rotation.set(lerp(1.45, 0, u), 0, lerp(-0.25, 0, u));
      j.kneeL.rotation.set(lerp(-1.85, 0, u), 0, 0);
      j.kneeR.rotation.set(lerp(-1.85, 0, u), 0, 0);
      j.shoulderL.rotation.set(lerp(-0.9, -0.1, u), 0, lerp(0.45, 0.14, u));
      j.shoulderR.rotation.set(lerp(-0.9, -0.1, u), 0, lerp(-0.45, -0.14, u));
      j.elbowL.rotation.set(lerp(-1.1, -0.25, u), 0, 0);
      j.elbowR.rotation.set(lerp(-1.1, -0.25, u), 0, 0);
      telemetry.torque = 148 + Math.sin(u * Math.PI) * 76;
      telemetry.angMom = 0.45 + Math.sin(u * Math.PI) * 1.15;
    } else {
      // Confident athletic idle + head ring scan
      const u = (cycle - 4.2) / 3.3;
      j.pelvis.position.set(0, 0.94 + Math.sin(t * 2.4) * 0.012, 0);
      j.pelvis.rotation.set(0, 0, 0);
      j.waistYaw.rotation.y = Math.sin(u * Math.PI * 2) * 0.18;
      j.neck.rotation.y = Math.sin(u * Math.PI * 2) * 0.55;
      j.hipL.rotation.set(0, 0, 0);
      j.hipR.rotation.set(0, 0, 0);
      j.kneeL.rotation.set(0, 0, 0);
      j.kneeR.rotation.set(0, 0, 0);
      j.shoulderL.rotation.set(-0.1, 0, 0.12);
      j.shoulderR.rotation.set(-0.1, 0, -0.12);
      j.elbowL.rotation.set(-0.26, 0, 0);
      j.elbowR.rotation.set(-0.26, 0, 0);
      telemetry.torque = 54 + Math.sin(t * 3) * 8;
      telemetry.angMom = 0.08;
    }
    atlasBox.position.set(-0.76, 0.84, 0.32);
    updateArcLine(leftTrajLine, new THREE.Vector3(-0.35, 0.4, 0), new THREE.Vector3(-0.35, 1.35, 0.1), 0.18);
    updateArcLine(rightTrajLine, new THREE.Vector3(0.35, 0.4, 0), new THREE.Vector3(0.35, 1.35, 0.1), 0.18);
  } else if (activeTask === 'box_transfer') {
    // Whole-Body MPC Box Transfer using 180° rotary waist
    const cycle = t % 7.2;
    const leftPos = new THREE.Vector3(-0.76, 0.84, 0.32);
    const rightPos = new THREE.Vector3(0.76, 0.84, 0.32);

    let waistAngle = 0;
    let torsoBend = 0;
    let armReach = 0;
    let carrying = false;
    let boxTarget = leftPos.clone();

    if (cycle < 1.5) {
      // Turn waist left & reach down to grip box
      const u = smoothstep(cycle / 1.5);
      waistAngle = lerp(0, -1.08, u);
      torsoBend = lerp(0, 0.32, u);
      armReach = u;
      telemetry.torque = 82 + u * 55;
    } else if (cycle < 4.0) {
      // Lift and rotate waist smoothly from left rack to right rack
      const u = smoothstep((cycle - 1.5) / 2.5);
      waistAngle = lerp(-1.08, 1.08, u);
      torsoBend = lerp(0.32, 0.08, Math.sin(u * Math.PI)) * 0.6 + 0.12;
      armReach = 1.0;
      carrying = true;
      telemetry.torque = 135 + Math.sin(u * Math.PI) * 48;
      telemetry.angMom = 0.62 * Math.sin(u * Math.PI);
    } else if (cycle < 5.2) {
      // Place on right rack & release
      const u = smoothstep((cycle - 4.0) / 1.2);
      waistAngle = 1.08;
      torsoBend = lerp(0.28, 0.05, u);
      armReach = lerp(1.0, 0.15, u);
      boxTarget.copy(rightPos);
      telemetry.torque = 74;
    } else {
      // Return to center & reset crate for loop
      const u = smoothstep((cycle - 5.2) / 2.0);
      waistAngle = lerp(1.08, 0, u);
      torsoBend = 0.04;
      armReach = 0.12;
      boxTarget.copy(u > 0.8 ? leftPos : rightPos);
      telemetry.torque = 58;
      telemetry.angMom = 0.12;
    }

    j.pelvis.position.set(0, 0.92 - torsoBend * 0.14, 0);
    j.waistYaw.rotation.y = waistAngle;
    j.torso.rotation.x = torsoBend;
    j.neck.rotation.y = -waistAngle * 0.12;
    j.hipL.rotation.x = -torsoBend * 0.7;
    j.hipR.rotation.x = -torsoBend * 0.7;
    j.kneeL.rotation.x = torsoBend * 1.1;
    j.kneeR.rotation.x = torsoBend * 1.1;

    j.shoulderL.rotation.set(-0.2 - armReach * 0.85, 0, 0.18 - armReach * 0.12);
    j.shoulderR.rotation.set(-0.2 - armReach * 0.85, 0, -0.18 + armReach * 0.12);
    j.elbowL.rotation.set(-0.35 - armReach * 0.35, 0, 0);
    j.elbowR.rotation.set(-0.35 - armReach * 0.35, 0, 0);
    setHandGrip(j, 'L', carrying ? 0.92 : 0.25);
    setHandGrip(j, 'R', carrying ? 0.92 : 0.25);

    if (carrying) {
      const mid = new THREE.Vector3();
      const pL = new THREE.Vector3();
      const pR = new THREE.Vector3();
      j.socketL.getWorldPosition(pL);
      j.socketR.getWorldPosition(pR);
      mid.addVectors(pL, pR).multiplyScalar(0.5);
      atlasBox.position.copy(mid);
      atlasBox.rotation.set(0, waistAngle, 0);
    } else {
      atlasBox.position.copy(boxTarget);
      atlasBox.rotation.set(0, 0, 0);
    }
    updateArcLine(leftTrajLine, leftPos, rightPos, 0.34);
    updateArcLine(rightTrajLine, leftPos.clone().add(new THREE.Vector3(0, 0.12, 0)), rightPos.clone().add(new THREE.Vector3(0, 0.12, 0)), 0.38);
  } else {
    // Push recovery stance (periodically auto-pushes every 4.5s)
    if (disturbImpulse <= 0.01 && Math.floor(t / 4.5) > Math.floor((t - dt) / 4.5)) {
      triggerPushDisturbance();
    }
    j.pelvis.position.set(0, 0.92 + Math.sin(t * 2.5) * 0.01, 0);
    j.hipL.rotation.set(-0.18, 0, 0.12);
    j.hipR.rotation.set(-0.18, 0, -0.12);
    j.kneeL.rotation.set(0.32, 0, 0);
    j.kneeR.rotation.set(0.32, 0, 0);
    j.shoulderL.rotation.set(-0.22, 0, 0.22);
    j.shoulderR.rotation.set(-0.22, 0, -0.22);
    j.elbowL.rotation.set(-0.48, 0, 0);
    j.elbowR.rotation.set(-0.48, 0, 0);
    telemetry.torque = 64 + Math.sin(t * 4) * 9;
    telemetry.angMom = 0.11;
    updateArcLine(leftTrajLine, new THREE.Vector3(-0.3, 1.05, 0.1), new THREE.Vector3(-0.65, 1.28, 0.15), 0.15);
    updateArcLine(rightTrajLine, new THREE.Vector3(0.3, 1.05, 0.1), new THREE.Vector3(0.65, 1.28, 0.15), 0.15);
  }
}

function updateFigure(dt) {
  const j = rigs.figure.joints;
  const t = taskTime;

  // Dual-frequency Helix: System 2 ticks at 7 Hz, System 1 runs continuously at 200 Hz
  telemetry.s2Pulse = Math.pow(Math.sin(t * 7.0 * Math.PI) * 0.5 + 0.5, 4);
  if (helixReassignFlash > 0) helixReassignFlash = Math.max(0, helixReassignFlash - dt * 1.4);

  const cycle = t % 6.8;
  const binALoc = new THREE.Vector3(-0.50, 0.89, 0.58);
  const binBLoc = new THREE.Vector3(0.50, 0.89, 0.58);

  // Target assignments flip live when natural-language reassignment is active!
  const targetForRed = helixSwapped ? binBLoc : binALoc;
  const targetForBlue = helixSwapped ? binALoc : binBLoc;

  // Bimanual coordinated choreography
  let lReach = 0, lYaw = 0, lGrip = 0.2;
  let rReach = 0, rYaw = 0, rGrip = 0.2;
  let activeParcelIdx = 0;

  if (cycle < 2.2) {
    // Phase 1: Right hand picks Red Express, Left hand hovers over Blue Medical
    const u = smoothstep(cycle / 2.2);
    activeParcelIdx = 0;
    rReach = Math.sin(u * Math.PI);
    rYaw = lerp(0.08, targetForRed.x > 0 ? -0.62 : 0.42, u);
    rGrip = u > 0.22 && u < 0.85 ? 0.92 : 0.2;
    lReach = 0.32 * Math.sin(u * Math.PI);
    lYaw = 0.18;

    if (u > 0.25 && u < 0.85) {
      const m = smoothstep((u - 0.25) / 0.60);
      figParcels[0].mesh.position.lerpVectors(figParcels[0].home, targetForRed, m);
      figParcels[0].mesh.position.y += Math.sin(m * Math.PI) * 0.18;
    } else if (u >= 0.85) {
      figParcels[0].mesh.position.copy(targetForRed);
    } else {
      figParcels[0].mesh.position.copy(figParcels[0].home);
    }
    figParcels[1].mesh.position.copy(figParcels[1].home);
    figParcels[2].mesh.position.copy(figParcels[2].home);
  } else if (cycle < 4.5) {
    // Phase 2: Left hand picks Blue Medical while Right hand reaches Amber Tech
    const u = smoothstep((cycle - 2.2) / 2.3);
    activeParcelIdx = 1;
    lReach = Math.sin(u * Math.PI);
    lYaw = lerp(-0.12, targetForBlue.x < 0 ? 0.62 : -0.42, u);
    lGrip = u > 0.22 && u < 0.85 ? 0.92 : 0.2;
    rReach = 0.35 * Math.sin(u * Math.PI);
    rYaw = -0.15;

    figParcels[0].mesh.position.copy(targetForRed);
    if (u > 0.25 && u < 0.85) {
      const m = smoothstep((u - 0.25) / 0.60);
      figParcels[1].mesh.position.lerpVectors(figParcels[1].home, targetForBlue, m);
      figParcels[1].mesh.position.y += Math.sin(m * Math.PI) * 0.19;
    } else if (u >= 0.85) {
      figParcels[1].mesh.position.copy(targetForBlue);
    } else {
      figParcels[1].mesh.position.copy(figParcels[1].home);
    }
  } else {
    // Phase 3: Dual-hand handoff / Amber Tech sort + reset for next cycle
    const u = smoothstep((cycle - 4.5) / 2.3);
    activeParcelIdx = 2;
    rReach = Math.sin(u * Math.PI);
    lReach = 0.45 * Math.sin(u * Math.PI);
    rYaw = lerp(0, -0.58, u);
    rGrip = u > 0.2 && u < 0.82 ? 0.9 : 0.2;

    if (u > 0.22 && u < 0.82) {
      const m = smoothstep((u - 0.22) / 0.60);
      figParcels[2].mesh.position.lerpVectors(figParcels[2].home, binBLoc.clone().add(new THREE.Vector3(0.04, 0.04, 0.06)), m);
      figParcels[2].mesh.position.y += Math.sin(m * Math.PI) * 0.16;
    } else if (u > 0.92) {
      for (const p of figParcels) p.mesh.position.copy(p.home);
    }
  }

  // Apply smooth Figure 02 upper-body posture
  j.pelvis.position.set(0, 0.93 + Math.sin(t * 2.1) * 0.008, 0.02);
  j.waistYaw.rotation.y = (rYaw + lYaw) * 0.25;
  j.torso.rotation.x = 0.08 + (rReach + lReach) * 0.06;
  j.neck.rotation.x = 0.34; // Looking down at sorting workstation
  j.neck.rotation.y = (rYaw + lYaw) * 0.35;

  j.shoulderL.rotation.set(-0.42 - lReach * 0.68, lYaw, 0.14);
  j.elbowL.rotation.set(-0.62 - lReach * 0.38, 0, 0);
  j.shoulderR.rotation.set(-0.42 - rReach * 0.68, rYaw, -0.14);
  j.elbowR.rotation.set(-0.62 - rReach * 0.38, 0, 0);
  setHandGrip(j, 'L', lGrip);
  setHandGrip(j, 'R', rGrip);

  // Update semantic target ring & dual-arm trajectory arcs
  const activePos = figParcels[activeParcelIdx].mesh.position;
  figTargetRing.position.set(activePos.x, 0.832, activePos.z);
  const ringScale = 1 + 0.14 * Math.sin(t * 8);
  figTargetRing.scale.set(ringScale, ringScale, 1);

  updateArcLine(rightTrajLine, figParcels[0].home, targetForRed, 0.20);
  updateArcLine(leftTrajLine, figParcels[1].home, targetForBlue, 0.20);
}

function updateOptimus(dt) {
  const j = rigs.optimus.joints;
  const t = taskTime;

  if (activeTask === 'battery_sort') {
    optimusTableGroup.visible = true;
    const cycle = t % 8.0;
    const idx = Math.floor(cycle / 2.0) % optCells.length;
    const u = smoothstep((cycle % 2.0) / 2.0);

    // Keep previously placed cells in their slots
    for (let i = 0; i < optCells.length; i++) {
      if (i < idx) {
        optCells[i].mesh.position.copy(optCells[i].slot);
      } else if (i > idx) {
        optCells[i].mesh.position.copy(optCells[i].start);
      }
    }

    const activeCell = optCells[idx];
    const isLifting = u > 0.2 && u < 0.82;
    if (isLifting) {
      const m = smoothstep((u - 0.2) / 0.62);
      activeCell.mesh.position.lerpVectors(activeCell.start, activeCell.slot, m);
      activeCell.mesh.position.y += Math.sin(m * Math.PI) * 0.16;
    } else if (u >= 0.82) {
      activeCell.mesh.position.copy(activeCell.slot);
    } else {
      activeCell.mesh.position.copy(activeCell.start);
    }

    // Articulated Optimus upper body + 11-DoF dexterous hand precision
    const pan = lerp(-0.42, 0.44, clamp((u - 0.2) / 0.62, 0, 1));
    j.pelvis.position.set(0, 0.94 + Math.sin(t * 2.0) * 0.006, 0.0);
    j.waistYaw.rotation.y = pan * 0.28;
    j.torso.rotation.x = 0.11;
    j.neck.rotation.x = 0.36;
    j.neck.rotation.y = pan * 0.45;

    // Right arm performs precision pick-and-insert, Left arm stabilizes tray
    j.shoulderR.rotation.set(-0.55 - Math.sin(u * Math.PI) * 0.52, -pan * 0.65, -0.10);
    j.elbowR.rotation.set(-0.78 - Math.sin(u * Math.PI) * 0.28, 0, 0);
    j.wristR.rotation.set(0.25, 0, 0);
    setHandGrip(j, 'R', isLifting ? 0.88 : 0.18);

    j.shoulderL.rotation.set(-0.48, 0.18, 0.14);
    j.elbowL.rotation.set(-0.72, 0, 0);
    setHandGrip(j, 'L', 0.32);

    // Animate 3D Occupancy Network Voxels around active cell
    let activeCount = 0;
    for (const v of occupancyVoxels) {
      const d = v.position.distanceTo(activeCell.mesh.position);
      const hot = d < 0.26;
      v.material.opacity = hot ? 0.72 : 0.18;
      v.material.color.setHex(hot ? 0x34d399 : 0xf43f5e);
      if (hot) activeCount++;
    }
    telemetry.voxelsActive = 18 + activeCount * 2;
    telemetry.latencyMs = 9.4 + Math.sin(t * 6) * 0.5;

    updateArcLine(rightTrajLine, activeCell.start, activeCell.slot, 0.17);
    updateArcLine(leftTrajLine, new THREE.Vector3(-0.24, 0.92, 0.45), new THREE.Vector3(-0.18, 0.96, 0.54), 0.08);
  } else {
    // Smooth Human-Like Bipedal Walking Gait
    optimusTableGroup.visible = false;
    const freq = 3.2;
    const phase = t * freq;
    const sL = Math.sin(phase);
    const sR = Math.sin(phase + Math.PI);
    const liftL = Math.max(0, Math.cos(phase));
    const liftR = Math.max(0, Math.cos(phase + Math.PI));

    j.pelvis.position.set(Math.sin(phase) * 0.032, 0.93 + Math.abs(Math.sin(phase)) * 0.028, 0);
    j.pelvis.rotation.set(0.04, Math.sin(phase) * 0.08, Math.sin(phase) * 0.045);
    j.waistYaw.rotation.y = -Math.sin(phase) * 0.14;
    j.torso.rotation.x = 0.05;
    j.neck.rotation.set(0.05, Math.sin(phase * 0.5) * 0.12, 0);

    // Natural hip/knee/ankle gait
    j.hipL.rotation.set(-sL * 0.42, 0, 0.02);
    j.kneeL.rotation.set(liftL * 0.68 + 0.08, 0, 0);
    j.ankleL.rotation.set(-liftL * 0.25 + sL * 0.14, 0, 0);

    j.hipR.rotation.set(-sR * 0.42, 0, -0.02);
    j.kneeR.rotation.set(liftR * 0.68 + 0.08, 0, 0);
    j.ankleR.rotation.set(-liftR * 0.25 + sR * 0.14, 0, 0);

    // Natural counter-phase arm swing
    j.shoulderL.rotation.set(-sR * 0.36, 0, 0.08);
    j.elbowL.rotation.set(-0.28 - Math.max(0, sR) * 0.25, 0, 0);
    j.shoulderR.rotation.set(-sL * 0.36, 0, -0.08);
    j.elbowR.rotation.set(-0.28 - Math.max(0, sL) * 0.25, 0, 0);
    setHandGrip(j, 'L', 0.25);
    setHandGrip(j, 'R', 0.25);

    telemetry.voxelsActive = 36;
    telemetry.latencyMs = 9.9 + Math.sin(phase) * 0.4;

    // Footstep trajectory arcs
    updateArcLine(leftTrajLine, new THREE.Vector3(0.12, 0.04, -0.26), new THREE.Vector3(0.12, 0.04, 0.28), 0.11);
    updateArcLine(rightTrajLine, new THREE.Vector3(-0.12, 0.04, 0.28), new THREE.Vector3(-0.12, 0.04, -0.26), 0.11);
  }
}

// =========================================================================
// REACTIVE PUSH DISTURBANCE OVERLAY (Works on ALL 3 Humanoids!)
// =========================================================================
function applyDisturbanceRecovery(dt) {
  if (disturbImpulse <= 0.001) {
    pushArrowGroup.visible = false;
    simDot.classList.remove('disturb');
    simDot.classList.add('live');
    return;
  }

  disturbPhase += dt;
  disturbImpulse = Math.exp(-disturbPhase * 2.15);
  const osc = Math.sin(disturbPhase * 9.5) * disturbImpulse;

  const j = rigs[activeRobot].joints;
  // Lateral sway + torso counter-lean + arm windmill angular momentum compensation
  j.pelvis.position.x += osc * 0.14;
  j.torso.rotation.z -= osc * 0.36;
  j.shoulderL.rotation.z += Math.abs(osc) * 0.85;
  j.shoulderR.rotation.z -= Math.abs(osc) * 0.85;
  j.hipR.rotation.z -= Math.max(0, osc) * 0.28;

  // Show red force arrow during initial impact
  pushArrowGroup.visible = showPhysics && disturbPhase < 0.55;
  pushArrowGroup.position.set(j.pelvis.position.x - 0.14, 1.24, 0.02);

  telemetry.torque = Math.min(260, telemetry.torque + disturbImpulse * 140);
  telemetry.angMom = telemetry.angMom + disturbImpulse * 1.45;
  telemetry.zmpMargin = clamp(95 - disturbImpulse * 36, 42, 98);
}

// =========================================================================
// LIVE ARCHITECTURE DIAGRAM CANVAS (#arch-canvas)
// =========================================================================
function drawArchitectureCanvas(nowSec) {
  if (!archCtx || !archCanvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = archCanvas.clientWidth || 340;
  const h = archCanvas.clientHeight || 152;
  if (archCanvas.width !== Math.round(w * dpr) || archCanvas.height !== Math.round(h * dpr)) {
    archCanvas.width = Math.round(w * dpr);
    archCanvas.height = Math.round(h * dpr);
  }
  const ctx = archCtx;
  ctx.save();
  ctx.scale(dpr, dpr);

  // Dark canvas backdrop
  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, w, h);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < w; gx += 28) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
  }

  function drawNode(x, y, bw, bh, title, sub, color, activeGlow = 0.25) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 25, 38, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8 * activeGlow;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#eef4f8';
    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + bw / 2, y + 17);

    ctx.fillStyle = color;
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillText(sub, x + bw / 2, y + 31);
  }

  function drawFlow(x1, y1, x2, y2, color, speedHz, count = 3) {
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    for (let i = 0; i < count; i++) {
      const p = ((nowSec * speedHz * 0.32) + i / count) % 1;
      const px = lerp(x1, x2, p);
      const py = lerp(y1, y2, p);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const pad = 10;
  const bw = (w - pad * 4) / 3;
  const bh = 42;
  const topY = 14;

  if (activeRobot === 'atlas') {
    const x1 = pad, x2 = pad * 2 + bw, x3 = pad * 3 + bw * 2;
    drawFlow(x1 + bw, topY + bh / 2, x2, topY + bh / 2, '#38bdf8', 4.5, 3);
    drawFlow(x2 + bw, topY + bh / 2, x3, topY + bh / 2, '#a9ec70', 6.5, 4);

    drawNode(x1, topY, bw, bh, 'STATE EST', 'IMU + Kinematics', '#38bdf8', 0.4);
    drawNode(x2, topY, bw, bh, 'WB-MPC', '500 Hz QP', '#38bdf8', 0.8 + disturbImpulse);
    drawNode(x3, topY, bw, bh, 'ACTUATORS', '360° Electric', '#a9ec70', 0.5);

    // Live Torque / Angular Momentum Waveform below
    const waveY = 74;
    const waveH = h - waveY - 14;
    ctx.fillStyle = 'rgba(14, 22, 34, 0.8)';
    ctx.fillRect(pad, waveY, w - pad * 2, waveH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.strokeRect(pad, waveY, w - pad * 2, waveH);

    ctx.fillStyle = '#93a7b8';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LIVE MPC TORQUE ENVELOPE (500 Hz)', pad + 7, waveY + 13);

    ctx.strokeStyle = disturbImpulse > 0.15 ? '#f87171' : '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < telemetry.history.length; i++) {
      const gx = pad + 6 + (i / (telemetry.history.length - 1)) * (w - pad * 2 - 12);
      const gy = waveY + waveH - 7 - clamp(telemetry.history[i], 0.05, 0.95) * (waveH - 22);
      if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
    }
    ctx.stroke();
  } else if (activeRobot === 'figure') {
    const x1 = pad, x2 = pad * 2 + bw, x3 = pad * 3 + bw * 2;
    // Slow 7 Hz S2 latent stream vs Fast 200 Hz S1 motor stream
    drawFlow(x1 + bw, topY + bh / 2, x2, topY + bh / 2, '#a855f7', 1.4, 2);
    drawFlow(x2 + bw, topY + bh / 2, x3, topY + bh / 2, '#38bdf8', 5.8, 4);

    drawNode(x1, topY, bw, bh, 'SYSTEM 2', '7 Hz VLM', '#a855f7', 0.35 + telemetry.s2Pulse * 0.85);
    drawNode(x2, topY, bw, bh, 'SYSTEM 1', '200 Hz Policy', '#38bdf8', 0.85);
    drawNode(x3, topY, bw, bh, 'DUAL ARM', 'Bimanual VLA', '#a9ec70', 0.55);

    // Dual-frequency clock comparison bars
    const barY = 74;
    ctx.textAlign = 'left';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#d8b4fe';
    ctx.fillText('S2 SEMANTIC LATENT (7 Hz)', pad, barY + 10);
    ctx.fillStyle = 'rgba(168, 85, 247, 0.2)';
    ctx.fillRect(pad, barY + 15, w - pad * 2, 12);
    const s2Phase = (nowSec * 0.9) % 1;
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(pad + s2Phase * (w - pad * 2 - 38), barY + 15, 38, 12);

    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('S1 VISUOMOTOR STREAM (200 Hz)', pad, barY + 42);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fillRect(pad, barY + 47, w - pad * 2, 12);
    for (let k = 0; k < 14; k++) {
      const p = ((nowSec * 3.8 + k / 14) % 1);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(pad + p * (w - pad * 2 - 8), barY + 47, 7, 12);
    }
  } else {
    const x1 = pad, x2 = pad * 2 + bw, x3 = pad * 3 + bw * 2;
    drawFlow(x1 + bw, topY + bh / 2, x2, topY + bh / 2, '#f43f5e', 3.4, 3);
    drawFlow(x2 + bw, topY + bh / 2, x3, topY + bh / 2, '#34d399', 4.6, 3);

    drawNode(x1, topY, bw, bh, '8-CAM RGB', 'Occupancy 3D', '#f43f5e', 0.65);
    drawNode(x2, topY, bw, bh, 'E2E POLICY', '100 Hz NN', '#f43f5e', 0.85);
    drawNode(x3, topY, bw, bh, '28+11 DoF', 'Dexterous Hand', '#34d399', 0.6);

    // Multi-Cam Occupancy Mini Voxel Grid Visualizer
    const gridY = 72;
    const gridH = h - gridY - 12;
    ctx.fillStyle = 'rgba(14, 22, 34, 0.84)';
    ctx.fillRect(pad, gridY, w - pad * 2, gridH);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
    ctx.strokeRect(pad, gridY, w - pad * 2, gridH);

    ctx.fillStyle = '#fda4af';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('MULTI-CAM 3D OCCUPANCY ACTIVATION (100 Hz)', pad + 7, gridY + 13);

    const cols = 16, rows = 3;
    const cw = (w - pad * 2 - 14) / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wave = Math.sin(nowSec * 4.5 + c * 0.55 + r * 1.1) * 0.5 + 0.5;
        ctx.fillStyle = wave > 0.68
          ? 'rgba(52, 211, 153, 0.85)'
          : `rgba(244, 63, 94, ${0.15 + wave * 0.45})`;
        ctx.fillRect(pad + 7 + c * cw, gridY + 20 + r * 14, cw - 3, 10);
      }
    }
  }

  ctx.restore();
}

// =========================================================================
// DOM TELEMETRY UPDATER (Throttled for Crisp 12 Hz Readability)
// =========================================================================
let uiAccum = 0;
function updateTelemetryUI(dt) {
  uiAccum += dt;
  if (uiAccum < 0.085) return;
  uiAccum = 0;

  // Push normalized metric into sparkline history
  const normVal = clamp(telemetry.torque / 220, 0.12, 0.95);
  telemetry.history.shift();
  telemetry.history.push(normVal);

  if (activeRobot === 'atlas') {
    const trq = telemetry.torque.toFixed(1);
    const am = telemetry.angMom.toFixed(2);
    const zmp = clamp(telemetry.zmpMargin, 40, 99).toFixed(1);
    mVals[0].textContent = `${trq} Nm`;
    mVals[1].textContent = `${am} N·m·s`;
    mVals[2].textContent = `${zmp}%`;
    mVals[3].textContent = '500 Hz';
    vtV1.textContent = `${Math.round(telemetry.torque)} Nm`;
    vtV2.textContent = `${am} N·m·s`;
  } else if (activeRobot === 'figure') {
    const s2Lat = (138 + Math.sin(taskTime * 5) * 6).toFixed(0);
    const sync = (97.2 + Math.sin(taskTime * 3) * 1.4).toFixed(1);
    mVals[0].textContent = `7.0 Hz (${s2Lat} ms)`;
    mVals[1].textContent = '200 Hz (5 ms)';
    mVals[2].textContent = `${sync}%`;
    mVals[3].textContent = helixSwapped ? 'RE-ASSIGNED' : 'NOMINAL';
    vtV1.textContent = '7 Hz VLM';
    vtV2.textContent = '200 Hz';
  } else {
    mVals[0].textContent = `${telemetry.voxelsActive} Active`;
    mVals[1].textContent = `${telemetry.latencyMs.toFixed(1)} ms`;
    mVals[2].textContent = activeTask === 'battery_sort' ? '4680 GRIP' : 'SWING';
    mVals[3].textContent = '100 Hz';
    vtV1.textContent = `${telemetry.voxelsActive} VOX`;
    vtV2.textContent = '11-DoF';
  }
}

// =========================================================================
// EVENT LISTENERS
// =========================================================================
document.querySelectorAll('.emb-btn').forEach(btn => {
  btn.addEventListener('click', () => selectRobot(btn.dataset.robot));
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

runBtn.addEventListener('click', () => {
  isRunning = true;
  taskTime = 0;
  if (activeTask === 'push_recovery') {
    triggerPushDisturbance();
  } else {
    setStatus(`${ROBOT_CONFIG[activeRobot].name} 重新執行任務：${stageHud.textContent}`);
  }
});

pushBtn.addEventListener('click', () => {
  triggerPushDisturbance();
});

resetBtn.addEventListener('click', () => {
  disturbImpulse = 0;
  helixSwapped = false;
  taskTime = 0;
  isRunning = true;
  resetAllPropsAndRigs();
  animateCameraTo('iso');
  setStatus(`${ROBOT_CONFIG[activeRobot].name} 姿態與工作站已重置。`);
});

if (helixSendBtn) {
  helixSendBtn.addEventListener('click', () => {
    if (activeRobot !== 'figure') return;
    helixSwapped = !helixSwapped;
    helixReassignFlash = 1.0;
    activeTask = 'helix_reassign';
    renderTaskButtons();
    setStatus(`Helix System 2 (7 Hz) 接收新指令：「${helixInput.value}」→ 目標分揀區即時切換！`);
  });
}

$('toggle-physics').addEventListener('click', e => {
  showPhysics = !showPhysics;
  e.currentTarget.classList.toggle('is-on', showPhysics);
});
$('toggle-vision').addEventListener('click', e => {
  showVision = !showVision;
  e.currentTarget.classList.toggle('is-on', showVision);
});
$('toggle-traj').addEventListener('click', e => {
  showTraj = !showTraj;
  e.currentTarget.classList.toggle('is-on', showTraj);
});

// Responsive ResizeObserver
const stageEl = canvas.parentElement;
function resizeRenderer() {
  const w = Math.max(300, stageEl.clientWidth);
  const h = Math.max(300, stageEl.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
new ResizeObserver(resizeRenderer).observe(stageEl);
resizeRenderer();

// =========================================================================
// MAIN ANIMATION LOOP
// =========================================================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const nowSec = clock.elapsedTime;

  if (isRunning) taskTime += dt;

  // Update active robot kinematics
  if (activeRobot === 'atlas') {
    updateAtlas(dt);
  } else if (activeRobot === 'figure') {
    updateFigure(dt);
  } else {
    updateOptimus(dt);
  }

  // Apply reactive external push disturbance if active
  applyDisturbanceRecovery(dt);

  // Sync Overlays
  physicsOverlayGroup.visible = showPhysics;
  trajOverlayGroup.visible = showTraj;
  visionOverlayGroup.visible = showVision;

  figTargetRing.visible = showVision && activeRobot === 'figure';
  occupancyGroup.visible = showVision && activeRobot === 'optimus' && activeTask === 'battery_sort';
  visionFrustum.visible = showVision && (activeRobot === 'figure' || activeRobot === 'optimus');

  // Update ZMP & CoM Line to follow active robot pelvis
  const pelvisPos = new THREE.Vector3();
  rigs[activeRobot].joints.pelvis.getWorldPosition(pelvisPos);
  zmpOuter.position.x = pelvisPos.x * 0.35;
  zmpOuter.position.z = pelvisPos.z * 0.35;
  zmpDot.position.x = pelvisPos.x;
  zmpDot.position.z = pelvisPos.z;
  const comPosAttr = comLine.geometry.attributes.position;
  comPosAttr.setXYZ(0, pelvisPos.x, pelvisPos.y, pelvisPos.z);
  comPosAttr.setXYZ(1, pelvisPos.x, 0.01, pelvisPos.z);
  comPosAttr.needsUpdate = true;

  // Smooth Camera Preset Transition
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.4);
    const u = smoothstep(camAnim.t);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, u);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, u);
    if (camAnim.t >= 1) camAnim = null;
  }

  orbit.update();
  renderer.render(scene, camera);

  // Draw Live Architecture Canvas & Update Telemetry Readouts
  drawArchitectureCanvas(nowSec);
  updateTelemetryUI(dt);
}

// Initialize Studio 1 (Electric Atlas) and start render loop
selectRobot('atlas');
animate();
