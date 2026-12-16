import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = t => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

// --- DOM References ---
const canvas = $('scene');
const noiseCanvas = $('noise-overlay');
const noiseCtx = noiseCanvas ? noiseCanvas.getContext('2d') : null;
const latentCanvas = $('latent-canvas');
const latentCtx = latentCanvas ? latentCanvas.getContext('2d') : null;

const simDot = $('sim-dot');
const simHud = $('sim-hud');
const archHud = $('arch-hud');
const modePill = $('mode-pill');
const distractorHud = $('distractor-hud');
const statusEl = $('status');

const runBtn = $('run');
const distractorBtn = $('toggle-distractor');
const resetBtn = $('reset');

const vjepaDeck = $('vjepa-deck');
const cosmosDeck = $('cosmos-deck');
const cemIterReadout = $('cem-iter-readout');
const pixelMseBox = $('pixel-mse-box');
const pixelMseTag = $('pixel-mse-tag');
const pixelMseVal = $('pixel-mse-val');
const pixelMseBar = $('pixel-mse-bar');
const jepaLossVal = $('jepa-loss-val');
const jepaLossBar = $('jepa-loss-bar');

const pylonZSlider = $('pylon-z');
const pylonZVal = $('pylon-z-val');
const pylonHSlider = $('pylon-h');
const pylonHVal = $('pylon-h-val');

const mArch = $('m-arch');
const mDist = $('m-dist');
const mScore = $('m-score');
const mPolicy = $('m-policy');

// --- Official SO-101 Menagerie URL ---
const SO101_ROOT = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';

// --- Camera Presets ---
const CAMERA_VIEWS = {
  iso:   { pos: [0.56, 0.42, 0.54], target: [0.12, 0.14, 0.02] },
  front: { pos: [0.68, 0.28, 0.02], target: [0.10, 0.14, 0.02] },
  side:  { pos: [0.14, 0.28, 0.68], target: [0.14, 0.14, 0.02] },
  top:   { pos: [0.14, 0.84, 0.16], target: [0.14, 0.04, 0.02] }
};

// --- App State ---
const state = {
  mode: 'vjepa', // 'vjepa' | 'cosmos'
  distractorOn: false,
  running: false,
  runProgress: 0,
  runDuration: 9.2,
  phase: -1,
  cemIter: 0,
  focusedFuture: null,
  pylonX: 0.215,
  pylonZ: 0.03,
  pylonHeightScale: 1.0,
  scores: {
    A: { phys: 74, coll: 88, goal: 14 },
    B: { phys: 97, coll: 4,  goal: 96 },
    C: { phys: 89, coll: 19, goal: 84 }
  }
};

// =========================================================================
// Three.js Dark PBR Studio Scene
// =========================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090e18);
scene.fog = new THREE.FogExp2(0x090e18, 0.28);

const camera = new THREE.PerspectiveCamera(38, 840 / 520, 0.01, 24);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

// Studio IBL Environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

let camAnim = null;
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.24;
orbit.maxDistance = 2.2;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-Point + Accent Lighting
const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.82);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(1.2, 2.1, 1.3);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 6.0;
const sb = 0.9;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.0035;
scene.add(keyLight);

const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimCyan.position.set(-1.3, 1.0, -1.1);
scene.add(rimCyan);

const rimViolet = new THREE.DirectionalLight(0xa855f7, 0.72);
rimViolet.position.set(1.1, 0.8, -1.2);
scene.add(rimViolet);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-0.7, 0.65, 1.0);
scene.add(fillLight);

// Distractor Strobe Lights (enabled only when distractorOn === true)
const strobeLightA = new THREE.PointLight(0xff0080, 0, 2.6, 1.6);
strobeLightA.position.set(0.35, 0.52, -0.22);
scene.add(strobeLightA);

const strobeLightB = new THREE.PointLight(0x00f5d4, 0, 2.6, 1.6);
strobeLightB.position.set(-0.22, 0.46, 0.34);
scene.add(strobeLightB);

// Matte Workbench Floor & Grid
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(10, 10),
  new THREE.MeshStandardMaterial({ color: 0x0a101a, roughness: 0.92, metalness: 0.14 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.004;
floor.receiveShadow = true;
scene.add(floor);

const studioGrid = new THREE.GridHelper(3.2, 48, 0x243b55, 0x122030);
studioGrid.position.y = -0.0025;
studioGrid.material.transparent = true;
studioGrid.material.opacity = 0.48;
scene.add(studioGrid);

// Robotics Studio Circular Plinth with Gradient Rim
const plinthGroup = new THREE.Group();
scene.add(plinthGroup);

const plinthDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(0.42, 0.44, 0.012, 80),
  new THREE.MeshStandardMaterial({ color: 0x111a28, roughness: 0.42, metalness: 0.56 })
);
plinthDisc.position.set(0.08, -0.006, 0.02);
plinthDisc.receiveShadow = true;
plinthGroup.add(plinthDisc);

function buildGradientRimRing(innerR, outerR, segments = 128) {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cBlue = new THREE.Color(0x38bdf8);
  const cPurple = new THREE.Color(0xa855f7);
  const cLime = new THREE.Color(0xa9ec70);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const angle = (Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI) / (Math.PI * 2);
    if (angle < 0.333) tmp.lerpColors(cBlue, cPurple, angle / 0.333);
    else if (angle < 0.666) tmp.lerpColors(cPurple, cLime, (angle - 0.333) / 0.333);
    else tmp.lerpColors(cLime, cBlue, (angle - 0.666) / 0.334);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.08, 0.0008, 0.02);
  return mesh;
}
const studioRim = buildGradientRimRing(0.415, 0.432, 128);
plinthGroup.add(studioRim);

// =========================================================================
// Workbench Props: Orange Cube, Glowing Target Zone, Movable Obstacle Pylon
// =========================================================================
const CUBE_HOME = new THREE.Vector3(0.22, 0, -0.09);
const TARGET_POS = new THREE.Vector3(0.19, 0, 0.15);

// 1. Orange Cube
const cubeSize = 0.040;
const orangeCube = new THREE.Group();
const cubeMesh = new THREE.Mesh(
  new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.30, metalness: 0.10 })
);
cubeMesh.position.y = cubeSize / 2;
cubeMesh.castShadow = true;
cubeMesh.receiveShadow = true;
const cubeTrim = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(cubeSize + 0.0014, cubeSize + 0.0014, cubeSize + 0.0014)),
  new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.58 })
);
cubeTrim.position.y = cubeSize / 2;
orangeCube.add(cubeMesh, cubeTrim);
orangeCube.position.copy(CUBE_HOME);
scene.add(orangeCube);

// 2. Glowing Target Zone
const targetZone = new THREE.Group();
const tzDisc = new THREE.Mesh(
  new THREE.CylinderGeometry(0.056, 0.060, 0.004, 48),
  new THREE.MeshStandardMaterial({
    color: 0x0f2a20,
    emissive: 0x166534,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.25
  })
);
tzDisc.position.y = 0.002;
tzDisc.receiveShadow = true;

const tzOuterRingMat = new THREE.MeshBasicMaterial({
  color: 0xa9ec70,
  transparent: true,
  opacity: 0.9,
  side: THREE.DoubleSide
});
const tzOuterRing = new THREE.Mesh(new THREE.RingGeometry(0.052, 0.062, 48), tzOuterRingMat);
tzOuterRing.rotation.x = -Math.PI / 2;
tzOuterRing.position.y = 0.0048;

const tzInnerRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.65,
  side: THREE.DoubleSide
});
const tzInnerRing = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.026, 36), tzInnerRingMat);
tzInnerRing.rotation.x = -Math.PI / 2;
tzInnerRing.position.y = 0.0052;

targetZone.add(tzDisc, tzOuterRing, tzInnerRing);
targetZone.position.copy(TARGET_POS);
scene.add(targetZone);

// 3. Movable Obstacle Pylon
const obstaclePylon = new THREE.Group();
const pylonBase = new THREE.Mesh(
  new THREE.CylinderGeometry(0.032, 0.038, 0.012, 24),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.55 })
);
pylonBase.position.y = 0.006;
pylonBase.castShadow = true;
pylonBase.receiveShadow = true;

const pylonBody = new THREE.Mesh(
  new THREE.CylinderGeometry(0.013, 0.028, 0.135, 24),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.12 })
);
pylonBody.position.y = 0.078;
pylonBody.castShadow = true;

const pylonStripe = new THREE.Mesh(
  new THREE.CylinderGeometry(0.019, 0.023, 0.026, 24),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x334155, emissiveIntensity: 0.3, roughness: 0.28 })
);
pylonStripe.position.y = 0.084;

const pylonBeaconMat = new THREE.MeshStandardMaterial({
  color: 0xf87171,
  emissive: 0xef4444,
  emissiveIntensity: 0.95,
  roughness: 0.2
});
const pylonBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), pylonBeaconMat);
pylonBeacon.position.y = 0.152;

const pylonWarnRingMat = new THREE.MeshBasicMaterial({
  color: 0xf59e0b,
  transparent: true,
  opacity: 0.58,
  side: THREE.DoubleSide
});
const pylonWarnRing = new THREE.Mesh(new THREE.RingGeometry(0.042, 0.049, 36), pylonWarnRingMat);
pylonWarnRing.rotation.x = -Math.PI / 2;
pylonWarnRing.position.y = 0.0018;

obstaclePylon.add(pylonBase, pylonBody, pylonStripe, pylonBeacon, pylonWarnRing);
obstaclePylon.position.set(state.pylonX, 0, state.pylonZ);
scene.add(obstaclePylon);

// =========================================================================
// Distractor Floating Clutter Group (V-JEPA 2 Stress Test)
// =========================================================================
const clutterGroup = new THREE.Group();
clutterGroup.visible = false;
scene.add(clutterGroup);

const clutterItems = [];
const clutterGeos = [
  new THREE.IcosahedronGeometry(0.024, 0),
  new THREE.TorusGeometry(0.022, 0.007, 10, 20),
  new THREE.OctahedronGeometry(0.022, 0),
  new THREE.BoxGeometry(0.032, 0.018, 0.032)
];
const clutterColors = [0xf43f5e, 0x38bdf8, 0xa855f7, 0xfacc15, 0x34d399, 0xfb923c];

for (let i = 0; i < 18; i++) {
  const geo = clutterGeos[i % clutterGeos.length];
  const color = clutterColors[i % clutterColors.length];
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.45
  });
  const mesh = new THREE.Mesh(geo, mat);
  const angle = (i / 18) * Math.PI * 2;
  const radius = 0.34 + (i % 3) * 0.095;
  const baseY = 0.09 + (i % 5) * 0.075;
  mesh.position.set(0.08 + Math.cos(angle) * radius, baseY, 0.02 + Math.sin(angle) * radius);
  clutterGroup.add(mesh);
  clutterItems.push({
    mesh,
    angle,
    radius,
    baseY,
    speed: (i % 2 === 0 ? 1 : -1) * (0.7 + (i % 4) * 0.35),
    bobFreq: 1.8 + (i % 5) * 0.45,
    phase: i * 0.9
  });
}

// =========================================================================
// Official SO-101 6-DOF Arm Loader (MuJoCo Menagerie STL + so101.xml)
// =========================================================================
const so101Container = new THREE.Group();
scene.add(so101Container);

const SO101_READY_Q = [0.00, -0.25, 0.45, 0.55, 0.0, 0.95];

const so101State = {
  loaded: false,
  loading: false,
  joints: new Map(),
  jointOrder: ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper'],
  q: SO101_READY_Q.slice(),
  gripperTip: null
};

function parseVec(str, def) {
  if (!str) return def.slice();
  return str.trim().split(/\s+/).map(Number);
}

const _soQuat = new THREE.Quaternion();
function applySO101Joints(qArr) {
  for (let i = 0; i < so101State.jointOrder.length; i++) {
    const name = so101State.jointOrder[i];
    const j = so101State.joints.get(name);
    if (!j) continue;
    const angle = clamp(qArr[i] ?? 0, j.range[0], j.range[1]);
    _soQuat.setFromAxisAngle(j.axis, angle);
    j.group.quaternion.copy(j.baseQuat).multiply(_soQuat);
  }
}

async function loadSO101() {
  if (so101State.loaded || so101State.loading) return;
  so101State.loading = true;
  try {
    const xmlResp = await fetch(SO101_ROOT + 'so101.xml');
    if (!xmlResp.ok) throw new Error(`so101.xml HTTP ${xmlResp.status}`);
    const xmlText = await xmlResp.text();
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

    const matSpecs = new Map();
    doc.querySelectorAll('asset > material').forEach(el => {
      const name = el.getAttribute('name');
      const rgba = parseVec(el.getAttribute('rgba'), [0.95, 0.78, 0.19, 1]);
      matSpecs.set(name, rgba);
    });

    const meshFiles = new Map();
    doc.querySelectorAll('asset > mesh').forEach(el => {
      const file = el.getAttribute('file');
      if (!file) return;
      const name = el.getAttribute('name') || file.replace(/\.[^.]+$/, '');
      meshFiles.set(name, file);
    });

    const stlLoader = new STLLoader();
    const uniqueFiles = [...new Set(meshFiles.values())];
    const loadedEntries = await Promise.all(
      uniqueFiles.map(async file => [file, await stlLoader.loadAsync(SO101_ROOT + 'assets/' + file)])
    );
    const geomByFile = new Map(loadedEntries);

    const matYellowPLA = new THREE.MeshStandardMaterial({ color: 0xf5c831, roughness: 0.38, metalness: 0.06 });
    const matDarkServo = new THREE.MeshStandardMaterial({ color: 0x202731, roughness: 0.36, metalness: 0.52 });
    const matMetalPin  = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.78 });

    function pickSO101Material(matName, meshName) {
      const lower = `${matName || ''} ${meshName || ''}`.toLowerCase();
      if (lower.includes('sts3215') || lower.includes('motor') || lower.includes('horn') || lower.includes('servo')) {
        return matDarkServo;
      }
      if (lower.includes('metal') || lower.includes('screw')) return matMetalPin;
      const rgba = matSpecs.get(matName);
      if (rgba) {
        const lum = 0.299 * rgba[0] + 0.587 * rgba[1] + 0.114 * rgba[2];
        if (lum < 0.25) return matDarkServo;
        if (rgba[0] > 0.7 && rgba[1] > 0.5) return matYellowPLA;
      }
      return matYellowPLA;
    }

    // MuJoCo Z-up -> Three.js Y-up
    const mjRoot = new THREE.Group();
    mjRoot.rotation.x = -Math.PI / 2;
    so101Container.add(mjRoot);

    function buildBody(bodyEl, parentGroup) {
      const g = new THREE.Group();
      g.name = bodyEl.getAttribute('name') || '';
      const pos = parseVec(bodyEl.getAttribute('pos'), [0, 0, 0]);
      const quat = parseVec(bodyEl.getAttribute('quat'), [1, 0, 0, 0]);
      g.position.set(pos[0], pos[1], pos[2]);
      g.quaternion.set(quat[1], quat[2], quat[3], quat[0]).normalize();
      parentGroup.add(g);

      for (const child of bodyEl.children) {
        if (child.tagName === 'joint') {
          const jName = child.getAttribute('name');
          const axis = new THREE.Vector3(...parseVec(child.getAttribute('axis'), [0, 0, 1])).normalize();
          const rangeStr = child.getAttribute('range');
          const range = rangeStr ? parseVec(rangeStr, [-3.14, 3.14]) : [-3.14, 3.14];
          if (jName) {
            so101State.joints.set(jName, { group: g, axis, baseQuat: g.quaternion.clone(), range });
          }
        } else if (child.tagName === 'geom') {
          const cls = child.getAttribute('class') || '';
          if (cls === 'collision') continue;
          const meshName = child.getAttribute('mesh');
          if (!meshName) continue;
          const file = meshFiles.get(meshName);
          const geo = file ? geomByFile.get(file) : null;
          if (!geo) continue;
          const mat = pickSO101Material(child.getAttribute('material'), meshName);
          const m = new THREE.Mesh(geo, mat);
          const gPos = parseVec(child.getAttribute('pos'), [0, 0, 0]);
          const gQuat = parseVec(child.getAttribute('quat'), [1, 0, 0, 0]);
          m.position.set(gPos[0], gPos[1], gPos[2]);
          m.quaternion.set(gQuat[1], gQuat[2], gQuat[3], gQuat[0]).normalize();
          m.castShadow = true;
          m.receiveShadow = true;
          g.add(m);
        } else if (child.tagName === 'body') {
          buildBody(child, g);
        }
      }

      if (g.name === 'gripper' || g.name === 'gripperframe') {
        const tip = new THREE.Object3D();
        tip.position.set(0, -0.008, -0.088);
        g.add(tip);
        so101State.gripperTip = tip;
      }
    }

    const worldbody = doc.querySelector('worldbody');
    if (worldbody) {
      for (const child of worldbody.children) {
        if (child.tagName === 'body') buildBody(child, mjRoot);
      }
    }

    if (!so101State.gripperTip) {
      const wf = so101State.joints.get('wrist_roll') || so101State.joints.get('wrist_flex');
      if (wf) {
        const tip = new THREE.Object3D();
        tip.position.set(0, 0, -0.09);
        wf.group.add(tip);
        so101State.gripperTip = tip;
      }
    }

    mjRoot.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mjRoot);
    if (Number.isFinite(box.min.y)) {
      mjRoot.position.y = -box.min.y;
    }

    so101State.loaded = true;
    applySO101Joints(so101State.q);
    if (simDot) simDot.classList.add('live');
    if (simHud) simHud.textContent = 'LIVE · SO-101 6-DOF';
    if (statusEl) statusEl.textContent = '官方 SO-101 STL 已就緒 · 按「執行世界模型規劃」或切換架構開始比較';
  } catch (err) {
    console.error('[SO-101] load error:', err);
    if (simHud) simHud.textContent = 'ERROR · SO-101';
    if (statusEl) statusEl.textContent = 'SO-101 STL 載入失敗：' + err.message;
  } finally {
    so101State.loading = false;
  }
}

// =========================================================================
// 3D Candidate Rollout Trajectories (NVIDIA Cosmos + V-JEPA 2 Planned Arc)
// =========================================================================
const cosmosGroup = new THREE.Group();
cosmosGroup.visible = false;
scene.add(cosmosGroup);

const vjepaArcGroup = new THREE.Group();
scene.add(vjepaArcGroup);

const rolloutVisuals = {
  A: { curve: null, group: new THREE.Group(), pulse: null, impact: null, tubeMat: null, lineMat: null, label: null },
  B: { curve: null, group: new THREE.Group(), pulse: null, impact: null, tubeMat: null, lineMat: null, label: null },
  C: { curve: null, group: new THREE.Group(), pulse: null, impact: null, tubeMat: null, lineMat: null, label: null }
};
cosmosGroup.add(rolloutVisuals.A.group, rolloutVisuals.B.group, rolloutVisuals.C.group);

function makeBadgeSprite(text, strokeHex, bgHex = 'rgba(7, 12, 20, 0.88)') {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 68;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = bgHex;
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = 3.5;
  const r = 14, x = 6, y = 8, w = c.width - 12, h = c.height - 16;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = strokeHex;
  ctx.beginPath();
  ctx.arc(24, c.height / 2, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#eef4f8';
  ctx.font = 'bold 21px "Noto Sans TC", "JetBrains Mono", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 38, c.height / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.22, 0.041, 1);
  sprite.renderOrder = 22;
  return sprite;
}

function disposeGroupChildren(grp) {
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) {
      if (ch.material.map) ch.material.map.dispose();
      ch.material.dispose();
    }
  }
}

function computeCosmosScores() {
  const pylonTopY = 0.165 * state.pylonHeightScale;
  const zDist = Math.abs(state.pylonZ - 0.03);

  // At default (pylonZ=0.03, pylonHeightScale=1.0), exact canonical scores: A=88% coll, B=96% goal, C=84% goal
  const collA = clamp(Math.round(88 - zDist * 420 + (state.pylonHeightScale - 1.0) * 24), 22, 97);
  const physA = clamp(Math.round(74 - (collA - 88) * 0.35), 48, 86);
  const goalA = clamp(Math.round(102 - collA), 6, 78);

  const clearanceB = 0.255 - pylonTopY;
  const collB = clamp(Math.round(4 + Math.max(0, 0.08 - clearanceB) * 140), 2, 18);
  const physB = clamp(Math.round(97 - Math.max(0, state.pylonHeightScale - 1.0) * 6), 90, 99);
  const goalB = clamp(Math.round(96 - (collB - 4) * 0.6), 86, 98);

  const collC = clamp(Math.round(19 + Math.max(0, state.pylonZ - 0.03) * 120), 10, 38);
  const physC = clamp(Math.round(89 - Math.abs(state.pylonZ - 0.03) * 35), 78, 93);
  const goalC = clamp(Math.round(84 - (collC - 19) * 0.5), 68, 90);

  state.scores.A = { phys: physA, coll: collA, goal: goalA };
  state.scores.B = { phys: physB, coll: collB, goal: goalB };
  state.scores.C = { phys: physC, coll: collC, goal: goalC };
}

function updateScorecardDOM() {
  for (const key of ['A', 'B', 'C']) {
    const s = state.scores[key];
    const physEl = $(`phys-${key}`);
    const collEl = $(`coll-${key}`);
    const goalEl = $(`goal-${key}`);
    if (physEl) physEl.textContent = `${s.phys}%`;
    if (collEl) collEl.textContent = `${s.coll}%`;
    if (goalEl) goalEl.textContent = `${s.goal}%`;
    const bp = $(`bar-phys-${key}`);
    const bc = $(`bar-coll-${key}`);
    const bg = $(`bar-goal-${key}`);
    if (bp) bp.style.width = `${s.phys}%`;
    if (bc) bc.style.width = `${s.coll}%`;
    if (bg) bg.style.width = `${s.goal}%`;
  }
  const pillA = $('pill-A');
  const pillB = $('pill-B');
  const pillC = $('pill-C');
  if (pillA) pillA.textContent = `${state.scores.A.coll}% 碰撞`;
  if (pillB) pillB.textContent = `${state.scores.B.goal}% SELECTED`;
  if (pillC) pillC.textContent = `${state.scores.C.goal}% 備選`;

  if (state.mode === 'cosmos' && mScore) {
    mScore.textContent = `Goal ${state.scores.B.goal}% · Risk ${state.scores.B.coll}%`;
  }
}

function rebuildTrajectories() {
  computeCosmosScores();
  updateScorecardDOM();

  const start = new THREE.Vector3(CUBE_HOME.x, 0.045, CUBE_HOME.z);
  const end = new THREE.Vector3(TARGET_POS.x, 0.045, TARGET_POS.z);
  const arcPeakY = Math.max(0.245, 0.165 * state.pylonHeightScale + 0.085);

  const specs = {
    A: {
      pts: [
        start,
        new THREE.Vector3(0.215, 0.085, -0.02),
        new THREE.Vector3(state.pylonX, 0.095, state.pylonZ),
        new THREE.Vector3(0.20, 0.082, 0.09),
        end
      ],
      color: 0xf87171,
      hex: '#f87171',
      dashed: true,
      tubeR: 0.0028,
      tubeOpacity: 0.28,
      labelText: `Future A: 直衝 ${state.scores.A.coll}% 碰撞`,
      labelPos: new THREE.Vector3(state.pylonX - 0.01, 0.115, state.pylonZ - 0.01)
    },
    B: {
      pts: [
        start,
        new THREE.Vector3(0.205, arcPeakY * 0.72, -0.03),
        new THREE.Vector3(0.195, arcPeakY, state.pylonZ),
        new THREE.Vector3(0.19, arcPeakY * 0.72, 0.095),
        end
      ],
      color: 0xa9ec70,
      hex: '#a9ec70',
      dashed: false,
      tubeR: 0.0046,
      tubeOpacity: 0.82,
      labelText: `Future B: 高弧安全 ${state.scores.B.goal}%`,
      labelPos: new THREE.Vector3(0.195, arcPeakY + 0.045, state.pylonZ)
    },
    C: {
      pts: [
        start,
        new THREE.Vector3(0.285, 0.10, -0.03),
        new THREE.Vector3(0.325, 0.12, state.pylonZ),
        new THREE.Vector3(0.275, 0.10, 0.10),
        end
      ],
      color: 0x38bdf8,
      hex: '#38bdf8',
      dashed: true,
      tubeR: 0.0030,
      tubeOpacity: 0.34,
      labelText: `Future C: 側繞 ${state.scores.C.goal}%`,
      labelPos: new THREE.Vector3(0.33, 0.165, state.pylonZ)
    }
  };

  for (const key of ['A', 'B', 'C']) {
    const sp = specs[key];
    const rv = rolloutVisuals[key];
    disposeGroupChildren(rv.group);

    const curve = new THREE.CatmullRomCurve3(sp.pts);
    rv.curve = curve;
    const sampled = curve.getPoints(56);

    // Line (dashed for A/C, solid bright for B)
    const lineGeo = new THREE.BufferGeometry().setFromPoints(sampled);
    const lineMat = sp.dashed
      ? new THREE.LineDashedMaterial({ color: sp.color, dashSize: 0.018, gapSize: 0.012, transparent: true, opacity: 0.95 })
      : new THREE.LineBasicMaterial({ color: 0xeaffd0, transparent: true, opacity: 0.98 });
    const line = new THREE.Line(lineGeo, lineMat);
    if (sp.dashed) line.computeLineDistances();
    rv.lineMat = lineMat;
    rv.group.add(line);

    // Glowing translucent tube
    const tubeGeo = new THREE.TubeGeometry(curve, 52, sp.tubeR, 10, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: sp.color,
      transparent: true,
      opacity: sp.tubeOpacity
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    rv.tubeMat = tubeMat;
    rv.group.add(tube);

    // Animated Rollout Pulse Orb (ghost end-effector preview)
    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(key === 'B' ? 0.015 : 0.012, 16, 12),
      new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.95 })
    );
    pulse.position.copy(start);
    pulse.visible = false;
    rv.pulse = pulse;
    rv.group.add(pulse);

    // Impact warning ring for Future A
    if (key === 'A') {
      const impact = new THREE.Mesh(
        new THREE.RingGeometry(0.016, 0.026, 24),
        new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
      );
      impact.position.set(state.pylonX, 0.095, state.pylonZ);
      impact.lookAt(camera.position);
      rv.impact = impact;
      rv.group.add(impact);
    }

    // Floating 3D Badge Label
    const label = makeBadgeSprite(sp.labelText, sp.hex);
    label.position.copy(sp.labelPos);
    rv.label = label;
    rv.group.add(label);
  }

  // Also rebuild V-JEPA 2 sleek planned arc (cyan)
  disposeGroupChildren(vjepaArcGroup);
  const vjCurve = new THREE.CatmullRomCurve3(specs.B.pts);
  const vjTube = new THREE.Mesh(
    new THREE.TubeGeometry(vjCurve, 48, 0.0028, 8, false),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
  );
  const vjLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(vjCurve.getPoints(48)),
    new THREE.LineDashedMaterial({ color: 0x7dd3fc, dashSize: 0.016, gapSize: 0.010, transparent: true, opacity: 0.85 })
  );
  vjLine.computeLineDistances();
  vjepaArcGroup.add(vjTube, vjLine);
  vjepaArcGroup.visible = state.mode === 'vjepa';
}

function updateCosmosHighlight() {
  const focus = state.focusedFuture;
  for (const key of ['A', 'B', 'C']) {
    const rv = rolloutVisuals[key];
    if (!rv.tubeMat || !rv.lineMat) continue;
    const isSel = key === 'B';
    if (focus) {
      const active = focus === key;
      rv.tubeMat.opacity = active ? 0.88 : 0.14;
      rv.lineMat.opacity = active ? 1.0 : 0.25;
      if (rv.label) rv.label.material.opacity = active ? 1.0 : 0.35;
    } else if (state.running && state.phase >= 2) {
      // Lock onto Future B when selected
      rv.tubeMat.opacity = isSel ? 0.92 : 0.14;
      rv.lineMat.opacity = isSel ? 1.0 : 0.28;
      if (rv.label) rv.label.material.opacity = isSel ? 1.0 : 0.38;
    } else {
      rv.tubeMat.opacity = isSel ? 0.82 : (key === 'C' ? 0.34 : 0.28);
      rv.lineMat.opacity = 0.95;
      if (rv.label) rv.label.material.opacity = 1.0;
    }
  }
}

// =========================================================================
// SO-101 High-Arc Pick-and-Place Keyframes (clears movable obstacle pylon)
// =========================================================================
function getSO101ExecutionKeyframes() {
  const liftBoost = clamp((state.pylonHeightScale - 1.0) * 0.26, -0.1, 0.12);
  return [
    { t: 0.00, q: [ 0.00, -0.25,  0.45,  0.55, 0.0, 0.95], grip: false },
    { t: 0.18, q: [ 0.42,  0.18,  0.22,  0.75, 0.0, 0.95], grip: false },
    { t: 0.34, q: [ 0.42,  0.58, -0.05,  0.88, 0.0, 0.95], grip: false },
    { t: 0.44, q: [ 0.42,  0.58, -0.05,  0.88, 0.0, 0.20], grip: true  },
    // High safe arc clearing the obstacle pylon (Future B / AC-JEPA optimal)
    { t: 0.62, q: [-0.08, -0.22 - liftBoost, 0.20, 0.68, 0.0, 0.20], grip: true  },
    { t: 0.80, q: [-0.66,  0.46,  0.02,  0.85, 0.0, 0.20], grip: true  },
    { t: 0.90, q: [-0.66,  0.46,  0.02,  0.85, 0.0, 0.95], grip: false },
    { t: 1.00, q: [-0.40, -0.18,  0.40,  0.58, 0.0, 0.95], grip: false }
  ];
}

const _tipWorld = new THREE.Vector3();
function stepSO101Execution(execU) {
  const kfs = getSO101ExecutionKeyframes();
  let k0 = kfs[0];
  let k1 = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (execU >= kfs[i].t && execU <= kfs[i + 1].t) {
      k0 = kfs[i];
      k1 = kfs[i + 1];
      break;
    }
  }
  const segT = k1.t > k0.t ? smoothstep((execU - k0.t) / (k1.t - k0.t)) : 1;
  for (let j = 0; j < 6; j++) {
    so101State.q[j] = lerp(k0.q[j], k1.q[j], segT);
  }
  if (so101State.loaded) applySO101Joints(so101State.q);

  if (k0.grip && k1.grip && so101State.gripperTip) {
    so101Container.updateWorldMatrix(true, true);
    so101State.gripperTip.getWorldPosition(_tipWorld);
    orangeCube.position.set(_tipWorld.x, Math.max(0.008, _tipWorld.y - 0.018), _tipWorld.z);
  } else if (execU >= 0.88) {
    orangeCube.position.set(TARGET_POS.x, 0.005, TARGET_POS.z);
  }
}

// =========================================================================
// Mode 1: 2D Latent Embedding & CEM Energy Landscape (#latent-canvas)
// =========================================================================
// Deterministic pseudo-random helper for smooth CEM particles
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function drawLatentCanvas(now) {
  if (!latentCtx || !latentCanvas || state.mode !== 'vjepa') return;
  const w = latentCanvas.width;
  const h = latentCanvas.height;
  const ctx = latentCtx;

  ctx.clearRect(0, 0, w, h);

  // Dark scientific backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#070d16');
  bgGrad.addColorStop(1, '#0b1524');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle coordinate grid
  ctx.strokeStyle = 'rgba(148, 184, 209, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 32; y < h; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Key latent coordinates
  const z0 = { x: w * 0.14, y: h * 0.66 };
  const zGoal = { x: w * 0.81, y: h * 0.34 };

  // Energy Landscape Contours centered at z_goal: E(z) = ||z - z_goal||
  const maxR = Math.min(w, h) * 0.72;
  for (let i = 7; i >= 1; i--) {
    const r = (i / 7) * maxR;
    ctx.beginPath();
    ctx.ellipse(zGoal.x, zGoal.y, r * 1.18, r * 0.78, -0.22, 0, Math.PI * 2);
    const alpha = 0.03 + (8 - i) * 0.022;
    ctx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
    ctx.fill();
    ctx.strokeStyle = i <= 2 ? 'rgba(169, 236, 112, 0.28)' : 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // CEM convergence factor (0 -> 1 during CEM phase, or gently pulsing when idle)
  const tSec = now * 0.001;
  let cemProgress = 0.25;
  if (state.running) {
    if (state.phase === 0) cemProgress = 0.12;
    else if (state.phase === 1) cemProgress = clamp((state.runProgress - 0.14) / 0.28, 0, 1);
    else cemProgress = 1.0;
  } else {
    cemProgress = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * 0.9));
  }
  const cemIter = Math.round(cemProgress * 24);
  state.cemIter = cemIter;
  if (cemIterReadout) {
    cemIterReadout.textContent = `CEM Iter: ${cemIter} / 24`;
  }

  // 1) Pixel-Space Predictor (explodes under distractors!)
  const pixelChaos = state.distractorOn ? 1.0 : 0.12;
  const pixelSamples = 14;
  ctx.save();
  for (let s = 0; s < pixelSamples; s++) {
    const spread = pixelChaos * (56 + 48 * hash01(s + 3));
    const jitterX = Math.sin(tSec * (3.8 + s * 0.4) + s * 2.1) * spread;
    const jitterY = Math.cos(tSec * (4.3 + s * 0.35) + s * 1.7) * spread;
    const endX = state.distractorOn
      ? clamp(w * 0.48 + jitterX * 1.45, 24, w - 24)
      : lerp(z0.x, zGoal.x, 0.88) + jitterX * 0.6;
    const endY = state.distractorOn
      ? clamp(h * 0.52 + jitterY * 1.25, 20, h - 20)
      : lerp(z0.y, zGoal.y, 0.88) + jitterY * 0.6;

    ctx.strokeStyle = state.distractorOn ? 'rgba(248, 113, 113, 0.42)' : 'rgba(248, 113, 113, 0.22)';
    ctx.lineWidth = state.distractorOn ? 1.4 : 1.1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(z0.x, z0.y);
    ctx.quadraticCurveTo(
      (z0.x + endX) * 0.5 + jitterX * 0.6,
      (z0.y + endY) * 0.5 - jitterY * 0.7,
      endX,
      endY
    );
    ctx.stroke();

    ctx.fillStyle = state.distractorOn ? 'rgba(248, 113, 113, 0.85)' : 'rgba(248, 113, 113, 0.48)';
    ctx.beginPath();
    ctx.arc(endX, endY, state.distractorOn ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2) AC-JEPA CEM Candidate Rollouts (converging tightly onto z_goal)
  const cemCount = 16;
  const stdDev = lerp(68, 5.5, smoothstep(cemProgress)) + (state.distractorOn ? 2.8 : 0);
  ctx.save();
  for (let i = 0; i < cemCount; i++) {
    const a = (i / cemCount) * Math.PI * 2 + tSec * 0.5;
    const rad = (0.35 + 0.65 * hash01(i * 7 + 11)) * stdDev;
    const px = zGoal.x + Math.cos(a) * rad * 1.2;
    const py = zGoal.y + Math.sin(a) * rad * 0.85;
    const ctrlX = lerp(z0.x, px, 0.52) + Math.sin(i + tSec) * (stdDev * 0.25);
    const ctrlY = lerp(z0.y, py, 0.45) - 24 - (1 - cemProgress) * 18;

    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.18 + 0.25 * cemProgress).toFixed(2)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(z0.x, z0.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, px, py);
    ctx.stroke();

    ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.beginPath();
    ctx.arc(px, py, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3) AC-JEPA Optimal Mean Trajectory (bright glowing cyan -> lime)
  const optGrad = ctx.createLinearGradient(z0.x, z0.y, zGoal.x, zGoal.y);
  optGrad.addColorStop(0, '#38bdf8');
  optGrad.addColorStop(0.55, '#a855f7');
  optGrad.addColorStop(1, '#a9ec70');

  ctx.save();
  ctx.strokeStyle = optGrad;
  ctx.lineWidth = 3.2;
  ctx.shadowColor = 'rgba(169, 236, 112, 0.55)';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(z0.x, z0.y);
  ctx.quadraticCurveTo(w * 0.46, h * 0.26, zGoal.x, zGoal.y);
  ctx.stroke();
  ctx.restore();

  // Active execution dot along optimal latent curve
  const dotU = state.running && state.phase === 3
    ? clamp((state.runProgress - 0.50) / 0.50, 0, 1)
    : cemProgress;
  const inv = 1 - dotU;
  const dx = inv * inv * z0.x + 2 * inv * dotU * (w * 0.46) + dotU * dotU * zGoal.x;
  const dy = inv * inv * z0.y + 2 * inv * dotU * (h * 0.26) + dotU * dotU * zGoal.y;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(dx, dy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Start z_0 and Goal z_goal markers
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(z0.x, z0.y, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eef4f8';
  ctx.font = '600 11.5px "JetBrains Mono", monospace';
  ctx.fillText('z_0 = Enc(o_0)', z0.x - 14, z0.y + 22);

  ctx.fillStyle = '#a9ec70';
  ctx.beginPath();
  ctx.arc(zGoal.x, zGoal.y, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(169, 236, 112, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(zGoal.x, zGoal.y, 13 + Math.sin(tSec * 4) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d9f99d';
  ctx.fillText('z_goal (argmin E)', zGoal.x - 54, zGoal.y - 18);

  // Top-left status tag inside canvas
  ctx.fillStyle = 'rgba(7, 11, 16, 0.78)';
  ctx.fillRect(10, 10, 268, 24);
  ctx.strokeStyle = state.distractorOn ? 'rgba(248, 113, 113, 0.5)' : 'rgba(56, 189, 248, 0.35)';
  ctx.strokeRect(10, 10, 268, 24);
  ctx.fillStyle = state.distractorOn ? '#fecaca' : '#bae6fd';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText(
    state.distractorOn ? 'STRESS TEST: Pixel MSE 崩潰 / JEPA 穩定' : 'LATENT SPACE: 2D PCA Projection',
    18,
    26
  );

  // Live MSE & JEPA Energy Telemetry Updates
  const pixelMse = state.distractorOn
    ? 4.65 + Math.sin(tSec * 7.3) * 0.78 + Math.cos(tSec * 11.1) * 0.42
    : 0.082 + Math.sin(tSec * 2.1) * 0.012;
  const jepaEnergy = lerp(0.42, 0.058, smoothstep(cemProgress)) + (state.distractorOn ? 0.014 : 0) + Math.sin(tSec * 3.1) * 0.005;

  if (pixelMseVal) pixelMseVal.textContent = pixelMse.toFixed(3);
  if (pixelMseBar) pixelMseBar.style.width = `${clamp((pixelMse / 6.0) * 100, 6, 100).toFixed(0)}%`;
  if (pixelMseBox) pixelMseBox.classList.toggle('is-alert', state.distractorOn);
  if (pixelMseTag) pixelMseTag.textContent = state.distractorOn ? '⚠ MSE 爆炸發散' : '乾淨畫面';

  if (jepaLossVal) jepaLossVal.textContent = jepaEnergy.toFixed(3);
  if (jepaLossBar) jepaLossBar.style.width = `${clamp((jepaEnergy / 0.6) * 100, 8, 95).toFixed(0)}%`;

  if (state.mode === 'vjepa' && mScore) {
    mScore.textContent = `E = ${jepaEnergy.toFixed(3)} · MSE ${pixelMse.toFixed(2)}`;
  }
}

// =========================================================================
// Transparent Scanline Noise Overlay (#noise-overlay)
// =========================================================================
function drawNoiseOverlay(now) {
  if (!noiseCtx || !noiseCanvas) return;
  const w = noiseCanvas.width;
  const h = noiseCanvas.height;
  noiseCtx.clearRect(0, 0, w, h);
  if (!state.distractorOn) return;

  const t = now * 0.001;
  // Subtle translucent horizontal scanlines
  noiseCtx.fillStyle = 'rgba(255, 255, 255, 0.032)';
  const offset = Math.floor((t * 90) % 6);
  for (let y = offset; y < h; y += 6) {
    noiseCtx.fillRect(0, y, w, 1.5);
  }

  // Occasional subtle RGB glitch bars
  for (let b = 0; b < 3; b++) {
    const gy = (hash01(Math.floor(t * 14) + b * 17) * h) | 0;
    const gh = 3 + ((hash01(b * 31 + Math.floor(t * 20)) * 10) | 0);
    noiseCtx.fillStyle = b === 0
      ? 'rgba(56, 189, 248, 0.08)'
      : b === 1
        ? 'rgba(244, 63, 94, 0.08)'
        : 'rgba(168, 85, 247, 0.07)';
    noiseCtx.fillRect(0, gy, w, gh);
  }

  // Sparse low-opacity static speckles (never blocks 3D WebGL view)
  for (let i = 0; i < 90; i++) {
    const sx = hash01(i * 13.7 + Math.floor(t * 30)) * w;
    const sy = hash01(i * 29.3 + Math.floor(t * 30)) * h;
    noiseCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(56,189,248,0.12)';
    noiseCtx.fillRect(sx, sy, 2, 2);
  }
}

// =========================================================================
// Mode Switching, Phase Pipeline UI & Controls
// =========================================================================
const PHASE_LABELS = {
  vjepa: [
    '視覺編碼 Encoder(o_t) 濾除背景雜訊',
    'AC-JEPA 潛在空間展開與 CEM 迭代',
    '鎖定 argmin ||z_pred - z_goal|| 動作序列',
    '驅動 SO-101 夾取橘色方塊並送達目標區'
  ],
  cosmos: [
    '場景狀態與障礙柱 3D 幾何對齊',
    '同步推演 3 條平行未來（A 直衝 / B 高弧 / C 側繞）',
    'Cosmos 物理評分卡擇優：鎖定 Future B (96%)',
    '驅動 SO-101 執行 Future B 高弧安全軌跡'
  ]
};

function renderPhaseUI(activeStep) {
  const labels = PHASE_LABELS[state.mode];
  for (let i = 0; i < 4; i++) {
    const tEl = $(`phase-t${i}`);
    if (tEl) tEl.textContent = labels[i];
  }
  document.querySelectorAll('#phase-list .phase-item').forEach((el, idx) => {
    el.classList.remove('is-active', 'is-done');
    if (activeStep > idx) el.classList.add('is-done');
    else if (activeStep === idx) el.classList.add('is-active');
  });
}

function setMode(mode) {
  if (mode !== 'vjepa' && mode !== 'cosmos') return;
  state.mode = mode;
  state.running = false;
  state.runProgress = 0;
  state.phase = -1;
  state.focusedFuture = null;

  document.querySelectorAll('.arch-btn').forEach(btn => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (vjepaDeck) vjepaDeck.hidden = mode !== 'vjepa';
  if (cosmosDeck) cosmosDeck.hidden = mode !== 'cosmos';

  cosmosGroup.visible = mode === 'cosmos';
  vjepaArcGroup.visible = mode === 'vjepa';

  for (const key of ['A', 'B', 'C']) {
    if (rolloutVisuals[key].pulse) rolloutVisuals[key].pulse.visible = false;
  }

  if (archHud) {
    archHud.textContent = mode === 'vjepa'
      ? 'META V-JEPA 2 · AC-JEPA'
      : 'NVIDIA COSMOS · 3× PARALLEL FUTURES';
    archHud.classList.toggle('cosmos', mode === 'cosmos');
  }
  if (modePill) {
    modePill.textContent = mode === 'vjepa' ? 'V-JEPA 2' : 'COSMOS';
    modePill.classList.toggle('cosmos', mode === 'cosmos');
  }
  if (mArch) mArch.textContent = mode === 'vjepa' ? 'Meta V-JEPA 2' : 'NVIDIA Cosmos';
  if (mPolicy) mPolicy.textContent = mode === 'vjepa' ? 'AC-JEPA CEM' : `Future B (${state.scores.B.goal}%)`;
  if (runBtn) {
    runBtn.textContent = mode === 'vjepa' ? '▶ 執行 AC-JEPA 潛在規劃' : '▶ 預演 3 平行宇宙並執行 Future B';
  }
  if (statusEl) {
    statusEl.textContent = mode === 'vjepa'
      ? 'Mode 1 (Meta V-JEPA 2)：可開啟背景干擾測試 Pixel MSE 崩潰與 AC-JEPA 抗干擾規劃'
      : 'Mode 2 (NVIDIA Cosmos)：3 條平行候選未來已顯示，點擊執行將同步預演並採納 Future B';
  }

  updateCosmosHighlight();
  updateScorecardDOM();
  renderPhaseUI(-1);
  resize();
}

function toggleDistractor(forceVal) {
  state.distractorOn = typeof forceVal === 'boolean' ? forceVal : !state.distractorOn;
  clutterGroup.visible = state.distractorOn;
  if (!state.distractorOn) {
    strobeLightA.intensity = 0;
    strobeLightB.intensity = 0;
  }
  if (distractorBtn) {
    distractorBtn.classList.toggle('is-on', state.distractorOn);
    distractorBtn.textContent = state.distractorOn
      ? '關閉背景干擾（閃爍＋雜物＋雜訊中）'
      : '開啟背景干擾：燈光閃爍＋雜物＋雜訊';
  }
  if (distractorHud) distractorHud.hidden = !state.distractorOn;
  if (mDist) mDist.textContent = state.distractorOn ? '開啟（強干擾）' : '關閉';
  if (statusEl) {
    statusEl.textContent = state.distractorOn
      ? '⚡ 背景干擾已開啟：Pixel-Space MSE 劇烈發散，AC-JEPA 潛在表徵維持穩定'
      : '背景干擾已關閉：恢復標準工作室光照環境';
  }
}

function startRun() {
  // Reset cube & arm before starting new rollout
  orangeCube.position.copy(CUBE_HOME);
  so101State.q = SO101_READY_Q.slice();
  if (so101State.loaded) applySO101Joints(so101State.q);

  state.running = true;
  state.runProgress = 0;
  state.phase = 0;
  state.focusedFuture = null;
  document.querySelectorAll('.future-card').forEach(c => c.classList.remove('is-focused'));

  if (simDot) simDot.classList.add('running');
  renderPhaseUI(0);
  updateCosmosHighlight();
  if (statusEl) {
    statusEl.textContent = state.mode === 'vjepa'
      ? 'V-JEPA 2 推演中：Encoder(o_t) 正在將畫面壓縮至抗干擾潛在空間…'
      : 'NVIDIA Cosmos 預演中：同步展開 Future A / B / C 三條平行宇宙軌跡…';
  }
}

function resetScene() {
  state.running = false;
  state.runProgress = 0;
  state.phase = -1;
  state.focusedFuture = null;
  state.pylonX = 0.215;
  state.pylonZ = 0.03;
  state.pylonHeightScale = 1.0;

  if (pylonZSlider) pylonZSlider.value = '0.03';
  if (pylonZVal) pylonZVal.textContent = '+0.03 m';
  if (pylonHSlider) pylonHSlider.value = '1.00';
  if (pylonHVal) pylonHVal.textContent = '1.00×';

  obstaclePylon.position.set(state.pylonX, 0, state.pylonZ);
  obstaclePylon.scale.set(1, 1, 1);

  orangeCube.position.copy(CUBE_HOME);
  so101State.q = SO101_READY_Q.slice();
  if (so101State.loaded) applySO101Joints(so101State.q);

  toggleDistractor(false);
  rebuildTrajectories();
  updateCosmosHighlight();
  renderPhaseUI(-1);

  document.querySelectorAll('.pylon-presets .mini-btn').forEach(b => {
    b.classList.toggle('is-active', b.dataset.pylon === 'center');
  });
  document.querySelectorAll('.future-card').forEach(c => c.classList.remove('is-focused'));
  if (simDot) simDot.classList.remove('running');
  animateCameraTo('iso');

  if (statusEl) statusEl.textContent = '場景已重置：橘色方塊、障礙柱與 SO-101 均已歸位';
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

// =========================================================================
// Event Listeners
// =========================================================================
document.querySelectorAll('.arch-btn').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

if (runBtn) runBtn.addEventListener('click', startRun);
if (distractorBtn) distractorBtn.addEventListener('click', () => toggleDistractor());
if (resetBtn) resetBtn.addEventListener('click', resetScene);

// Movable Obstacle Pylon Controls
function syncPylonFromState() {
  obstaclePylon.position.set(state.pylonX, 0, state.pylonZ);
  obstaclePylon.scale.set(1, state.pylonHeightScale, 1);
  if (pylonZSlider) pylonZSlider.value = String(state.pylonZ);
  if (pylonZVal) pylonZVal.textContent = `${state.pylonZ >= 0 ? '+' : ''}${state.pylonZ.toFixed(2)} m`;
  if (pylonHSlider) pylonHSlider.value = String(state.pylonHeightScale);
  if (pylonHVal) pylonHVal.textContent = `${state.pylonHeightScale.toFixed(2)}×`;
  rebuildTrajectories();
  updateCosmosHighlight();
}

if (pylonZSlider) {
  pylonZSlider.addEventListener('input', () => {
    state.pylonZ = parseFloat(pylonZSlider.value);
    document.querySelectorAll('.pylon-presets .mini-btn').forEach(b => b.classList.remove('is-active'));
    syncPylonFromState();
  });
}
if (pylonHSlider) {
  pylonHSlider.addEventListener('input', () => {
    state.pylonHeightScale = parseFloat(pylonHSlider.value);
    syncPylonFromState();
  });
}
document.querySelectorAll('.pylon-presets .mini-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.pylon;
    if (preset === 'center') { state.pylonX = 0.215; state.pylonZ = 0.03; state.pylonHeightScale = 1.0; }
    else if (preset === 'near') { state.pylonX = 0.165; state.pylonZ = 0.02; state.pylonHeightScale = 0.90; }
    else if (preset === 'offset') { state.pylonX = 0.235; state.pylonZ = 0.075; state.pylonHeightScale = 1.15; }
    document.querySelectorAll('.pylon-presets .mini-btn').forEach(b => b.classList.toggle('is-active', b === btn));
    syncPylonFromState();
  });
});

// Clickable Cosmos Scorecard Cards to focus a trajectory
document.querySelectorAll('.future-card').forEach(card => {
  card.addEventListener('click', () => {
    const key = card.dataset.future;
    state.focusedFuture = state.focusedFuture === key ? null : key;
    document.querySelectorAll('.future-card').forEach(c => {
      c.classList.toggle('is-focused', c.dataset.future === state.focusedFuture);
    });
    updateCosmosHighlight();
  });
});

// =========================================================================
// Resize Handling
// =========================================================================
function resize() {
  const parent = canvas.parentElement;
  if (parent) {
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (noiseCanvas) {
      noiseCanvas.width = w;
      noiseCanvas.height = h;
    }
  }
  if (latentCanvas && latentCanvas.parentElement && state.mode === 'vjepa') {
    const lw = Math.max(320, latentCanvas.parentElement.clientWidth);
    if (latentCanvas.width !== lw) {
      latentCanvas.width = lw;
      latentCanvas.height = 250;
    }
  }
}
window.addEventListener('resize', resize);

// =========================================================================
// Main Animation Loop
// =========================================================================
let prevTime = 0;

function tick(now) {
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;
  const tSec = now * 0.001;

  // Smooth camera animation
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Subtle target zone & pylon beacon pulse
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 3.6);
  tzOuterRingMat.opacity = 0.65 + 0.30 * pulse;
  tzInnerRing.scale.setScalar(0.92 + 0.14 * pulse);
  pylonBeaconMat.emissiveIntensity = 0.6 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * 6.0));

  // Keep Future A impact ring facing camera
  if (rolloutVisuals.A.impact) {
    rolloutVisuals.A.impact.lookAt(camera.position);
    rolloutVisuals.A.impact.scale.setScalar(0.88 + 0.25 * (0.5 + 0.5 * Math.sin(tSec * 7.5)));
  }

  // Distractor Effects (Strobe lights + Floating clutter)
  if (state.distractorOn) {
    const hueA = (tSec * 1.4) % 1;
    const hueB = (tSec * 1.9 + 0.5) % 1;
    strobeLightA.color.setHSL(hueA, 0.95, 0.55);
    strobeLightB.color.setHSL(hueB, 0.95, 0.55);
    strobeLightA.intensity = 1.6 + 2.4 * Math.abs(Math.sin(tSec * 13.5));
    strobeLightB.intensity = 1.5 + 2.2 * Math.abs(Math.cos(tSec * 11.2));

    for (const item of clutterItems) {
      const a = item.angle + tSec * item.speed;
      item.mesh.position.set(
        0.08 + Math.cos(a) * item.radius,
        item.baseY + Math.sin(tSec * item.bobFreq + item.phase) * 0.045,
        0.02 + Math.sin(a) * item.radius
      );
      item.mesh.rotation.x += dt * 1.6;
      item.mesh.rotation.y += dt * 2.1;
    }
  }

  // Active Rollout / Planning Execution State Machine
  if (state.running) {
    state.runProgress += dt / state.runDuration;
    const p = state.runProgress;

    if (p < 0.14) {
      if (state.phase !== 0) {
        state.phase = 0;
        renderPhaseUI(0);
      }
    } else if (p < 0.42) {
      if (state.phase !== 1) {
        state.phase = 1;
        renderPhaseUI(1);
        if (statusEl) {
          statusEl.textContent = state.mode === 'vjepa'
            ? 'AC-JEPA CEM 迭代中：候選動作序列在潛在能量地形快速收斂至 z_goal…'
            : 'NVIDIA Cosmos 平行宇宙預演中：Future A 觸發碰撞警告，Future B/C 持續展開…';
        }
      }
      // Cosmos parallel 3-future preview sweep
      if (state.mode === 'cosmos') {
        const previewU = clamp((p - 0.14) / 0.28, 0, 1);
        for (const key of ['A', 'B', 'C']) {
          const rv = rolloutVisuals[key];
          if (!rv.curve || !rv.pulse) continue;
          rv.pulse.visible = true;
          // Future A stalls at obstacle collision point (~0.52 along curve)
          const u = key === 'A' ? Math.min(0.52, previewU * 1.15) : previewU;
          rv.pulse.position.copy(rv.curve.getPoint(u));
        }
      }
    } else if (p < 0.50) {
      if (state.phase !== 2) {
        state.phase = 2;
        renderPhaseUI(2);
        updateCosmosHighlight();
        if (statusEl) {
          statusEl.textContent = state.mode === 'vjepa'
            ? 'AC-JEPA 已鎖定 argmin ||z_pred - z_goal|| 最優動作序列，準備驅動 SO-101…'
            : `Cosmos 評分卡完成：擇優鎖定 Future B 高弧安全軌跡（目標達成率 ${state.scores.B.goal}%）`;
        }
      }
    } else if (p < 1.0) {
      if (state.phase !== 3) {
        state.phase = 3;
        renderPhaseUI(3);
        for (const key of ['A', 'B', 'C']) {
          if (rolloutVisuals[key].pulse) rolloutVisuals[key].pulse.visible = false;
        }
        if (statusEl) {
          statusEl.textContent = state.mode === 'vjepa'
            ? 'SO-101 實體執行中（AC-JEPA 閉迴路控制，無視背景干擾）…'
            : 'SO-101 實體執行中（依 Future B 高弧安全軌跡越過障礙柱）…';
        }
      }
      const execU = clamp((p - 0.50) / 0.50, 0, 1);
      stepSO101Execution(execU);
    } else {
      state.running = false;
      state.runProgress = 1;
      state.phase = 4;
      stepSO101Execution(1.0);
      renderPhaseUI(4);
      if (simDot) simDot.classList.remove('running');
      if (statusEl) {
        statusEl.textContent = state.mode === 'vjepa'
          ? '✓ V-JEPA 2 任務完成：橘色方塊已精準送達目標區（即使開啟背景干擾亦穩定收斂）'
          : `✓ NVIDIA Cosmos 任務完成：Future B 高弧安全軌跡成功越過障礙柱（評分 ${state.scores.B.goal}%）`;
      }
    }
  }

  // Draw 2D Canvases
  drawNoiseOverlay(now);
  drawLatentCanvas(now);

  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

// =========================================================================
// Initialize
// =========================================================================
rebuildTrajectories();
setMode('vjepa');
resize();
loadSO101();
requestAnimationFrame(tick);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
