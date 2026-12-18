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
const archCanvas = $('arch-canvas');
const archCtx = archCanvas ? archCanvas.getContext('2d') : null;
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const stageHud = $('stage-hud');
const meshHud = $('mesh-hud');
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

// --- Official Google DeepMind MuJoCo Menagerie Sources ---
const MENAGERIE_BASE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/';

const ROBOT_CONFIG = {
  atlas: {
    name: 'Boston Dynamics · Electric Atlas',
    archName: 'Whole-Body MPC (G1 開源結構演示)',
    consoleTitle: 'Electric Atlas · Whole-Body MPC',
    pill: 'WHOLE-BODY MPC',
    pillClass: '',
    hudLabel: 'UNITREE G1 · Whole-Body MPC 概念示意',
    telemetryTag: 'WHOLE-BODY MPC',
    archBadge: '500 Hz WB-MPC（示意）',
    accentHex: 0x38bdf8,
    accentCss: '#38bdf8',
    hzText: '500 Hz',
    vtK1: 'TORQUE',
    vtK2: 'ANG MOM',
    menagerie: {
      folder: 'unitree_g1',
      xml: 'g1.xml',
      rootBody: 'pelvis',
      baseZ: 0.793,
      dof: 29
    },
    metricsMeta: [
      ['Peak Joint Torque', 'Hip / Waist Actuator'],
      ['Angular Momentum', 'Centroidal Balance'],
      ['ZMP Stability Margin', 'Support Polygon'],
      ['Control Loop', '2.0 ms QP Solve']
    ],
    tasks: [
      { id: 'dynamic_squat', label: '1. 動態深蹲與全身平衡 (MPC)', tag: 'WB-MPC' },
      { id: 'box_transfer', label: '2. 工業料箱搬運 (Box Transfer)', tag: 'WAIST+ARM' },
      { id: 'push_recovery', label: '3. 外力推擠抗干擾 (ZMP)', tag: 'BALANCE' }
    ],
    cameras: {
      iso:   { pos: [1.85, 1.48, 2.10], target: [0.0, 0.72, 0.0] },
      front: { pos: [0.04, 1.05, 2.45], target: [0.0, 0.72, 0.0] },
      side:  { pos: [2.45, 1.05, 0.04], target: [0.0, 0.72, 0.0] },
      top:   { pos: [0.04, 3.45, 0.45], target: [0.0, 0.55, 0.0] }
    }
  },
  figure: {
    name: 'Figure AI · Figure 02 × Helix',
    archName: 'Helix S2+S1 VLA (Apollo 開源結構演示)',
    consoleTitle: 'Figure 02 · Helix VLA',
    pill: 'S2 7Hz + S1 200Hz',
    pillClass: 'figure',
    hudLabel: 'APOLLO · Helix S2+S1 VLA',
    telemetryTag: 'DUAL-SYSTEM VLA',
    archBadge: 'S2 7Hz → S1 200Hz',
    accentHex: 0xa855f7,
    accentCss: '#a855f7',
    hzText: '7 + 200 Hz',
    vtK1: 'S2 LATENT',
    vtK2: 'S1 ACTION',
    menagerie: {
      folder: 'apptronik_apollo',
      xml: 'apptronik_apollo.xml',
      rootBody: 'base_link',
      baseZ: 1.016,
      dof: 32
    },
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
      iso:   { pos: [2.10, 1.88, 2.45], target: [0.0, 0.98, 0.24] },
      front: { pos: [0.0, 1.48, 2.85], target: [0.0, 0.98, 0.22] },
      side:  { pos: [2.85, 1.42, 0.35], target: [0.0, 0.98, 0.24] },
      top:   { pos: [0.0, 3.75, 0.72], target: [0.0, 0.78, 0.32] }
    }
  },
  optimus: {
    name: 'Tesla AI · Optimus Gen 2',
    archName: 'E2E Vision NN (H1 開源結構演示)',
    consoleTitle: 'Optimus Gen 2 · E2E Vision NN',
    pill: 'E2E NEURAL NET',
    pillClass: 'optimus',
    hudLabel: 'UNITREE H1 · 100 Hz E2E Vision',
    telemetryTag: 'VISION-TO-ACTION',
    archBadge: '100 Hz E2E NN',
    accentHex: 0xf43f5e,
    accentCss: '#f43f5e',
    hzText: '100 Hz',
    vtK1: 'OCCUPANCY',
    vtK2: 'POLICY',
    menagerie: {
      folder: 'unitree_h1',
      xml: 'h1.xml',
      rootBody: 'pelvis',
      baseZ: 1.06,
      dof: 19
    },
    metricsMeta: [
      ['Occupancy Voxels', 'Multi-Cam 3D Grid'],
      ['E2E Policy Latency', 'Vision-to-Action NN'],
      ['End-Effector Task', '4680 Cell / Bipedal'],
      ['Whole-Body Control', '19-DoF Smooth Actuation']
    ],
    tasks: [
      { id: 'battery_sort', label: '1. 4680 電池分揀 (E2E Vision)', tag: 'OCCUPANCY' },
      { id: 'bipedal_walk', label: '2. 雙足流暢行走', tag: 'HUMAN GAIT' }
    ],
    cameras: {
      iso:   { pos: [2.15, 1.86, 2.55], target: [0.0, 1.00, 0.18] },
      front: { pos: [0.0, 1.46, 2.95], target: [0.0, 1.00, 0.16] },
      side:  { pos: [2.95, 1.42, 0.20], target: [0.0, 1.00, 0.16] },
      top:   { pos: [0.0, 3.90, 0.65], target: [0.0, 0.75, 0.20] }
    }
  }
};

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080d16);
scene.fog = new THREE.FogExp2(0x080d16, 0.08);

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
renderer.toneMappingExposure = 1.18;

// Studio IBL Environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.85;
pmrem.dispose();

let camAnim = null;
let currentView = 'iso';

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...ROBOT_CONFIG.atlas.cameras.iso.target);
orbit.minDistance = 0.85;
orbit.maxDistance = 6.8;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });
orbit.update();

// Studio 3-Point + Dynamic Accent Rim Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x152030, 0.82));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.45);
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

const accentRimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
accentRimLight.position.set(-2.8, 2.4, -2.5);
scene.add(accentRimLight);

const warmRimLight = new THREE.DirectionalLight(0xa855f7, 0.68);
warmRimLight.position.set(2.4, 1.8, -2.6);
scene.add(warmRimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.52);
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

function makeShadowMesh(geom, mat) {
  const m = new THREE.Mesh(geom, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// =========================================================================
// SHARED PHYSICS, VISION & TRAJECTORY OVERLAYS
// =========================================================================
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
const comLineGeom = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0.95, 0),
  new THREE.Vector3(0, 0.01, 0)
]);
const comLine = new THREE.Line(comLineGeom, comLineMat);
physicsOverlayGroup.add(comLine);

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

const visionOverlayGroup = new THREE.Group();
scene.add(visionOverlayGroup);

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
// OFFICIAL MUJOCO MENAGERIE MJCF + PROGRESSIVE STL LOADER
// =========================================================================
const stlLoader = new STLLoader();
const xmlTextCache = new Map();
const geometryCache = new Map(); // URL -> Promise<THREE.BufferGeometry>
const loadedRigs = {};           // robotId -> rig object
const loadingPromises = {};      // robotId -> Promise<rig>

// Exact right-handed basis mapping MuJoCo (Z-up, +X fwd, +Y left) -> Three.js (Y-up, +Z fwd, +X left)
const MJ_TO_THREE_QUAT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1), // MuJoCo +X -> Three +Z (forward toward viewer/table)
    new THREE.Vector3(1, 0, 0), // MuJoCo +Y -> Three +X (robot left)
    new THREE.Vector3(0, 1, 0)  // MuJoCo +Z -> Three +Y (up)
  )
);

function parseVec3(str, fallback = [0, 0, 0]) {
  if (!str) return fallback.slice();
  const parts = str.trim().split(/\s+/).map(Number);
  return parts.length >= 3 ? [parts[0], parts[1], parts[2]] : fallback.slice();
}

function parseMjQuat(str) {
  if (!str) return null;
  const p = str.trim().split(/\s+/).map(Number);
  if (p.length < 4) return null;
  // MuJoCo stores quaternions as (w, x, y, z); Three.js uses (x, y, z, w)
  return new THREE.Quaternion(p[1], p[2], p[3], p[0]).normalize();
}

function parseMjEuler(str, seq = 'xyz') {
  if (!str) return null;
  const a = parseVec3(str, [0, 0, 0]);
  const q = new THREE.Quaternion();
  const tmp = new THREE.Quaternion();
  const s = (seq || 'xyz').toLowerCase();
  const axes = {
    x: new THREE.Vector3(1, 0, 0),
    y: new THREE.Vector3(0, 1, 0),
    z: new THREE.Vector3(0, 0, 1)
  };
  for (let i = 0; i < 3; i++) {
    const ch = s[i] || 'x';
    tmp.setFromAxisAngle(axes[ch] || axes.x, a[i]);
    q.multiply(tmp);
  }
  return q;
}

function makeStudioPbrMaterial(rgba, hintName = '') {
  const r = rgba ? rgba[0] : 0.72;
  const g = rgba ? rgba[1] : 0.74;
  const b = rgba ? rgba[2] : 0.78;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const isDark = lum < 0.35 || /dark|black/i.test(hintName);
  const color = new THREE.Color();
  if (isDark) {
    // Lift pure charcoal slightly so mechanical chamfers catch studio rim lights
    color.setRGB(Math.max(r, 0.14), Math.max(g, 0.16), Math.max(b, 0.20));
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.38,
      metalness: 0.62
    });
  }
  color.setRGB(r, g, b);
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.28,
    metalness: lum > 0.85 ? 0.28 : 0.52
  });
}

function loadStlGeometryCached(url) {
  if (!geometryCache.has(url)) {
    const p = stlLoader.loadAsync(url).then(geom => {
      if (!geom.attributes.normal) geom.computeVertexNormals();
      geom.computeBoundingSphere();
      return geom;
    });
    geometryCache.set(url, p);
  }
  return geometryCache.get(url);
}

async function fetchXmlTextCached(url) {
  if (!xmlTextCache.has(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
    xmlTextCache.set(url, await res.text());
  }
  return xmlTextCache.get(url);
}

async function loadMenagerieRobot(robotId) {
  if (loadedRigs[robotId]) return loadedRigs[robotId];
  if (loadingPromises[robotId]) return loadingPromises[robotId];

  const cfg = ROBOT_CONFIG[robotId];
  const mCfg = cfg.menagerie;
  const xmlUrl = `${MENAGERIE_BASE}${mCfg.folder}/${mCfg.xml}`;

  const promise = (async () => {
    const xmlText = await fetchXmlTextCached(xmlUrl);
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');

    const compilerEl = doc.querySelector('compiler');
    const meshdir = compilerEl?.getAttribute('meshdir') || 'assets';
    const eulerseq = compilerEl?.getAttribute('eulerseq') || 'xyz';

    // Collect named <material> definitions
    const materialRgba = new Map();
    doc.querySelectorAll('asset > material').forEach(el => {
      const name = el.getAttribute('name');
      const rgbaStr = el.getAttribute('rgba');
      if (name && rgbaStr) {
        materialRgba.set(name, rgbaStr.trim().split(/\s+/).map(Number));
      }
    });

    // Collect <default class="..."> visual geom defaults (material / rgba)
    const defaultGeomStyle = new Map();
    doc.querySelectorAll('default[class]').forEach(defEl => {
      const cls = defEl.getAttribute('class');
      const geomEl = Array.from(defEl.children).find(c => c.tagName === 'geom');
      if (cls && geomEl) {
        const matName = geomEl.getAttribute('material');
        const rgbaStr = geomEl.getAttribute('rgba');
        defaultGeomStyle.set(cls, {
          material: matName || null,
          rgba: rgbaStr ? rgbaStr.trim().split(/\s+/).map(Number) : null
        });
      }
    });

    // Cache created THREE.MeshStandardMaterial instances by style key
    const pbrMatCache = new Map();
    function resolveGeomMaterial(geomEl, geomClass) {
      const matAttr = geomEl.getAttribute('material');
      const rgbaAttr = geomEl.getAttribute('rgba');
      let rgba = null;
      let key = geomClass || 'default';

      if (rgbaAttr) {
        rgba = rgbaAttr.trim().split(/\s+/).map(Number);
        key = `rgba:${rgbaAttr}`;
      } else if (matAttr && materialRgba.has(matAttr)) {
        rgba = materialRgba.get(matAttr);
        key = `mat:${matAttr}`;
      } else if (geomClass && defaultGeomStyle.has(geomClass)) {
        const def = defaultGeomStyle.get(geomClass);
        if (def.rgba) {
          rgba = def.rgba;
          key = `cls:${geomClass}`;
        } else if (def.material && materialRgba.has(def.material)) {
          rgba = materialRgba.get(def.material);
          key = `clsmat:${def.material}`;
        }
      } else if (materialRgba.has('metal')) {
        rgba = materialRgba.get('metal');
        key = 'mat:metal';
      }

      if (!pbrMatCache.has(key)) {
        pbrMatCache.set(key, makeStudioPbrMaterial(rgba, matAttr || geomClass || ''));
      }
      return pbrMatCache.get(key);
    }

    // Collect <asset><mesh .../> entries
    const meshRegistry = new Map();
    doc.querySelectorAll('asset > mesh').forEach(el => {
      const file = el.getAttribute('file');
      if (!file) return;
      const baseName = file.split('/').pop().replace(/\.[^.]+$/, '');
      const name = el.getAttribute('name') || baseName;
      const scale = el.getAttribute('scale') ? parseVec3(el.getAttribute('scale'), [1, 1, 1]) : [1, 1, 1];
      const cleanDir = meshdir.replace(/^\/+|\/+$/g, '');
      const url = `${MENAGERIE_BASE}${mCfg.folder}/${cleanDir}/${file}`;
      meshRegistry.set(name, { url, scale });
    });

    // Build Three.js articulated skeleton directly from <worldbody>
    const root = new THREE.Group();
    const mjFrame = new THREE.Group();
    mjFrame.quaternion.copy(MJ_TO_THREE_QUAT);
    root.add(mjFrame);

    const joints = {};
    const bodies = {};
    const meshJobs = [];

    function buildBodyRecursive(bodyEl, parentObj) {
      const bName = bodyEl.getAttribute('name') || '';
      const bodyGroup = new THREE.Group();
      bodyGroup.name = bName;

      const pos = parseVec3(bodyEl.getAttribute('pos'), [0, 0, 0]);
      bodyGroup.position.set(pos[0], pos[1], pos[2]);

      const bQuat = parseMjQuat(bodyEl.getAttribute('quat'))
        || parseMjEuler(bodyEl.getAttribute('euler'), eulerseq);
      if (bQuat) bodyGroup.quaternion.copy(bQuat);

      parentObj.add(bodyGroup);

      // Joint pivot group (child of bodyGroup so base pose + joint rotation compose cleanly)
      const jointGroup = new THREE.Group();
      bodyGroup.add(jointGroup);

      if (bName) {
        bodies[bName] = {
          bodyGroup,
          jointGroup,
          basePos: new THREE.Vector3(pos[0], pos[1], pos[2]),
          baseQuat: bQuat ? bQuat.clone() : new THREE.Quaternion()
        };
      }

      const directChildren = Array.from(bodyEl.children);

      // Register articulated hinge joint (ignore free joint on floating root)
      for (const child of directChildren) {
        if (child.tagName === 'joint') {
          const jType = child.getAttribute('type') || 'hinge';
          const jName = child.getAttribute('name');
          if (jName && jType !== 'free') {
            const axisArr = parseVec3(child.getAttribute('axis'), [0, 0, 1]);
            const axis = new THREE.Vector3(axisArr[0], axisArr[1], axisArr[2]).normalize();
            const rangeStr = child.getAttribute('range');
            let range = [-Math.PI, Math.PI];
            if (rangeStr) {
              const rp = rangeStr.trim().split(/\s+/).map(Number);
              if (rp.length >= 2) range = [rp[0], rp[1]];
            }
            joints[jName] = { group: jointGroup, axis, range, angle: 0 };
          }
        }
      }

      // Queue visual STL mesh geoms (skip collision geoms)
      for (const child of directChildren) {
        if (child.tagName !== 'geom') continue;
        const gClass = child.getAttribute('class') || '';
        const gGroup = child.getAttribute('group') || '';
        const meshName = child.getAttribute('mesh');
        if (!meshName) continue;
        if (/collision/i.test(gClass) || gGroup === '3') continue;

        const meshInfo = meshRegistry.get(meshName);
        if (!meshInfo) continue;

        const gPos = parseVec3(child.getAttribute('pos'), [0, 0, 0]);
        const gQuat = parseMjQuat(child.getAttribute('quat'))
          || parseMjEuler(child.getAttribute('euler'), eulerseq);
        const mat = resolveGeomMaterial(child, gClass);

        meshJobs.push({
          parent: jointGroup,
          url: meshInfo.url,
          scale: meshInfo.scale,
          pos: gPos,
          quat: gQuat,
          mat
        });
      }

      // Recurse into child <body> elements
      for (const child of directChildren) {
        if (child.tagName === 'body') {
          buildBodyRecursive(child, jointGroup);
        }
      }
    }

    const worldbody = doc.querySelector('worldbody');
    if (worldbody) {
      for (const child of Array.from(worldbody.children)) {
        if (child.tagName === 'body') {
          buildBodyRecursive(child, mjFrame);
        }
      }
    }

    const rootBody = bodies[mCfg.rootBody] || Object.values(bodies)[0];
    const rig = {
      id: robotId,
      root,
      mjFrame,
      rootBody,
      joints,
      bodies,
      totalMeshes: meshJobs.length,
      loadedMeshes: 0,
      ready: false
    };

    loadedRigs[robotId] = rig;
    studios[robotId].add(root);
    resetRigPose(robotId);

    // Progressive parallel STL loading with bounded concurrency (never stalls SwiftShader)
    const CONCURRENCY = 8;
    let cursor = 0;

    function updateProgressHud() {
      if (activeRobot !== robotId || !meshHud) return;
      if (rig.loadedMeshes >= rig.totalMeshes) {
        meshHud.textContent = `${cfg.name} ✓ (${rig.totalMeshes} STL)`;
        meshHud.style.color = '#a9ec70';
      } else {
        meshHud.textContent = `載入 ${cfg.name} ${rig.loadedMeshes}/${rig.totalMeshes} STL…`;
        meshHud.style.color = '#fde047';
      }
    }
    updateProgressHud();

    async function worker() {
      while (cursor < meshJobs.length) {
        const job = meshJobs[cursor++];
        try {
          const geom = await loadStlGeometryCached(job.url);
          const mesh = new THREE.Mesh(geom, job.mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.position.set(job.pos[0], job.pos[1], job.pos[2]);
          if (job.quat) mesh.quaternion.copy(job.quat);
          if (job.scale[0] !== 1 || job.scale[1] !== 1 || job.scale[2] !== 1) {
            mesh.scale.set(job.scale[0], job.scale[1], job.scale[2]);
          }
          job.parent.add(mesh);
        } catch (err) {
          console.warn(`[Menagerie] Failed to load mesh ${job.url}:`, err);
        } finally {
          rig.loadedMeshes++;
          updateProgressHud();
        }
      }
    }

    const workers = [];
    for (let i = 0; i < Math.min(CONCURRENCY, meshJobs.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    rig.ready = true;
    updateProgressHud();
    if (activeRobot === robotId) {
      setStatus(`${cfg.name} (${mCfg.dof}-DoF 原廠 MJCF + ${rig.totalMeshes} STL) 載入完成：${stageHud.textContent}`);
    }
    return rig;
  })();

  loadingPromises[robotId] = promise;
  return promise;
}

function setJoint(rig, name, angle) {
  const j = rig?.joints?.[name];
  if (!j) return;
  const clamped = clamp(angle, j.range[0], j.range[1]);
  j.angle = clamped;
  j.group.quaternion.setFromAxisAngle(j.axis, clamped);
}

function setRootPose(rig, x, y, z, roll = 0, pitch = 0, yaw = 0) {
  if (!rig?.rootBody) return;
  rig.rootBody.bodyGroup.position.set(x, y, z);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, pitch, yaw, 'ZYX'));
  rig.rootBody.bodyGroup.quaternion.copy(q);
}

function resetRigPose(robotId) {
  const rig = loadedRigs[robotId];
  if (!rig) return;
  for (const name of Object.keys(rig.joints)) {
    setJoint(rig, name, 0);
  }
  const baseZ = ROBOT_CONFIG[robotId].menagerie.baseZ;
  setRootPose(rig, 0, 0, baseZ, 0, 0, 0);

  if (robotId === 'atlas') {
    // Unitree G1 official standing arm pose
    setJoint(rig, 'left_shoulder_pitch_joint', 0.2);
    setJoint(rig, 'left_shoulder_roll_joint', 0.2);
    setJoint(rig, 'left_elbow_joint', 1.18);
    setJoint(rig, 'right_shoulder_pitch_joint', 0.2);
    setJoint(rig, 'right_shoulder_roll_joint', -0.2);
    setJoint(rig, 'right_elbow_joint', 1.18);
  } else if (robotId === 'figure') {
    // Apptronik Apollo official standing keyframe pose
    setJoint(rig, 'l_hip_ie', 0.08);
    setJoint(rig, 'l_hip_aa', 0.10);
    setJoint(rig, 'l_hip_fe', -0.477);
    setJoint(rig, 'l_knee_fe', 1.033);
    setJoint(rig, 'l_ankle_ie', -0.03);
    setJoint(rig, 'l_ankle_pd', -0.58);
    setJoint(rig, 'r_hip_ie', -0.08);
    setJoint(rig, 'r_hip_aa', -0.10);
    setJoint(rig, 'r_hip_fe', -0.477);
    setJoint(rig, 'r_knee_fe', 1.033);
    setJoint(rig, 'r_ankle_ie', 0.03);
    setJoint(rig, 'r_ankle_pd', -0.58);
    setJoint(rig, 'l_shoulder_aa', 0.20);
    setJoint(rig, 'l_shoulder_fe', 0.10);
    setJoint(rig, 'l_elbow_fe', -0.45);
    setJoint(rig, 'r_shoulder_aa', -0.20);
    setJoint(rig, 'r_shoulder_fe', 0.10);
    setJoint(rig, 'r_elbow_fe', -0.45);
  } else {
    // Unitree H1 natural standing pose
    setJoint(rig, 'left_hip_pitch', -0.14);
    setJoint(rig, 'left_knee', 0.28);
    setJoint(rig, 'left_ankle', -0.14);
    setJoint(rig, 'right_hip_pitch', -0.14);
    setJoint(rig, 'right_knee', 0.28);
    setJoint(rig, 'right_ankle', -0.14);
    setJoint(rig, 'left_shoulder_roll', 0.15);
    setJoint(rig, 'right_shoulder_roll', -0.15);
    setJoint(rig, 'left_elbow', 0.45);
    setJoint(rig, 'right_elbow', 0.45);
  }
}

// =========================================================================
// BUILD ALL 3 STUDIOS (Official Robots + Workstation Props)
// =========================================================================
const studios = {
  atlas: new THREE.Group(),
  figure: new THREE.Group(),
  optimus: new THREE.Group()
};
scene.add(studios.atlas, studios.figure, studios.optimus);

// --- STUDIO 1 PROPS: Unitree G1 Industrial Racks & Crate ---
const rackMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.45, metalness: 0.72 });
const rackTopMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 });

function makeIndustrialStand(x, z, accentColor, height = 0.62) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const top = makeShadowMesh(new THREE.BoxGeometry(0.46, 0.036, 0.42), rackTopMat);
  top.position.y = height;
  g.add(top);
  for (const lx of [-0.19, 0.19]) {
    for (const lz of [-0.17, 0.17]) {
      const leg = makeShadowMesh(new THREE.BoxGeometry(0.036, height, 0.036), rackMat);
      leg.position.set(lx, height / 2, lz);
      g.add(leg);
    }
  }
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.014, 0.014),
    new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.2 })
  );
  strip.position.set(0, height + 0.018, 0.205);
  g.add(strip);
  return g;
}

const g1RackGroup = new THREE.Group();
const atlasLeftStand = makeIndustrialStand(-0.56, 0.28, 0x38bdf8, 0.60);
const atlasRightStand = makeIndustrialStand(0.56, 0.28, 0xa9ec70, 0.60);
g1RackGroup.add(atlasLeftStand, atlasRightStand);

const atlasBox = new THREE.Group();
const boxBody = makeShadowMesh(
  new THREE.BoxGeometry(0.24, 0.16, 0.20),
  new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.22 })
);
const boxBand = makeShadowMesh(
  new THREE.BoxGeometry(0.25, 0.028, 0.21),
  new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.3 })
);
atlasBox.add(boxBody, boxBand);
atlasBox.position.set(-0.56, 0.70, 0.28);
g1RackGroup.add(atlasBox);
studios.atlas.add(g1RackGroup);

// --- STUDIO 2 PROPS: Apptronik Apollo Logistics Sorting Table & Parcels ---
const figureTableGroup = new THREE.Group();
studios.figure.add(figureTableGroup);

const figTableTop = makeShadowMesh(
  new THREE.BoxGeometry(1.48, 0.05, 0.64),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.38 })
);
figTableTop.position.set(0, 0.80, 0.62);
figureTableGroup.add(figTableTop);

for (const lx of [-0.66, 0.66]) {
  for (const lz of [0.36, 0.88]) {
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

const figBinA = makeSortBin(-0.50, 0.62, 0x38bdf8);
const figBinB = makeSortBin(0.50, 0.62, 0xa855f7);
figureTableGroup.add(figBinA, figBinB);

const figParcels = [
  {
    name: '紅色急件',
    mesh: makeShadowMesh(new THREE.BoxGeometry(0.11, 0.085, 0.11), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.15 })),
    home: new THREE.Vector3(0.08, 0.87, 0.52)
  },
  {
    name: '藍色醫療箱',
    mesh: makeShadowMesh(new THREE.BoxGeometry(0.12, 0.08, 0.10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.25 })),
    home: new THREE.Vector3(-0.12, 0.87, 0.58)
  },
  {
    name: '琥珀零件筒',
    mesh: makeShadowMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.11, 20), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.45 })),
    home: new THREE.Vector3(0.02, 0.88, 0.72)
  }
];
for (const p of figParcels) {
  p.mesh.position.copy(p.home);
  figureTableGroup.add(p.mesh);
}

const figTargetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.09, 0.115, 32),
  new THREE.MeshBasicMaterial({ color: 0xd8b4fe, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
figTargetRing.rotation.x = -Math.PI / 2;
visionOverlayGroup.add(figTargetRing);

// --- STUDIO 3 PROPS: Unitree H1 4680 Battery Sorting Tray & Occupancy Voxels ---
const optimusTableGroup = new THREE.Group();
studios.optimus.add(optimusTableGroup);

const optTableTop = makeShadowMesh(
  new THREE.BoxGeometry(1.32, 0.045, 0.58),
  new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.45, metalness: 0.42 })
);
optTableTop.position.set(0, 0.84, 0.56);
optimusTableGroup.add(optTableTop);

for (const lx of [-0.58, 0.58]) {
  for (const lz of [0.32, 0.80]) {
    const leg = makeShadowMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.84, 14), rackMat);
    leg.position.set(lx, 0.42, lz);
    optimusTableGroup.add(leg);
  }
}

const batteryTray = makeShadowMesh(
  new THREE.BoxGeometry(0.38, 0.035, 0.28),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 })
);
batteryTray.position.set(0.28, 0.88, 0.56);
optimusTableGroup.add(batteryTray);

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
  new THREE.Vector3(-0.32, 0.905, 0.50),
  new THREE.Vector3(-0.22, 0.905, 0.56),
  new THREE.Vector3(-0.30, 0.905, 0.63),
  new THREE.Vector3(-0.18, 0.905, 0.49)
];
const cellSlots = [
  new THREE.Vector3(0.20, 0.925, 0.50),
  new THREE.Vector3(0.34, 0.925, 0.50),
  new THREE.Vector3(0.20, 0.925, 0.62),
  new THREE.Vector3(0.34, 0.925, 0.62)
];
for (let i = 0; i < cellStarts.length; i++) {
  const cell = make4680Cell();
  cell.position.copy(cellStarts[i]);
  optimusTableGroup.add(cell);
  optCells.push({ mesh: cell, start: cellStarts[i], slot: cellSlots[i] });
}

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
    v.position.set(gx * 0.11, 0.93 + ((gx + gz) % 2 === 0 ? 0.03 : 0), 0.56 + gz * 0.095);
    occupancyGroup.add(v);
    occupancyVoxels.push(v);
  }
}
visionOverlayGroup.add(occupancyGroup);

const frustumMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 });
const frustumGeom = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 1.56, 0.12), new THREE.Vector3(-0.55, 0.86, 0.82),
  new THREE.Vector3(0, 1.56, 0.12), new THREE.Vector3(0.55, 0.86, 0.82),
  new THREE.Vector3(0, 1.56, 0.12), new THREE.Vector3(-0.45, 0.86, 0.36),
  new THREE.Vector3(0, 1.56, 0.12), new THREE.Vector3(0.45, 0.86, 0.36)
]);
const visionFrustum = new THREE.LineSegments(frustumGeom, frustumMat);
visionOverlayGroup.add(visionFrustum);

// =========================================================================
// SIMULATION STATE & CONTROLS
// =========================================================================
let activeRobot = 'atlas';
let activeTask = 'dynamic_squat';
let isRunning = true;
let taskTime = 0;

let showPhysics = true;
let showVision = true;
let showTraj = true;

let disturbImpulse = 0;
let disturbPhase = 0;

let helixSwapped = false;
let helixReassignFlash = 0;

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

function resetAllPropsAndRigs() {
  for (const key of Object.keys(loadedRigs)) {
    resetRigPose(key);
  }
  atlasBox.position.set(-0.56, 0.70, 0.28);
  atlasBox.rotation.set(0, 0, 0);
  for (const p of figParcels) {
    p.mesh.position.copy(p.home);
    p.mesh.rotation.set(0, 0, 0);
  }
  for (const c of optCells) {
    c.mesh.position.copy(c.start);
    c.mesh.rotation.set(0, 0, 0);
  }
  g1RackGroup.visible = activeTask === 'box_transfer';
  optimusTableGroup.visible = true;
}

function selectRobot(robotId) {
  activeRobot = robotId;
  const cfg = ROBOT_CONFIG[robotId];
  activeTask = cfg.tasks[0].id;
  taskTime = 0;
  disturbImpulse = 0;
  helixSwapped = false;
  helixReassignFlash = 0;

  studios.atlas.visible = robotId === 'atlas';
  studios.figure.visible = robotId === 'figure';
  studios.optimus.visible = robotId === 'optimus';

  resetAllPropsAndRigs();

  accentRimLight.color.setHex(cfg.accentHex);
  plinthGlowMat.color.setHex(cfg.accentHex);
  plinthGlowMat.emissive.setHex(cfg.accentHex);
  zmpOuter.material.color.setHex(cfg.accentHex);

  document.querySelectorAll('.emb-btn').forEach(btn => {
    const isAct = btn.dataset.robot === robotId;
    btn.classList.toggle('is-active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  document.querySelectorAll('.cmp-table tbody tr').forEach(tr => {
    tr.classList.toggle('is-active', tr.dataset.cmp === robotId);
  });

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

  // Trigger or display cached official MuJoCo Menagerie model
  const rig = loadedRigs[robotId];
  if (rig && rig.ready) {
    if (meshHud) {
      meshHud.textContent = `${cfg.name} ✓ (${rig.totalMeshes} STL)`;
      meshHud.style.color = '#a9ec70';
    }
  } else {
    if (meshHud) {
      meshHud.textContent = `載入 ${cfg.name} MJCF…`;
      meshHud.style.color = '#fde047';
    }
    loadMenagerieRobot(robotId).catch(err => {
      console.error(`[Menagerie] Load error for ${robotId}:`, err);
      if (meshHud && activeRobot === robotId) {
        meshHud.textContent = `${cfg.name} 載入失敗`;
        meshHud.style.color = '#f87171';
      }
      setStatus(`載入 ${cfg.name} 失敗：${err.message}`);
    });
  }
}

// 關鍵字解析示意（非真 Helix VLM）：只認紅/藍箱、A/B 區、交換、優先。
// 預設：紅箱→A 區、藍箱→B 區；helixSwapped=true 時對調。
function parseHelixCommand(raw) {
  const text = (raw || '').trim();
  if (!text) return { ok: false, msg: '指令是空的，沒有執行。例：「紅色箱送 B 區」或「交換紅藍箱」。' };
  const zoneOf = (colorRe) => {
    const m = text.match(new RegExp(colorRe + '[^，。；]*?([AB])\\s*區', 'i'))
           || text.match(new RegExp('([AB])\\s*區[^，。；]*?' + colorRe, 'i'));
    return m ? m[1].toUpperCase() : null;
  };
  const redZone = zoneOf('紅'), blueZone = zoneOf('藍');
  const handNote = /左手|右手/.test(text) ? '（左/右手指定為示意，動作未區分手別）' : '';
  if (redZone || blueZone) {
    const swapped = redZone ? redZone === 'B' : blueZone === 'A';
    return { ok: true, swapped, msg: `關鍵字解析（示意，非真 Helix）：紅箱→${swapped ? 'B' : 'A'} 區、藍箱→${swapped ? 'A' : 'B'} 區，切換分揀目標。${handNote}` };
  }
  if (/交換|對調|互換|swap/i.test(text) && /紅|藍|箱|目標|區/.test(text)) {
    return { ok: true, swapped: !helixSwapped, msg: `關鍵字解析（示意，非真 Helix）：交換紅藍箱目標區，現在紅箱→${!helixSwapped ? 'B' : 'A'} 區、藍箱→${!helixSwapped ? 'A' : 'B'} 區。${handNote}` };
  }
  if (/紅/.test(text) && /優先|先送|急件/.test(text)) {
    return { ok: true, swapped: helixSwapped, msg: `關鍵字解析（示意）：聽懂「紅色優先」，但沒指定目標區，目標區維持紅箱→${helixSwapped ? 'B' : 'A'} 區。想改區請說「紅色箱送 B 區」。${handNote}` };
  }
  return { ok: false, msg: `聽不懂「${text}」，沒有執行（這是關鍵字解析示意，不是真 Helix）。請這樣說：「紅色箱送 B 區」「藍色箱送 A 區」或「交換紅藍箱」。` };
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

  if (activeRobot === 'atlas') {
    g1RackGroup.visible = taskId === 'box_transfer';
  }
  if (activeRobot === 'optimus') {
    optimusTableGroup.visible = taskId !== 'bipedal_walk';
  }

  if (taskId === 'push_recovery' && triggerPushIfBalance) {
    triggerPushDisturbance();
  } else if (taskId === 'helix_reassign') {
    const parsed = parseHelixCommand(helixInput.value);
    if (parsed.ok) { helixSwapped = parsed.swapped; helixReassignFlash = 1.0; }
    setStatus(parsed.msg);
  } else {
    setStatus(`${cfg.name} · ${cfg.archName} 執行中：${stageHud.textContent}`);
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
// PER-ROBOT REAL-JOINT KINEMATICS (Official MuJoCo Menagerie Joints)
// =========================================================================

// 1. Unitree G1 (29-DoF) — Whole-Body MPC (Boston Dynamics Atlas Style)
function updateUnitreeG1(dt) {
  const rig = loadedRigs.atlas;
  if (!rig) return;
  const t = taskTime;
  const baseZ = ROBOT_CONFIG.atlas.menagerie.baseZ;

  if (activeTask === 'dynamic_squat') {
    g1RackGroup.visible = false;
    // Dynamic deep athletic squat + waist yaw + counter-balance arm raise (6.0s loop)
    const cycle = t % 6.0;
    const squat = cycle < 3.0
      ? Math.sin(smoothstep(cycle / 3.0) * Math.PI)
      : 0.22 + 0.16 * Math.sin(((cycle - 3.0) / 3.0) * Math.PI * 2);
    const waistSweep = Math.sin(t * 1.15) * 0.42;

    const hipP = -0.82 * squat;
    const kneeP = 1.62 * squat;
    const ankleP = -0.80 * squat;
    const dropZ = 0.24 * squat;

    setRootPose(rig, 0, 0, baseZ - dropZ, 0, 0.08 * squat, 0);
    setJoint(rig, 'left_hip_pitch_joint', hipP);
    setJoint(rig, 'right_hip_pitch_joint', hipP);
    setJoint(rig, 'left_hip_roll_joint', 0.08 * squat);
    setJoint(rig, 'right_hip_roll_joint', -0.08 * squat);
    setJoint(rig, 'left_knee_joint', kneeP);
    setJoint(rig, 'right_knee_joint', kneeP);
    setJoint(rig, 'left_ankle_pitch_joint', ankleP);
    setJoint(rig, 'right_ankle_pitch_joint', ankleP);
    setJoint(rig, 'left_ankle_roll_joint', -0.08 * squat);
    setJoint(rig, 'right_ankle_roll_joint', 0.08 * squat);

    setJoint(rig, 'waist_yaw_joint', waistSweep);
    setJoint(rig, 'waist_pitch_joint', 0.12 * squat);
    setJoint(rig, 'waist_roll_joint', -waistSweep * 0.12);

    // Arms counter-balance forward during squat
    setJoint(rig, 'left_shoulder_pitch_joint', 0.22 - 1.25 * squat);
    setJoint(rig, 'right_shoulder_pitch_joint', 0.22 - 1.25 * squat);
    setJoint(rig, 'left_shoulder_roll_joint', 0.22 + 0.25 * squat);
    setJoint(rig, 'right_shoulder_roll_joint', -0.22 - 0.25 * squat);
    setJoint(rig, 'left_elbow_joint', 1.15 - 0.65 * squat);
    setJoint(rig, 'right_elbow_joint', 1.15 - 0.65 * squat);

    telemetry.torque = 62 + squat * 118 + Math.abs(waistSweep) * 24;
    telemetry.angMom = 0.12 + squat * 0.68;
    telemetry.zmpMargin = 95.5 - squat * 8.5;

    updateArcLine(leftTrajLine, new THREE.Vector3(-0.28, 0.55, 0.08), new THREE.Vector3(-0.28, 1.05, 0.22), 0.14);
    updateArcLine(rightTrajLine, new THREE.Vector3(0.28, 0.55, 0.08), new THREE.Vector3(0.28, 1.05, 0.22), 0.14);
  } else if (activeTask === 'box_transfer') {
    g1RackGroup.visible = true;
    const cycle = t % 7.2;
    const leftPos = new THREE.Vector3(-0.56, 0.70, 0.28);
    const rightPos = new THREE.Vector3(0.56, 0.70, 0.28);

    let waistAngle = 0;
    let squat = 0.18;
    let armReach = 0;
    let carrying = false;
    let boxTarget = leftPos.clone();

    if (cycle < 1.5) {
      const u = smoothstep(cycle / 1.5);
      waistAngle = lerp(0, -1.02, u);
      squat = lerp(0.15, 0.36, u);
      armReach = u;
      telemetry.torque = 82 + u * 55;
    } else if (cycle < 4.0) {
      const u = smoothstep((cycle - 1.5) / 2.5);
      waistAngle = lerp(-1.02, 1.02, u);
      squat = 0.22 + 0.12 * (1 - Math.sin(u * Math.PI));
      armReach = 1.0;
      carrying = true;
      telemetry.torque = 138 + Math.sin(u * Math.PI) * 52;
      telemetry.angMom = 0.64 * Math.sin(u * Math.PI);
    } else if (cycle < 5.2) {
      const u = smoothstep((cycle - 4.0) / 1.2);
      waistAngle = 1.02;
      squat = lerp(0.34, 0.16, u);
      armReach = lerp(1.0, 0.15, u);
      boxTarget.copy(rightPos);
      telemetry.torque = 74;
    } else {
      const u = smoothstep((cycle - 5.2) / 2.0);
      waistAngle = lerp(1.02, 0, u);
      squat = 0.15;
      armReach = 0.12;
      boxTarget.copy(u > 0.8 ? leftPos : rightPos);
      telemetry.torque = 58;
      telemetry.angMom = 0.12;
    }

    setRootPose(rig, 0, 0, baseZ - 0.16 * squat, 0, 0, 0);
    setJoint(rig, 'left_hip_pitch_joint', -0.58 * squat);
    setJoint(rig, 'right_hip_pitch_joint', -0.58 * squat);
    setJoint(rig, 'left_knee_joint', 1.16 * squat);
    setJoint(rig, 'right_knee_joint', 1.16 * squat);
    setJoint(rig, 'left_ankle_pitch_joint', -0.58 * squat);
    setJoint(rig, 'right_ankle_pitch_joint', -0.58 * squat);

    // Note: in MuJoCo +Z yaw turns LEFT (+Y_mj = +X_three = right on screen); negate so -1.02 faces left rack (-X_three)
    setJoint(rig, 'waist_yaw_joint', -waistAngle);
    setJoint(rig, 'waist_pitch_joint', 0.22 * squat);

    setJoint(rig, 'left_shoulder_pitch_joint', 0.15 - armReach * 0.92);
    setJoint(rig, 'right_shoulder_pitch_joint', 0.15 - armReach * 0.92);
    setJoint(rig, 'left_shoulder_roll_joint', 0.22 - armReach * 0.14);
    setJoint(rig, 'right_shoulder_roll_joint', -0.22 + armReach * 0.14);
    setJoint(rig, 'left_elbow_joint', 1.15 - armReach * 0.55);
    setJoint(rig, 'right_elbow_joint', 1.15 - armReach * 0.55);

    if (carrying && rig.bodies.left_wrist_yaw_link && rig.bodies.right_wrist_yaw_link) {
      const pL = new THREE.Vector3();
      const pR = new THREE.Vector3();
      rig.bodies.left_wrist_yaw_link.jointGroup.getWorldPosition(pL);
      rig.bodies.right_wrist_yaw_link.jointGroup.getWorldPosition(pR);
      atlasBox.position.addVectors(pL, pR).multiplyScalar(0.5);
      atlasBox.position.y += 0.02;
      atlasBox.rotation.set(0, -waistAngle, 0);
    } else {
      atlasBox.position.copy(boxTarget);
      atlasBox.rotation.set(0, 0, 0);
    }
    updateArcLine(leftTrajLine, leftPos, rightPos, 0.30);
    updateArcLine(rightTrajLine, leftPos.clone().add(new THREE.Vector3(0, 0.10, 0)), rightPos.clone().add(new THREE.Vector3(0, 0.10, 0)), 0.34);
  } else {
    g1RackGroup.visible = false;
    // Push recovery stance (auto-pushes every 4.5s)
    if (disturbImpulse <= 0.01 && Math.floor(t / 4.5) > Math.floor((t - dt) / 4.5)) {
      triggerPushDisturbance();
    }
    const breathe = Math.sin(t * 2.5) * 0.012;
    setRootPose(rig, 0, 0, baseZ - 0.06 + breathe, 0, 0, 0);
    setJoint(rig, 'left_hip_pitch_joint', -0.28);
    setJoint(rig, 'right_hip_pitch_joint', -0.28);
    setJoint(rig, 'left_hip_roll_joint', 0.10);
    setJoint(rig, 'right_hip_roll_joint', -0.10);
    setJoint(rig, 'left_knee_joint', 0.56);
    setJoint(rig, 'right_knee_joint', 0.56);
    setJoint(rig, 'left_ankle_pitch_joint', -0.28);
    setJoint(rig, 'right_ankle_pitch_joint', -0.28);
    setJoint(rig, 'left_ankle_roll_joint', -0.10);
    setJoint(rig, 'right_ankle_roll_joint', 0.10);
    setJoint(rig, 'left_shoulder_pitch_joint', -0.25);
    setJoint(rig, 'right_shoulder_pitch_joint', -0.25);
    setJoint(rig, 'left_shoulder_roll_joint', 0.32);
    setJoint(rig, 'right_shoulder_roll_joint', -0.32);
    setJoint(rig, 'left_elbow_joint', 0.72);
    setJoint(rig, 'right_elbow_joint', 0.72);

    telemetry.torque = 64 + Math.sin(t * 4) * 9;
    telemetry.angMom = 0.11;
    updateArcLine(leftTrajLine, new THREE.Vector3(-0.28, 0.92, 0.08), new THREE.Vector3(-0.56, 1.12, 0.12), 0.14);
    updateArcLine(rightTrajLine, new THREE.Vector3(0.28, 0.92, 0.08), new THREE.Vector3(0.56, 1.12, 0.12), 0.14);
  }
}

// 2. Apptronik Apollo (32-DoF) — Dual-System VLA Logistics (Figure Helix Style)
function updateApollo(dt) {
  const rig = loadedRigs.figure;
  if (!rig) return;
  const t = taskTime;
  const baseZ = ROBOT_CONFIG.figure.menagerie.baseZ;

  telemetry.s2Pulse = Math.pow(Math.sin(t * 7.0 * Math.PI) * 0.5 + 0.5, 4);
  if (helixReassignFlash > 0) helixReassignFlash = Math.max(0, helixReassignFlash - dt * 1.4);

  const cycle = t % 6.8;
  const binALoc = new THREE.Vector3(-0.50, 0.89, 0.62);
  const binBLoc = new THREE.Vector3(0.50, 0.89, 0.62);

  const targetForRed = helixSwapped ? binBLoc : binALoc;
  const targetForBlue = helixSwapped ? binALoc : binBLoc;

  let lReach = 0, lYaw = 0;
  let rReach = 0, rYaw = 0;
  let activeParcelIdx = 0;

  if (cycle < 2.2) {
    const u = smoothstep(cycle / 2.2);
    activeParcelIdx = 0;
    rReach = Math.sin(u * Math.PI);
    rYaw = lerp(0.08, targetForRed.x > 0 ? -0.45 : 0.35, u);
    lReach = 0.30 * Math.sin(u * Math.PI);
    lYaw = 0.14;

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
    const u = smoothstep((cycle - 2.2) / 2.3);
    activeParcelIdx = 1;
    lReach = Math.sin(u * Math.PI);
    lYaw = lerp(-0.10, targetForBlue.x < 0 ? 0.45 : -0.35, u);
    rReach = 0.32 * Math.sin(u * Math.PI);
    rYaw = -0.14;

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
    const u = smoothstep((cycle - 4.5) / 2.3);
    activeParcelIdx = 2;
    rReach = Math.sin(u * Math.PI);
    lReach = 0.42 * Math.sin(u * Math.PI);
    rYaw = lerp(0, -0.42, u);

    if (u > 0.22 && u < 0.82) {
      const m = smoothstep((u - 0.22) / 0.60);
      figParcels[2].mesh.position.lerpVectors(
        figParcels[2].home,
        binBLoc.clone().add(new THREE.Vector3(0.04, 0.04, 0.06)),
        m
      );
      figParcels[2].mesh.position.y += Math.sin(m * Math.PI) * 0.16;
    } else if (u > 0.92) {
      for (const p of figParcels) p.mesh.position.copy(p.home);
    }
  }

  // Keep Apollo's official standing lower body grounded
  setRootPose(rig, 0, 0, baseZ + Math.sin(t * 2.1) * 0.006, 0, 0, 0);
  setJoint(rig, 'l_hip_ie', 0.08);
  setJoint(rig, 'l_hip_aa', 0.10);
  setJoint(rig, 'l_hip_fe', -0.477);
  setJoint(rig, 'l_knee_fe', 1.033);
  setJoint(rig, 'l_ankle_ie', -0.03);
  setJoint(rig, 'l_ankle_pd', -0.58);
  setJoint(rig, 'r_hip_ie', -0.08);
  setJoint(rig, 'r_hip_aa', -0.10);
  setJoint(rig, 'r_hip_fe', -0.477);
  setJoint(rig, 'r_knee_fe', 1.033);
  setJoint(rig, 'r_ankle_ie', 0.03);
  setJoint(rig, 'r_ankle_pd', -0.58);

  // Upper-body VLA coordination (Apollo torso_yaw axis is [0 0 -1])
  setJoint(rig, 'torso_yaw', -(rYaw + lYaw) * 0.35);
  setJoint(rig, 'torso_pitch', 0.12 + (rReach + lReach) * 0.08);
  setJoint(rig, 'neck_pitch', 0.32);
  setJoint(rig, 'neck_yaw', (rYaw + lYaw) * 0.45);

  // Left & right arms reach smoothly over the sorting table
  setJoint(rig, 'l_shoulder_fe', -0.45 - lReach * 0.65);
  setJoint(rig, 'l_shoulder_aa', 0.22 + Math.max(0, lYaw) * 0.35);
  setJoint(rig, 'l_shoulder_ie', lYaw * 0.45);
  setJoint(rig, 'l_elbow_fe', -0.78 - lReach * 0.42);

  setJoint(rig, 'r_shoulder_fe', -0.45 - rReach * 0.65);
  setJoint(rig, 'r_shoulder_aa', -0.22 - Math.max(0, -rYaw) * 0.35);
  setJoint(rig, 'r_shoulder_ie', rYaw * 0.45);
  setJoint(rig, 'r_elbow_fe', -0.78 - rReach * 0.42);

  const activePos = figParcels[activeParcelIdx].mesh.position;
  figTargetRing.position.set(activePos.x, 0.832, activePos.z);
  const ringScale = 1 + 0.14 * Math.sin(t * 8);
  figTargetRing.scale.set(ringScale, ringScale, 1);

  updateArcLine(rightTrajLine, figParcels[0].home, targetForRed, 0.20);
  updateArcLine(leftTrajLine, figParcels[1].home, targetForBlue, 0.20);
}

// 3. Unitree H1 (19-DoF) — End-to-End Vision NN (Tesla Optimus Style)
function updateUnitreeH1(dt) {
  const rig = loadedRigs.optimus;
  if (!rig) return;
  const t = taskTime;
  const baseZ = ROBOT_CONFIG.optimus.menagerie.baseZ;

  if (activeTask === 'battery_sort') {
    optimusTableGroup.visible = true;
    const cycle = t % 8.0;
    const idx = Math.floor(cycle / 2.0) % optCells.length;
    const u = smoothstep((cycle % 2.0) / 2.0);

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

    const pan = lerp(-0.36, 0.36, clamp((u - 0.2) / 0.62, 0, 1));
    setRootPose(rig, 0, 0, baseZ - 0.04 + Math.sin(t * 2.0) * 0.005, 0, 0.05, 0);
    setJoint(rig, 'left_hip_pitch', -0.22);
    setJoint(rig, 'right_hip_pitch', -0.22);
    setJoint(rig, 'left_knee', 0.44);
    setJoint(rig, 'right_knee', 0.44);
    setJoint(rig, 'left_ankle', -0.22);
    setJoint(rig, 'right_ankle', -0.22);

    // Torso tracks active 4680 cell; right arm picks & inserts, left arm stabilizes tray
    setJoint(rig, 'torso', -pan * 0.45);
    setJoint(rig, 'right_shoulder_pitch', -0.58 - Math.sin(u * Math.PI) * 0.46);
    setJoint(rig, 'right_shoulder_roll', -0.18 - pan * 0.25);
    setJoint(rig, 'right_shoulder_yaw', -pan * 0.55);
    setJoint(rig, 'right_elbow', 0.15 + Math.sin(u * Math.PI) * 0.25);

    setJoint(rig, 'left_shoulder_pitch', -0.48);
    setJoint(rig, 'left_shoulder_roll', 0.18);
    setJoint(rig, 'left_shoulder_yaw', 0.22);
    setJoint(rig, 'left_elbow', 0.28);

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
    updateArcLine(leftTrajLine, new THREE.Vector3(-0.24, 0.94, 0.48), new THREE.Vector3(-0.18, 0.98, 0.56), 0.08);
  } else {
    // Smooth Human-Like Bipedal Walking Gait on Unitree H1
    optimusTableGroup.visible = false;
    const freq = 3.2;
    const phase = t * freq;
    const sL = Math.sin(phase);
    const sR = Math.sin(phase + Math.PI);
    const liftL = Math.max(0, Math.cos(phase));
    const liftR = Math.max(0, Math.cos(phase + Math.PI));

    setRootPose(
      rig,
      0,
      Math.sin(phase) * 0.032,
      baseZ - 0.05 + Math.abs(Math.sin(phase)) * 0.032,
      Math.sin(phase) * 0.04,
      0.04,
      Math.sin(phase) * 0.06
    );
    setJoint(rig, 'torso', -Math.sin(phase) * 0.18);

    setJoint(rig, 'left_hip_pitch', -sL * 0.42 - 0.12);
    setJoint(rig, 'left_knee', liftL * 0.72 + 0.18);
    setJoint(rig, 'left_ankle', -liftL * 0.26 + sL * 0.15 - 0.06);

    setJoint(rig, 'right_hip_pitch', -sR * 0.42 - 0.12);
    setJoint(rig, 'right_knee', liftR * 0.72 + 0.18);
    setJoint(rig, 'right_ankle', -liftR * 0.26 + sR * 0.15 - 0.06);

    // Counter-phase arm swing
    setJoint(rig, 'left_shoulder_pitch', -sR * 0.42);
    setJoint(rig, 'left_shoulder_roll', 0.14);
    setJoint(rig, 'left_elbow', 0.55 - Math.max(0, sR) * 0.35);

    setJoint(rig, 'right_shoulder_pitch', -sL * 0.42);
    setJoint(rig, 'right_shoulder_roll', -0.14);
    setJoint(rig, 'right_elbow', 0.55 - Math.max(0, sL) * 0.35);

    telemetry.voxelsActive = 36;
    telemetry.latencyMs = 9.9 + Math.sin(phase) * 0.4;

    updateArcLine(leftTrajLine, new THREE.Vector3(0.14, 0.04, -0.28), new THREE.Vector3(0.14, 0.04, 0.30), 0.12);
    updateArcLine(rightTrajLine, new THREE.Vector3(-0.14, 0.04, 0.30), new THREE.Vector3(-0.14, 0.04, -0.28), 0.12);
  }
}

// =========================================================================
// REACTIVE PUSH DISTURBANCE OVERLAY (Works on ALL 3 Official Humanoids!)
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

  const rig = loadedRigs[activeRobot];
  if (rig && rig.rootBody) {
    // Lateral sway in MuJoCo Y axis (= Three.js X axis)
    rig.rootBody.bodyGroup.position.y += osc * 0.14;
    if (activeRobot === 'atlas') {
      setJoint(rig, 'waist_roll_joint', -osc * 0.34);
      setJoint(rig, 'left_shoulder_roll_joint', 0.32 + Math.abs(osc) * 0.78);
      setJoint(rig, 'right_shoulder_roll_joint', -0.32 - Math.abs(osc) * 0.78);
    } else if (activeRobot === 'figure') {
      setJoint(rig, 'torso_roll', -osc * 0.18);
      setJoint(rig, 'l_shoulder_aa', 0.22 + Math.abs(osc) * 0.65);
      setJoint(rig, 'r_shoulder_aa', -0.22 - Math.abs(osc) * 0.65);
    } else {
      setJoint(rig, 'left_shoulder_roll', 0.18 + Math.abs(osc) * 0.75);
      setJoint(rig, 'right_shoulder_roll', -0.18 - Math.abs(osc) * 0.75);
      setJoint(rig, 'left_hip_roll', Math.max(0, osc) * 0.22);
      setJoint(rig, 'right_hip_roll', -Math.max(0, -osc) * 0.22);
    }
  }

  const rootWorld = new THREE.Vector3(0, 1.0, 0);
  if (rig?.rootBody) rig.rootBody.bodyGroup.getWorldPosition(rootWorld);
  pushArrowGroup.visible = showPhysics && disturbPhase < 0.55;
  pushArrowGroup.position.set(rootWorld.x - 0.16, rootWorld.y + 0.22, rootWorld.z + 0.02);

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

  ctx.fillStyle = '#070c14';
  ctx.fillRect(0, 0, w, h);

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

    drawNode(x1, topY, bw, bh, 'STATE EST', 'IMU + 29-DoF', '#38bdf8', 0.4);
    drawNode(x2, topY, bw, bh, 'WB-MPC', '500 Hz QP', '#38bdf8', 0.8 + disturbImpulse);
    drawNode(x3, topY, bw, bh, 'UNITREE G1', 'Joint Torques', '#a9ec70', 0.5);

    const waveY = 74;
    const waveH = h - waveY - 14;
    ctx.fillStyle = 'rgba(14, 22, 34, 0.8)';
    ctx.fillRect(pad, waveY, w - pad * 2, waveH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.strokeRect(pad, waveY, w - pad * 2, waveH);

    ctx.fillStyle = '#93a7b8';
    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SIMULATED TORQUE ENVELOPE (示意)', pad + 7, waveY + 13);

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
    drawFlow(x1 + bw, topY + bh / 2, x2, topY + bh / 2, '#a855f7', 1.4, 2);
    drawFlow(x2 + bw, topY + bh / 2, x3, topY + bh / 2, '#38bdf8', 5.8, 4);

    drawNode(x1, topY, bw, bh, 'SYSTEM 2', '7 Hz VLM', '#a855f7', 0.35 + telemetry.s2Pulse * 0.85);
    drawNode(x2, topY, bw, bh, 'SYSTEM 1', '200 Hz Policy', '#38bdf8', 0.85);
    drawNode(x3, topY, bw, bh, 'APOLLO', '32-DoF VLA', '#a9ec70', 0.55);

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

    drawNode(x1, topY, bw, bh, 'MULTI-CAM', 'Occupancy 3D', '#f43f5e', 0.65);
    drawNode(x2, topY, bw, bh, 'E2E POLICY', '100 Hz NN', '#f43f5e', 0.85);
    drawNode(x3, topY, bw, bh, 'UNITREE H1', '19-DoF Act', '#34d399', 0.6);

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
// DOM TELEMETRY UPDATER (Throttled to ~12 Hz)
// =========================================================================
let uiAccum = 0;
function updateTelemetryUI(dt) {
  uiAccum += dt;
  if (uiAccum < 0.085) return;
  uiAccum = 0;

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
    mVals[2].textContent = activeTask === 'battery_sort' ? '4680 PICK' : 'BIPEDAL';
    mVals[3].textContent = '100 Hz';
    vtV1.textContent = `${telemetry.voxelsActive} VOX`;
    vtV2.textContent = '100 Hz';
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
    const parsed = parseHelixCommand(helixInput.value);
    if (!parsed.ok) { setStatus(parsed.msg); return; }
    helixSwapped = parsed.swapped;
    helixReassignFlash = 1.0;
    activeTask = 'helix_reassign';
    renderTaskButtons();
    setStatus(parsed.msg);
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

  if (activeRobot === 'atlas') {
    updateUnitreeG1(dt);
  } else if (activeRobot === 'figure') {
    updateApollo(dt);
  } else {
    updateUnitreeH1(dt);
  }

  applyDisturbanceRecovery(dt);

  physicsOverlayGroup.visible = showPhysics;
  trajOverlayGroup.visible = showTraj;
  visionOverlayGroup.visible = showVision;

  figTargetRing.visible = showVision && activeRobot === 'figure';
  occupancyGroup.visible = showVision && activeRobot === 'optimus' && activeTask === 'battery_sort';
  visionFrustum.visible = showVision && (activeRobot === 'figure' || activeRobot === 'optimus');

  const pelvisPos = new THREE.Vector3(0, ROBOT_CONFIG[activeRobot].menagerie.baseZ, 0);
  const activeRig = loadedRigs[activeRobot];
  if (activeRig?.rootBody) {
    activeRig.rootBody.bodyGroup.getWorldPosition(pelvisPos);
  }
  zmpOuter.position.x = pelvisPos.x * 0.35;
  zmpOuter.position.z = pelvisPos.z * 0.35;
  zmpDot.position.x = pelvisPos.x;
  zmpDot.position.z = pelvisPos.z;
  const comPosAttr = comLine.geometry.attributes.position;
  comPosAttr.setXYZ(0, pelvisPos.x, pelvisPos.y, pelvisPos.z);
  comPosAttr.setXYZ(1, pelvisPos.x, 0.01, pelvisPos.z);
  comPosAttr.needsUpdate = true;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.4);
    const u = smoothstep(camAnim.t);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, u);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, u);
    if (camAnim.t >= 1) camAnim = null;
  }

  orbit.update();
  renderer.render(scene, camera);

  drawArchitectureCanvas(nowSec);
  updateTelemetryUI(dt);
}

// Initialize Studio 1 (Unitree G1 Official Model + Whole-Body MPC) and start render loop
selectRobot('atlas');
animate();
