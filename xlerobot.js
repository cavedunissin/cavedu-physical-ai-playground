import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const video = $('video');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas.getContext('2d');

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};
const mjQuat = (w, x, y, z) => new THREE.Quaternion(x, y, z, w).normalize();

// --- URL Query Params (?embed=1 & ?task=fridge|drawer|wipe|water|fruit|drums) ---
const params = new URLSearchParams(window.location.search);
if (params.get('embed') === '1') {
  document.body.classList.add('is-embed');
  const pill = document.createElement('a');
  pill.className = 'embed-open-pill';
  pill.href = window.location.pathname + (params.get('task') ? `?task=${encodeURIComponent(params.get('task'))}` : '');
  pill.target = '_blank';
  pill.rel = 'noopener';
  pill.textContent = '全螢幕開啟 XLeRobot ↗';
  document.body.appendChild(pill);
}

const VALID_TASKS = ['fridge', 'drawer', 'wipe', 'water', 'fruit', 'drums'];
const initialTask = VALID_TASKS.includes(params.get('task')) ? params.get('task') : 'fridge';

// --- Official SO-101 MuJoCo Menagerie Asset URLs & Kinematics ---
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
const ARM_HALF_SPAN = 0.19;
const MOUNT_Y = 0.022;
const SHOULDER_X = 0.0388353;
const R0 = 0.0303992;
const Z0 = 0.1166;
const L1 = Math.hypot(0.028, 0.11257);
const ALPHA1 = Math.atan2(0.11257, 0.028);
const L2 = Math.hypot(0.1349, 0.0052);
const ALPHA2 = Math.atan2(0.0052, 0.1349);
const EE_PINCH_Z = -0.090;
const L_WRIST = 0.0611 + Math.abs(EE_PINCH_Z);

// MediaPipe 21-keypoint hand skeleton connections
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

// --- Web Audio API Synthesizer (Drums + UI Chimes) ---
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playSound(type) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t = ctx.currentTime;

  if (type === 'kick') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    gain.gain.setValueAtTime(0.85, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.29);
  } else if (type === 'snare') {
    const bufSize = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.55, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    noise.connect(filter).connect(ng).connect(ctx.destination);
    noise.start(t);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.08);
    og.gain.setValueAtTime(0.45, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(og).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  } else if (type === 'hihat') {
    const bufSize = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    noise.connect(hp).connect(g).connect(ctx.destination);
    noise.start(t);
  } else if (type === 'bell') {
    [880, 1318.5, 1760].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.22 / (idx + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  } else if (type === 'chime') {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.055;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
      osc.connect(g).connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.34);
    });
  } else if (type === 'pop') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.05);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }
}

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.36);

const camera = new THREE.PerspectiveCamera(48, 840 / 560, 0.01, 20);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.68;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.minDistance = 0.24;
orbit.maxDistance = 1.9;
orbit.maxPolarAngle = Math.PI * 0.495;

// 3-point studio lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.82));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(0.65, 1.45, 0.85);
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

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-0.9, 0.8, -0.7);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-0.4, 0.5, 0.9);
scene.add(fillLight);

// --- Studio Room & Interactive Household Countertop ---
const roomFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(8, 8),
  new THREE.MeshStandardMaterial({ color: 0x091018, roughness: 0.92, metalness: 0.1 })
);
roomFloor.rotation.x = -Math.PI / 2;
roomFloor.position.y = -0.44;
roomFloor.receiveShadow = true;
scene.add(roomFloor);

// Countertop surface (y = 0)
const tableGroup = new THREE.Group();
scene.add(tableGroup);

const tableTop = new THREE.Mesh(
  new THREE.BoxGeometry(0.92, 0.032, 0.50),
  new THREE.MeshStandardMaterial({ color: 0x152230, roughness: 0.56, metalness: 0.18 })
);
tableTop.position.set(0, -0.016, -0.02);
tableTop.receiveShadow = true;
tableTop.castShadow = true;
tableGroup.add(tableTop);

const tableTrim = new THREE.Mesh(
  new THREE.BoxGeometry(0.926, 0.005, 0.506),
  new THREE.MeshStandardMaterial({ color: 0x263c52, roughness: 0.4, metalness: 0.55 })
);
tableTrim.position.set(0, -0.003, -0.02);
tableGroup.add(tableTrim);

// Table legs
const legGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.42, 16);
const legMat = new THREE.MeshStandardMaterial({ color: 0x1c2b3a, roughness: 0.45, metalness: 0.6 });
[[-0.41, -0.23], [0.41, -0.23], [-0.41, 0.19], [0.41, 0.19]].forEach(([lx, lz]) => {
  const leg = new THREE.Mesh(legGeo, legMat);
  leg.position.set(lx, -0.23, lz);
  leg.castShadow = true;
  tableGroup.add(leg);
});

// Subtle workspace grid on countertop
const tableGrid = new THREE.GridHelper(0.84, 21, 0x2c465c, 0x1a2d3f);
tableGrid.position.set(0, 0.0008, -0.02);
tableGrid.scale.set(1.0, 1.0, 0.55);
tableGrid.material.transparent = true;
tableGrid.material.opacity = 0.42;
scene.add(tableGrid);

// --- XLeRobot Mobile Chassis + Torso Mast + Head RGB-D Camera ---
const robotRoot = new THREE.Group();
const ROBOT_BASE_Z = 0.275;
robotRoot.position.set(0, 0, ROBOT_BASE_Z);
scene.add(robotRoot);

const matChassis = new THREE.MeshStandardMaterial({ color: 0x1b2634, roughness: 0.42, metalness: 0.58 });
const matAlum = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.34, metalness: 0.78 });
const matDarkRubber = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.1 });
const matCyanGlow = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 0.9,
  roughness: 0.2
});
const matLimeGlow = new THREE.MeshStandardMaterial({
  color: 0xa9ec70,
  emissive: 0xa9ec70,
  emissiveIntensity: 0.9,
  roughness: 0.2
});

// Horizontal 2020 aluminum torso crossbar supporting both SO-101 arms
const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.024, 0.048), matAlum);
crossbar.position.set(0, MOUNT_Y - 0.012, 0.0);
crossbar.castShadow = true;
crossbar.receiveShadow = true;
robotRoot.add(crossbar);

// Shoulder mounting plates + L/R accent rings
function addShoulderMount(x, glowMat) {
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.012, 36), matChassis);
  plate.position.set(x, MOUNT_Y - 0.006, 0);
  plate.receiveShadow = true;
  plate.castShadow = true;
  robotRoot.add(plate);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.003, 12, 36), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, MOUNT_Y - 0.001, 0);
  robotRoot.add(ring);
}
addShoulderMount(-ARM_HALF_SPAN, matCyanGlow);
addShoulderMount(ARM_HALF_SPAN, matLimeGlow);

// Vertical dual-rail aluminum spine behind the crossbar
[-0.045, 0.045].forEach(rx => {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.96, 0.022), matAlum);
  rail.position.set(rx, 0.12, 0.085);
  rail.castShadow = true;
  robotRoot.add(rail);
});

// Brace connecting crossbar to spine
const brace = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.11), matChassis);
brace.position.set(0, MOUNT_Y - 0.012, 0.045);
brace.castShadow = true;
robotRoot.add(brace);

// Mobile wheeled base (below table level)
const mobileBase = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.075, 36), matChassis);
mobileBase.position.set(0, -0.37, 0.08);
mobileBase.castShadow = true;
mobileBase.receiveShadow = true;
robotRoot.add(mobileBase);

const baseGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.004, 12, 48), matCyanGlow);
baseGlowRing.rotation.x = Math.PI / 2;
baseGlowRing.position.set(0, -0.34, 0.08);
robotRoot.add(baseGlowRing);

for (let i = 0; i < 3; i++) {
  const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 20), matDarkRubber);
  wheel.rotation.z = Math.PI / 2;
  wheel.rotation.y = a;
  wheel.position.set(Math.cos(a) * 0.18, -0.405, 0.08 + Math.sin(a) * 0.18);
  robotRoot.add(wheel);
}

// Head-mounted RGB-D camera rig (hidden in POV view so lens isn't occluded)
const headCamRig = new THREE.Group();
headCamRig.position.set(0, 0.56, 0.09);
headCamRig.rotation.x = -0.58;
robotRoot.add(headCamRig);

const headBody = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.034, 0.032), matChassis);
headBody.castShadow = true;
headCamRig.add(headBody);

const headVisor = new THREE.Mesh(
  new THREE.BoxGeometry(0.092, 0.022, 0.006),
  new THREE.MeshStandardMaterial({ color: 0x090f18, roughness: 0.15, metalness: 0.85 })
);
headVisor.position.z = -0.016;
headCamRig.add(headVisor);

[-0.026, 0.026].forEach(lx => {
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 16), matCyanGlow);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(lx, 0, -0.018);
  headCamRig.add(lens);
});

// --- Authentic SO-101 PBR Materials & Official STL Visual Table ---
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

const stlCache = new Map();
const camPcbGeo = new THREE.BoxGeometry(0.038, 0.038, 0.001);
const camLensGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.0095, 24);
camLensGeo.rotateX(Math.PI / 2);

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

function createSO101Arm(baseX, facingYaw) {
  const root = new THREE.Group();
  root.position.set(baseX, MOUNT_Y, 0);
  root.rotation.y = facingYaw;
  robotRoot.add(root);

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

  const shoulder   = makeJointBody(base,      [0.0388353, 0, 0.0624],            [0, 0, -1, 0]);
  const upper_arm  = makeJointBody(shoulder,  [-0.0303992, -0.0182778, -0.0542], [1, -1, -1, -1]);
  const lower_arm  = makeJointBody(upper_arm, [-0.11257, -0.028, 0],             [1, 0, 0, 1]);
  const wrist      = makeJointBody(lower_arm, [-0.1349, 0.0052, 0],              [1, 0, 0, -1]);
  const gripper    = makeJointBody(wrist,     [5.55112e-17, -0.0611, 0.0181],    [0.0172091, -0.0172091, 0.706897, 0.706897]);
  const moving_jaw = makeJointBody(gripper,   [0.0202, 0.0188, -0.0234],         [1, 1, 0, 0]);

  const linkNodes = { base, shoulder, upper_arm, lower_arm, wrist, gripper, moving_jaw };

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

  const state = { j1: 0, j2: -0.5, j3: 0.7, j4: 0.2, j5: 0, grip: 1 };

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
    moving_jaw.rotation.z = 0.24 + state.grip * 0.82;
  }

  return { root, baseX, facingYaw, eeAnchor, state, applyJoints, attachMeshes };
}

const leftArm = createSO101Arm(-ARM_HALF_SPAN, Math.PI / 2);
const rightArm = createSO101Arm(ARM_HALF_SPAN, Math.PI / 2);

// Exact 6-DOF Analytical IK in robotRoot local space
const _ikLocal = new THREE.Vector3();
function solveArmIK(arm, targetWorld, pitchTarget = -1.2, rollTarget = 0, grip = 1) {
  _ikLocal.copy(targetWorld);
  robotRoot.worldToLocal(_ikLocal);

  const wx = _ikLocal.x - arm.baseX;
  const wz = _ikLocal.z;
  const cosY = Math.cos(-arm.facingYaw);
  const sinY = Math.sin(-arm.facingYaw);
  const lx = wx * cosY + wz * sinY;
  const lz = -wx * sinY + wz * cosY;

  const sx = lx - SHOULDER_X;
  const sz = lz;

  const j1 = clamp(Math.atan2(sz, sx), -1.919, 1.919);
  const rEE = Math.hypot(sx, sz) - R0;
  const yEE = _ikLocal.y - (MOUNT_Y + Z0);

  const rW = rEE - L_WRIST * Math.cos(pitchTarget);
  const yW = yEE - L_WRIST * Math.sin(pitchTarget);

  const dist = clamp(Math.hypot(rW, yW), 0.032, L1 + L2 - 0.002);
  const cosBend = clamp((dist * dist - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const bend = Math.acos(cosBend);
  const phi1 = Math.atan2(yW, rW) + Math.atan2(L2 * Math.sin(bend), L1 + L2 * Math.cos(bend));
  const phi2 = phi1 - bend;

  const j2 = clamp(ALPHA1 - phi1, -1.745, 1.745);
  const j3 = clamp(ALPHA2 - j2 - phi2, -1.69, 1.69);
  const j4 = clamp(-pitchTarget - j2 - j3, -1.658, 1.658);

  return { j1, j2, j3, j4, j5: rollTarget, grip };
}

// Load all 14 official SO-101 STL meshes ONCE in parallel
let meshesLoaded = false;
async function loadOfficialSO101Meshes() {
  const loader = new STLLoader();
  let done = 0;
  try {
    await Promise.all(
      SO101_STL_FILES.map(file =>
        loader.loadAsync(SO101_ASSETS_URL + file).then(geo => {
          stlCache.set(file, geo);
          done++;
          if (!meshesLoaded && $('status')) {
            $('status').textContent = `載入官方 SO-101 雙臂 STL 模型 (${done}/${SO101_STL_FILES.length})…`;
          }
        })
      )
    );
    leftArm.attachMeshes(stlCache);
    rightArm.attachMeshes(stlCache);
    meshesLoaded = true;
    $('status').textContent = '雙 SO-101 已就緒：拖曳 L/R 光球、啟用雙手手勢或點「自動示範」';
  } catch (err) {
    console.error('SO-101 STL load error:', err);
    $('status').textContent = '部分 SO-101 STL 載入失敗，請檢查網路連線';
  }
}
loadOfficialSO101Meshes();

// --- Glowing 3D Draggable Target Orbs (No-Webcam Play!) ---
function makeOrb(colorHex, labelText) {
  const group = new THREE.Group();
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.017, 24, 24),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.82,
      roughness: 0.2
    })
  );
  group.add(sphere);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.021, 0.025, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  halo.rotation.x = -Math.PI / 2;
  group.add(halo);

  // Vertical drop guide line to tabletop
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.1, 0)]);
  const line = new THREE.Line(
    lineGeo,
    new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.38 })
  );
  group.add(line);

  // Tabletop shadow ring
  const floorDot = new THREE.Mesh(
    new THREE.RingGeometry(0.008, 0.013, 24),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  floorDot.rotation.x = -Math.PI / 2;
  group.add(floorDot);

  scene.add(group);
  return { group, sphere, halo, line, floorDot, labelText };
}

const orbL = makeOrb(0x38bdf8, 'L');
const orbR = makeOrb(0xa9ec70, 'R');

// Arm target state (world space)
const targetL = {
  pos: new THREE.Vector3(-0.18, 0.13, 0.05),
  desired: new THREE.Vector3(-0.18, 0.13, 0.05),
  pitch: -1.25,
  desiredPitch: -1.25,
  roll: 0,
  desiredRoll: 0,
  grip: 1,
  desiredGrip: 1,
  held: null
};
const targetR = {
  pos: new THREE.Vector3(0.18, 0.13, 0.05),
  desired: new THREE.Vector3(0.18, 0.13, 0.05),
  pitch: -1.25,
  desiredPitch: -1.25,
  roll: 0,
  desiredRoll: 0,
  grip: 1,
  desiredGrip: 1,
  held: null
};

// --- Particle Burst & Ripple Effects ---
const fxParticles = [];
const fxRipples = [];
const particleGeo = new THREE.SphereGeometry(0.005, 8, 8);

function spawnBurst(pos, colorHex, count = 18, speed = 0.45) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(pos);
    const theta = Math.random() * Math.PI * 2;
    const elev = Math.random() * Math.PI * 0.48 + 0.15;
    const spd = speed * (0.45 + Math.random() * 0.75);
    const vel = new THREE.Vector3(
      Math.cos(theta) * Math.cos(elev) * spd,
      Math.sin(elev) * spd,
      Math.sin(theta) * Math.cos(elev) * spd
    );
    scene.add(mesh);
    fxParticles.push({ mesh, vel, life: 0, maxLife: 0.55 + Math.random() * 0.35, gravity: -1.1 });
  }
}

function spawnWaterDroplet(pos) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.scale.set(0.75, 1.35, 0.75);
  mesh.position.copy(pos);
  mesh.position.x += (Math.random() - 0.5) * 0.018;
  mesh.position.z += (Math.random() - 0.5) * 0.018;
  const vel = new THREE.Vector3((Math.random() - 0.5) * 0.05, -0.22 - Math.random() * 0.12, (Math.random() - 0.5) * 0.05);
  scene.add(mesh);
  fxParticles.push({ mesh, vel, life: 0, maxLife: 0.42, gravity: -1.4 });
}

function spawnRipple(pos, colorHex) {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.044, 36), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(pos.x, 0.016, pos.z);
  scene.add(ring);
  fxRipples.push({ mesh: ring, life: 0, maxLife: 0.48 });
}

function updateFX(dt) {
  for (let i = fxParticles.length - 1; i >= 0; i--) {
    const p = fxParticles[i];
    p.life += dt;
    p.vel.y += p.gravity * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    const t = p.life / p.maxLife;
    p.mesh.material.opacity = Math.max(0, 1 - t);
    p.mesh.scale.setScalar(Math.max(0.01, 1 - t * 0.65));
    if (p.life >= p.maxLife || p.mesh.position.y < 0.002) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      fxParticles.splice(i, 1);
    }
  }
  for (let i = fxRipples.length - 1; i >= 0; i--) {
    const r = fxRipples[i];
    r.life += dt;
    const t = r.life / r.maxLife;
    const s = 1 + t * 2.1;
    r.mesh.scale.set(s, s, 1);
    r.mesh.material.opacity = Math.max(0, (1 - t) * 0.85);
    if (r.life >= r.maxLife) {
      scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      fxRipples.splice(i, 1);
    }
  }
}

// Toast helper
let toastTimer = null;
function showToast(msg) {
  const el = $('stage-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// --- 6 Iconic XLeRobot Household Tasks ---
const TASK_META = {
  fridge: {
    title: '🧊 冰箱拿飲料',
    desc: '左臂抓住冰箱門把拉開門扉，右臂伸入冰箱夾出冰涼汽水罐並放上右側托盤！'
  },
  drawer: {
    title: '🗄️ 拉開抽屜取物',
    desc: '左臂拉開抽屜把並拖出抽屜，右臂從抽屜中夾起金色方塊放到右側托盤！'
  },
  wipe: {
    title: '🧽 擦拭桌面污漬',
    desc: '任一機械臂夾起微纖維海綿，在桌面的咖啡漬上來回擦拭直到潔淨度達 100%！'
  },
  water: {
    title: '🪴 雙手澆花',
    desc: '夾起右側澆水壺並懸停在兩盆綠植上方，水壺自動傾斜灑出晶亮水滴替植物補水！'
  },
  fruit: {
    title: '🍓 採摘水果分類',
    desc: '從果架上採摘草莓（放入左側粉色籃）與柑橘（放入右側藍色籃），完成 4 顆分類！'
  },
  drums: {
    title: '🥁 桌面雙手電子鼓',
    desc: '將左右臂夾爪向下輕點 4 個發光電子鼓墊，即時觸發 Web Audio 節奏音效與連擊！'
  }
};

let currentTask = initialTask;
const taskRoot = new THREE.Group();
scene.add(taskRoot);

// Shared task state object rebuilt per task
let taskState = null;

function clearTaskScene() {
  targetL.held = null;
  targetR.held = null;
  while (taskRoot.children.length > 0) {
    taskRoot.remove(taskRoot.children[0]);
  }
  taskState = null;
}

function makeTargetTray(x, z, accentHex, radius = 0.056) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.005, 0.006, 36),
    new THREE.MeshStandardMaterial({ color: 0x162433, roughness: 0.5, metalness: 0.4 })
  );
  disc.position.y = 0.003;
  disc.receiveShadow = true;
  g.add(disc);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.004, radius + 0.002, 40),
    new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.0068;
  g.add(ring);
  taskRoot.add(g);
  return g;
}

function makeBasket(x, z, colorHex) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.048, 0.008, 28),
    new THREE.MeshStandardMaterial({ color: 0x172432, roughness: 0.6 })
  );
  base.position.y = 0.004;
  base.receiveShadow = true;
  g.add(base);

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.052, 0.044, 28, 1, true),
    new THREE.MeshStandardMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.34,
      roughness: 0.35,
      side: THREE.DoubleSide
    })
  );
  wall.position.y = 0.026;
  g.add(wall);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.064, 0.004, 12, 32),
    new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.45, roughness: 0.3 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.048;
  g.add(rim);
  taskRoot.add(g);
  return g;
}

// --- Build Task 1: Fridge ---
function buildFridgeTask() {
  const fridge = new THREE.Group();
  fridge.position.set(-0.04, 0, -0.105);
  taskRoot.add(fridge);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.25 });
  const innerMat = new THREE.MeshStandardMaterial({ color: 0x0f2537, roughness: 0.5, metalness: 0.2 });

  // Outer shell (left, right, back, top, bottom)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.25, 0.014), bodyMat);
  back.position.set(0, 0.125, -0.068);
  back.castShadow = true;
  fridge.add(back);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.25, 0.15), bodyMat);
  leftWall.position.set(-0.103, 0.125, 0);
  leftWall.castShadow = true;
  fridge.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.25, 0.15), bodyMat);
  rightWall.position.set(0.103, 0.125, 0);
  rightWall.castShadow = true;
  fridge.add(rightWall);

  const topWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.014, 0.15), bodyMat);
  topWall.position.set(0, 0.243, 0);
  topWall.castShadow = true;
  fridge.add(topWall);

  const botWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.016, 0.15), innerMat);
  botWall.position.set(0, 0.008, 0);
  botWall.receiveShadow = true;
  fridge.add(botWall);

  // Glass shelf
  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.005, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, roughness: 0.1 })
  );
  shelf.position.set(0, 0.12, -0.005);
  fridge.add(shelf);

  // Icy interior glow light bar
  const lightBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.007, 0.012),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  lightBar.position.set(0, 0.232, -0.02);
  fridge.add(lightBar);

  // Hinged Door pivoted on LEFT front edge (-0.11, 0, +0.075)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.11, 0, 0.075);
  fridge.add(doorPivot);

  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.244, 0.016), bodyMat);
  doorPanel.position.set(0.11, 0.125, 0.008);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Chrome door handle on the right side of the door
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.7
  });
  const doorHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.085, 16), handleMat);
  doorHandle.position.set(0.195, 0.135, 0.026);
  doorHandle.castShadow = true;
  doorPivot.add(doorHandle);

  // Chilled Soda Can inside fridge
  const can = new THREE.Group();
  const canBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, 0.074, 24),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.22, metalness: 0.55 })
  );
  canBody.castShadow = true;
  can.add(canBody);
  const canBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0214, 0.0214, 0.018, 24),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 })
  );
  can.add(canBand);
  const canTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.021, 0.005, 24),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 })
  );
  canTop.position.y = 0.039;
  can.add(canTop);
  can.position.set(-0.02, 0.055, -0.085);
  taskRoot.add(can);

  // Counter serving tray on right
  const trayPos = new THREE.Vector3(0.20, 0.043, 0.055);
  makeTargetTray(trayPos.x, trayPos.z, 0xa9ec70, 0.052);

  taskState = {
    type: 'fridge',
    doorPivot,
    doorHandle,
    doorAngle: 0,
    can,
    trayPos,
    done: false,
    score: 0,
    maxScore: 1,
    handleWorld: new THREE.Vector3()
  };
}

// --- Build Task 2: Drawer ---
function buildDrawerTask() {
  const cab = new THREE.Group();
  cab.position.set(-0.04, 0, -0.095);
  taskRoot.add(cab);

  const cabMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 });
  const drawerMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.3 });

  // Cabinet shell
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.014, 0.16), cabMat);
  top.position.set(0, 0.118, 0);
  top.castShadow = true;
  cab.add(top);
  [-0.113, 0.113].forEach(sx => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.16), cabMat);
    side.position.set(sx, 0.06, 0);
    side.castShadow = true;
    cab.add(side);
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.012), cabMat);
  back.position.set(0, 0.06, -0.074);
  cab.add(back);

  // Sliding Drawer group
  const drawerGroup = new THREE.Group();
  drawerGroup.position.set(-0.04, 0, -0.095);
  taskRoot.add(drawerGroup);

  const dFloor = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.008, 0.145), drawerMat);
  dFloor.position.set(0, 0.012, 0);
  dFloor.receiveShadow = true;
  drawerGroup.add(dFloor);

  const dFront = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.095, 0.012), drawerMat);
  dFront.position.set(0, 0.056, 0.072);
  dFront.castShadow = true;
  drawerGroup.add(dFront);

  [-0.098, 0.098].forEach(sx => {
    const dSide = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.072, 0.14), drawerMat);
    dSide.position.set(sx, 0.046, 0);
    drawerGroup.add(dSide);
  });

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.012, 0.018),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.75
    })
  );
  handle.position.set(0, 0.064, 0.086);
  handle.castShadow = true;
  drawerGroup.add(handle);

  // Golden item inside drawer
  const item = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.038, 0.038),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.35 })
  );
  item.castShadow = true;
  item.position.set(-0.04, 0.036, -0.085);
  taskRoot.add(item);

  const trayPos = new THREE.Vector3(0.20, 0.025, 0.055);
  makeTargetTray(trayPos.x, trayPos.z, 0xa9ec70, 0.052);

  taskState = {
    type: 'drawer',
    drawerGroup,
    handle,
    slide: 0,
    item,
    itemInDrawer: true,
    trayPos,
    done: false,
    score: 0,
    maxScore: 1,
    handleWorld: new THREE.Vector3()
  };
}

// --- Build Task 3: Wipe Table ---
function buildWipeTask() {
  const stainSpecs = [
    [-0.09, -0.02, 0.036],
    [-0.02, 0.01, 0.042],
    [0.05, -0.015, 0.038],
    [0.10, 0.035, 0.034],
    [-0.05, 0.06, 0.035],
    [0.03, 0.065, 0.032]
  ];
  const stains = stainSpecs.map(([sx, sz, rad]) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88
    });
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(rad, 28), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(sx, 0.0022, sz);
    taskRoot.add(mesh);
    return { mesh, clean: 0, pos: new THREE.Vector3(sx, 0.002, sz), rad };
  });

  // Microfiber Sponge / Cloth
  const sponge = new THREE.Group();
  const sTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.018, 0.046),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.78 })
  );
  sTop.position.y = 0.012;
  sTop.castShadow = true;
  sponge.add(sTop);
  const sPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.006, 0.046),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.9 })
  );
  sPad.position.y = 0.003;
  sponge.add(sPad);
  sponge.position.set(-0.20, 0.0, 0.055);
  taskRoot.add(sponge);

  taskState = {
    type: 'wipe',
    stains,
    sponge,
    done: false,
    pct: 0
  };
}

// --- Build Task 4: Water Plants ---
function buildWaterTask() {
  function makePlant(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.032, 0.065, 24),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.72 })
    );
    pot.position.y = 0.0325;
    pot.castShadow = true;
    pot.receiveShadow = true;
    g.add(pot);

    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.006, 20),
      new THREE.MeshStandardMaterial({ color: 0x3f2718, roughness: 0.95 })
    );
    soil.position.y = 0.062;
    g.add(soil);

    const foliage = new THREE.Group();
    foliage.position.y = 0.065;
    g.add(foliage);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.55 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.062, 10), leafMat);
      leaf.position.set(Math.cos(a) * 0.018, 0.028, Math.sin(a) * 0.018);
      leaf.rotation.z = -Math.cos(a) * 0.55;
      leaf.rotation.x = Math.sin(a) * 0.55;
      leaf.castShadow = true;
      foliage.add(leaf);
    }

    // Bloom bud (grows when 100% hydrated!)
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.45, roughness: 0.3 })
    );
    bloom.position.y = 0.068;
    bloom.scale.setScalar(0.01);
    foliage.add(bloom);

    taskRoot.add(g);
    return { group: g, foliage, leafMat, bloom, pos: new THREE.Vector3(x, 0.07, z), hydration: 0 };
  }

  const plants = [makePlant(-0.12, -0.02), makePlant(0.01, -0.03)];

  // Watering bottle
  const bottle = new THREE.Group();
  const bBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.028, 0.088, 22),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.25 })
  );
  bBody.castShadow = true;
  bottle.add(bBody);

  const spout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.007, 0.062, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.6 })
  );
  spout.position.set(-0.034, 0.026, 0);
  spout.rotation.z = 0.78;
  bottle.add(spout);

  const spoutTip = new THREE.Object3D();
  spoutTip.position.set(-0.056, 0.048, 0);
  bottle.add(spoutTip);

  bottle.position.set(0.20, 0.046, 0.055);
  taskRoot.add(bottle);

  taskState = {
    type: 'water',
    plants,
    bottle,
    spoutTip,
    dropTimer: 0,
    done: false
  };
}

// --- Build Task 5: Fruit Picking & Sorting ---
function buildFruitTask() {
  // Mini fruit stand in center-back
  const stand = new THREE.Group();
  stand.position.set(0, 0, -0.055);
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.018, 0.11, 16),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.4 })
  );
  post.position.y = 0.055;
  post.castShadow = true;
  stand.add(post);

  const branch = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.01, 0.036),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 })
  );
  branch.position.y = 0.095;
  branch.castShadow = true;
  stand.add(branch);
  taskRoot.add(stand);

  const leftBasketPos = new THREE.Vector3(-0.22, 0.026, 0.055);
  const rightBasketPos = new THREE.Vector3(0.22, 0.026, 0.055);
  makeBasket(leftBasketPos.x, leftBasketPos.z, 0xf43f5e);
  makeBasket(rightBasketPos.x, rightBasketPos.z, 0x38bdf8);

  function makeFruit(kind, x, y, z) {
    const g = new THREE.Group();
    if (kind === 'strawberry') {
      const berry = new THREE.Mesh(
        new THREE.ConeGeometry(0.019, 0.034, 16),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.3 })
      );
      berry.rotation.x = Math.PI;
      berry.castShadow = true;
      g.add(berry);
      const leaf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.004, 0.006, 8),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 })
      );
      leaf.position.y = 0.018;
      g.add(leaf);
    } else {
      const orange = new THREE.Mesh(
        new THREE.SphereGeometry(0.021, 20, 20),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.36 })
      );
      orange.castShadow = true;
      g.add(orange);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.009, 8),
        new THREE.MeshStandardMaterial({ color: 0x65a30d })
      );
      stem.position.y = 0.022;
      g.add(stem);
    }
    g.position.set(x, y, z);
    taskRoot.add(g);
    return { mesh: g, kind, sorted: false };
  }

  const fruits = [
    makeFruit('strawberry', -0.095, 0.118, -0.055),
    makeFruit('strawberry', -0.032, 0.118, -0.055),
    makeFruit('orange',      0.032, 0.121, -0.055),
    makeFruit('orange',      0.095, 0.121, -0.055)
  ];

  taskState = {
    type: 'fruit',
    fruits,
    leftBasketPos,
    rightBasketPos,
    score: 0,
    maxScore: 4,
    done: false
  };
}

// --- Build Task 6: Desktop Electronic Drums ---
function buildDrumsTask() {
  const padSpecs = [
    { name: 'KICK',   sound: 'kick',  x: -0.215, z:  0.025, color: 0xf43f5e },
    { name: 'SNARE',  sound: 'snare', x: -0.072, z: -0.020, color: 0x38bdf8 },
    { name: 'HI-HAT', sound: 'hihat', x:  0.072, z: -0.020, color: 0xf59e0b },
    { name: 'BELL',   sound: 'bell',  x:  0.215, z:  0.025, color: 0xa9ec70 }
  ];

  const pads = padSpecs.map(s => {
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);

    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.062, 0.014, 8),
      new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.4, metalness: 0.55 })
    );
    housing.position.y = 0.007;
    housing.receiveShadow = true;
    housing.castShadow = true;
    g.add(housing);

    const padMat = new THREE.MeshStandardMaterial({
      color: s.color,
      emissive: s.color,
      emissiveIntensity: 0.32,
      roughness: 0.25
    });
    const surface = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.049, 0.005, 8), padMat);
    surface.position.y = 0.0155;
    g.add(surface);

    taskRoot.add(g);
    return {
      ...s,
      pos: new THREE.Vector3(s.x, 0.016, s.z),
      padMat,
      glow: 0,
      cooldownL: 0,
      cooldownR: 0
    };
  });

  taskState = {
    type: 'drums',
    pads,
    combo: 0,
    lastHitTime: 0
  };
}

function loadTask(taskKey) {
  currentTask = VALID_TASKS.includes(taskKey) ? taskKey : 'fridge';
  clearTaskScene();

  if (currentTask === 'fridge') buildFridgeTask();
  else if (currentTask === 'drawer') buildDrawerTask();
  else if (currentTask === 'wipe') buildWipeTask();
  else if (currentTask === 'water') buildWaterTask();
  else if (currentTask === 'fruit') buildFruitTask();
  else if (currentTask === 'drums') buildDrumsTask();

  // Reset arms to comfortable ready pose
  targetL.desired.set(-0.18, 0.13, 0.05);
  targetL.desiredPitch = -1.25;
  targetL.desiredRoll = 0;
  targetL.desiredGrip = 1;
  targetR.desired.set(0.18, 0.13, 0.05);
  targetR.desiredPitch = -1.25;
  targetR.desiredRoll = 0;
  targetR.desiredGrip = 1;

  // Reset auto-demo timer
  demoPhaseIdx = 0;
  demoPhaseT = 0;

  // Update task pills & card
  document.querySelectorAll('.task-pill').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.task === currentTask);
  });
  const meta = TASK_META[currentTask];
  if ($('task-title')) $('task-title').textContent = meta.title;
  if ($('task-desc')) $('task-desc').textContent = meta.desc;
  updateTaskHUD();
  syncSlidersFromTargets();
}

// --- Grasp & Task Interaction Physics ---
const _eeL = new THREE.Vector3();
const _eeR = new THREE.Vector3();
const _tmpV = new THREE.Vector3();

function tryGraspOrRelease(armTarget, eePos, side) {
  const closed = armTarget.grip < 0.38;

  if (!closed) {
    if (armTarget.held) {
      const item = armTarget.held;
      armTarget.held = null;
      handleRelease(item);
    }
    return;
  }

  if (armTarget.held) return;

  // Check grabbable objects for current task
  if (!taskState) return;

  if (taskState.type === 'fridge') {
    taskState.doorHandle.getWorldPosition(taskState.handleWorld);
    if (eePos.distanceTo(taskState.handleWorld) < 0.068) {
      armTarget.held = { kind: 'fridge-handle' };
      playSound('pop');
      return;
    }
    if (taskState.doorAngle < -0.65 && !taskState.done && eePos.distanceTo(taskState.can.position) < 0.065) {
      armTarget.held = { kind: 'can', obj: taskState.can };
      playSound('pop');
    }
  } else if (taskState.type === 'drawer') {
    taskState.handle.getWorldPosition(taskState.handleWorld);
    if (eePos.distanceTo(taskState.handleWorld) < 0.068) {
      armTarget.held = { kind: 'drawer-handle' };
      playSound('pop');
      return;
    }
    if (taskState.slide > 0.055 && !taskState.done && eePos.distanceTo(taskState.item.position) < 0.062) {
      taskState.itemInDrawer = false;
      armTarget.held = { kind: 'drawer-item', obj: taskState.item };
      playSound('pop');
    }
  } else if (taskState.type === 'wipe') {
    if (eePos.distanceTo(taskState.sponge.position) < 0.072) {
      armTarget.held = { kind: 'sponge', obj: taskState.sponge };
      playSound('pop');
    }
  } else if (taskState.type === 'water') {
    if (eePos.distanceTo(taskState.bottle.position) < 0.075) {
      armTarget.held = { kind: 'bottle', obj: taskState.bottle };
      playSound('pop');
    }
  } else if (taskState.type === 'fruit') {
    for (const f of taskState.fruits) {
      if (f.sorted) continue;
      if (eePos.distanceTo(f.mesh.position) < 0.062) {
        armTarget.held = { kind: 'fruit', fruit: f, obj: f.mesh };
        playSound('pop');
        break;
      }
    }
  }
}

function handleRelease(held) {
  if (!taskState) return;

  if (held.kind === 'can') {
    const can = held.obj;
    const dTray = Math.hypot(can.position.x - taskState.trayPos.x, can.position.z - taskState.trayPos.z);
    if (dTray < 0.085) {
      can.position.copy(taskState.trayPos);
      if (!taskState.done) {
        taskState.done = true;
        taskState.score = 1;
        playSound('chime');
        spawnBurst(taskState.trayPos, 0x38bdf8, 24);
        showToast('🧊 冰涼飲料已送達托盤！');
      }
    } else {
      can.position.y = Math.max(0.041, can.position.y);
    }
  } else if (held.kind === 'drawer-item') {
    const it = held.obj;
    const dTray = Math.hypot(it.position.x - taskState.trayPos.x, it.position.z - taskState.trayPos.z);
    if (dTray < 0.085) {
      it.position.copy(taskState.trayPos);
      if (!taskState.done) {
        taskState.done = true;
        taskState.score = 1;
        playSound('chime');
        spawnBurst(taskState.trayPos, 0xf59e0b, 24);
        showToast('🗄️ 成功從抽屜取出物品！');
      }
    } else {
      it.position.y = 0.022;
    }
  } else if (held.kind === 'sponge') {
    held.obj.position.y = 0.0;
  } else if (held.kind === 'bottle') {
    held.obj.position.y = 0.046;
    held.obj.rotation.set(0, 0, 0);
  } else if (held.kind === 'fruit') {
    const f = held.fruit;
    const basket = f.kind === 'strawberry' ? taskState.leftBasketPos : taskState.rightBasketPos;
    const d = Math.hypot(f.mesh.position.x - basket.x, f.mesh.position.z - basket.z);
    if (d < 0.095) {
      f.sorted = true;
      const offsetIdx = taskState.score;
      f.mesh.position.set(
        basket.x + ((offsetIdx % 2) - 0.5) * 0.024,
        0.024,
        basket.z + (Math.floor(offsetIdx / 2) - 0.5) * 0.02
      );
      taskState.score++;
      playSound('chime');
      spawnBurst(basket, f.kind === 'strawberry' ? 0xf43f5e : 0x38bdf8, 20);
      if (taskState.score >= taskState.maxScore) {
        taskState.done = true;
        showToast('🍓 全數水果採摘分類完成！');
      }
    } else {
      f.mesh.position.y = 0.022;
    }
  }
}

function updateTaskPhysics(dt) {
  if (!taskState) return;

  tryGraspOrRelease(targetL, _eeL, 'L');
  tryGraspOrRelease(targetR, _eeR, 'R');

  // Update held objects
  [
    { t: targetL, ee: _eeL },
    { t: targetR, ee: _eeR }
  ].forEach(({ t, ee }) => {
    if (!t.held) return;
    const h = t.held;
    if (h.kind === 'fridge-handle') {
      // Hinge is at (-0.15, 0, -0.03) in world space
      const dx = ee.x - (-0.15);
      const dz = ee.z - (-0.03);
      const ang = Math.atan2(-dz, dx);
      taskState.doorAngle = clamp(ang, -2.05, 0);
      taskState.doorPivot.rotation.y = taskState.doorAngle;
    } else if (h.kind === 'drawer-handle') {
      // Handle closed z is ~ -0.009
      taskState.slide = clamp(ee.z - (-0.009), 0, 0.115);
      taskState.drawerGroup.position.z = -0.095 + taskState.slide;
    } else if (h.obj) {
      h.obj.position.copy(ee);
      if (h.kind === 'sponge') {
        h.obj.position.y = Math.max(0.0, ee.y - 0.012);
      } else if (h.kind === 'bottle') {
        h.obj.position.y = Math.max(0.046, ee.y);
      }
    }
  });

  // Task-specific continuous behaviors
  if (taskState.type === 'drawer' && taskState.itemInDrawer) {
    taskState.item.position.set(-0.04, 0.036, -0.085 + taskState.slide);
  } else if (taskState.type === 'wipe') {
    const sp = taskState.sponge.position;
    if (sp.y < 0.038) {
      let totalClean = 0;
      for (const st of taskState.stains) {
        const d = Math.hypot(sp.x - st.pos.x, sp.z - st.pos.z);
        if (d < st.rad + 0.032) {
          st.clean = Math.min(1, st.clean + dt * 2.2);
          st.mesh.material.opacity = (1 - st.clean) * 0.88;
          if (Math.random() < 0.25 && st.clean < 0.99) {
            spawnBurst(st.pos, 0x38bdf8, 1, 0.16);
          }
        }
        totalClean += st.clean;
      }
      taskState.pct = Math.round((totalClean / taskState.stains.length) * 100);
      if (taskState.pct >= 98 && !taskState.done) {
        taskState.done = true;
        taskState.pct = 100;
        playSound('chime');
        spawnBurst(new THREE.Vector3(0, 0.05, 0.02), 0xa9ec70, 28);
        showToast('🧽 桌面已擦拭一塵不染 (100%)！');
      }
    }
  } else if (taskState.type === 'water') {
    const bPos = taskState.bottle.position;
    let pouring = false;
    for (const pl of taskState.plants) {
      const d = Math.hypot(bPos.x - pl.pos.x, bPos.z - pl.pos.z);
      if (d < 0.105 && bPos.y > 0.085) {
        pouring = true;
        taskState.bottle.rotation.z = lerp(taskState.bottle.rotation.z, 0.55, 0.18);
        pl.hydration = Math.min(1, pl.hydration + dt * 0.55);
        pl.leafMat.color.setRGB(
          lerp(0.30, 0.16, pl.hydration),
          lerp(0.48, 0.78, pl.hydration),
          lerp(0.06, 0.22, pl.hydration)
        );
        pl.foliage.scale.setScalar(1 + pl.hydration * 0.16);
        pl.bloom.scale.setScalar(Math.max(0.01, pl.hydration * 1.1));
      }
    }
    if (!pouring) {
      taskState.bottle.rotation.z = lerp(taskState.bottle.rotation.z, 0, 0.15);
    } else {
      taskState.dropTimer += dt;
      if (taskState.dropTimer > 0.035) {
        taskState.dropTimer = 0;
        taskState.spoutTip.getWorldPosition(_tmpV);
        spawnWaterDroplet(_tmpV);
      }
    }
    const avg = taskState.plants.reduce((s, p) => s + p.hydration, 0) / taskState.plants.length;
    if (avg >= 0.99 && !taskState.done) {
      taskState.done = true;
      playSound('chime');
      taskState.plants.forEach(pl => spawnBurst(pl.pos, 0xa9ec70, 18));
      showToast('🪴 雙盆綠植補水完成 (100%)！');
    }
  } else if (taskState.type === 'drums') {
    for (const pad of taskState.pads) {
      pad.glow = Math.max(0, pad.glow - dt * 3.5);
      pad.padMat.emissiveIntensity = 0.28 + pad.glow * 1.4;
      pad.cooldownL = Math.max(0, pad.cooldownL - dt);
      pad.cooldownR = Math.max(0, pad.cooldownR - dt);

      const hitL = Math.hypot(_eeL.x - pad.pos.x, _eeL.z - pad.pos.z) < 0.062 && _eeL.y < 0.068 && pad.cooldownL <= 0;
      const hitR = Math.hypot(_eeR.x - pad.pos.x, _eeR.z - pad.pos.z) < 0.062 && _eeR.y < 0.068 && pad.cooldownR <= 0;

      if (hitL || hitR) {
        if (hitL) pad.cooldownL = 0.24;
        if (hitR) pad.cooldownR = 0.24;
        pad.glow = 1.0;
        taskState.combo++;
        playSound(pad.sound);
        spawnRipple(pad.pos, pad.color);
        spawnBurst(pad.pos, pad.color, 10, 0.28);
      }
    }
  }

  updateTaskHUD();
}

function updateTaskHUD() {
  if (!taskState) return;
  let scoreStr = '';
  let metricStr = '';
  if (taskState.type === 'fridge') {
    const doorOpen = taskState.doorAngle < -0.65;
    scoreStr = taskState.done ? 'SERVED · 1 / 1' : (doorOpen ? 'DOOR OPEN · 0 / 1' : 'DOOR CLOSED · 0 / 1');
    metricStr = `${taskState.score} / 1`;
  } else if (taskState.type === 'drawer') {
    const open = taskState.slide > 0.055;
    scoreStr = taskState.done ? 'PICKED · 1 / 1' : (open ? 'DRAWER OPEN · 0 / 1' : 'DRAWER CLOSED · 0 / 1');
    metricStr = `${taskState.score} / 1`;
  } else if (taskState.type === 'wipe') {
    scoreStr = `CLEANED · ${taskState.pct}%`;
    metricStr = `${taskState.pct}%`;
  } else if (taskState.type === 'water') {
    const pct = Math.round((taskState.plants.reduce((s, p) => s + p.hydration, 0) / taskState.plants.length) * 100);
    scoreStr = `HYDRATION · ${pct}%`;
    metricStr = `${pct}%`;
  } else if (taskState.type === 'fruit') {
    scoreStr = `SORTED · ${taskState.score} / ${taskState.maxScore}`;
    metricStr = `${taskState.score} / ${taskState.maxScore}`;
  } else if (taskState.type === 'drums') {
    scoreStr = `DRUM COMBO · ${taskState.combo}`;
    metricStr = `${taskState.combo} HITS`;
  }
  if ($('score-pill')) $('score-pill').textContent = scoreStr;
  if ($('task-metric')) $('task-metric').textContent = metricStr;
}

// --- Auto-Demo Choreography for ALL 6 Tasks ---
let autoDemo = false;
let demoPhaseIdx = 0;
let demoPhaseT = 0;

function getDemoScript(taskKey) {
  if (taskKey === 'fridge') {
    return [
      { dur: 0.7, l: [0.04, 0.14, -0.005, 1], r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.4, l: [0.04, 0.14, -0.005, 0], r: [0.18, 0.14, 0.06, 1] },
      { dur: 1.0, l: [-0.20, 0.14, 0.08, 0],  r: [0.04, 0.11, 0.02, 1] },
      { dur: 0.8, l: [-0.21, 0.14, 0.08, 0],  r: [-0.02, 0.06, -0.08, 1] },
      { dur: 0.4, l: [-0.21, 0.14, 0.08, 0],  r: [-0.02, 0.06, -0.08, 0] },
      { dur: 0.9, l: [-0.20, 0.14, 0.08, 1],  r: [0.10, 0.12, 0.05, 0] },
      { dur: 0.8, l: [-0.18, 0.14, 0.06, 1],  r: [0.20, 0.06, 0.055, 0] },
      { dur: 0.5, l: [-0.18, 0.14, 0.06, 1],  r: [0.20, 0.06, 0.055, 1] },
      { dur: 0.7, l: [-0.18, 0.14, 0.06, 1],  r: [0.20, 0.15, 0.06, 1] }
    ];
  }
  if (taskKey === 'drawer') {
    return [
      { dur: 0.7, l: [-0.04, 0.068, -0.005, 1], r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.35, l: [-0.04, 0.068, -0.005, 0], r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.9, l: [-0.04, 0.068, 0.105, 0],  r: [0.06, 0.12, 0.03, 1] },
      { dur: 0.7, l: [-0.18, 0.14, 0.08, 1],    r: [-0.04, 0.045, 0.025, 1] },
      { dur: 0.4, l: [-0.18, 0.14, 0.08, 1],    r: [-0.04, 0.045, 0.025, 0] },
      { dur: 0.9, l: [-0.18, 0.14, 0.06, 1],    r: [0.12, 0.14, 0.04, 0] },
      { dur: 0.7, l: [-0.18, 0.14, 0.06, 1],    r: [0.20, 0.04, 0.055, 0] },
      { dur: 0.45, l: [-0.18, 0.14, 0.06, 1],   r: [0.20, 0.04, 0.055, 1] },
      { dur: 0.65, l: [-0.18, 0.14, 0.06, 1],   r: [0.20, 0.14, 0.06, 1] }
    ];
  }
  if (taskKey === 'wipe') {
    return [
      { dur: 0.6, l: [-0.20, 0.03, 0.055, 1], r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.35, l: [-0.20, 0.025, 0.055, 0], r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.85, l: [-0.09, 0.024, -0.02, 0], r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.85, l: [0.06, 0.024, -0.015, 0], r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.85, l: [0.10, 0.024, 0.04, 0],   r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.85, l: [0.02, 0.024, 0.065, 0],  r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.85, l: [-0.06, 0.024, 0.055, 0], r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.75, l: [-0.02, 0.024, 0.01, 0],  r: [0.18, 0.13, 0.04, 1] },
      { dur: 0.6, l: [-0.20, 0.05, 0.055, 0],   r: [0.18, 0.14, 0.06, 1] },
      { dur: 0.4, l: [-0.20, 0.05, 0.055, 1],   r: [0.18, 0.14, 0.06, 1] }
    ];
  }
  if (taskKey === 'water') {
    return [
      { dur: 0.65, l: [-0.18, 0.14, 0.06, 1], r: [0.20, 0.055, 0.055, 1] },
      { dur: 0.35, l: [-0.18, 0.14, 0.06, 1], r: [0.20, 0.055, 0.055, 0] },
      { dur: 0.85, l: [-0.18, 0.14, 0.06, 1], r: [0.03, 0.17, -0.02, 0] },
      { dur: 1.5,  l: [-0.16, 0.13, 0.05, 1], r: [0.03, 0.16, -0.02, 0] },
      { dur: 0.75, l: [-0.18, 0.14, 0.06, 1], r: [-0.09, 0.17, -0.01, 0] },
      { dur: 1.5,  l: [-0.18, 0.14, 0.06, 1], r: [-0.09, 0.16, -0.01, 0] },
      { dur: 0.85, l: [-0.18, 0.14, 0.06, 1], r: [0.20, 0.06, 0.055, 0] },
      { dur: 0.4,  l: [-0.18, 0.14, 0.06, 1], r: [0.20, 0.06, 0.055, 1] }
    ];
  }
  if (taskKey === 'fruit') {
    return [
      { dur: 0.65, l: [-0.095, 0.125, -0.055, 1], r: [0.095, 0.125, -0.055, 1] },
      { dur: 0.3,  l: [-0.095, 0.118, -0.055, 0], r: [0.095, 0.120, -0.055, 0] },
      { dur: 0.8,  l: [-0.22, 0.09, 0.055, 0],    r: [0.22, 0.09, 0.055, 0] },
      { dur: 0.35, l: [-0.22, 0.09, 0.055, 1],    r: [0.22, 0.09, 0.055, 1] },
      { dur: 0.75, l: [-0.032, 0.125, -0.055, 1], r: [0.032, 0.125, -0.055, 1] },
      { dur: 0.3,  l: [-0.032, 0.118, -0.055, 0], r: [0.032, 0.120, -0.055, 0] },
      { dur: 0.8,  l: [-0.22, 0.09, 0.055, 0],    r: [0.22, 0.09, 0.055, 0] },
      { dur: 0.35, l: [-0.22, 0.09, 0.055, 1],    r: [0.22, 0.09, 0.055, 1] },
      { dur: 0.6,  l: [-0.18, 0.14, 0.06, 1],     r: [0.18, 0.14, 0.06, 1] }
    ];
  }
  // drums rhythm loop!
  return [
    { dur: 0.28, l: [-0.215, 0.045,  0.025, 0], r: [0.072, 0.115, -0.020, 0] },
    { dur: 0.28, l: [-0.215, 0.120,  0.025, 0], r: [0.072, 0.045, -0.020, 0] },
    { dur: 0.28, l: [-0.072, 0.045, -0.020, 0], r: [0.072, 0.115, -0.020, 0] },
    { dur: 0.28, l: [-0.072, 0.120, -0.020, 0], r: [0.215, 0.045,  0.025, 0] },
    { dur: 0.28, l: [-0.215, 0.045,  0.025, 0], r: [0.215, 0.120,  0.025, 0] },
    { dur: 0.28, l: [-0.072, 0.120, -0.020, 0], r: [0.072, 0.045, -0.020, 0] }
  ];
}

function stepAutoDemo(dt) {
  const script = getDemoScript(currentTask);
  const cur = script[demoPhaseIdx % script.length];
  const prev = script[(demoPhaseIdx - 1 + script.length) % script.length];
  demoPhaseT += dt;
  const k = smoothstep(demoPhaseT / cur.dur);

  targetL.desired.set(lerp(prev.l[0], cur.l[0], k), lerp(prev.l[1], cur.l[1], k), lerp(prev.l[2], cur.l[2], k));
  targetL.desiredGrip = lerp(prev.l[3], cur.l[3], k);
  targetR.desired.set(lerp(prev.r[0], cur.r[0], k), lerp(prev.r[1], cur.r[1], k), lerp(prev.r[2], cur.r[2], k));
  targetR.desiredGrip = lerp(prev.r[3], cur.r[3], k);

  if (demoPhaseT >= cur.dur) {
    demoPhaseT = 0;
    demoPhaseIdx++;
    if (demoPhaseIdx >= script.length) {
      if (currentTask === 'drums') {
        demoPhaseIdx = 0;
      } else {
        // Loop cleanly by resetting the task after a short pause
        setTimeout(() => {
          if (autoDemo) {
            loadTask(currentTask);
          }
        }, 900);
        demoPhaseIdx = script.length - 1;
        demoPhaseT = cur.dur;
      }
    }
  }
}

// --- Camera Views (Default: First-Person Egocentric XLeRobot Head-Cam POV!) ---
let activeView = 'pov';
let camAnim = null;

function getPovPose() {
  const pos = new THREE.Vector3(0, 0.56, 0.14);
  const tgt = new THREE.Vector3(0, 0.075, -0.27);
  robotRoot.localToWorld(pos);
  robotRoot.localToWorld(tgt);
  return { pos, tgt };
}

const STATIC_VIEWS = {
  third: { pos: new THREE.Vector3(0.72, 0.54, 0.56), tgt: new THREE.Vector3(0.0, 0.14, 0.02) },
  top:   { pos: new THREE.Vector3(0.0, 0.96, 0.16),  tgt: new THREE.Vector3(0.0, 0.04, -0.02) },
  free:  { pos: new THREE.Vector3(-0.56, 0.48, 0.62), tgt: new THREE.Vector3(0.0, 0.14, 0.02) }
};

function setCameraView(viewKey, instant = false) {
  activeView = viewKey;
  headCamRig.visible = viewKey !== 'pov';
  if ($('ego-frame')) $('ego-frame').classList.toggle('is-hidden', viewKey !== 'pov');
  orbit.enabled = viewKey !== 'pov';

  const v = viewKey === 'pov' ? getPovPose() : STATIC_VIEWS[viewKey];
  if (!v) return;

  if (instant) {
    camera.position.copy(v.pos);
    orbit.target.copy(v.tgt);
    camera.lookAt(v.tgt);
    camAnim = null;
  } else {
    camAnim = {
      startPos: camera.position.clone(),
      endPos: v.pos.clone(),
      startTgt: orbit.target.clone(),
      endTgt: v.tgt.clone(),
      t: 0
    };
  }

  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => setCameraView(btn.dataset.view));
});

// --- 3D Raycast Direct Orb Dragging (No-Webcam Play!) ---
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dragHit = new THREE.Vector3();
let draggingArm = null;
let dragStartY = 0;
let dragStartClientY = 0;
let lastClickTime = 0;
let lastClickArm = null;

function setPointerFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  setPointerFromEvent(e);
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects([orbL.sphere, orbR.sphere], false);
  if (hits.length > 0) {
    const isLeft = hits[0].object === orbL.sphere;
    const armT = isLeft ? targetL : targetR;
    const now = performance.now();
    if (lastClickArm === armT && now - lastClickTime < 340) {
      // Double-click toggles gripper!
      armT.desiredGrip = armT.desiredGrip > 0.5 ? 0 : 1;
      playSound('pop');
      lastClickArm = null;
      return;
    }
    lastClickTime = now;
    lastClickArm = armT;

    stopAutoDemo();
    draggingArm = armT;
    dragStartY = armT.desired.y;
    dragStartClientY = e.clientY;
    dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), armT.desired);
    orbit.enabled = false;
    canvas.classList.add('dragging-orb');
    canvas.setPointerCapture(e.pointerId);
  }
});

canvas.addEventListener('pointermove', e => {
  if (!draggingArm) return;
  if (e.shiftKey) {
    const dy = (dragStartClientY - e.clientY) * 0.0014;
    draggingArm.desired.y = clamp(dragStartY + dy, 0.02, 0.26);
  } else {
    setPointerFromEvent(e);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
      const isLeft = draggingArm === targetL;
      draggingArm.desired.x = clamp(dragHit.x, isLeft ? -0.28 : -0.08, isLeft ? 0.08 : 0.28);
      draggingArm.desired.z = clamp(dragHit.z, -0.09, 0.14);
    }
  }
  syncSlidersFromTargets();
});

function endOrbDrag(e) {
  if (!draggingArm) return;
  draggingArm = null;
  canvas.classList.remove('dragging-orb');
  orbit.enabled = activeView !== 'pov';
  try { canvas.releasePointerCapture(e.pointerId); } catch {}
}
canvas.addEventListener('pointerup', endOrbDrag);
canvas.addEventListener('pointercancel', endOrbDrag);

// --- WASD + QE Mobile Base Nudge/Turn ---
const keysDown = new Set();
const baseState = { x: 0, z: 0, yaw: 0 };
const baseVel = { vx: 0, vy: 0, wz: 0 };

window.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.code === 'Space' && hwConnected && !hwEstopped) {
    e.preventDefault();
    triggerHwEstop();
    return;
  }
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'q', 'e'].includes(k)) keysDown.add(k);
});
window.addEventListener('keyup', e => {
  keysDown.delete(e.key.toLowerCase());
});

function updateMobileBase(dt) {
  const spd = 0.22;
  const turnSpd = 0.75;
  let moved = false;
  let vx = 0;
  let vy = 0;
  let wz = 0;
  if (keysDown.has('w')) { baseState.z -= spd * dt; vx += spd; moved = true; }
  if (keysDown.has('s')) { baseState.z += spd * dt; vx -= spd; moved = true; }
  if (keysDown.has('a')) { baseState.x -= spd * dt; vy += spd; moved = true; }
  if (keysDown.has('d')) { baseState.x += spd * dt; vy -= spd; moved = true; }
  if (keysDown.has('q')) { baseState.yaw += turnSpd * dt; wz += turnSpd; moved = true; }
  if (keysDown.has('e')) { baseState.yaw -= turnSpd * dt; wz -= turnSpd; moved = true; }

  baseVel.vx = vx;
  baseVel.vy = vy;
  baseVel.wz = wz;

  baseState.x = clamp(baseState.x, -0.14, 0.14);
  baseState.z = clamp(baseState.z, -0.06, 0.10);
  baseState.yaw = clamp(baseState.yaw, -0.32, 0.32);

  robotRoot.position.set(baseState.x, 0, ROBOT_BASE_Z + baseState.z);
  robotRoot.rotation.y = baseState.yaw;

  if (moved && $('base-pose')) {
    $('base-pose').textContent = `${(baseState.x * 100).toFixed(0)}cm, ${(baseState.z * 100).toFixed(0)}cm`;
  }
}

// --- Physical XLeRobot WebSocket Bridge (30 Hz Teleop + E-Stop) ---
let hwWs = null;
let hwTimer = null;
let hwConnected = false;
let hwEstopped = false;

const round4 = v => Math.round(v * 10000) / 10000;

function getArmJointArray(arm) {
  const s = arm.state;
  const j6 = 0.24 + s.grip * 0.82;
  return [round4(s.j1), round4(s.j2), round4(s.j3), round4(s.j4), round4(s.j5), round4(j6)];
}

function updateHwUi(mode) {
  const pill = $('hw-status');
  const btnConn = $('hw-connect');
  const btnEstop = $('hw-estop');
  const urlInput = $('hw-url');

  if (pill) {
    pill.classList.remove('connected', 'estop');
    if (mode === 'connected') {
      pill.textContent = '已連線 · 30 Hz';
      pill.classList.add('connected');
    } else if (mode === 'estop') {
      pill.textContent = '🛑 已急停';
      pill.classList.add('estop');
    } else if (mode === 'connecting') {
      pill.textContent = '連線中…';
    } else {
      pill.textContent = '未連線 · 模擬模式';
    }
  }

  if (btnConn) {
    if (mode === 'connected' || mode === 'estop') {
      btnConn.textContent = '中斷連線';
    } else if (mode === 'connecting') {
      btnConn.textContent = '取消連線';
    } else {
      btnConn.textContent = '連接真機';
    }
  }

  if (btnEstop) {
    if (mode === 'connected') {
      btnEstop.disabled = false;
      btnEstop.classList.remove('is-estopped');
      btnEstop.textContent = '🛑 急停 E-STOP';
    } else if (mode === 'estop') {
      btnEstop.disabled = false;
      btnEstop.classList.add('is-estopped');
      btnEstop.textContent = '🔄 解除急停 Re-Arm';
    } else {
      btnEstop.disabled = true;
      btnEstop.classList.remove('is-estopped');
      btnEstop.textContent = '🛑 急停 E-STOP';
    }
  }

  if (urlInput) {
    urlInput.disabled = mode !== 'disconnected';
  }
}

function stopHwStream() {
  if (hwTimer !== null) {
    clearInterval(hwTimer);
    hwTimer = null;
  }
}

function sendHwPacket(payload) {
  if (!hwWs || hwWs.readyState !== WebSocket.OPEN) return;
  try {
    hwWs.send(JSON.stringify(payload));
  } catch {
    // Ignore transient send errors; onclose/onerror will reset state cleanly.
  }
}

function startHwStream() {
  stopHwStream();
  hwTimer = setInterval(() => {
    if (!hwWs || hwWs.readyState !== WebSocket.OPEN || hwEstopped) return;
    sendHwPacket({
      t: Number((Date.now() / 1000).toFixed(3)),
      left_q: getArmJointArray(leftArm),
      right_q: getArmJointArray(rightArm),
      base_vel: [round4(baseVel.vx), round4(baseVel.vy), round4(baseVel.wz)],
      enable: true
    });
  }, 33);
}

function triggerHwEstop() {
  if (!hwConnected || hwEstopped) return;
  hwEstopped = true;
  sendHwPacket({
    t: Number((Date.now() / 1000).toFixed(3)),
    enable: false,
    estop: true,
    base_vel: [0, 0, 0]
  });
  updateHwUi('estop');
  showToast('🛑 已觸發急停 E-STOP！雙臂鎖定中');
  if ($('status')) {
    $('status').textContent = '🛑 已發送急停指令，串流暫停（點「解除急停 Re-Arm」可安全緩啟動恢復）';
  }
}

function rearmHwBridge() {
  if (!hwConnected || !hwEstopped) return;
  hwEstopped = false;
  updateHwUi('connected');
  showToast('🔄 已解除急停，啟動安全緩啟動');
  if ($('status')) {
    $('status').textContent = '已解除急停：真機端將以安全緩啟動恢復 30 Hz 追蹤';
  }
}

function disconnectHwBridge(reasonMsg = null) {
  stopHwStream();
  const ws = hwWs;
  hwWs = null;
  hwConnected = false;
  hwEstopped = false;
  if (ws) {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ enable: false, estop: false, base_vel: [0, 0, 0] }));
      }
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      ws.close();
    } catch {
      // Ignore close errors.
    }
  }
  updateHwUi('disconnected');
  if (reasonMsg && $('status')) {
    $('status').textContent = reasonMsg;
  }
}

function connectHwBridge() {
  if (hwWs) {
    disconnectHwBridge('已中斷實體 XLeRobot 橋接（切回純模擬模式）');
    return;
  }
  const url = ($('hw-url')?.value || 'ws://localhost:8765').trim();
  if (!/^wss?:\/\/.+/i.test(url)) {
    if ($('status')) $('status').textContent = 'WebSocket URL 格式無效，請使用 ws:// 或 wss://';
    return;
  }

  updateHwUi('connecting');
  if ($('status')) $('status').textContent = `正在連線至實體 XLeRobot 橋接 (${url})…`;

  let ws;
  try {
    ws = new WebSocket(url);
  } catch (err) {
    updateHwUi('disconnected');
    if ($('status')) $('status').textContent = `無法建立 WebSocket 連線：${err?.message || err}`;
    return;
  }

  hwWs = ws;
  hwConnected = false;
  hwEstopped = false;

  ws.onopen = () => {
    if (hwWs !== ws) return;
    hwConnected = true;
    hwEstopped = false;
    updateHwUi('connected');
    startHwStream();
    showToast('🔌 已連線實體 XLeRobot 橋接 (30 Hz)');
    if ($('status')) {
      $('status').textContent = `已連線至 ${url} (30 Hz) · 按 Space 或點「急停 E-STOP」可立即鎖定`;
    }
  };

  ws.onmessage = ev => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg && msg.estop === true && !hwEstopped) {
        hwEstopped = true;
        updateHwUi('estop');
      }
    } catch {
      // Ignore non-JSON telemetry replies.
    }
  };

  ws.onerror = () => {
    if (hwWs !== ws) return;
    disconnectHwBridge(`無法連線至 ${url}（請確認已啟動 scripts/xlerobot_ws_bridge.py）`);
  };

  ws.onclose = () => {
    if (hwWs !== ws) return;
    disconnectHwBridge('實體 XLeRobot 橋接已斷線（切回純模擬模式）');
  };
}

$('hw-connect')?.addEventListener('click', connectHwBridge);
$('hw-estop')?.addEventListener('click', () => {
  if (!hwConnected) return;
  if (hwEstopped) {
    rearmHwBridge();
  } else {
    triggerHwEstop();
  }
});

window.addEventListener('beforeunload', () => {
  if (hwWs) disconnectHwBridge();
});

// --- Right Console Sliders & Buttons ---
function syncSlidersFromTargets() {
  if ($('lx')) {
    $('lx').value = targetL.desired.x.toFixed(3);
    $('ly').value = targetL.desired.y.toFixed(3);
    $('lz').value = targetL.desired.z.toFixed(3);
    $('lx-val').textContent = `${targetL.desired.x.toFixed(2)} m`;
    $('ly-val').textContent = `${targetL.desired.y.toFixed(2)} m`;
    $('lz-val').textContent = `${targetL.desired.z.toFixed(2)} m`;
    $('toggle-grip-l').textContent = targetL.desiredGrip < 0.5 ? '夾爪：閉合' : '夾爪：張開';
  }
  if ($('rx')) {
    $('rx').value = targetR.desired.x.toFixed(3);
    $('ry').value = targetR.desired.y.toFixed(3);
    $('rz').value = targetR.desired.z.toFixed(3);
    $('rx-val').textContent = `${targetR.desired.x >= 0 ? '+' : ''}${targetR.desired.x.toFixed(2)} m`;
    $('ry-val').textContent = `${targetR.desired.y.toFixed(2)} m`;
    $('rz-val').textContent = `${targetR.desired.z.toFixed(2)} m`;
    $('toggle-grip-r').textContent = targetR.desiredGrip < 0.5 ? '夾爪：閉合' : '夾爪：張開';
  }
}

['lx', 'ly', 'lz'].forEach(id => {
  $(id)?.addEventListener('input', () => {
    stopAutoDemo();
    targetL.desired.set(parseFloat($('lx').value), parseFloat($('ly').value), parseFloat($('lz').value));
    syncSlidersFromTargets();
  });
});
['rx', 'ry', 'rz'].forEach(id => {
  $(id)?.addEventListener('input', () => {
    stopAutoDemo();
    targetR.desired.set(parseFloat($('rx').value), parseFloat($('ry').value), parseFloat($('rz').value));
    syncSlidersFromTargets();
  });
});

$('toggle-grip-l')?.addEventListener('click', () => {
  ensureAudio();
  stopAutoDemo();
  targetL.desiredGrip = targetL.desiredGrip > 0.5 ? 0 : 1;
  playSound('pop');
  syncSlidersFromTargets();
});
$('toggle-grip-r')?.addEventListener('click', () => {
  ensureAudio();
  stopAutoDemo();
  targetR.desiredGrip = targetR.desiredGrip > 0.5 ? 0 : 1;
  playSound('pop');
  syncSlidersFromTargets();
});

function setModePill(mode) {
  const pill = $('mode-pill');
  if (!pill) return;
  pill.classList.remove('hand', 'auto');
  if (mode === 'hand') {
    pill.textContent = '雙手手勢遙操作';
    pill.classList.add('hand');
  } else if (mode === 'auto') {
    pill.textContent = '自動示範中';
    pill.classList.add('auto');
  } else {
    pill.textContent = '3D 拖曳 / 滑桿';
  }
}

function stopAutoDemo() {
  if (!autoDemo) return;
  autoDemo = false;
  if ($('auto-demo')) $('auto-demo').textContent = '自動示範';
  setModePill(handTrackingActive ? 'hand' : 'manual');
}

$('auto-demo')?.addEventListener('click', () => {
  ensureAudio();
  autoDemo = !autoDemo;
  if (autoDemo) {
    if (taskState && taskState.done) loadTask(currentTask);
    demoPhaseIdx = 0;
    demoPhaseT = 0;
    $('auto-demo').textContent = '停止示範';
    setModePill('auto');
    $('status').textContent = `自動示範：${TASK_META[currentTask].title}`;
  } else {
    $('auto-demo').textContent = '自動示範';
    setModePill(handTrackingActive ? 'hand' : 'manual');
    $('status').textContent = '已切換回手動／手勢控制';
  }
});

$('reset')?.addEventListener('click', () => {
  baseState.x = 0;
  baseState.z = 0;
  baseState.yaw = 0;
  robotRoot.position.set(0, 0, ROBOT_BASE_Z);
  robotRoot.rotation.y = 0;
  if ($('base-pose')) $('base-pose').textContent = '0, 0';
  loadTask(currentTask);
  setCameraView('pov');
  $('status').textContent = `已重置任務：${TASK_META[currentTask].title}`;
});

document.querySelectorAll('.task-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    ensureAudio();
    loadTask(btn.dataset.task);
    if (autoDemo) {
      $('status').textContent = `自動示範：${TASK_META[currentTask].title}`;
    } else {
      $('status').textContent = `已切換任務：${TASK_META[currentTask].title}`;
    }
  });
});

// --- True Dual-Hand MediaPipe Teleoperation (numHands: 2) ---
let detector = null;
let stream = null;
let camEpoch = 0;
let lastVideoTime = -1;
let handTrackingActive = false;

function drawSingleHand(lm, vw, vh, colorHex, label, pinchRatio) {
  const px = i => (1 - lm[i].x) * vw;
  const py = i => lm[i].y * vh;
  const sc = Math.max(1, vw / 320);

  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.lineJoin = 'round';
  handCtx.shadowColor = colorHex;
  handCtx.shadowBlur = 5 * sc;
  handCtx.strokeStyle = colorHex;
  handCtx.lineWidth = 2.2 * sc;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();
  handCtx.shadowBlur = 0;

  // Pinch line between thumb (4) and index (8)
  handCtx.strokeStyle = pinchRatio < 0.42 ? '#fde047' : '#f8fafc';
  handCtx.lineWidth = 2.6 * sc;
  handCtx.setLineDash([4 * sc, 3 * sc]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  // Palm anchor ring + L/R badge
  handCtx.strokeStyle = colorHex;
  handCtx.lineWidth = 1.8 * sc;
  handCtx.beginPath();
  handCtx.arc(px(9), py(9), 9 * sc, 0, Math.PI * 2);
  handCtx.stroke();

  handCtx.font = `700 ${Math.round(12 * sc)}px monospace`;
  handCtx.fillStyle = colorHex;
  handCtx.fillText(label, px(9) - 4 * sc, py(9) - 13 * sc);

  for (let i = 0; i < lm.length; i++) {
    const r = (FINGERTIPS.has(i) ? 4.2 : i === 0 ? 4.6 : 3.0) * sc;
    handCtx.beginPath();
    handCtx.arc(px(i), py(i), r, 0, Math.PI * 2);
    handCtx.fillStyle = FINGERTIPS.has(i) ? colorHex : '#eef4f8';
    handCtx.fill();
    handCtx.lineWidth = 1.2 * sc;
    handCtx.strokeStyle = '#070b10';
    handCtx.stroke();
  }
  handCtx.restore();
}

function mapHandToArm(lm, isLeft) {
  const mx = 1 - lm[9].x; // mirrored screen X: 0 = left, 1 = right
  const my = lm[9].y;
  const palmSize = Math.max(0.06, Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y));
  const pinchDist = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
  const pinchRatio = pinchDist / palmSize;

  // Spatial mapping: left half -> Left arm, right half -> Right arm (with center overlap)
  let tx;
  if (isLeft) {
    tx = lerp(-0.27, 0.06, clamp((mx - 0.06) / 0.44, 0, 1));
  } else {
    tx = lerp(-0.06, 0.27, clamp((mx - 0.50) / 0.44, 0, 1));
  }
  const ty = lerp(0.25, 0.022, clamp((my - 0.16) / 0.68, 0, 1));
  const tz = lerp(0.13, -0.075, clamp((palmSize - 0.10) / 0.16, 0, 1));
  const roll = clamp(Math.atan2(lm[17].y - lm[5].y, -(lm[17].x - lm[5].x)), -1.4, 1.4);
  const grip = clamp((pinchRatio - 0.26) / 0.44, 0, 1);

  const armT = isLeft ? targetL : targetR;
  armT.desired.set(tx, ty, tz);
  armT.desiredRoll = roll;
  armT.desiredGrip = grip;

  return { pinchRatio, grip };
}

function processHands() {
  if (!detector || !stream || video.readyState < 2) return;
  if (video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;

  const vw = video.videoWidth || 320;
  const vh = video.videoHeight || 240;
  if (handCanvas.width !== vw || handCanvas.height !== vh) {
    handCanvas.width = vw;
    handCanvas.height = vh;
  }
  handCtx.clearRect(0, 0, vw, vh);

  const res = detector.detectForVideo(video, performance.now());
  const hands = res.landmarks || [];

  if (hands.length === 0) {
    handTrackingActive = false;
    $('cam-wrap')?.classList.remove('tracking');
    if ($('cam-badge')) {
      $('cam-badge').textContent = '等待雙手進入畫面…';
      $('cam-badge').classList.remove('active');
    }
    return;
  }

  stopAutoDemo();
  handTrackingActive = true;
  setModePill('hand');
  $('cam-wrap')?.classList.add('tracking');

  // Sort detected hands by mirrored X so Left half ALWAYS maps to Left arm, Right half to Right arm!
  const sorted = hands
    .map(lm => ({ lm, mx: 1 - lm[9].x }))
    .sort((a, b) => a.mx - b.mx);

  let leftInfo = null;
  let rightInfo = null;

  if (sorted.length >= 2) {
    leftInfo = mapHandToArm(sorted[0].lm, true);
    rightInfo = mapHandToArm(sorted[1].lm, false);
    drawSingleHand(sorted[0].lm, vw, vh, '#38bdf8', 'L', leftInfo.pinchRatio);
    drawSingleHand(sorted[1].lm, vw, vh, '#a9ec70', 'R', rightInfo.pinchRatio);
  } else {
    const h = sorted[0];
    const isLeft = h.mx < 0.5;
    const info = mapHandToArm(h.lm, isLeft);
    if (isLeft) {
      leftInfo = info;
      drawSingleHand(h.lm, vw, vh, '#38bdf8', 'L', info.pinchRatio);
    } else {
      rightInfo = info;
      drawSingleHand(h.lm, vw, vh, '#a9ec70', 'R', info.pinchRatio);
    }
  }

  if ($('cam-badge')) {
    $('cam-badge').textContent = sorted.length >= 2 ? '雙手追蹤中 (L + R)' : (leftInfo ? '左手追蹤中 (L)' : '右手追蹤中 (R)');
    $('cam-badge').classList.add('active');
  }
  if ($('grip-fill-l') && leftInfo) $('grip-fill-l').style.width = `${Math.round(leftInfo.grip * 100)}%`;
  if ($('grip-fill-r') && rightInfo) $('grip-fill-r').style.width = `${Math.round(rightInfo.grip * 100)}%`;
  syncSlidersFromTargets();
}

function stopCamera() {
  camEpoch++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  detector?.close();
  detector = null;
  handTrackingActive = false;
  handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
  if ($('cam-wrap')) {
    $('cam-wrap').hidden = true;
    $('cam-wrap').classList.remove('tracking');
  }
  if ($('cam-badge')) {
    $('cam-badge').textContent = '等待雙手進入畫面…';
    $('cam-badge').classList.remove('active');
  }
  setModePill(autoDemo ? 'auto' : 'manual');
}

$('stop')?.addEventListener('click', () => {
  stopCamera();
  $('status').textContent = '已關閉攝影機（可拖曳 L/R 光球或點「自動示範」）';
});

$('camera')?.addEventListener('click', async () => {
  ensureAudio();
  stopCamera();
  const token = camEpoch;
  try {
    $('status').textContent = '正在載入 MediaPipe 雙手辨識模型 (numHands: 2)…';
    const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
    const vision = await lib.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
    );
    const d = await lib.HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 2
    });
    if (token !== camEpoch) {
      d.close();
      return;
    }
    detector = d;
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 360 }, audio: false });
    if (token !== camEpoch) {
      s.getTracks().forEach(t => t.stop());
      return;
    }
    stream = s;
    video.srcObject = s;
    if ($('cam-wrap')) $('cam-wrap').hidden = false;
    await video.play();
    $('status').textContent = '雙手手勢遙操作已啟用：左手控制左臂、右手控制右臂，拇指食指捏合夾取！';
  } catch (err) {
    stopCamera();
    $('status').textContent = `攝影機啟用失敗：${err.message}`;
  }
});

// --- Resize Handling ---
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

// --- Initialize Task & Default POV Camera ---
loadTask(initialTask);
setCameraView('pov', true);

// --- Main Render Loop ---
let prevNow = 0;
let fpsAccum = 0;
let fpsFrames = 0;

function updateOrbVisual(orb, pos, grip) {
  orb.group.position.copy(pos);
  const linePos = orb.line.geometry.attributes.position;
  linePos.setXYZ(1, 0, -pos.y + 0.002, 0);
  linePos.needsUpdate = true;
  orb.floorDot.position.y = -pos.y + 0.0025;
  const sc = lerp(0.75, 1.08, grip);
  orb.sphere.scale.setScalar(sc);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = prevNow ? Math.min(0.05, (now - prevNow) / 1000) : 0.016;
  prevNow = now;

  // FPS HUD update
  fpsAccum += dt;
  fpsFrames++;
  if (fpsAccum >= 0.5) {
    const fps = Math.round(fpsFrames / fpsAccum);
    if ($('sim-hud')) {
      $('sim-hud').textContent = `XLEROBOT HEAD-CAM · RGB-D · ${fps} FPS`;
    }
    fpsAccum = 0;
    fpsFrames = 0;
  }

  updateMobileBase(dt);
  processHands();

  if (autoDemo) {
    stepAutoDemo(dt);
  }

  // Smooth target interpolation
  const alpha = 1 - Math.exp(-14 * dt);
  targetL.pos.lerp(targetL.desired, alpha);
  targetL.pitch = lerp(targetL.pitch, targetL.desiredPitch, alpha);
  targetL.roll = lerp(targetL.roll, targetL.desiredRoll, alpha);
  targetL.grip = lerp(targetL.grip, targetL.desiredGrip, alpha);

  targetR.pos.lerp(targetR.desired, alpha);
  targetR.pitch = lerp(targetR.pitch, targetR.desiredPitch, alpha);
  targetR.roll = lerp(targetR.roll, targetR.desiredRoll, alpha);
  targetR.grip = lerp(targetR.grip, targetR.desiredGrip, alpha);

  // Solve 6-DOF IK & apply to both SO-101 arms
  leftArm.applyJoints(solveArmIK(leftArm, targetL.pos, targetL.pitch, targetL.roll, targetL.grip));
  rightArm.applyJoints(solveArmIK(rightArm, targetR.pos, targetR.pitch, targetR.roll, targetR.grip));

  scene.updateMatrixWorld(true);
  leftArm.eeAnchor.getWorldPosition(_eeL);
  rightArm.eeAnchor.getWorldPosition(_eeR);

  // Update interactive 3D orbs
  updateOrbVisual(orbL, targetL.pos, targetL.grip);
  updateOrbVisual(orbR, targetR.pos, targetR.grip);

  // Update task physics & FX
  updateTaskPhysics(dt);
  updateFX(dt);

  // Update arm status HUD pills
  if ($('pill-l')) {
    const gL = targetL.grip < 0.38 ? 'CLOSED' : 'OPEN';
    const cL = targetL.held ? 'GRASPING' : 'IDLE';
    $('pill-l').textContent = `L ARM · ${gL} · ${cL}`;
    $('pill-l').classList.toggle('grasping', Boolean(targetL.held));
  }
  if ($('pill-r')) {
    const gR = targetR.grip < 0.38 ? 'CLOSED' : 'OPEN';
    const cR = targetR.held ? 'GRASPING' : 'IDLE';
    $('pill-r').textContent = `R ARM · ${gR} · ${cR}`;
    $('pill-r').classList.toggle('grasping', Boolean(targetR.held));
  }

  // Camera tracking / animation
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.2);
    const e = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, e);
    orbit.target.lerpVectors(camAnim.startTgt, camAnim.endTgt, e);
    camera.lookAt(orbit.target);
    if (camAnim.t >= 1) camAnim = null;
  } else if (activeView === 'pov') {
    const pov = getPovPose();
    camera.position.lerp(pov.pos, 0.22);
    orbit.target.lerp(pov.tgt, 0.22);
    camera.lookAt(orbit.target);
  } else {
    orbit.update();
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(frame);
