import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');

// --- Official Wonik Allegro Hand (MuJoCo Menagerie, BSD-3-Clause) ---
const ALLEGRO_MESH_BASE =
  'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/wonik_allegro/assets/';

const ALLEGRO_STL_FILES = [
  'base_link.stl',
  'link_0.0.stl',
  'link_1.0.stl',
  'link_2.0.stl',
  'link_3.0.stl',
  'link_3.0_tip.stl',
  'link_12.0_right.stl',
  'link_13.0.stl',
  'link_14.0.stl',
  'link_15.0.stl',
  'link_15.0_tip.stl'
];

// --- Camera Presets ---
const CAMERA_VIEWS = {
  iso:   { pos: [0.30, 0.30, 0.32], target: [0.0, 0.145, 0.002] },
  front: { pos: [0.0,  0.22, 0.38], target: [0.0, 0.145, 0.002] },
  side:  { pos: [0.38, 0.21, 0.02], target: [0.0, 0.145, 0.002] },
  top:   { pos: [0.0,  0.46, 0.08], target: [0.0, 0.145, 0.002] },
  close: { pos: [0.16, 0.23, 0.18], target: [0.0, 0.155, 0.004] }
};

const MODE_LABELS = {
  reorient: '自動翻轉',
  grasp: '穩定捏持',
  spin: '指尖轉動',
  manual: '手動關節',
  teleop: '手勢遙操作'
};

// --- Simulation State ---
const state = {
  mode: 'reorient',       // 'reorient' | 'grasp' | 'spin' | 'manual' | 'teleop'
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
  manualFlex: {
    thumb: 0.55,
    index: 0.55,
    middle: 0.55,
    ring: 0.55
  },
  manualSplayRad: 0.0,
  teleopActive: false,
  prevModeBeforeTeleop: 'reorient',
  teleopCurl: 0,
  teleopTargetQuat: new THREE.Quaternion(),
  teleopOffset: new THREE.Vector3(),
  teleopJoints: {
    thumb:  [1.02, 0.72, 0.70, 0.85],
    index:  [-0.18, 0.68, 0.92, 0.78],
    middle: [0.00, 0.70, 0.92, 0.76],
    ring:   [0.18, 0.68, 0.92, 0.78]
  }
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => Math.round((r * 180) / Math.PI);
const mjQuat = (w, x, y, z) => new THREE.Quaternion(x, y, z, w).normalize();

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
renderer.toneMappingExposure = 1.16;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
threeScene.environment = envRT.texture;
threeScene.environmentIntensity = 0.78;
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
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.3);
keyLight.position.set(0.65, 1.15, 0.75);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.15;
keyLight.shadow.camera.far = 2.8;
const sb = 0.34;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0003;
keyLight.shadow.normalBias = 0.0025;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
rimLight.position.set(-0.75, 0.55, -0.7);
threeScene.add(rimLight);

const warmFill = new THREE.DirectionalLight(0xf59e0b, 0.48);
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
  new THREE.CylinderGeometry(0.105, 0.112, 0.005, 64),
  new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.42, metalness: 0.58 })
);
basePad.position.set(0, 0.0025, 0.025);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.108, 0.113, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.set(0, 0.0052, 0.025);
threeScene.add(baseRing);

// --- Crisp PBR Materials for Wonik Allegro Hand (Anodized Black / Brushed Silver / Silicone Tips) ---
const matAnodizedBlack = new THREE.MeshStandardMaterial({
  color: 0x222a35,
  roughness: 0.34,
  metalness: 0.62
});
const matAnodizedSilver = new THREE.MeshStandardMaterial({
  color: 0x909eae,
  roughness: 0.27,
  metalness: 0.78
});
const matSiliconeTip = new THREE.MeshStandardMaterial({
  color: 0xe6ecf2,
  roughness: 0.58,
  metalness: 0.04
});
const matMountDark = new THREE.MeshStandardMaterial({
  color: 0x1a232e,
  roughness: 0.38,
  metalness: 0.65
});
const matMountAccent = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 1.2,
  roughness: 0.25,
  metalness: 0.2
});

function setShadow(obj) {
  obj.castShadow = true;
  obj.receiveShadow = true;
  return obj;
}

// --- Shared STL Geometry Cache & Parallel Loader ---
const stlLoader = new STLLoader();
const stlGeometryCache = new Map();

function loadAllegroSTL(filename) {
  if (!stlGeometryCache.has(filename)) {
    const url = ALLEGRO_MESH_BASE + filename;
    const p = stlLoader.loadAsync(url).then(geo => {
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return geo;
    });
    stlGeometryCache.set(filename, p);
  }
  return stlGeometryCache.get(filename);
}

// Attach an official STL mesh to a kinematic parent node (with lightweight fallback proxy while loading)
const meshLoadTasks = [];
function attachAllegroMesh(parent, filename, material, offset = null, fallbackSize = null) {
  let placeholder = null;
  if (fallbackSize) {
    placeholder = setShadow(new THREE.Mesh(
      new THREE.BoxGeometry(fallbackSize[0], fallbackSize[1], fallbackSize[2]),
      material
    ));
    if (fallbackSize[3]) placeholder.position.set(...fallbackSize[3]);
    parent.add(placeholder);
  }

  const task = loadAllegroSTL(filename)
    .then(geo => {
      const mesh = setShadow(new THREE.Mesh(geo, material));
      if (offset) mesh.position.set(offset[0], offset[1], offset[2]);
      parent.add(mesh);
      if (placeholder) {
        parent.remove(placeholder);
        placeholder.geometry.dispose();
        placeholder = null;
      }
      return filename;
    })
    .catch(() => null);

  meshLoadTasks.push(task);
  return task;
}

// --- Build Official 16-DOF Wonik Allegro Hand (right_hand.xml) ---
const handRoot = new THREE.Group();
threeScene.add(handRoot);

// Ergonomic palm-up mounting: MuJoCo palm (+X palmar, +Y index-side, +Z wrist->fingers)
// mapped to Three.js World (+Y up, +X right, -Z away) with +8° tilt toward viewer.
const palmTiltGroup = new THREE.Group();
palmTiltGroup.position.set(0.0, 0.074, -0.018);
palmTiltGroup.rotation.x = 0.14;
handRoot.add(palmTiltGroup);

const allegroPalm = new THREE.Group();
const mjToWorldBasis = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 1, 0),  // local +X (palmar normal) -> World +Y (up)
  new THREE.Vector3(1, 0, 0),  // local +Y (index side)    -> World +X (right)
  new THREE.Vector3(0, 0, -1)  // local +Z (knuckles)      -> World -Z (back)
);
allegroPalm.quaternion.setFromRotationMatrix(mjToWorldBasis);
palmTiltGroup.add(allegroPalm);

// Official palm mesh (base_link.stl)
attachAllegroMesh(
  allegroPalm,
  'base_link.stl',
  matAnodizedBlack,
  null,
  [0.0408, 0.113, 0.095, [-0.0093, 0, -0.0475]]
);

// Lab optical-breadboard wrist mount connecting base_link wrist flange (z_m = -0.095) to floor pad
{
  const wristFlange = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.022, 32),
    matAnodizedSilver
  ));
  wristFlange.rotation.x = Math.PI / 2;
  wristFlange.position.set(-0.0093, 0, -0.106);
  allegroPalm.add(wristFlange);

  const wristLed = new THREE.Mesh(
    new THREE.TorusGeometry(0.034, 0.0018, 10, 36),
    matMountAccent
  );
  wristLed.position.set(-0.0093, 0, -0.102);
  allegroPalm.add(wristLed);

  const wristCollar = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.036, 28),
    matMountDark
  ));
  wristCollar.rotation.x = Math.PI / 2;
  wristCollar.position.set(-0.0093, 0, -0.132);
  allegroPalm.add(wristCollar);

  // Vertical support stanchion grounded on basePad
  const stanchion = setShadow(new THREE.Mesh(
    new THREE.CylinderGeometry(0.020, 0.034, 0.064, 32),
    matMountDark
  ));
  stanchion.position.set(0, 0.035, 0.056);
  handRoot.add(stanchion);

  const cradle = setShadow(new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.018, 0.044),
    matMountDark
  ));
  cradle.position.set(0, 0.052, 0.036);
  cradle.rotation.x = 0.14;
  handRoot.add(cradle);
}

// Exact Wonik Allegro Hand (right_hand.xml) 4-finger kinematic definitions
const ALLEGRO_FINGER_SPECS = [
  {
    id: 'thumb',
    label: '拇指',
    badgeId: 'fb-thumb',
    basePos: [-0.0182, 0.019333, -0.045987],
    baseQuat: [0.477714, -0.521334, -0.521334, -0.477714],
    restLocalOffset: [0.000, 0.006, -0.029], // relative to CUBE_HOME_LOCAL
    joints: [
      { name: 'thj0', axis: [-1, 0, 0], range: [0.263, 1.396],  nextPos: [-0.027, 0.005, 0.0399], rest: 1.02, mesh: 'link_12.0_right.stl', mat: matAnodizedBlack },
      { name: 'thj1', axis: [0, 0, 1],  range: [-0.105, 1.163], nextPos: [0, 0, 0.0177],          rest: 0.72, mesh: 'link_13.0.stl',       mat: matAnodizedSilver },
      { name: 'thj2', axis: [0, 1, 0],  range: [-0.189, 1.644], nextPos: [0, 0, 0.0514],          rest: 0.70, mesh: 'link_14.0.stl',       mat: matAnodizedBlack },
      { name: 'thj3', axis: [0, 1, 0],  range: [-0.162, 1.719], nextPos: [0, 0, 0.049],           rest: 0.85, mesh: 'link_15.0.stl',       mat: matAnodizedSilver }
    ],
    tipMesh: 'link_15.0_tip.stl',
    tipOffset: [0, 0, 0.0423],
    tipContactLocal: [0.004, 0, 0.049]
  },
  {
    id: 'index',
    label: '食指',
    badgeId: 'fb-index',
    basePos: [0, 0.0435, -0.001542],
    baseQuat: [0.999048, -0.0436194, 0, 0],
    restLocalOffset: [0.002, 0.024, 0.029],
    joints: [
      { name: 'ffj0', axis: [0, 0, 1], range: [-0.47, 0.47],   nextPos: [0, 0, 0.0164], rest: -0.18, mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { name: 'ffj1', axis: [0, 1, 0], range: [-0.196, 1.61],  nextPos: [0, 0, 0.054],  rest: 0.68,  mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { name: 'ffj2', axis: [0, 1, 0], range: [-0.174, 1.709], nextPos: [0, 0, 0.0384], rest: 0.92,  mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { name: 'ffj3', axis: [0, 1, 0], range: [-0.227, 1.618], nextPos: [0, 0, 0.034],  rest: 0.78,  mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267],
    tipContactLocal: [0.004, 0, 0.034]
  },
  {
    id: 'middle',
    label: '中指',
    badgeId: 'fb-middle',
    basePos: [0, 0, 0.0007],
    baseQuat: [1, 0, 0, 0],
    restLocalOffset: [0.005, 0.000, 0.029],
    joints: [
      { name: 'mfj0', axis: [0, 0, 1], range: [-0.47, 0.47],   nextPos: [0, 0, 0.0164], rest: 0.0,  mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { name: 'mfj1', axis: [0, 1, 0], range: [-0.196, 1.61],  nextPos: [0, 0, 0.054],  rest: 0.70, mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { name: 'mfj2', axis: [0, 1, 0], range: [-0.174, 1.709], nextPos: [0, 0, 0.0384], rest: 0.92, mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { name: 'mfj3', axis: [0, 1, 0], range: [-0.227, 1.618], nextPos: [0, 0, 0.034],  rest: 0.76, mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267],
    tipContactLocal: [0.004, 0, 0.034]
  },
  {
    id: 'ring',
    label: '無名指',
    badgeId: 'fb-ring',
    basePos: [0, -0.0435, -0.001542],
    baseQuat: [0.999048, 0.0436194, 0, 0],
    restLocalOffset: [0.002, -0.024, 0.029],
    joints: [
      { name: 'rfj0', axis: [0, 0, 1], range: [-0.47, 0.47],   nextPos: [0, 0, 0.0164], rest: 0.18, mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { name: 'rfj1', axis: [0, 1, 0], range: [-0.196, 1.61],  nextPos: [0, 0, 0.054],  rest: 0.68, mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { name: 'rfj2', axis: [0, 1, 0], range: [-0.174, 1.709], nextPos: [0, 0, 0.0384], rest: 0.92, mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { name: 'rfj3', axis: [0, 1, 0], range: [-0.227, 1.618], nextPos: [0, 0, 0.034],  rest: 0.78, mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267],
    tipContactLocal: [0.004, 0, 0.034]
  }
];

// Build Three.js kinematic hierarchy for all 4 fingers & kick off parallel STL loads
const fingers = ALLEGRO_FINGER_SPECS.map(spec => {
  const jointPivots = [];
  const axisVecs = [];
  let parentNode = allegroPalm;

  for (let j = 0; j < 4; j++) {
    const jd = spec.joints[j];
    const frameGroup = new THREE.Group();
    if (j === 0) {
      frameGroup.position.set(...spec.basePos);
      frameGroup.quaternion.copy(mjQuat(...spec.baseQuat));
    } else {
      frameGroup.position.set(...spec.joints[j - 1].nextPos);
    }
    parentNode.add(frameGroup);

    const rotGroup = new THREE.Group();
    frameGroup.add(rotGroup);

    const axisVec = new THREE.Vector3(...jd.axis).normalize();
    axisVecs.push(axisVec);
    jointPivots.push(rotGroup);

    // Attach official STL mesh for this phalanx
    const lenGuess = Math.max(0.016, Math.hypot(...jd.nextPos));
    attachAllegroMesh(
      rotGroup,
      jd.mesh,
      jd.mat,
      null,
      [0.018, 0.022, lenGuess * 0.85, [0, 0, lenGuess * 0.45]]
    );

    parentNode = rotGroup;
  }

  // Attach official silicone fingertip STL on distal link
  attachAllegroMesh(
    parentNode,
    spec.tipMesh,
    matSiliconeTip,
    spec.tipOffset,
    [0.019, 0.019, 0.018, spec.tipOffset]
  );

  // Fingertip contact marker for OBB contact & friction cone tracking
  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(...spec.tipContactLocal);
  parentNode.add(tipMarker);

  const restQ = spec.joints.map(j => j.rest);
  return {
    ...spec,
    jointPivots,
    axisVecs,
    tipMarker,
    angles: restQ.slice(),
    targetAngles: restQ.slice(),
    restOffsetWorld: new THREE.Vector3(),
    inContact: true,
    slipping: false,
    slipRatio: 0.25,
    normalForce: 3.0,
    tangentForce: 0.6
  };
});

// Preload all 11 STLs in parallel and update status once complete
Promise.allSettled(meshLoadTasks).then(() => {
  const statusEl = $('status');
  if (statusEl && state.mode === 'reorient') {
    statusEl.textContent = 'Wonik Allegro Hand 16-DOF STL 已載入 · 觀察指尖接觸點與庫倫摩擦錐';
  }
});

// --- Compute World-Space Cube Home & Finger Rest Offsets from Allegro Palm Frame ---
handRoot.updateMatrixWorld(true);
const CUBE_HALF = 0.029;
const CUBE_HOME_LOCAL = new THREE.Vector3(0.088, 0.0, 0.004);
const CUBE_HOME_POS = CUBE_HOME_LOCAL.clone().applyMatrix4(allegroPalm.matrixWorld);

const palmRotOnly = new THREE.Matrix3().setFromMatrix4(allegroPalm.matrixWorld);
for (const f of fingers) {
  f.restOffsetWorld.set(...f.restLocalOffset).applyMatrix3(palmRotOnly);
}

// Cube rigid orientation state
const cubeQuat = new THREE.Quaternion();
const flipStartQuat = new THREE.Quaternion();
const flipTargetQuat = new THREE.Quaternion();
let flipProgress = 0; // 0..1 within current 90° reorientation cycle

// --- Orientation-Marked Manipulation Cube ---
function makeCubeFaceTexture(label, bgHex, accentHex, arrowDir) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  for (let p = 64; p < 256; p += 64) {
    ctx.beginPath(); ctx.moveTo(p, 16); ctx.lineTo(p, 240); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, p); ctx.lineTo(240, p); ctx.stroke();
  }

  ctx.strokeStyle = '#0b121b';
  ctx.lineWidth = 20;
  ctx.strokeRect(10, 10, 236, 236);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 208, 208);

  ctx.fillStyle = '#0b121b';
  ctx.beginPath();
  ctx.moveTo(206, 24); ctx.lineTo(232, 24); ctx.lineTo(232, 50);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#070b10';
  ctx.font = '800 72px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 118);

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

const cubeAxes = new THREE.AxesHelper(CUBE_HALF * 1.48);
cubeMesh.add(cubeAxes);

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

const sharedConeGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
sharedConeGeo.rotateX(Math.PI);
sharedConeGeo.translate(0, 0.5, 0);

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

  const dotMat = new THREE.MeshBasicMaterial({ color: COLOR_SAFE.clone() });
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 16, 12), dotMat);
  root.add(dot);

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

  const coneMat = new THREE.MeshBasicMaterial({
    color: COLOR_SAFE.clone(),
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cone = new THREE.Mesh(sharedConeGeo, coneMat);
  root.add(cone);

  const rimMat = new THREE.MeshBasicMaterial({
    color: COLOR_SAFE.clone(),
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide
  });
  const rim = new THREE.Mesh(sharedRimGeo, rimMat);
  root.add(rim);

  const arrowGroup = new THREE.Group();
  const arrowMat = new THREE.MeshBasicMaterial({ color: COLOR_SAFE.clone() });
  const shaft = new THREE.Mesh(sharedShaftGeo, arrowMat);
  const head = new THREE.Mesh(sharedHeadGeo, arrowMat);
  arrowGroup.add(shaft, head);
  root.add(arrowGroup);

  return { root, dotMat, ringMat, cone, coneMat, rim, rimMat, arrowGroup, shaft, head, arrowMat };
});

// --- Exact 4-DOF Allegro Hand Forward Kinematics & Damped-Least-Squares IK ---
function qMulArr(a, b) {
  return [
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
  ];
}

function qAxisArr(ax, ang) {
  const half = ang * 0.5;
  const s = Math.sin(half);
  return [Math.cos(half), ax[0] * s, ax[1] * s, ax[2] * s];
}

function qRotVec(q, v) {
  const vx = v[0], vy = v[1], vz = v[2];
  const qw = q[0], qx = q[1], qy = q[2], qz = q[3];
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx)
  ];
}

function allegroFingerFK(finger, qVals) {
  let px = finger.basePos[0];
  let py = finger.basePos[1];
  let pz = finger.basePos[2];
  let q = finger.baseQuat;

  for (let i = 0; i < 4; i++) {
    const jd = finger.joints[i];
    q = qMulArr(q, qAxisArr(jd.axis, qVals[i]));
    const step = i === 3 ? finger.tipContactLocal : jd.nextPos;
    const r = qRotVec(q, step);
    px += r[0];
    py += r[1];
    pz += r[2];
  }
  return [px, py, pz];
}

const palmInvMat = new THREE.Matrix4();
const tmpPalmTarget = new THREE.Vector3();

function solveAllegroIK(finger, worldTarget) {
  allegroPalm.updateMatrixWorld(true);
  palmInvMat.copy(allegroPalm.matrixWorld).invert();
  tmpPalmTarget.copy(worldTarget).applyMatrix4(palmInvMat);

  const tx = tmpPalmTarget.x;
  const ty = tmpPalmTarget.y;
  const tz = tmpPalmTarget.z;

  const q = finger.targetAngles.slice();
  const eps = 1e-4;
  const lam2 = 0.0012;

  for (let iter = 0; iter < 8; iter++) {
    const p = allegroFingerFK(finger, q);
    const ex = tx - p[0];
    const ey = ty - p[1];
    const ez = tz - p[2];
    if (ex * ex + ey * ey + ez * ez < 2.5e-7) break;

    const J0 = [0, 0, 0, 0];
    const J1 = [0, 0, 0, 0];
    const J2 = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) {
      q[j] += eps;
      const p2 = allegroFingerFK(finger, q);
      q[j] -= eps;
      J0[j] = (p2[0] - p[0]) / eps;
      J1[j] = (p2[1] - p[1]) / eps;
      J2[j] = (p2[2] - p[2]) / eps;
    }

    // Solve 3x3 (J J^T + lam2 I) y = err
    const M = [
      [lam2, 0, 0, ex],
      [0, lam2, 0, ey],
      [0, 0, lam2, ez]
    ];
    for (let j = 0; j < 4; j++) {
      M[0][0] += J0[j] * J0[j]; M[0][1] += J0[j] * J1[j]; M[0][2] += J0[j] * J2[j];
      M[1][0] += J1[j] * J0[j]; M[1][1] += J1[j] * J1[j]; M[1][2] += J1[j] * J2[j];
      M[2][0] += J2[j] * J0[j]; M[2][1] += J2[j] * J1[j]; M[2][2] += J2[j] * J2[j];
    }

    for (let i = 0; i < 3; i++) {
      const piv = M[i][i] || 1e-9;
      for (let k = i; k < 4; k++) M[i][k] /= piv;
      for (let r = 0; r < 3; r++) {
        if (r === i) continue;
        const fac = M[r][i];
        for (let k = i; k < 4; k++) M[r][k] -= fac * M[i][k];
      }
    }

    const y0 = M[0][3], y1 = M[1][3], y2 = M[2][3];
    for (let j = 0; j < 4; j++) {
      const jd = finger.joints[j];
      const dq = J0[j] * y0 + J1[j] * y1 + J2[j] * y2 + 0.018 * (jd.rest - q[j]);
      q[j] = clamp(q[j] + dq, jd.range[0], jd.range[1]);
    }
  }
  return q;
}

function applyFingerAngles(finger, dt) {
  const blend = 1 - Math.exp(-18 * dt);
  for (let j = 0; j < 4; j++) {
    finger.angles[j] += (finger.targetAngles[j] - finger.angles[j]) * blend;
    finger.jointPivots[j].quaternion.setFromAxisAngle(finger.axisVecs[j], finger.angles[j]);
  }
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

const tmpTarget = new THREE.Vector3();
const tmpTang = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

function computeManualTargetAngles(finger) {
  const t = state.manualFlex[finger.id] ?? 0.55;
  const splay = state.manualSplayRad;
  if (finger.id === 'thumb') {
    return [
      clamp(0.42 + t * 0.78 + splay * 0.6, 0.263, 1.396),
      clamp(0.10 + t * 0.85, -0.105, 1.163),
      clamp(0.05 + t * 1.15, -0.189, 1.644),
      clamp(0.08 + t * 1.25, -0.162, 1.719)
    ];
  }
  const abdSign = finger.id === 'index' ? -1 : finger.id === 'ring' ? 1 : 0;
  return [
    clamp(abdSign * splay, -0.47, 0.47),
    clamp(-0.06 + t * 1.25, -0.196, 1.61),
    clamp(0.08 + t * 1.35, -0.174, 1.709),
    clamp(0.06 + t * 1.20, -0.227, 1.618)
  ];
}

function updateManipulation(dt) {
  const gripTightness = clamp((state.gripForce - 2) / 22, 0, 1);
  const pressInset = -0.0022 * gripTightness;

  const cubeWeight = 1.6;
  let dynamicTorqueDemand = 0.0;
  if (state.mode === 'reorient') {
    dynamicTorqueDemand = 2.6 * state.speed;
  } else if (state.mode === 'spin') {
    dynamicTorqueDemand = 2.1 * state.speed;
  } else if (state.mode === 'grasp') {
    dynamicTorqueDemand = 0.45;
  }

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

  if (state.playing) {
    state.phase += dt * state.speed * (0.65 + 0.35 * torqueEfficiency);

    if (state.mode === 'reorient') {
      const cycleRate = 0.46 * state.speed * torqueEfficiency;
      flipProgress += dt * cycleRate;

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

  // In Hand-Teleop mode, when fingers curl / close around the cube, rotate & lift cube with user's wrist!
  if (state.mode === 'teleop' && state.teleopActive) {
    const gripStrength = clamp((state.teleopCurl - 0.28) / 0.45, 0, 1);
    if (gripStrength > 0.05) {
      cubeQuat.slerp(state.teleopTargetQuat, Math.min(1, dt * (3.5 + gripStrength * 7.5)));
    }
  }

  const slipSag = state.slipAmount * 0.009;
  const slipJitterX = state.slipAmount * Math.sin(state.phase * 28) * 0.0022;
  const slipJitterZ = state.slipAmount * Math.cos(state.phase * 23) * 0.0022;
  const liftY = state.mode === 'reorient'
    ? Math.sin(clamp(flipProgress, 0, 1) * Math.PI) * 0.0055
    : 0.002 * Math.sin(state.phase * 1.4);

  const tx = state.mode === 'teleop' && state.teleopActive ? state.teleopOffset.x : 0;
  const tz = state.mode === 'teleop' && state.teleopActive ? state.teleopOffset.z : 0;
  const ty = state.mode === 'teleop' && state.teleopActive ? state.teleopOffset.y : 0;

  cubeMesh.position.set(
    CUBE_HOME_POS.x + slipJitterX + tx,
    CUBE_HOME_POS.y + liftY - slipSag + ty,
    CUBE_HOME_POS.z + slipJitterZ + tz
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

  for (let i = 0; i < fingers.length; i++) {
    const f = fingers[i];
    if (state.mode === 'teleop') {
      f.targetAngles = state.teleopJoints[f.id].slice();
    } else if (state.mode === 'manual') {
      f.targetAngles = computeManualTargetAngles(f);
    } else {
      tmpTarget.copy(cubeMesh.position).add(f.restOffsetWorld);
      tmpDir.copy(f.restOffsetWorld).normalize();
      tmpTarget.addScaledVector(tmpDir, pressInset);

      let gaitLift = 0;
      if (state.mode === 'reorient') {
        const sweep = Math.sin(flipProgress * Math.PI * 2) * 0.008;
        if (state.activeAxis === 'X') {
          tmpTarget.y += (f.id === 'thumb' ? sweep : -sweep * 0.85);
        } else if (state.activeAxis === 'Y') {
          tmpTarget.x += (f.id === 'thumb' ? -sweep : sweep * 0.85);
        } else {
          tmpTarget.y += (f.id === 'index' ? sweep : f.id === 'ring' ? -sweep : 0);
        }
        if (flipProgress > 0.82 && (f.id === 'ring' || f.id === 'index')) {
          const liftU = Math.sin(((flipProgress - 0.82) / 0.18) * Math.PI);
          gaitLift = (f.id === 'ring' ? 0.013 : 0.008) * liftU;
        }
      } else if (state.mode === 'spin') {
        const fPhase = (state.phase * 1.8 + i * (Math.PI * 0.5)) % (Math.PI * 2);
        const tangentialSweep = Math.sin(fPhase) * 0.009;
        tmpTang.crossVectors(AXIS_VECS.Y, tmpDir).normalize();
        tmpTarget.addScaledVector(tmpTang, tangentialSweep);
        if (Math.cos(fPhase) < -0.55) {
          gaitLift = (-Math.cos(fPhase) - 0.55) * 0.025;
        }
      }

      if (gaitLift > 0) {
        tmpTarget.addScaledVector(tmpDir, gaitLift);
      }

      f.targetAngles = solveAllegroIK(f, tmpTarget);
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
const upVec = new THREE.Vector3(0, 1, 0);
const forceDirLocal = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpColor = new THREE.Color();

function updateContactsAndCones() {
  handRoot.updateMatrixWorld(true);
  cubeMesh.updateMatrixWorld(true);
  cubeInvMat.copy(cubeMesh.matrixWorld).invert();

  const cubeRotMat = new THREE.Matrix3().setFromMatrix4(cubeMesh.matrixWorld);
  const contactThreshold = 0.0155;

  let activeCount = 0;
  const contactData = fingers.map(f => {
    f.tipMarker.getWorldPosition(tipWorld);
    tipLocal.copy(tipWorld).applyMatrix4(cubeInvMat);

    closestLocal.set(
      clamp(tipLocal.x, -CUBE_HALF, CUBE_HALF),
      clamp(tipLocal.y, -CUBE_HALF, CUBE_HALF),
      clamp(tipLocal.z, -CUBE_HALF, CUBE_HALF)
    );

    const dx = tipLocal.x - closestLocal.x;
    const dy = tipLocal.y - closestLocal.y;
    const dz = tipLocal.z - closestLocal.z;
    let dist = Math.hypot(dx, dy, dz);

    if (dist > 1e-5) {
      normalLocal.set(dx / dist, dy / dist, dz / dist);
    } else {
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

      const coneH = 0.020 + 0.0011 * clamp(fn, 1, 14);
      const coneR = coneH * state.mu;
      viz.cone.scale.set(coneR, coneH, coneR);
      viz.rim.position.y = coneH;
      viz.rim.scale.set(coneR, 1, coneR);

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

// --- Build Manual 16-DOF Allegro Joint Controls ---
const manualContainer = $('manual-controls');

if (manualContainer) {
  const fingerLabels = [
    { id: 'thumb',  tag: 'TH', name: '拇指屈曲 (thj0–3)' },
    { id: 'index',  tag: 'FF', name: '食指屈曲 (ffj1–3)' },
    { id: 'middle', tag: 'MF', name: '中指屈曲 (mfj1–3)' },
    { id: 'ring',   tag: 'RF', name: '無名指屈曲 (rfj1–3)' }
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
      state.manualFlex[fl.id] = Number(input.value) / 100;
      out.value = `${input.value}%`;
    };

    head.append(title, out);
    row.append(head, input);
    manualContainer.append(row);
  }

  const abdRow = document.createElement('label');
  abdRow.className = 'joint-row';
  const abdHead = document.createElement('span');
  abdHead.className = 'slider-head';
  const abdTitle = document.createElement('span');
  abdTitle.className = 'joint-title';
  const abdTag = document.createElement('span');
  abdTag.className = 'joint-tag';
  abdTag.textContent = 'J0';
  abdTitle.append(abdTag, document.createTextNode('指間張開角度 Splay (j0)'));
  const abdOut = document.createElement('output');
  abdOut.value = '0°';
  const abdInput = document.createElement('input');
  abdInput.type = 'range';
  abdInput.min = '-24';
  abdInput.max = '24';
  abdInput.step = '1';
  abdInput.value = '0';
  abdInput.style.width = '100%';
  abdInput.oninput = () => {
    state.manualSplayRad = (Number(abdInput.value) * Math.PI) / 180;
    abdOut.value = `${abdInput.value}°`;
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
    $('status').textContent = '自動翻轉模式 · Wonik Allegro 16-DOF 四指交替步態翻轉方塊';
  } else if (newMode === 'grasp') {
    $('status').textContent = '穩定捏持模式 · 嘗試調低握持力或 μ 觀察摩擦錐與打滑臨界點';
  } else if (newMode === 'spin') {
    $('status').textContent = '指尖轉動模式 · 四指協調步態連續旋轉方塊';
  } else if (newMode === 'teleop') {
    $('status').textContent = '手勢遙操作模式 · MediaPipe 21 點即時映射至 16-DOF Allegro Hand';
  } else {
    $('status').textContent = '手動關節模式 · 拖曳右側滑桿控制 Allegro Hand 16-DOF 關節角度';
  }
}

// --- MediaPipe 21-Point Hand Teleoperation -> 16-DOF Allegro Hand Retargeting ---
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

const dexStageEl = canvas ? canvas.closest('.dex-stage') : null;
const camWrap = $('cam-wrap');
const videoEl = $('video');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas ? handCanvas.getContext('2d') : null;
const camBadge = $('cam-badge');
const pinchFill = $('pinch-fill');

let handDetector = null;
let camStream = null;
let camEpoch = 0;
let lastVideoTime = -1;

function clearHandOverlay() {
  if (handCtx && handCanvas) {
    handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
  }
}

function drawHandOverlay(landmarks, avgCurl) {
  if (!handCtx || !handCanvas || !videoEl) return;
  const vw = videoEl.videoWidth || 320;
  const vh = videoEl.videoHeight || 240;
  if (handCanvas.width !== vw || handCanvas.height !== vh) {
    handCanvas.width = vw;
    handCanvas.height = vh;
  }
  handCtx.clearRect(0, 0, vw, vh);
  if (!landmarks) return;

  const px = i => (1 - landmarks[i].x) * vw;
  const py = i => landmarks[i].y * vh;
  const scale = Math.max(1, vw / 320);

  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.lineJoin = 'round';

  // Glowing cyan 21-point skeleton
  handCtx.shadowColor = 'rgba(56, 189, 248, 0.72)';
  handCtx.shadowBlur = 6 * scale;
  handCtx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
  handCtx.lineWidth = 2.4 * scale;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();
  handCtx.shadowBlur = 0;

  // Thumb-to-index opposition cue line
  handCtx.strokeStyle = avgCurl > 0.55 ? '#a9ec70' : '#f59e0b';
  handCtx.lineWidth = 2.6 * scale;
  handCtx.setLineDash([4 * scale, 3 * scale]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  // Palm anchor ring (landmark 9)
  handCtx.strokeStyle = '#38bdf8';
  handCtx.lineWidth = 1.8 * scale;
  handCtx.beginPath();
  handCtx.arc(px(9), py(9), 9.5 * scale, 0, Math.PI * 2);
  handCtx.stroke();

  // All 21 landmark keypoints
  for (let i = 0; i < landmarks.length; i++) {
    const x = px(i);
    const y = py(i);
    const isTip = FINGERTIPS.has(i);
    const isWrist = i === 0;
    const r = (isTip ? 4.8 : isWrist ? 5.2 : 3.4) * scale;

    handCtx.beginPath();
    handCtx.arc(x, y, r, 0, Math.PI * 2);
    handCtx.fillStyle = isTip ? '#a9ec70' : isWrist ? '#38bdf8' : '#eef4f8';
    handCtx.fill();
    handCtx.lineWidth = 1.4 * scale;
    handCtx.strokeStyle = '#070b10';
    handCtx.stroke();
  }
  handCtx.restore();
}

function lmSub(a, b) {
  return [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
}

function vecNorm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1e-6;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function vecDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// 3D bend angle at joint b (0 = straight, ~1.8+ = deeply curled)
function jointBendRad(lm, ia, ib, ic) {
  const u = vecNorm(lmSub(lm[ib], lm[ia]));
  const v = vecNorm(lmSub(lm[ic], lm[ib]));
  return Math.acos(clamp(vecDot(u, v), -1, 1));
}

function retargetMediaPipeToAllegro(lm) {
  const dist3 = (a, b) => Math.hypot(
    lm[a].x - lm[b].x,
    lm[a].y - lm[b].y,
    (lm[a].z || 0) - (lm[b].z || 0)
  );
  const palmScale = Math.max(0.05, dist3(0, 9));

  // Lateral palm axis from ring MCP (13) toward index MCP (5) for finger splay
  const palmLat = vecNorm(lmSub(lm[5], lm[13]));
  const midDir = vecNorm(lmSub(lm[10], lm[9]));
  const idxDir = vecNorm(lmSub(lm[6], lm[5]));
  const rngDir = vecNorm(lmSub(lm[14], lm[13]));

  const idxSplay = clamp((vecDot(idxDir, palmLat) - vecDot(midDir, palmLat)) * 1.35, -0.42, 0.42);
  const rngSplay = clamp((vecDot(rngDir, palmLat) - vecDot(midDir, palmLat)) * 1.35, -0.42, 0.42);

  // Index (5-6-7-8), Middle (9-10-11-12), Ring (13-14-15-16)
  // Combine 3D joint angle + tip-to-wrist proximity ratio so front-facing fist/pinch closes cleanly!
  const mapThreeJointFinger = (mcp, pip, dip, tip, j0Target) => {
    const tipClose = clamp((1.95 - dist3(0, tip) / palmScale) / 0.95, 0, 1);
    const j1Ang = jointBendRad(lm, 0, mcp, pip) * 1.25 - 0.12;
    const j2Ang = jointBendRad(lm, mcp, pip, dip) * 1.18;
    const j3Ang = jointBendRad(lm, pip, dip, tip) * 1.15;
    const j1 = clamp(Math.max(j1Ang, tipClose * 1.28), -0.196, 1.61);
    const j2 = clamp(Math.max(j2Ang, tipClose * 1.38), -0.174, 1.709);
    const j3 = clamp(Math.max(j3Ang, tipClose * 1.15), -0.227, 1.618);
    return [clamp(j0Target, -0.47, 0.47), j1, j2, j3];
  };

  // Thumb (1-2-3-4): opposition toward palm + CMC/MCP/IP flexion
  const thumbOppDist = dist3(4, 13) / palmScale;
  const thumbTipClose = clamp((1.45 - dist3(4, 9) / palmScale) / 0.65, 0, 1);
  const thj0 = clamp(1.38 - thumbOppDist * 0.65 + thumbTipClose * 0.35, 0.263, 1.396);
  const thj1 = clamp(Math.max(jointBendRad(lm, 0, 1, 2) * 1.15, thumbTipClose * 0.92), -0.105, 1.163);
  const thj2 = clamp(Math.max(jointBendRad(lm, 1, 2, 3) * 1.35, thumbTipClose * 1.15), -0.189, 1.644);
  const thj3 = clamp(Math.max(jointBendRad(lm, 2, 3, 4) * 1.35, thumbTipClose * 1.12), -0.162, 1.719);

  const next = {
    thumb:  [thj0, thj1, thj2, thj3],
    index:  mapThreeJointFinger(5, 6, 7, 8, -idxSplay),
    middle: mapThreeJointFinger(9, 10, 11, 12, 0),
    ring:   mapThreeJointFinger(13, 14, 15, 16, -rngSplay)
  };

  // Smooth exponential filter into state.teleopJoints
  const alpha = 0.28;
  let curlSum = 0;
  for (const id of ['thumb', 'index', 'middle', 'ring']) {
    const cur = state.teleopJoints[id];
    const tgt = next[id];
    for (let j = 0; j < 4; j++) {
      cur[j] = cur[j] * (1 - alpha) + tgt[j] * alpha;
    }
    curlSum += (cur[1] + cur[2] + cur[3]) / 4.2;
  }
  const avgCurl = clamp(curlSum / 4, 0, 1);
  state.teleopCurl = avgCurl;

  // Map user wrist orientation + palm offset into cube target quaternion & gentle lift when closed
  const palmRoll = clamp((lm[5].y - lm[17].y) * 4.2, -1.35, 1.35);
  const palmPitch = clamp((0.5 - lm[9].y) * 2.6, -1.1, 1.1);
  const palmYaw = clamp((0.5 - lm[9].x) * 3.2, -1.4, 1.4);
  state.teleopTargetQuat.setFromEuler(new THREE.Euler(palmPitch, palmYaw, palmRoll, 'YXZ'));

  const gripLift = clamp((avgCurl - 0.3) / 0.5, 0, 1);
  const tgtX = clamp((0.5 - lm[9].x) * 0.045, -0.025, 0.025) * gripLift;
  const tgtY = gripLift * 0.014;
  const tgtZ = clamp((0.5 - lm[9].y) * 0.035, -0.02, 0.02) * gripLift;
  state.teleopOffset.lerp(new THREE.Vector3(tgtX, tgtY, tgtZ), 0.22);

  return avgCurl;
}

function stopCamera() {
  camEpoch++;
  camStream?.getTracks().forEach(t => t.stop());
  camStream = null;
  if (videoEl) videoEl.srcObject = null;
  handDetector?.close();
  handDetector = null;
  lastVideoTime = -1;
  clearHandOverlay();
  if (camWrap) {
    camWrap.hidden = true;
    camWrap.classList.remove('tracking');
  }
  if (dexStageEl) dexStageEl.classList.remove('cam-active');
  if (camBadge) {
    camBadge.textContent = '等待手部進入畫面…';
    camBadge.classList.remove('active');
  }
  if (pinchFill) pinchFill.style.width = '0%';
  if (state.teleopActive) {
    state.teleopActive = false;
    if (state.mode === 'teleop') {
      setMode(state.prevModeBeforeTeleop || 'reorient');
    }
  }
}

if ($('stop')) {
  $('stop').addEventListener('click', () => {
    stopCamera();
    $('status').textContent = '已關閉攝影機與手勢遙操作';
  });
}

if ($('camera')) {
  $('camera').addEventListener('click', async () => {
    stopCamera();
    const token = camEpoch;
    try {
      $('status').textContent = '正在載入 MediaPipe 21 點手部辨識模型…';
      const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
      const vision = await lib.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
      );
      const det = await lib.HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
        },
        runningMode: 'VIDEO',
        numHands: 1
      });
      if (token !== camEpoch) {
        det.close();
        return;
      }
      handDetector = det;
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (token !== camEpoch) {
        s.getTracks().forEach(t => t.stop());
        return;
      }
      camStream = s;
      if (videoEl) {
        videoEl.srcObject = s;
        await videoEl.play();
      }
      if (camWrap) camWrap.hidden = false;
      if (dexStageEl) dexStageEl.classList.add('cam-active');
      if (state.mode !== 'teleop') state.prevModeBeforeTeleop = state.mode;
      $('status').textContent = '手勢遙操作已啟用：請將手放入右下角畫面，即時驅動 16-DOF Allegro Hand';
    } catch (e) {
      stopCamera();
      $('status').textContent = '手勢遙操作啟用失敗：' + e.message;
    }
  });
}

function trackHandTeleop(now) {
  if (!handDetector || !videoEl || videoEl.readyState < 2 || videoEl.currentTime === lastVideoTime) return;
  lastVideoTime = videoEl.currentTime;
  const res = handDetector.detectForVideo(videoEl, now);
  const lm = res?.landmarks?.[0];
  if (!lm) {
    clearHandOverlay();
    if (camWrap) camWrap.classList.remove('tracking');
    if (camBadge) {
      camBadge.textContent = '等待手部進入畫面…';
      camBadge.classList.remove('active');
    }
    return;
  }

  const avgCurl = retargetMediaPipeToAllegro(lm);
  drawHandOverlay(lm, avgCurl);

  if (camWrap) camWrap.classList.add('tracking');
  if (camBadge) {
    camBadge.textContent = '21 點手勢遙操作中';
    camBadge.classList.add('active');
  }
  if (pinchFill) {
    pinchFill.style.width = `${Math.round(avgCurl * 100)}%`;
  }
  if (!state.teleopActive || state.mode !== 'teleop') {
    if (state.mode !== 'teleop') state.prevModeBeforeTeleop = state.mode;
    state.teleopActive = true;
    setMode('teleop');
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

  trackHandTeleop(now);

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
  stopCamera();
  for (const p of stlGeometryCache.values()) {
    p.then(geo => geo && geo.dispose()).catch(() => {});
  }
  envRT.dispose();
  renderer.dispose();
});
