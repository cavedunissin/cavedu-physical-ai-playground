import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');

// --- Camera Presets ---
const CAMERA_VIEWS = {
  iso:   { pos: [0.30, 0.30, 0.32], target: [0.0, 0.145, 0.005] },
  front: { pos: [0.0,  0.22, 0.38], target: [0.0, 0.145, 0.005] },
  side:  { pos: [0.38, 0.21, 0.02], target: [0.0, 0.145, 0.005] },
  top:   { pos: [0.0,  0.46, 0.08], target: [0.0, 0.145, 0.005] },
  close: { pos: [0.16, 0.23, 0.18], target: [0.0, 0.156, 0.008] }
};

const MODE_LABELS = {
  reorient: '自動翻轉',
  grasp: '穩定捏持',
  spin: '指尖轉動',
  manual: '手動關節'
};

// --- Simulation State ---
const state = {
  mode: 'reorient',       // 'reorient' | 'grasp' | 'spin' | 'manual'
  axisMode: 'AUTO',       // 'AUTO' | 'X' | 'Y' | 'Z'
  playing: true,
  showCones: true,
  gripForce: 12.0,        // N total
  mu: 0.60,               // Coulomb friction coefficient
  speed: 1.0,             // multiplier
  phase: 0,               // continuous manipulation phase
  flipCount: 0,
  stepFlipQueued: false,
  autoAxisIndex: 0,
  activeAxis: 'X',
  slipAmount: 0,          // visual sag/wobble when slipping
  manualJoints: {
    thumb:  { abd: 0.0, mcp: 0.35, pip: 0.55, dip: 0.40 },
    index:  { abd: -0.05, mcp: 0.32, pip: 0.62, dip: 0.45 },
    middle: { abd: 0.0, mcp: 0.30, pip: 0.64, dip: 0.45 },
    ring:   { abd: 0.05, mcp: 0.32, pip: 0.62, dip: 0.45 }
  }
};

// Cube rigid orientation state
const CUBE_HALF = 0.027;
const CUBE_HOME_POS = new THREE.Vector3(0.0, 0.158, 0.008);
const cubeQuat = new THREE.Quaternion();
const flipStartQuat = new THREE.Quaternion();
const flipTargetQuat = new THREE.Quaternion();
let flipProgress = 0; // 0..1 within current 90° reorientation cycle

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => Math.round((r * 180) / Math.PI);

// --- Three.js Dark Studio PBR Scene ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0b121b);
threeScene.fog = new THREE.FogExp2(0x0b121b, 0.45);

const camera = new THREE.PerspectiveCamera(36, 800 / 560, 0.01, 15);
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
threeScene.environmentIntensity = 0.72;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.14;
orbit.maxDistance = 1.1;
orbit.maxPolarAngle = Math.PI * 0.49;
let camAnim = null;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-point lighting
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.75));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(0.65, 1.15, 0.75);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.15;
keyLight.shadow.camera.far = 2.8;
const sb = 0.32;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0003;
keyLight.shadow.normalBias = 0.0025;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(-0.75, 0.55, -0.7);
threeScene.add(rimLight);

const warmFill = new THREE.DirectionalLight(0xf59e0b, 0.45);
warmFill.position.set(0.5, 0.35, -0.55);
threeScene.add(warmFill);

// Matte workbench floor & metric grid
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.001;
floor.receiveShadow = true;
threeScene.add(floor);

const grid = new THREE.GridHelper(1.2, 24, 0x2c465c, 0x162634);
grid.material.transparent = true;
grid.material.opacity = 0.55;
threeScene.add(grid);

const basePad = new THREE.Mesh(
  new THREE.CylinderGeometry(0.095, 0.102, 0.005, 64),
  new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.42, metalness: 0.58 })
);
basePad.position.set(0, 0.0025, 0);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.098, 0.103, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.set(0, 0.0052, 0);
threeScene.add(baseRing);

// --- Shared PBR Materials (Metallic Charcoal + Warm Amber/Copper Accents) ---
const matCharcoal = new THREE.MeshStandardMaterial({
  color: 0x1e2631,
  roughness: 0.32,
  metalness: 0.62
});
const matSlate = new THREE.MeshStandardMaterial({
  color: 0x2b3645,
  roughness: 0.36,
  metalness: 0.52
});
const matWarmAccent = new THREE.MeshStandardMaterial({
  color: 0xe58a1f,
  roughness: 0.28,
  metalness: 0.68
});
const matSteel = new THREE.MeshStandardMaterial({
  color: 0x94a3b8,
  roughness: 0.22,
  metalness: 0.85
});
const matRubber = new THREE.MeshStandardMaterial({
  color: 0x11161d,
  roughness: 0.86,
  metalness: 0.06
});
const matLedCyan = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 1.5,
  roughness: 0.2,
  metalness: 0.1
});

function setShadow(obj) {
  obj.castShadow = true;
  obj.receiveShadow = true;
  return obj;
}

// --- Build Articulated 4-Finger Dexterous Hand ---
const handRoot = new THREE.Group();
threeScene.add(handRoot);

// Wrist Pedestal & Forearm Cuff
const wristBase = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.022, 36), matCharcoal));
wristBase.position.y = 0.014;
handRoot.add(wristBase);

const wristCollar = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.010, 36), matWarmAccent));
wristCollar.position.y = 0.030;
handRoot.add(wristCollar);

const wristStem = setShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.033, 0.044, 32), matSlate));
wristStem.position.y = 0.056;
handRoot.add(wristStem);

const wristJoint = setShadow(new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 18), matCharcoal));
wristJoint.position.y = 0.082;
handRoot.add(wristJoint);

// Palm Group (slightly tilted toward viewer for great visibility)
const palmGroup = new THREE.Group();
palmGroup.position.set(0, 0.098, 0.0);
palmGroup.rotation.x = 0.12;
handRoot.add(palmGroup);

// Sculpted palm chassis
const palmCore = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.020, 0.094), matCharcoal));
palmGroup.add(palmCore);

// Side chamfer rails with warm accent
for (const side of [-1, 1]) {
  const rail = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.084), matWarmAccent));
  rail.position.set(side * 0.047, 0.0, -0.002);
  palmGroup.add(rail);
}

// Silicone palm grip cushion
const palmPad = setShadow(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.006, 0.068), matRubber));
palmPad.position.set(0, 0.011, 0.004);
palmGroup.add(palmPad);

// Subtle cyan status strip on front edge of palm
const palmLed = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.003, 0.003), matLedCyan);
palmLed.position.set(0, 0.0, 0.048);
palmGroup.add(palmLed);

// Finger factory: each finger has Abduction (Z) -> MCP (X) -> PIP (X) -> DIP (X) -> Tip
const FINGER_SPECS = [
  {
    id: 'thumb',
    label: '拇指',
    badgeId: 'fb-thumb',
    mountPos: [-0.022, 0.004, 0.048],
    mountYaw: Math.PI + 0.34,
    L1: 0.041,
    L2: 0.029,
    L3: 0.024,
    radius: 0.0092,
    approach: 1.32,
    restOffset: new THREE.Vector3(-0.008, 0.002, 0.028)
  },
  {
    id: 'index',
    label: '食指',
    badgeId: 'fb-index',
    mountPos: [-0.032, 0.005, -0.047],
    mountYaw: -0.22,
    L1: 0.045,
    L2: 0.031,
    L3: 0.024,
    radius: 0.0082,
    approach: 1.36,
    restOffset: new THREE.Vector3(-0.025, 0.004, -0.026)
  },
  {
    id: 'middle',
    label: '中指',
    badgeId: 'fb-middle',
    mountPos: [0.000, 0.005, -0.049],
    mountYaw: 0.0,
    L1: 0.048,
    L2: 0.033,
    L3: 0.025,
    radius: 0.0084,
    approach: 1.38,
    restOffset: new THREE.Vector3(0.002, 0.008, -0.028)
  },
  {
    id: 'ring',
    label: '無名指',
    badgeId: 'fb-ring',
    mountPos: [0.032, 0.005, -0.047],
    mountYaw: 0.22,
    L1: 0.044,
    L2: 0.030,
    L3: 0.023,
    radius: 0.0080,
    approach: 1.36,
    restOffset: new THREE.Vector3(0.026, 0.003, -0.025)
  }
];

function createPhalanxMesh(length, radius, isDistal = false) {
  const g = new THREE.Group();
  // Joint knuckle cylinder along X
  const knuckle = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.08, radius * 1.08, radius * 2.15, 18),
    matWarmAccent
  ));
  knuckle.rotation.z = Math.PI / 2;
  g.add(knuckle);

  const pin = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, radius * 2.35, 14),
    matSteel
  ));
  pin.rotation.z = Math.PI / 2;
  g.add(pin);

  // Main link body extending along +Y
  const bodyLen = Math.max(0.006, length - radius * 0.5);
  const body = setShadow(new THREE.Mesh(
    new THREE.BoxGeometry(radius * 1.72, bodyLen, radius * 1.65),
    isDistal ? matCharcoal : matSlate
  ));
  body.position.y = length * 0.5;
  g.add(body);

  if (isDistal) {
    // Tactile silicone dome fingertip pad
    const tipDome = setShadow(new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.02, 20, 14),
      matRubber
    ));
    tipDome.scale.set(0.96, 1.12, 1.05);
    tipDome.position.set(0, length, radius * 0.14);
    g.add(tipDome);

    // Subtle metallic sensor bezel ring around fingertip
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.92, radius * 0.11, 10, 20),
      matWarmAccent
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, length * 0.82, 0);
    g.add(ring);
  }
  return g;
}

const fingers = FINGER_SPECS.map(spec => {
  const mount = new THREE.Group();
  mount.position.set(...spec.mountPos);
  mount.rotation.y = spec.mountYaw;
  palmGroup.add(mount);

  // Knuckle housing socket on palm
  const socket = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(spec.radius * 1.25, spec.radius * 1.35, 0.012, 18),
    matCharcoal
  ));
  mount.add(socket);

  const abdPivot = new THREE.Group();
  mount.add(abdPivot);

  const mcpPivot = new THREE.Group();
  abdPivot.add(mcpPivot);
  mcpPivot.add(createPhalanxMesh(spec.L1, spec.radius, false));

  const pipPivot = new THREE.Group();
  pipPivot.position.y = spec.L1;
  mcpPivot.add(pipPivot);
  pipPivot.add(createPhalanxMesh(spec.L2, spec.radius * 0.92, false));

  const dipPivot = new THREE.Group();
  dipPivot.position.y = spec.L2;
  pipPivot.add(dipPivot);
  dipPivot.add(createPhalanxMesh(spec.L3, spec.radius * 0.85, true));

  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(0, spec.L3, spec.radius * 0.88);
  dipPivot.add(tipMarker);

  return {
    ...spec,
    mount,
    abdPivot,
    mcpPivot,
    pipPivot,
    dipPivot,
    tipMarker,
    angles: { abd: 0, mcp: 0.3, pip: 0.6, dip: 0.45 },
    targetAngles: { abd: 0, mcp: 0.3, pip: 0.6, dip: 0.45 },
    inContact: true,
    slipping: false,
    slipRatio: 0.25,
    normalForce: 3.0,
    tangentForce: 0.6
  };
});

// --- Orientation-Marked Manipulation Cube ---
function makeCubeFaceTexture(label, bgHex, accentHex, arrowDir) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Base dark-tinted vibrant face
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle technical grid
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  for (let p = 64; p < 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 16); ctx.lineTo(p, 240); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, p); ctx.lineTo(240, p); ctx.stroke();
  }

  // Dark chamfered border
  ctx.strokeStyle = '#0b121b';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 236, 236);

  // Inner bright accent frame
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);

  // Corner orientation notch (top-right)
  ctx.fillStyle = '#0b121b';
  ctx.beginPath();
  ctx.moveTo(206, 24); ctx.lineTo(232, 24); ctx.lineTo(232, 50);
  ctx.closePath();
  ctx.fill();

  // Center label
  ctx.fillStyle = '#070b10';
  ctx.font = '800 72px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 118);

  // Directional arrow glyph
  ctx.fillStyle = 'rgba(7,11,16,0.82)';
  ctx.font = '700 42px sans-serif';
  ctx.fillText(arrowDir, 128, 186);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const cubeFaceDefs = [
  { name: '+X', bg: '#f87171', acc: '#fecaca', sym: '→', normal: new THREE.Vector3(1, 0, 0) },
  { name: '-X', bg: '#fb923c', acc: '#fed7aa', sym: '←', normal: new THREE.Vector3(-1, 0, 0) },
  { name: '+Y', bg: '#a9ec70', acc: '#ecfccb', sym: '▲', normal: new THREE.Vector3(0, 1, 0) },
  { name: '-Y', bg: '#2dd4bf', acc: '#ccfbf1', sym: '▼', normal: new THREE.Vector3(0, -1, 0) },
  { name: '+Z', bg: '#38bdf8', acc: '#e0f2fe', sym: '●', normal: new THREE.Vector3(0, 0, 1) },
  { name: '-Z', bg: '#a78bfa', acc: '#ede9fe', sym: '◎', normal: new THREE.Vector3(0, 0, -1) }
];

const cubeMaterials = cubeFaceDefs.map(f => new THREE.MeshStandardMaterial({
  map: makeCubeFaceTexture(f.name, f.bg, f.acc, f.sym),
  roughness: 0.34,
  metalness: 0.12
}));

const cubeMesh = setShadow(new THREE.Mesh(
  new THREE.BoxGeometry(CUBE_HALF * 2, CUBE_HALF * 2, CUBE_HALF * 2),
  cubeMaterials
));
cubeMesh.position.copy(CUBE_HOME_POS);
threeScene.add(cubeMesh);

// Subtle local XYZ axis triad protruding slightly from cube
const cubeAxes = new THREE.AxesHelper(CUBE_HALF * 1.48);
cubeMesh.add(cubeAxes);

// Wireframe target orientation ghost (shown subtly during reorient)
const targetGhost = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(CUBE_HALF * 2.08, CUBE_HALF * 2.08, CUBE_HALF * 2.08)),
  new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 })
);
targetGhost.position.copy(CUBE_HOME_POS);
threeScene.add(targetGhost);

// --- 3D Contact Points, Friction Cones & Force Vector Visualizers ---
const contactGroup = new THREE.Group();
threeScene.add(contactGroup);

const COLOR_SAFE = new THREE.Color(0xa9ec70);
const COLOR_WARN = new THREE.Color(0xf59e0b);
const COLOR_SLIP = new THREE.Color(0xf87171);

// Cone geometry with apex at y=0 and opening upward along +Y (height=1, radius=1)
const sharedConeGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
sharedConeGeo.rotateX(Math.PI); // apex at y = -0.5, base at y = +0.5
sharedConeGeo.translate(0, 0.5, 0); // apex at y = 0, base at y = +1

const sharedRimGeo = new THREE.RingGeometry(0.95, 1.0, 28);
sharedRimGeo.rotateX(-Math.PI / 2);

const sharedShaftGeo = new THREE.CylinderGeometry(0.0014, 0.0014, 1, 10);
sharedShaftGeo.translate(0, 0.5, 0);
const sharedHeadGeo = new THREE.ConeGeometry(0.0038, 0.0085, 12);
sharedHeadGeo.translate(0, 0.00425, 0);

const contactVisuals = fingers.map(() => {
  const root = new THREE.Group();
  root.visible = false;
  contactGroup.add(root);

  // Glowing contact sphere
  const dotMat = new THREE.MeshBasicMaterial({ color: COLOR_SAFE.clone() });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 16, 12), dotMat);
  root.add(dot);

  // Contact ring flush with cube face
  const ringMat = new THREE.MeshBasicMaterial({
    color: COLOR_SAFE.clone(),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0045, 0.0066, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.0005;
  root.add(ring);

  // Translucent Coulomb friction cone
  const coneMat = new THREE.MeshBasicMaterial({
    color: COLOR_SAFE.clone(),
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cone = new THREE.Mesh(sharedConeGeo, coneMat);
  root.add(cone);

  // Crisp cone base rim
  const rimMat = new THREE.MeshBasicMaterial({
    color: COLOR_SAFE.clone(),
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide
  });
  const rim = new THREE.Mesh(sharedRimGeo, rimMat);
  root.add(rim);

  // Force vector arrow (normal + tangential)
  const arrowGroup = new THREE.Group();
  const arrowMat = new THREE.MeshBasicMaterial({ color: COLOR_SAFE.clone() });
  const shaft = new THREE.Mesh(sharedShaftGeo, arrowMat);
  const head = new THREE.Mesh(sharedHeadGeo, arrowMat);
  arrowGroup.add(shaft, head);
  root.add(arrowGroup);

  return { root, dotMat, ringMat, cone, coneMat, rim, rimMat, arrowGroup, shaft, head, arrowMat };
});

// --- Analytical 3-Link Finger IK ---
const tmpLocal = new THREE.Vector3();
const tmpInvMat = new THREE.Matrix4();

function solveFingerIK(finger, worldTarget) {
  finger.mount.updateMatrixWorld(true);
  tmpInvMat.copy(finger.mount.matrixWorld).invert();
  tmpLocal.copy(worldTarget).applyMatrix4(tmpInvMat);

  // 1. Abduction around Z so target lies in Y-Z plane
  const rY = Math.hypot(tmpLocal.x, tmpLocal.y);
  const abd = clamp(-Math.atan2(tmpLocal.x, Math.max(0.005, tmpLocal.y)), -0.42, 0.42);

  // 2. Planar 3-link IK in (Y, Z) with natural distal approach angle
  const psi = finger.approach;
  const dy = rY - finger.L3 * Math.cos(psi);
  const dz = tmpLocal.z - finger.L3 * Math.sin(psi);

  const L1 = finger.L1;
  const L2 = finger.L2;
  const d = clamp(Math.hypot(dy, dz), Math.abs(L1 - L2) + 0.002, L1 + L2 - 0.001);

  const cosPip = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const pip = clamp(Math.acos(cosPip), 0.08, 1.65);

  const alpha = Math.atan2(dz, dy);
  const beta = Math.atan2(L2 * Math.sin(pip), L1 + L2 * Math.cos(pip));
  const mcp = clamp(alpha - beta, -0.25, 1.45);
  const dip = clamp(psi - mcp - pip, 0.08, 1.38);

  return { abd, mcp, pip, dip };
}

function applyFingerAngles(finger, dt) {
  const blend = 1 - Math.exp(-18 * dt);
  finger.angles.abd += (finger.targetAngles.abd - finger.angles.abd) * blend;
  finger.angles.mcp += (finger.targetAngles.mcp - finger.angles.mcp) * blend;
  finger.angles.pip += (finger.targetAngles.pip - finger.angles.pip) * blend;
  finger.angles.dip += (finger.targetAngles.dip - finger.angles.dip) * blend;

  finger.abdPivot.rotation.z = finger.angles.abd;
  finger.mcpPivot.rotation.x = finger.angles.mcp;
  finger.pipPivot.rotation.x = finger.angles.pip;
  finger.dipPivot.rotation.x = finger.angles.dip;
}

// --- Manipulation Modes & Finger-Gaiting Choreography ---
const AXIS_LIST = ['X', 'Y', 'Z'];
const AXIS_VECS = {
  X: new THREE.Vector3(1, 0, 0),
  Y: new THREE.Vector3(0, 1, 0),
  Z: new THREE.Vector3(0, 0, 1)
};

function startNextFlipCycle() {
  flipStartQuat.copy(cubeQuat);
  const axKey = state.axisMode === 'AUTO'
    ? AXIS_LIST[state.autoAxisIndex % 3]
    : state.axisMode;
  state.activeAxis = axKey;
  if (state.axisMode === 'AUTO') state.autoAxisIndex++;

  const dq = new THREE.Quaternion().setFromAxisAngle(AXIS_VECS[axKey], Math.PI / 2);
  flipTargetQuat.copy(dq).multiply(flipStartQuat).normalize();
  flipProgress = 0;
}

startNextFlipCycle();

// Compute desired fingertip target on cube surface + gait lift
const tmpTarget = new THREE.Vector3();
const tmpTang = new THREE.Vector3();

function updateManipulation(dt) {
  const gripTightness = clamp((state.gripForce - 2) / 22, 0, 1);
  const pressInset = -0.0018 * gripTightness; // subtle compliance squeeze

  // Estimate current required tangential force per finger
  const cubeWeight = 1.6; // N (scaled for clear educational dynamics)
  let dynamicTorqueDemand = 0.0;
  let spinAxis = AXIS_VECS.Y;

  if (state.mode === 'reorient') {
    dynamicTorqueDemand = 2.6 * state.speed;
    spinAxis = AXIS_VECS[state.activeAxis];
  } else if (state.mode === 'spin') {
    dynamicTorqueDemand = 2.1 * state.speed;
    spinAxis = AXIS_VECS.Y;
  } else if (state.mode === 'grasp') {
    dynamicTorqueDemand = 0.45;
  }

  // Evaluate slip factor from current gripForce & mu
  const maxTotalFriction = state.mu * state.gripForce;
  const totalDemand = cubeWeight + dynamicTorqueDemand;
  const globalSlipRatio = totalDemand / Math.max(0.05, maxTotalFriction);
  const torqueEfficiency = globalSlipRatio > 1.0
    ? clamp(1.0 / (globalSlipRatio * globalSlipRatio), 0.12, 0.95)
    : 1.0;

  if (globalSlipRatio > 1.0) {
    state.slipAmount = Math.min(1, state.slipAmount + dt * 3.5);
  } else {
    state.slipAmount = Math.max(0, state.slipAmount - dt * 4.0);
  }

  // Advance cube orientation & phase
  if (state.playing) {
    state.phase += dt * state.speed * (0.65 + 0.35 * torqueEfficiency);

    if (state.mode === 'reorient') {
      const cycleRate = 0.46 * state.speed * torqueEfficiency;
      flipProgress += dt * cycleRate;

      // Smooth cubic ease during middle 72% of cycle, brief settle at ends
      const u = clamp((flipProgress - 0.10) / 0.76, 0, 1);
      const ease = u * u * (3 - 2 * u);
      cubeQuat.slerpQuaternions(flipStartQuat, flipTargetQuat, ease);

      if (flipProgress >= 1.0) {
        cubeQuat.copy(flipTargetQuat);
        state.flipCount++;
        if (state.stepFlipQueued) {
          state.stepFlipQueued = false;
          state.playing = false;
          syncPlayButton();
        }
        startNextFlipCycle();
      }
    } else if (state.mode === 'spin') {
      const spinDq = new THREE.Quaternion().setFromAxisAngle(
        AXIS_VECS.Y,
        dt * 1.45 * state.speed * torqueEfficiency
      );
      cubeQuat.premultiply(spinDq).normalize();
    }
  }

  // Cube position: gentle lift during manipulation, or slight sag + jitter when slipping
  const slipSag = state.slipAmount * 0.009;
  const slipJitterX = state.slipAmount * Math.sin(state.phase * 28) * 0.0022;
  const slipJitterZ = state.slipAmount * Math.cos(state.phase * 23) * 0.0022;
  const liftY = state.mode === 'reorient'
    ? Math.sin(clamp(flipProgress, 0, 1) * Math.PI) * 0.0055
    : 0.002 * Math.sin(state.phase * 1.4);

  cubeMesh.position.set(
    CUBE_HOME_POS.x + slipJitterX,
    CUBE_HOME_POS.y + liftY - slipSag,
    CUBE_HOME_POS.z + slipJitterZ
  );
  cubeMesh.quaternion.copy(cubeQuat);
  if (state.mode === 'grasp') {
    const wobbleQ = new THREE.Quaternion().setFromAxisAngle(
      AXIS_VECS.Z,
      0.018 * Math.sin(state.phase * 1.6)
    );
    cubeMesh.quaternion.premultiply(wobbleQ);
  }

  targetGhost.visible = state.mode === 'reorient';
  targetGhost.position.copy(cubeMesh.position);
  targetGhost.quaternion.copy(flipTargetQuat);

  // Update each finger's target joint angles
  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    if (state.mode === 'manual') {
      const m = state.manualJoints[f.id];
      f.targetAngles.abd = m.abd;
      f.targetAngles.mcp = m.mcp;
      f.targetAngles.pip = m.pip;
      f.targetAngles.dip = m.dip;
    } else {
      // Compute fingertip world target on cube perimeter with coordinated finger gaiting
      tmpTarget.copy(cubeMesh.position).add(f.restOffset);

      // Pull slightly inward by grip tightness
      const dirFromCube = f.restOffset.clone().normalize();
      tmpTarget.addScaledVector(dirFromCube, pressInset);

      let gaitLift = 0;
      if (state.mode === 'reorient') {
        // Coordinated gait: during push phase, fingers sweep tangentially; during reset, alternating finger lifts slightly
        const sweep = Math.sin(flipProgress * Math.PI * 2) * 0.0075;
        if (state.activeAxis === 'X') {
          tmpTarget.y += (f.id === 'thumb' ? sweep : -sweep * 0.85);
        } else if (state.activeAxis === 'Y') {
          tmpTarget.x += (f.id === 'thumb' ? -sweep : sweep * 0.85);
        } else {
          tmpTarget.y += (f.id === 'index' ? sweep : f.id === 'ring' ? -sweep : 0);
        }
        // Brief finger-gait reposition lift on ring or index near end of cycle
        if (flipProgress > 0.82 && (f.id === 'ring' || f.id === 'index')) {
          const liftU = Math.sin(((flipProgress - 0.82) / 0.18) * Math.PI);
          gaitLift = (f.id === 'ring' ? 0.011 : 0.006) * liftU;
        }
      } else if (state.mode === 'spin') {
        // Alternating tripod/quad gait around Y axis
        const fPhase = (state.phase * 1.8 + i * (Math.PI * 0.5)) % (Math.PI * 2);
        const tangentialSweep = Math.sin(fPhase) * 0.0085;
        tmpTang.crossVectors(AXIS_VECS.Y, dirFromCube).normalize();
        tmpTarget.addScaledVector(tmpTang, tangentialSweep);
        // Lift finger briefly during return stroke
        if (Math.cos(fPhase) < -0.55) {
          gaitLift = (-Math.cos(fPhase) - 0.55) * 0.024;
        }
      }

      if (gaitLift > 0) {
        tmpTarget.addScaledVector(dirFromCube, gaitLift);
      }

      f.targetAngles = solveFingerIK(f, tmpTarget);
    }

    applyFingerAngles(f, dt);
  }
}

// --- Contact Detection & 3D Friction Cone Update ---
const cubeInvMat = new THREE.Matrix4();
const tipWorld = new THREE.Vector3();
const tipLocal = new THREE.Vector3();
const closestLocal = new THREE.Vector3();
const normalLocal = new THREE.Vector3();
const contactWorld = new THREE.Vector3();
const normalWorld = new THREE.Vector3();
const upVec = new THREE.Vector3(0, 1, 0);
const forceDirLocal = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpColor = new THREE.Color();

function updateContactsAndCones() {
  handRoot.updateMatrixWorld(true);
  cubeMesh.updateMatrixWorld(true);
  cubeInvMat.copy(cubeMesh.matrixWorld).invert();

  const cubeRotMat = new THREE.Matrix3().setFromMatrix4(cubeMesh.matrixWorld);
  const contactThreshold = 0.0145;

  // First pass: detect which fingers are contacting the cube OBB
  let activeCount = 0;
  const contactData = fingers.map(f => {
    f.tipMarker.getWorldPosition(tipWorld);
    tipLocal.copy(tipWorld).applyMatrix4(cubeInvMat);

    // Closest point on cube OBB
    closestLocal.set(
      clamp(tipLocal.x, -CUBE_HALF, CUBE_HALF),
      clamp(tipLocal.y, -CUBE_HALF, CUBE_HALF),
      clamp(tipLocal.z, -CUBE_HALF, CUBE_HALF)
    );

    const dx = tipLocal.x - closestLocal.x;
    const dy = tipLocal.y - closestLocal.y;
    const dz = tipLocal.z - closestLocal.z;
    let dist = Math.hypot(dx, dy, dz);

    // Determine outward surface normal
    if (dist > 1e-5) {
      normalLocal.set(dx / dist, dy / dist, dz / dist);
    } else {
      // Tip penetrated slightly inside OBB: snap to nearest face
      const ax = CUBE_HALF - Math.abs(tipLocal.x);
      const ay = CUBE_HALF - Math.abs(tipLocal.y);
      const az = CUBE_HALF - Math.abs(tipLocal.z);
      if (ax <= ay && ax <= az) {
        const s = tipLocal.x >= 0 ? 1 : -1;
        closestLocal.x = s * CUBE_HALF;
        normalLocal.set(s, 0, 0);
      } else if (ay <= ax && ay <= az) {
        const s = tipLocal.y >= 0 ? 1 : -1;
        closestLocal.y = s * CUBE_HALF;
        normalLocal.set(0, s, 0);
      } else {
        const s = tipLocal.z >= 0 ? 1 : -1;
        closestLocal.z = s * CUBE_HALF;
        normalLocal.set(0, 0, s);
      }
      dist = 0;
    }

    const inContact = dist <= contactThreshold;
    f.inContact = inContact;
    if (inContact) activeCount++;

    return {
      inContact,
      contactWorld: closestLocal.clone().applyMatrix4(cubeMesh.matrixWorld),
      normalWorld: normalLocal.clone().applyMatrix3(cubeRotMat).normalize()
    };
  });

  // Compute per-finger normal & tangential forces and update 3D friction cones
  const effectiveContacts = Math.max(1, activeCount);
  const cubeWeight = 1.6;
  const manipTorque = state.mode === 'reorient'
    ? 2.6 * state.speed
    : state.mode === 'spin'
      ? 2.1 * state.speed
      : state.mode === 'grasp'
        ? 0.45
        : 0.7;

  let worstSlipRatio = 0;

  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    const cd = contactData[i];
    const viz = contactVisuals[i];

    if (!cd.inContact) {
      viz.root.visible = false;
      f.slipping = false;
      f.slipRatio = 0;
      continue;
    }

    // Load sharing (thumb carries slightly higher opposing force)
    const loadWeight = f.id === 'thumb' ? 1.25 : 0.92;
    const fn = (state.gripForce / effectiveContacts) * loadWeight;
    const ft = ((cubeWeight + manipTorque) / effectiveContacts) * (0.9 + 0.15 * Math.sin(state.phase * 2 + i));
    const maxFriction = Math.max(0.05, state.mu * fn);
    const slipRatio = ft / maxFriction;

    f.normalForce = fn;
    f.tangentForce = ft;
    f.slipRatio = slipRatio;
    f.slipping = slipRatio >= 1.0;
    if (slipRatio > worstSlipRatio) worstSlipRatio = slipRatio;

    // Color state
    if (slipRatio >= 1.0) {
      tmpColor.copy(COLOR_SLIP);
    } else if (slipRatio >= 0.72) {
      tmpColor.copy(COLOR_WARN);
    } else {
      tmpColor.copy(COLOR_SAFE);
    }

    viz.root.visible = state.showCones;
    if (state.showCones) {
      viz.root.position.copy(cd.contactWorld);
      tmpQuat.setFromUnitVectors(upVec, cd.normalWorld);
      viz.root.quaternion.copy(tmpQuat);

      // Friction cone geometry: apex at contact point, opens along outward normal with half-angle = atan(mu)
      const coneH = 0.020 + 0.0011 * clamp(fn, 1, 14);
      const coneR = coneH * state.mu;
      viz.cone.scale.set(coneR, coneH, coneR);
      viz.rim.position.y = coneH;
      viz.rim.scale.set(coneR, 1, coneR);

      // Force vector tilted by atan(ft / fn) from normal!
      // When slipRatio > 1.0, ft/fn > mu, so the arrow visually pokes OUTSIDE the friction cone!
      const tiltAngle = Math.atan2(ft, Math.max(0.1, fn));
      const azim = state.phase * 1.2 + i * 1.57;
      forceDirLocal.set(
        Math.sin(tiltAngle) * Math.cos(azim),
        Math.cos(tiltAngle),
        Math.sin(tiltAngle) * Math.sin(azim)
      ).normalize();

      const arrowLen = coneH * 1.15;
      viz.arrowGroup.quaternion.setFromUnitVectors(upVec, forceDirLocal);
      viz.shaft.scale.set(1, Math.max(0.004, arrowLen - 0.008), 1);
      viz.head.position.y = Math.max(0.004, arrowLen - 0.008);

      viz.dotMat.color.copy(tmpColor);
      viz.ringMat.color.copy(tmpColor);
      viz.coneMat.color.copy(tmpColor);
      viz.rimMat.color.copy(tmpColor);
      viz.arrowMat.color.copy(tmpColor);
      viz.coneMat.opacity = slipRatio >= 1.0 ? 0.34 : 0.22;
    }
  }

  return { activeCount, worstSlipRatio };
}

// --- HUD Telemetry Updates ---
const euler = new THREE.Euler(0, 0, 0, 'XYZ');
const testVec = new THREE.Vector3();

function getTopFaceName() {
  let bestDot = -2;
  let bestName = '+Y';
  for (const f of cubeFaceDefs) {
    testVec.copy(f.normal).applyQuaternion(cubeQuat);
    if (testVec.y > bestDot) {
      bestDot = testVec.y;
      bestName = f.name;
    }
  }
  return bestName;
}

function updateTelemetryUI(activeCount, worstSlipRatio, fpsValue) {
  const marginPct = activeCount === 0
    ? 0
    : Math.round(clamp((1 - worstSlipRatio) * 100, 0, 100));
  const isSlip = activeCount === 0 || worstSlipRatio >= 1.0;
  const isWarn = !isSlip && worstSlipRatio >= 0.72;

  const simDot = $('sim-dot');
  const simHud = $('sim-hud');
  const slipPill = $('slip-pill');
  const teleMargin = $('tele-margin');
  const slipBar = $('slip-bar');
  const teleCone = $('tele-cone');
  const teleRpy = $('tele-rpy');
  const teleFace = $('tele-face');

  if (simHud) {
    simHud.textContent = `${state.playing ? 'LIVE' : 'PAUSED'} · ${fpsValue} FPS · ${activeCount}/4 接觸`;
  }
  if (simDot) {
    simDot.className = 'hud-dot ' + (isSlip ? 'slip' : isWarn ? 'warn' : 'live');
  }
  if (slipPill) {
    slipPill.className = 'hud-pill' + (isSlip ? ' slip' : isWarn ? ' warn' : '');
    slipPill.textContent = activeCount === 0
      ? '無接觸 NO CONTACT'
      : isSlip
        ? '打滑警告 SLIP!'
        : `安全裕度 ${marginPct}%`;
  }
  if (teleMargin) {
    teleMargin.textContent = isSlip ? '0% (SLIP)' : `${marginPct}%`;
    teleMargin.style.color = isSlip ? '#f87171' : isWarn ? '#f59e0b' : '#a9ec70';
  }
  if (slipBar) {
    slipBar.style.width = `${isSlip ? 6 : marginPct}%`;
    slipBar.style.background = isSlip
      ? '#f87171'
      : isWarn
        ? 'linear-gradient(90deg, #f59e0b, #fbbf24)'
        : 'linear-gradient(90deg, #a9ec70, #38bdf8)';
  }
  if (teleCone) {
    const coneDeg = (Math.atan(state.mu) * 180 / Math.PI).toFixed(1);
    teleCone.textContent = `${coneDeg}° (μ=${state.mu.toFixed(2)})`;
  }
  if (teleRpy) {
    euler.setFromQuaternion(cubeQuat, 'XYZ');
    const fmt = r => {
      const d = radToDeg(r);
      return `${d >= 0 ? '+' : ''}${d}°`;
    };
    teleRpy.textContent = `${fmt(euler.x)} / ${fmt(euler.y)} / ${fmt(euler.z)}`;
  }
  if (teleFace) {
    teleFace.textContent = `${getTopFaceName()} · ${state.flipCount} 次`;
  }

  for (const f of fingers) {
    const badge = $(f.badgeId);
    if (!badge) continue;
    badge.className = 'f-badge' + (f.inContact ? (f.slipping ? ' slip' : ' contact') : '');
  }
}

// --- Build Manual Joint Controls ---
const manualContainer = $('manual-controls');
const manualSliders = [];

if (manualContainer) {
  const fingerLabels = [
    { id: 'thumb', tag: 'TH', name: '拇指屈曲 (MCP/PIP/DIP)' },
    { id: 'index', tag: 'IX', name: '食指屈曲 (MCP/PIP/DIP)' },
    { id: 'middle', tag: 'MD', name: '中指屈曲 (MCP/PIP/DIP)' },
    { id: 'ring', tag: 'RG', name: '無名指屈曲 (MCP/PIP/DIP)' }
  ];

  for (const fl of fingerLabels) {
    const row = document.createElement('label');
    row.className = 'joint-row';
    const head = document.createElement('span');
    head.className = 'slider-head';
    const title = document.createElement('span');
    title.className = 'joint-title';
    const tag = document.createElement('span');
    tag.className = 'joint-tag';
    tag.textContent = fl.tag;
    title.append(tag, document.createTextNode(fl.name));
    const out = document.createElement('output');
    out.value = '55%';

    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.value = '55';
    input.style.width = '100%';

    input.oninput = () => {
      const t = Number(input.value) / 100;
      out.value = `${input.value}%`;
      const m = state.manualJoints[fl.id];
      m.mcp = -0.05 + t * 0.95;
      m.pip = 0.12 + t * 1.15;
      m.dip = 0.10 + t * 0.95;
    };

    head.append(title, out);
    row.append(head, input);
    manualContainer.append(row);
    manualSliders.push({ id: fl.id, input, out });
  }

  // Spread / Abduction slider
  const abdRow = document.createElement('label');
  abdRow.className = 'joint-row';
  const abdHead = document.createElement('span');
  abdHead.className = 'slider-head';
  const abdTitle = document.createElement('span');
  abdTitle.className = 'joint-title';
  const abdTag = document.createElement('span');
  abdTag.className = 'joint-tag';
  abdTag.textContent = 'ABD';
  abdTitle.append(abdTag, document.createTextNode('指間張開角度 Splay'));
  const abdOut = document.createElement('output');
  abdOut.value = '0°';
  const abdInput = document.createElement('input');
  abdInput.type = 'range';
  abdInput.min = '-20';
  abdInput.max = '20';
  abdInput.step = '1';
  abdInput.value = '0';
  abdInput.style.width = '100%';
  abdInput.oninput = () => {
    const rad = (Number(abdInput.value) * Math.PI) / 180;
    abdOut.value = `${abdInput.value}°`;
    state.manualJoints.index.abd = rad;
    state.manualJoints.ring.abd = -rad;
    state.manualJoints.thumb.abd = rad * 0.7;
  };
  abdHead.append(abdTitle, abdOut);
  abdRow.append(abdHead, abdInput);
  manualContainer.append(abdRow);
}

// --- UI Event Wiring ---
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

function syncPlayButton() {
  const btn = $('toggle-play');
  if (btn) btn.textContent = state.playing ? '暫停' : '繼續模擬';
}

function setMode(newMode) {
  state.mode = newMode;
  document.querySelectorAll('.mode-btn').forEach(b => {
    b.classList.toggle('is-active', b.dataset.mode === newMode);
  });
  const modePill = $('mode-pill');
  if (modePill) modePill.textContent = MODE_LABELS[newMode] || newMode;

  const axisRow = $('axis-row');
  if (axisRow) axisRow.style.display = newMode === 'reorient' ? 'flex' : 'none';

  const manualPanel = $('manual-panel');
  if (manualPanel) manualPanel.hidden = newMode !== 'manual';

  if (newMode === 'reorient') {
    startNextFlipCycle();
    $('status').textContent = '自動翻轉模式 · 四指交替步態翻轉方塊，可切換 X/Y/Z 目標軸';
  } else if (newMode === 'grasp') {
    $('status').textContent = '穩定捏持模式 · 嘗試調低握持力或 μ 觀察摩擦錐與打滑臨界點';
  } else if (newMode === 'spin') {
    $('status').textContent = '指尖轉動模式 · 四指協調步態連續旋轉方塊';
  } else {
    $('status').textContent = '手動關節模式 · 拖曳右側手指滑桿控制 MCP / PIP / DIP 角度';
  }
}

document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

document.querySelectorAll('.axis-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.axisMode = btn.dataset.axis;
    document.querySelectorAll('.axis-btn').forEach(b => {
      b.classList.toggle('is-active', b.dataset.axis === state.axisMode);
    });
    if (state.mode === 'reorient') startNextFlipCycle();
  });
});

$('sl-grip').addEventListener('input', e => {
  state.gripForce = Number(e.target.value);
  $('out-grip').value = `${state.gripForce.toFixed(1)} N`;
});

$('sl-mu').addEventListener('input', e => {
  state.mu = Number(e.target.value);
  $('out-mu').value = state.mu.toFixed(2);
});

$('sl-speed').addEventListener('input', e => {
  state.speed = Number(e.target.value);
  $('out-speed').value = `${state.speed.toFixed(1)}x`;
});

$('toggle-play').addEventListener('click', () => {
  state.playing = !state.playing;
  syncPlayButton();
});

$('step-flip').addEventListener('click', () => {
  if (state.mode !== 'reorient') setMode('reorient');
  startNextFlipCycle();
  state.playing = true;
  state.stepFlipQueued = true;
  syncPlayButton();
  $('status').textContent = `執行單次 90° 翻轉（目標軸：${state.activeAxis}）…`;
});

$('toggle-cones').addEventListener('click', () => {
  state.showCones = !state.showCones;
  $('toggle-cones').textContent = state.showCones ? '摩擦錐：開' : '摩擦錐：關';
});

$('reset').addEventListener('click', () => {
  cubeQuat.identity();
  state.flipCount = 0;
  state.phase = 0;
  state.slipAmount = 0;
  state.autoAxisIndex = 0;
  state.stepFlipQueued = false;
  state.playing = true;
  state.gripForce = 12.0;
  state.mu = 0.60;
  state.speed = 1.0;
  $('sl-grip').value = '12';
  $('out-grip').value = '12.0 N';
  $('sl-mu').value = '0.60';
  $('out-mu').value = '0.60';
  $('sl-speed').value = '1.0';
  $('out-speed').value = '1.0x';
  syncPlayButton();
  setMode('reorient');
  animateCameraTo('iso');
});

// --- Resize & Animation Loop ---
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

let prev = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;

function frame(now) {
  const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
  prev = now;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  updateManipulation(dt);
  const { activeCount, worstSlipRatio } = updateContactsAndCones();

  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.4) {
    fpsValue = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
  }

  updateTelemetryUI(activeCount, worstSlipRatio, fpsValue);
  orbit.update();
  renderer.render(threeScene, camera);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
