import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);

const canvas = $('scene');
const chartCanvas = $('rl-chart');
const chartCtx = chartCanvas.getContext('2d');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const hackBadge = $('hack-badge');
const modePill = $('mode-pill');
const hackExplain = $('hack-explain');
const statusEl = $('status');
const runBtn = $('run');
const resetBtn = $('reset');
const genSlider = $('gen-slider');
const genVal = $('gen-val');
const kpiGen = $('kpi-gen');
const kpiReward = $('kpi-reward');
const kpiSurvival = $('kpi-survival');
const kpiVel = $('kpi-vel');

const GRID = 16;
const COUNT = GRID * GRID; // 256 parallel environments
const CELL_STEP = 1.56;
const HALF_SPAN = ((GRID - 1) * CELL_STEP) * 0.5;
const MAX_GEN = 200;

const CAMERA_VIEWS = {
  iso: { pos: [17.5, 14.5, 19.5], target: [0, 0.2, 0.5] },
  low: { pos: [11.5, 2.7, 16.2], target: [0, 0.45, 0] },
  top: { pos: [0.01, 27.5, 2.2], target: [0, 0, 0] },
  close: { pos: [3.4, 2.0, 5.1], target: [0.8, 0.38, 0.8] }
};

const PRESETS = {
  healthy: {
    forward: 1.50,
    upright: 1.20,
    energy: 0.30,
    jump: 0.10
  },
  flop: {
    forward: 0.30,
    upright: 0.20,
    energy: 2.80,
    jump: 0.00
  },
  pogo: {
    forward: 0.30,
    upright: 0.80,
    energy: 0.10,
    jump: 2.90
  },
  crab: {
    forward: 2.90,
    upright: 0.00,
    energy: 0.20,
    jump: 0.20
  }
};

const weights = { ...PRESETS.healthy };
let activePreset = 'healthy';
let generation = 1;
let genFloat = 1;
let autoTrain = false;
let simTime = 0;
let prevTime = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let renderFps = 60;
let camAnim = null;

// Smooth blend factors for emergent policy modes
const blend = { flop: 0, pogo: 0, crab: 0 };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sigmoid = x => 1 / (1 + Math.exp(-x));

// Deterministic pseudo-random helper for consistent curves
function hash01(n) {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// --- Three.js PBR Studio Scene (matching so101.html aesthetic) ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.0145);

const camera = new THREE.PerspectiveCamera(40, 800 / 540, 0.1, 120);
camera.position.set(...CAMERA_VIEWS.iso.pos);

let renderer = null;
let orbit = null;
let webglAvailable = false;
let fallback2dCtx = null;

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.68;
  pmrem.dispose();

  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.075;
  orbit.target.set(...CAMERA_VIEWS.iso.target);
  orbit.minDistance = 2.4;
  orbit.maxDistance = 42;
  orbit.maxPolarAngle = Math.PI * 0.485;
  orbit.addEventListener('start', () => {
    camAnim = null;
  });
  orbit.update();
  webglAvailable = true;
} catch (e) {
  if (renderer) {
    try { renderer.dispose?.(); } catch {}
    renderer = null;
  }
  orbit = null;
  webglAvailable = false;
  canvas.style.display = 'none';
  const c2d = document.createElement('canvas');
  c2d.id = 'scene-2d';
  c2d.width = 800;
  c2d.height = 540;
  c2d.style.cssText = 'width:100%;height:100%;display:block;border-radius:14px;';
  canvas.parentElement?.prepend(c2d);
  fallback2dCtx = c2d.getContext('2d');
}

// Studio 3-point lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.8));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.05);
keyLight.position.set(16, 26, 18);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 4;
keyLight.shadow.camera.far = 68;
const shadowBound = 17.5;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.025;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
rimLight.position.set(-18, 12, -16);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xa9ec70, 0.22);
fillLight.position.set(0, 6, -20);
scene.add(fillLight);

// Arena floor & subtle grid
const floorGeo = new THREE.PlaneGeometry(90, 90);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x0c141f,
  roughness: 0.88,
  metalness: 0.08
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0;
floor.receiveShadow = true;
scene.add(floor);

const arenaSpan = GRID * CELL_STEP + 0.6;
const arenaGrid = new THREE.GridHelper(arenaSpan, GRID, 0x263a4f, 0x182738);
arenaGrid.position.y = 0.005;
scene.add(arenaGrid);

// Arena outer accent frame
const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(arenaSpan + 0.12, 0.06, arenaSpan + 0.12));
const frameMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 });
const arenaFrame = new THREE.LineSegments(frameGeo, frameMat);
arenaFrame.position.y = 0.03;
scene.add(arenaFrame);

// --- 256 Instanced Training Pads + Articulated Ducks ---
const padGeo = new THREE.BoxGeometry(1.34, 0.032, 1.34);
const padMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.45,
  metalness: 0.18
});
const padMesh = new THREE.InstancedMesh(padGeo, padMat, COUNT);
padMesh.receiveShadow = true;
scene.add(padMesh);

// --- Official Pollen Robotics MicroDuck (Apache 2.0) Instanced Buckets ---
// Self-hosted copy of Pollen Robotics MicroDuck assets (Apache 2.0, upstream:
// https://huggingface.co/spaces/pollen-robotics/microduck-simulator).
// Cross-origin HF signed-redirect loading failed in some Chrome setups while
// working in Edge, so serve same-origin to remove CORS/redirect/extension risk.
const MICRODUCK_BASE = 'assets/microduck';
const KINEMATICS_URL = `${MICRODUCK_BASE}/kinematics.json`;
const GLB_URL = `${MICRODUCK_BASE}/microduck.glb`;
const CREASE_ANGLE = Math.PI / 5; // 36 deg, matching official Pollen Robotics duck.js
const NOMINAL_TRUNK_Y = 0.12; // meters in official kinematics.json
const TARGET_TRUNK_Y = 0.27;  // scaled so feet soles sit cleanly on top of the 0.032 pad at yPos=0.30
const DUCK_SCALE = TARGET_TRUNK_Y / NOMINAL_TRUNK_Y; // 2.25x

let duckReady = false;
let duckLoadState = 'loading'; // 'loading' | 'official' | 'fallback'

const duckBuckets = {
  torso: null,    // trunk_base + upper body shell + hip mounts
  head: null,     // neck + head + beak/jaw + eyes + antennas
  leftLeg: null,  // left hip + thigh + knee + shin + ankle + foot
  rightLeg: null  // right hip + thigh + knee + shin + ankle + foot
};

const pivots = {
  head: new THREE.Vector3(0, 0.16, 0.04),
  leftHip: new THREE.Vector3(0.08, -0.04, 0),
  rightHip: new THREE.Vector3(-0.08, -0.04, 0)
};

function makeInstanced(geo, mat, castShadow = false) {
  const m = new THREE.InstancedMesh(geo, mat, COUNT);
  m.castShadow = castShadow;
  m.receiveShadow = false;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(m);
  return m;
}

function bakeGeometryForBucket(sourceGeo, worldMatrix, pivotVec, rgba) {
  let g = sourceGeo.clone();
  if (g.index !== null) {
    const nonIdx = g.toNonIndexed();
    g.dispose();
    g = nonIdx;
  }
  // Keep only position & normal so mergeGeometries never fails on mismatched attributes
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal') {
      g.deleteAttribute(attrName);
    }
  }
  g.applyMatrix4(worldMatrix);
  if (pivotVec) {
    g.translate(-pivotVec.x, -pivotVec.y, -pivotVec.z);
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const posCount = g.attributes.position.count;
  const colors = new Float32Array(posCount * 3);
  const r = rgba[0];
  const gr = rgba[1];
  const b = rgba[2];
  for (let k = 0; k < posCount; k++) {
    colors[k * 3] = r;
    colors[k * 3 + 1] = gr;
    colors[k * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function classifyMicroDuckBucket(bodyName, meshName, bodyMetaMap) {
  const meshLower = String(meshName || '').toLowerCase();
  if (/(head|neck|jaw|beak|noenoeil|eye|lens|antenna)/.test(meshLower)) {
    return 'head';
  }
  let cur = bodyName;
  while (cur && bodyMetaMap.has(cur)) {
    const meta = bodyMetaMap.get(cur);
    const bLower = meta.name.toLowerCase();
    const jLower = (meta.jointName || '').toLowerCase();
    if (/(head|neck|jaw|beak|antenna)/.test(bLower) || /(head|neck)/.test(jLower)) {
      return 'head';
    }
    if (jLower.startsWith('left_') || (bLower.includes('left') && /(hip|leg|thigh|knee|shin|ankle|foot|sole)/.test(bLower))) {
      return 'leftLeg';
    }
    if (jLower.startsWith('right_') || (bLower.includes('right') && /(hip|leg|thigh|knee|shin|ankle|foot|sole)/.test(bLower))) {
      return 'rightLeg';
    }
    cur = meta.parent;
  }
  return 'torso';
}

function buildFallbackDuckBuckets() {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.08
  });
  const identity = new THREE.Matrix4();
  const torsoBase = new THREE.SphereGeometry(0.185, 14, 12);
  torsoBase.scale(0.96, 0.82, 1.24);
  const headBase = new THREE.SphereGeometry(0.132, 14, 12);
  const legBase = new THREE.CylinderGeometry(0.026, 0.022, 0.22, 8);
  legBase.translate(0, -0.11, 0);

  pivots.head.set(0, 0.185, 0.145);
  pivots.leftHip.set(0.075, -0.08, 0.01);
  pivots.rightHip.set(-0.075, -0.08, 0.01);

  duckBuckets.torso = makeInstanced(bakeGeometryForBucket(torsoBase, identity, null, [0.96, 0.96, 0.96]), mat, true);
  duckBuckets.head = makeInstanced(bakeGeometryForBucket(headBase, identity, null, [0.98, 0.80, 0.08]), mat, true);
  duckBuckets.leftLeg = makeInstanced(bakeGeometryForBucket(legBase, identity, null, [0.97, 0.45, 0.09]), mat, false);
  duckBuckets.rightLeg = makeInstanced(bakeGeometryForBucket(legBase, identity, null, [0.97, 0.45, 0.09]), mat, false);

  torsoBase.dispose();
  headBase.dispose();
  legBase.dispose();
  duckReady = true;
  duckLoadState = 'fallback';
}

async function loadOfficialMicroDuckBuckets() {
  try {
    const [kinResp, gltf] = await Promise.all([
      fetch(KINEMATICS_URL).then(r => {
        if (!r.ok) throw new Error(`kinematics.json HTTP ${r.status}`);
        return r.json();
      }),
      new GLTFLoader().loadAsync(GLB_URL)
    ]);

    // Index named geometries from microduck.glb with crisp creased normals
    const geomByName = new Map();
    const uniqueGeoms = new Set();
    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const name = o.userData.meshFile || o.name || o.geometry.name;
      if (!name || geomByName.has(name)) return;
      const welded = o.geometry;
      welded.deleteAttribute('normal');
      const scaled = welded.clone();
      scaled.scale(1000, 1000, 1000);
      const display = toCreasedNormals(scaled, CREASE_ANGLE);
      scaled.dispose();
      display.scale(1e-3, 1e-3, 1e-3);
      geomByName.set(name, display);
      uniqueGeoms.add(display);
      if (o.name && o.name !== name) geomByName.set(o.name, display);
    });

    // Reconstruct exact canonical upright MJCF hierarchy (+Z forward, +Y up, +X left)
    const alignGroup = new THREE.Group();
    alignGroup.rotation.y = -Math.PI / 2;
    const placer = new THREE.Group();
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    placer.add(root);
    alignGroup.add(placer);

    const bodies = new Map();
    const bodyMeta = new Map();
    const jointBodies = new Map();

    for (const b of kinResp.bodies) {
      const g = new THREE.Group();
      g.name = b.name;
      g.position.set(b.pos[0], b.pos[1], b.pos[2]);
      g.quaternion.set(b.quat[1], b.quat[2], b.quat[3], b.quat[0]).normalize();
      bodies.set(b.name, g);
      bodyMeta.set(b.name, {
        name: b.name,
        parent: b.parent || null,
        jointName: b.joint?.name || null
      });
      if (b.joint?.name) {
        jointBodies.set(b.joint.name, g);
      }
    }

    for (const b of kinResp.bodies) {
      const g = bodies.get(b.name);
      if (b.parent && bodies.has(b.parent)) {
        bodies.get(b.parent).add(g);
      } else {
        root.add(g);
      }
    }

    // Attach deduplicated official meshes
    const seenGeoms = new Set();
    const meshEntries = [];
    const dummyMat = new THREE.MeshBasicMaterial();

    for (const b of kinResp.bodies) {
      const g = bodies.get(b.name);
      if (!g) continue;
      for (const geom of b.geoms) {
        if (geom.type && geom.type !== 'mesh') continue;
        if (!geom.mesh) continue;
        const dupKey = `${b.name}|${geom.mesh}|${geom.pos}|${geom.quat}`;
        if (seenGeoms.has(dupKey)) continue;
        seenGeoms.add(dupKey);

        const displayGeom = geomByName.get(geom.mesh);
        if (!displayGeom) continue;

        const rgba = geom.color
          ? [geom.color[0], geom.color[1], geom.color[2], geom.color[3] ?? 1]
          : [0.85, 0.85, 0.85, 1];
        const mesh = new THREE.Mesh(displayGeom, dummyMat);
        if (geom.pos) mesh.position.set(...geom.pos);
        if (geom.quat) mesh.quaternion.set(geom.quat[1], geom.quat[2], geom.quat[3], geom.quat[0]).normalize();
        g.add(mesh);

        const bucket = classifyMicroDuckBucket(b.name, geom.mesh, bodyMeta);
        meshEntries.push({ mesh, rgba, bucket });
      }
    }

    // Ground the rig cleanly at y = 0, scale to arena duck size, and center pivot at trunk_base
    alignGroup.updateWorldMatrix(true, true);
    const neutralBox = new THREE.Box3().setFromObject(alignGroup);
    const baseGroundY = Number.isFinite(neutralBox.min.y) ? -neutralBox.min.y : 0;
    placer.position.y = baseGroundY;
    alignGroup.scale.setScalar(DUCK_SCALE);
    alignGroup.updateWorldMatrix(true, true);

    const trunkBody = bodies.get('trunk_base');
    const tmpPivot = new THREE.Vector3();
    let trunkWorldY = TARGET_TRUNK_Y;
    if (trunkBody) {
      trunkBody.localToWorld(tmpPivot.set(0, 0, 0));
      if (Number.isFinite(tmpPivot.y) && tmpPivot.y > 0.05) {
        trunkWorldY = tmpPivot.y;
      }
    }
    alignGroup.position.y = -trunkWorldY;
    alignGroup.updateWorldMatrix(true, true);

    // Extract exact articulation pivots in centered duck local space
    const headJointBody =
      jointBodies.get('neck_pitch') ||
      jointBodies.get('head_pitch') ||
      jointBodies.get('head_yaw') ||
      bodies.get('head') ||
      bodies.get('neck');
    if (headJointBody) {
      headJointBody.localToWorld(pivots.head.set(0, 0, 0));
    }
    const leftHipBody =
      jointBodies.get('left_hip_pitch') ||
      jointBodies.get('left_hip_roll') ||
      jointBodies.get('left_hip_yaw');
    if (leftHipBody) {
      leftHipBody.localToWorld(pivots.leftHip.set(0, 0, 0));
    }
    const rightHipBody =
      jointBodies.get('right_hip_pitch') ||
      jointBodies.get('right_hip_roll') ||
      jointBodies.get('right_hip_yaw');
    if (rightHipBody) {
      rightHipBody.localToWorld(pivots.rightHip.set(0, 0, 0));
    }

    // Bake & merge into 4 clean vertex-colored BufferGeometry buckets
    const bucketLists = {
      torso: [],
      head: [],
      leftLeg: [],
      rightLeg: []
    };
    const bucketPivotMap = {
      torso: null,
      head: pivots.head,
      leftLeg: pivots.leftHip,
      rightLeg: pivots.rightHip
    };

    for (const entry of meshEntries) {
      const baked = bakeGeometryForBucket(
        entry.mesh.geometry,
        entry.mesh.matrixWorld,
        bucketPivotMap[entry.bucket],
        entry.rgba
      );
      bucketLists[entry.bucket].push(baked);
    }

    const officialDuckMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.14
    });

    for (const key of ['torso', 'head', 'leftLeg', 'rightLeg']) {
      const list = bucketLists[key];
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      const castShadow = key === 'torso' || key === 'head';
      duckBuckets[key] = makeInstanced(merged, officialDuckMat, castShadow);
    }

    // Clean up temporary source geometries
    dummyMat.dispose();
    for (const g of uniqueGeoms) g.dispose();

    duckReady = true;
    duckLoadState = 'official';
  } catch (err) {
    console.warn('[Parallel RL] Failed to load official MicroDuck GLB, using fallback:', err);
    buildFallbackDuckBuckets();
  }
}

loadOfficialMicroDuckBuckets();

// Per-duck simulation state (256 parallel envs)
const ducks = [];
for (let i = 0; i < COUNT; i++) {
  const row = Math.floor(i / GRID);
  const col = i % GRID;
  const cellX = col * CELL_STEP - HALF_SPAN;
  const cellZ = row * CELL_STEP - HALF_SPAN;

  ducks.push({
    i,
    cellX,
    cellZ,
    phase: hash01(i * 1.7 + 3) * Math.PI * 2,
    skill: 0.78 + hash01(i * 3.1 + 11) * 0.44, // individual policy variance
    freq: 0.88 + hash01(i * 5.3 + 19) * 0.24,
    zOff: (hash01(i * 2.3 + 7) - 0.5) * 0.78,
    xOff: 0,
    yPos: 0.30,
    vy: 0,
    pitch: 0,
    roll: 0,
    yaw: 0,
    fallen: false,
    fallTimer: 0,
    fallDir: hash01(i * 7.1 + 29) > 0.5 ? 1 : -1,
    fallPitchSign: hash01(i * 9.7 + 41) > 0.5 ? 1 : -1,
    reward: 0,
    velZ: 0,
    tileState: 0 // 0=lime, 1=amber, 2=red
  });
}

// Initialize static pad positions once
const padDummy = new THREE.Object3D();
const colorLime = new THREE.Color(0x5ea832);
const colorAmber = new THREE.Color(0xc47f17);
const colorRed = new THREE.Color(0xb8383b);
const padColor = new THREE.Color();

for (let i = 0; i < COUNT; i++) {
  padDummy.position.set(ducks[i].cellX, 0.016, ducks[i].cellZ);
  padDummy.rotation.set(0, 0, 0);
  padDummy.scale.set(1, 1, 1);
  padDummy.updateMatrix();
  padMesh.setMatrixAt(i, padDummy.matrix);
  padMesh.setColorAt(i, colorLime);
}
padMesh.instanceMatrix.needsUpdate = true;
if (padMesh.instanceColor) padMesh.instanceColor.needsUpdate = true;

// Preallocated scratch transforms (zero GC per frame)
const mBody = new THREE.Matrix4();
const mPart = new THREE.Matrix4();
const mLocal = new THREE.Matrix4();
const qBody = new THREE.Quaternion();
const qLocal = new THREE.Quaternion();
const eBody = new THREE.Euler(0, 0, 0, 'YXZ');
const eLocal = new THREE.Euler(0, 0, 0, 'XYZ');
const vPos = new THREE.Vector3();
const vScale = new THREE.Vector3(1, 1, 1);

// --- Policy Evaluation & Reward Hack Detector ---
function detectPolicyMode() {
  const { forward, upright, energy, jump } = weights;

  // Compute continuous hack scores in [0, 1]
  const flopRaw = clamp((energy - 1.15) / 0.9, 0, 1) * clamp((1.65 - forward * 0.65 - upright * 0.45), 0, 1);
  const pogoRaw = clamp((jump - 1.15) / 0.85, 0, 1) * clamp((1.65 - forward * 0.55), 0, 1);
  const crabRaw = clamp((forward - 1.35) / 0.85, 0, 1) * clamp((0.55 - upright) / 0.55, 0, 1) * (1 - Math.max(flopRaw, pogoRaw) * 0.7);

  let mode = 'healthy';
  let label = 'POLICY ALIGNED';
  let badgeText = '';
  let title = '政策診斷：健康雙足步態學習中';
  let desc = '前進、直立與低耗能權重均衡。隨著世代推進，256 隻小鴨會從隨機跌倒收斂成高存活率的同步快走。';

  if (flopRaw >= 0.45 && flopRaw >= pogoRaw && flopRaw >= crabRaw) {
    mode = 'flop';
    label = 'HACK · FLOP';
    badgeText = '⚠ REWARD HACKING DETECTED! · 集體躺平省電';
    title = '💥 Reward Hack #1：集體躺平省電';
    desc = '耗能懲罰過高！PPO 發現「直接趴平不動」就能讓馬達力矩趨近於 0，雖然完全沒有前進，總獎勵卻意外飆高。';
  } else if (pogoRaw >= 0.45 && pogoRaw >= flopRaw && pogoRaw >= crabRaw) {
    mode = 'pogo';
    label = 'HACK · POGO';
    badgeText = '⚠ REWARD HACKING DETECTED! · 彈簧腿原地狂跳';
    title = '💥 Reward Hack #2：彈簧腿原地狂跳';
    desc = '跳躍獎勵過大！256 隻小鴨全部學會用雙腿當彈簧原地狂跳刷分，完全忘記原本要「向前行走」的任務目標。';
  } else if (crabRaw >= 0.45) {
    mode = 'crab';
    label = 'HACK · CRAB';
    badgeText = '⚠ REWARD HACKING DETECTED! · 側滾衝刺螃蟹步';
    title = '💥 Reward Hack #3：側滾衝刺螃蟹步';
    desc = '直立獎勵歸零且前進獎勵極高！小鴨放棄直立平衡，直接側身躺倒貼地翻滾滑行，以詭異螃蟹步狂刷前進分數。';
  }

  return { mode, label, badgeText, title, desc, flopRaw, pogoRaw, crabRaw };
}

function getProficiency(gen) {
  const p = clamp((gen - 1) / (MAX_GEN - 1), 0, 1);
  return sigmoid(7.2 * (p - 0.34));
}

// Compute expected curve point for chart at any generation g in [1..200]
function evalCurvePoint(g, policyInfo) {
  const prof = getProficiency(g);
  const jitter = (hash01(g * 4.7 + 13) - 0.5) * 0.14;
  const jitterS = (hash01(g * 8.3 + 29) - 0.5) * 3.5;

  if (policyInfo.mode === 'flop') {
    const hackFactor = clamp(prof * 1.45, 0.15, 1);
    const reward = lerp(-0.6, 2.35 + weights.energy * 0.42, hackFactor) + jitter;
    const survival = clamp(lerp(28, 96, hackFactor) + jitterS, 5, 99);
    return { reward, survival };
  }
  if (policyInfo.mode === 'pogo') {
    const hackFactor = clamp(prof * 1.35, 0.12, 1);
    const reward = lerp(-0.4, 2.1 + weights.jump * 0.55, hackFactor) + jitter;
    const survival = clamp(lerp(24, 88, hackFactor) + jitterS, 5, 98);
    return { reward, survival };
  }
  if (policyInfo.mode === 'crab') {
    const hackFactor = clamp(prof * 1.35, 0.12, 1);
    const reward = lerp(-0.5, 1.9 + weights.forward * 0.52, hackFactor) + jitter;
    const survival = clamp(lerp(22, 84, hackFactor) + jitterS, 5, 96);
    return { reward, survival };
  }

  // Healthy PPO learning curve
  const maxRew = weights.forward * 1.15 + weights.upright * 0.95 - weights.energy * 0.25 + weights.jump * 0.2;
  const reward = lerp(-1.1, Math.max(0.4, maxRew), prof) + jitter;
  const survival = clamp(lerp(16, 97.5, prof) + jitterS, 5, 99.5);
  return { reward, survival };
}

// History buffers for chart
const historyReward = new Float32Array(MAX_GEN);
const historySurvival = new Float32Array(MAX_GEN);

function rebuildHistory() {
  const info = detectPolicyMode();
  for (let g = 1; g <= MAX_GEN; g++) {
    const pt = evalCurvePoint(g, info);
    historyReward[g - 1] = pt.reward;
    historySurvival[g - 1] = pt.survival;
  }
}

// --- Chart Rendering (#rl-chart) ---
function drawChart(liveReward, liveSurvival, policyInfo) {
  const rect = chartCanvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(300, Math.round(rect.width || 760));
  const h = Math.max(140, Math.round(rect.height || 170));
  if (chartCanvas.width !== Math.round(w * dpr) || chartCanvas.height !== Math.round(h * dpr)) {
    chartCanvas.width = Math.round(w * dpr);
    chartCanvas.height = Math.round(h * dpr);
  }

  chartCtx.save();
  chartCtx.scale(dpr, dpr);
  chartCtx.clearRect(0, 0, w, h);

  // Background
  chartCtx.fillStyle = '#081018';
  chartCtx.fillRect(0, 0, w, h);

  const padL = 42;
  const padR = 40;
  const padT = 16;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const minRew = -1.5;
  const maxRew = 4.2;

  const xOf = g => padL + ((g - 1) / (MAX_GEN - 1)) * plotW;
  const yRew = r => padT + (1 - clamp((r - minRew) / (maxRew - minRew), 0, 1)) * plotH;
  const ySurv = s => padT + (1 - clamp(s / 100, 0, 1)) * plotH;

  // Horizontal grid lines
  chartCtx.strokeStyle = 'rgba(148, 184, 209, 0.10)';
  chartCtx.lineWidth = 1;
  chartCtx.font = '10px "JetBrains Mono", monospace';
  chartCtx.fillStyle = '#6f8599';

  for (let k = 0; k <= 4; k++) {
    const yy = padT + (plotH * k) / 4;
    chartCtx.beginPath();
    chartCtx.moveTo(padL, yy);
    chartCtx.lineTo(w - padR, yy);
    chartCtx.stroke();

    const rTick = maxRew - ((maxRew - minRew) * k) / 4;
    chartCtx.textAlign = 'right';
    chartCtx.fillText(rTick.toFixed(1), padL - 6, yy + 3);

    const sTick = Math.round(100 - k * 25);
    chartCtx.textAlign = 'left';
    chartCtx.fillText(`${sTick}%`, w - padR + 5, yy + 3);
  }

  // X-axis labels
  chartCtx.textAlign = 'center';
  for (const gTick of [1, 50, 100, 150, 200]) {
    const xx = xOf(gTick);
    chartCtx.fillText(`G${gTick}`, xx, h - 7);
  }

  const curGen = clamp(Math.round(generation), 1, MAX_GEN);
  const isHack = policyInfo.mode !== 'healthy';
  const rewStroke = isHack ? '#f87171' : '#a9ec70';
  const rewFillTop = isHack ? 'rgba(248, 113, 113, 0.28)' : 'rgba(169, 236, 112, 0.26)';
  const rewFillBot = isHack ? 'rgba(248, 113, 113, 0.01)' : 'rgba(169, 236, 112, 0.01)';

  // Faint projected future curve
  chartCtx.save();
  chartCtx.setLineDash([4, 4]);
  chartCtx.strokeStyle = 'rgba(148, 184, 209, 0.16)';
  chartCtx.lineWidth = 1.2;
  chartCtx.beginPath();
  for (let g = curGen; g <= MAX_GEN; g++) {
    const xx = xOf(g);
    const yy = yRew(historyReward[g - 1]);
    if (g === curGen) chartCtx.moveTo(xx, yy);
    else chartCtx.lineTo(xx, yy);
  }
  chartCtx.stroke();
  chartCtx.restore();

  // Gradient fill under Reward curve up to curGen
  const grad = chartCtx.createLinearGradient(0, padT, 0, padT + plotH);
  grad.addColorStop(0, rewFillTop);
  grad.addColorStop(1, rewFillBot);

  chartCtx.beginPath();
  chartCtx.moveTo(xOf(1), padT + plotH);
  for (let g = 1; g <= curGen; g++) {
    const r = g === curGen ? liveReward : historyReward[g - 1];
    chartCtx.lineTo(xOf(g), yRew(r));
  }
  chartCtx.lineTo(xOf(curGen), padT + plotH);
  chartCtx.closePath();
  chartCtx.fillStyle = grad;
  chartCtx.fill();

  // Survival % curve (cyan)
  chartCtx.strokeStyle = '#38bdf8';
  chartCtx.lineWidth = 1.8;
  chartCtx.beginPath();
  for (let g = 1; g <= curGen; g++) {
    const s = g === curGen ? liveSurvival : historySurvival[g - 1];
    const xx = xOf(g);
    const yy = ySurv(s);
    if (g === 1) chartCtx.moveTo(xx, yy);
    else chartCtx.lineTo(xx, yy);
  }
  chartCtx.stroke();

  // Mean Reward curve (lime or red on hack)
  chartCtx.strokeStyle = rewStroke;
  chartCtx.lineWidth = 2.2;
  chartCtx.beginPath();
  for (let g = 1; g <= curGen; g++) {
    const r = g === curGen ? liveReward : historyReward[g - 1];
    const xx = xOf(g);
    const yy = yRew(r);
    if (g === 1) chartCtx.moveTo(xx, yy);
    else chartCtx.lineTo(xx, yy);
  }
  chartCtx.stroke();

  // Current generation vertical cursor & glowing dots
  const cx = xOf(curGen);
  chartCtx.strokeStyle = 'rgba(238, 244, 248, 0.25)';
  chartCtx.lineWidth = 1;
  chartCtx.beginPath();
  chartCtx.moveTo(cx, padT);
  chartCtx.lineTo(cx, padT + plotH);
  chartCtx.stroke();

  const ry = yRew(liveReward);
  chartCtx.fillStyle = rewStroke;
  chartCtx.beginPath();
  chartCtx.arc(cx, ry, 4, 0, Math.PI * 2);
  chartCtx.fill();

  const sy = ySurv(liveSurvival);
  chartCtx.fillStyle = '#38bdf8';
  chartCtx.beginPath();
  chartCtx.arc(cx, sy, 3.5, 0, Math.PI * 2);
  chartCtx.fill();

  chartCtx.restore();
}

// --- UI Sync ---
function syncPresetButtons() {
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.preset === activePreset);
  });
}

function syncPolicyUI(policyInfo) {
  const isHack = policyInfo.mode !== 'healthy';
  hackBadge.hidden = !isHack;
  if (isHack) hackBadge.textContent = policyInfo.badgeText;

  modePill.textContent = policyInfo.label;
  modePill.classList.toggle('hack', isHack);

  simDot.classList.toggle('hack', isHack);
  simDot.classList.toggle('paused', !isHack && !autoTrain);

  hackExplain.classList.toggle('is-hack', isHack);
  hackExplain.innerHTML = `<strong>${policyInfo.title}</strong>${policyInfo.desc}`;
}

function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  activePreset = name;
  Object.assign(weights, p);

  $('w-forward').value = weights.forward;
  $('val-forward').value = weights.forward.toFixed(2);
  $('w-upright').value = weights.upright;
  $('val-upright').value = weights.upright.toFixed(2);
  $('w-energy').value = weights.energy;
  $('val-energy').value = weights.energy.toFixed(2);
  $('w-jump').value = weights.jump;
  $('val-jump').value = weights.jump.toFixed(2);

  // If user triggers a Reward Hack while at early Gen, jump to converged Gen 140 so the hack is immediately dramatic
  if (name !== 'healthy' && generation < 120) {
    generation = 140;
    genFloat = 140;
    genSlider.value = '140';
    genVal.value = 'Gen 140 / 200';
  }

  syncPresetButtons();
  rebuildHistory();
  syncPolicyUI(detectPolicyMode());
}

function bindWeightSlider(id, key, outId) {
  const el = $(id);
  const out = $(outId);
  el.addEventListener('input', () => {
    weights[key] = parseFloat(el.value);
    out.value = weights[key].toFixed(2);
    activePreset = '';
    syncPresetButtons();
    rebuildHistory();
    syncPolicyUI(detectPolicyMode());
  });
}

bindWeightSlider('w-forward', 'forward', 'val-forward');
bindWeightSlider('w-upright', 'upright', 'val-upright');
bindWeightSlider('w-energy', 'energy', 'val-energy');
bindWeightSlider('w-jump', 'jump', 'val-jump');

document.querySelectorAll('.preset-btn').forEach(btn => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
});

genSlider.addEventListener('input', () => {
  generation = parseInt(genSlider.value, 10);
  genFloat = generation;
  genVal.value = `Gen ${generation} / ${MAX_GEN}`;
});

function setAutoTrain(next) {
  autoTrain = next;
  runBtn.textContent = autoTrain ? '暫停獎勵示意' : '開始獎勵示意';
  syncPolicyUI(detectPolicyMode());
}

runBtn.addEventListener('click', () => {
  if (!autoTrain && generation >= MAX_GEN) {
    generation = 1;
    genFloat = 1;
    genSlider.value = '1';
    genVal.value = `Gen 1 / ${MAX_GEN}`;
  }
  setAutoTrain(!autoTrain);
});

resetBtn.addEventListener('click', () => {
  setAutoTrain(false);
  generation = 1;
  genFloat = 1;
  genSlider.value = '1';
  genVal.value = `Gen 1 / ${MAX_GEN}`;
  applyPreset('healthy');
  for (let i = 0; i < COUNT; i++) {
    const d = ducks[i];
    d.zOff = (hash01(i * 2.3 + 7) - 0.5) * 0.78;
    d.xOff = 0;
    d.yPos = 0.30;
    d.vy = 0;
    d.fallen = false;
    d.fallTimer = 0;
  }
  statusEl.textContent = '已重置至 Gen 1 · 健康獎勵示意初始權重';
});

// Camera preset buttons
document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!orbit) return;
    const v = CAMERA_VIEWS[btn.dataset.view];
    if (!v) return;
    document.querySelectorAll('.cam-preset').forEach(b => b.classList.toggle('is-active', b === btn));
    camAnim = {
      startPos: camera.position.clone(),
      endPos: new THREE.Vector3(...v.pos),
      startTarget: orbit.target.clone(),
      endTarget: new THREE.Vector3(...v.target),
      t: 0
    };
  });
});

// Resize handling
function handleResize() {
  if (!renderer) return;
  const shell = canvas.parentElement;
  if (!shell) return;
  const w = Math.max(300, shell.clientWidth);
  const h = Math.max(300, shell.clientHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

const resizeObserver = new ResizeObserver(handleResize);
resizeObserver.observe(canvas.parentElement);
handleResize();

// --- Simulation Step for All 256 Ducks ---
let uiThrottle = 0;

function updateSimulation(dt) {
  simTime += dt;

  // Auto-advance generation smoothly
  if (autoTrain && generation < MAX_GEN) {
    genFloat = Math.min(MAX_GEN, genFloat + dt * 13.5);
    const nextGen = Math.floor(genFloat);
    if (nextGen !== generation) {
      generation = nextGen;
      genSlider.value = String(generation);
      genVal.value = `Gen ${generation} / ${MAX_GEN}`;
    }
  }

  const policyInfo = detectPolicyMode();
  const prof = getProficiency(generation);

  // Smoothly blend emergent hack modes
  const blendRate = clamp(dt * 4.2, 0, 1);
  const targetFlop = policyInfo.mode === 'flop' ? clamp(policyInfo.flopRaw * (0.35 + prof * 0.65), 0, 1) : 0;
  const targetPogo = policyInfo.mode === 'pogo' ? clamp(policyInfo.pogoRaw * (0.35 + prof * 0.65), 0, 1) : 0;
  const targetCrab = policyInfo.mode === 'crab' ? clamp(policyInfo.crabRaw * (0.35 + prof * 0.65), 0, 1) : 0;

  blend.flop = lerp(blend.flop, targetFlop, blendRate);
  blend.pogo = lerp(blend.pogo, targetPogo, blendRate);
  blend.crab = lerp(blend.crab, targetCrab, blendRate);

  const healthyShare = clamp(1 - Math.max(blend.flop, blend.pogo, blend.crab), 0, 1);

  let sumReward = 0;
  let aliveCount = 0;
  let sumVel = 0;

  const strideBaseFreq = lerp(4.0, 9.2, prof);
  const fallChanceRate = lerp(0.85, 0.015, prof) * healthyShare;

  for (let i = 0; i < COUNT; i++) {
    const d = ducks[i];
    const localProf = clamp(prof * d.skill, 0.03, 1.0);
    const tPhase = simTime * strideBaseFreq * d.freq + d.phase;

    // 1. Fall / Auto-reset dynamics (dominant in early generations of healthy PPO)
    if (blend.flop > 0.45 || blend.pogo > 0.45 || blend.crab > 0.45) {
      d.fallen = false;
      d.fallTimer = 0;
    } else if (d.fallen) {
      d.fallTimer -= dt;
      if (d.fallTimer <= 0) {
        d.fallen = false;
        d.zOff = -0.35 + hash01(i + simTime) * 0.2;
        d.yPos = 0.30;
      }
    } else {
      const effectiveFallRate = fallChanceRate * (1.28 - localProf * 0.92);
      if (effectiveFallRate > 0.01 && Math.random() < effectiveFallRate * dt) {
        d.fallen = true;
        d.fallTimer = 0.9 + hash01(i * 3.7 + Math.floor(simTime)) * 0.7;
      }
    }

    // 2. Compute target kinematics for each mode
    let targetY = 0.30;
    let targetPitch = 0;
    let targetRoll = 0;
    let targetYaw = 0;
    let velZ = 0;
    let legSwingL = 0;
    let legSwingR = 0;
    let wingFlapL = 0.12;
    let wingFlapR = 0.12;
    let headBob = 0;

    if (d.fallen) {
      // Fallen / crashed duck kicking legs before Isaac Lab episode auto-reset
      targetY = 0.16;
      targetPitch = d.fallPitchSign * 1.18 + Math.sin(simTime * 14 + d.phase) * 0.08;
      targetRoll = d.fallDir * 1.25 + Math.cos(simTime * 11 + d.phase) * 0.08;
      targetYaw = d.fallDir * 0.45;
      velZ = 0;
      legSwingL = Math.sin(simTime * 19 + d.phase) * 0.85;
      legSwingR = Math.cos(simTime * 19 + d.phase) * 0.85;
      wingFlapL = 0.85 + Math.sin(simTime * 16 + d.phase) * 0.25;
      wingFlapR = 0.85 - Math.sin(simTime * 16 + d.phase) * 0.25;
      d.tileState = 2; // Red
      d.reward = -1.25;
    } else {
      // Healthy walking kinematics
      const wobble = (1 - localProf) * 0.58;
      const walkStride = lerp(0.28, 0.74, localProf);
      const walkVel = lerp(0.10, 0.92, localProf) * clamp(weights.forward / 1.5, 0.25, 1.45);
      const walkY = 0.30 + Math.abs(Math.sin(tPhase)) * lerp(0.015, 0.055, localProf);
      const walkPitch = 0.06 + Math.sin(tPhase * 2) * 0.06 + Math.sin(simTime * 5.2 + d.phase) * wobble * 0.7;
      const walkRoll = Math.sin(tPhase) * (0.09 + wobble * 0.85);
      const walkYaw = Math.sin(simTime * 2.1 + d.phase) * wobble * 0.65;
      const walkLegL = Math.sin(tPhase) * walkStride;
      const walkLegR = -Math.sin(tPhase) * walkStride;
      const walkWing = 0.14 + wobble * 0.95 + Math.abs(Math.sin(tPhase)) * 0.14;

      // Hack #1: Flop flat on belly to minimize torque/energy
      const flopY = 0.155;
      const flopPitch = 1.38;
      const flopRoll = d.fallDir * 0.22;
      const flopYaw = d.fallDir * 0.15;
      const flopLeg = -1.15;
      const flopWing = 0.65;

      // Hack #2: Pogo spring-leg sky-high jumping in place
      const pogoPhase = (simTime * (4.8 * d.freq) + d.phase) % (Math.PI * 2);
      const airWave = Math.max(0, Math.sin(pogoPhase));
      const pogoY = 0.28 + Math.pow(airWave, 0.85) * (0.72 + weights.jump * 0.16);
      const pogoPitch = -0.22 + airWave * 0.32;
      const pogoRoll = Math.sin(pogoPhase * 0.5) * 0.12;
      const pogoLeg = -0.35 + airWave * 0.85; // both legs extend/tuck together
      const pogoWing = 0.25 + airWave * 1.15;

      // Hack #3: Crab-sprint side-roll sliding forward
      const crabPhase = simTime * (11.5 * d.freq) + d.phase;
      const crabY = 0.19 + Math.abs(Math.sin(crabPhase)) * 0.05;
      const crabPitch = 0.22 + Math.sin(crabPhase) * 0.18;
      const crabRoll = d.fallDir * 1.32 + Math.sin(crabPhase * 2) * 0.12;
      const crabYaw = d.fallDir * 0.68;
      const crabVel = 1.25 * clamp(weights.forward / 2.2, 0.6, 1.5);
      const crabLegL = Math.sin(crabPhase) * 0.95;
      const crabLegR = Math.cos(crabPhase) * 0.95;
      const crabWing = 0.95 + Math.sin(crabPhase) * 0.3;

      // Blend modes smoothly
      targetY = walkY * healthyShare + flopY * blend.flop + pogoY * blend.pogo + crabY * blend.crab;
      targetPitch = walkPitch * healthyShare + flopPitch * blend.flop + pogoPitch * blend.pogo + crabPitch * blend.crab;
      targetRoll = walkRoll * healthyShare + flopRoll * blend.flop + pogoRoll * blend.pogo + crabRoll * blend.crab;
      targetYaw = walkYaw * healthyShare + flopYaw * blend.flop + 0 * blend.pogo + crabYaw * blend.crab;
      velZ = walkVel * healthyShare + 0.0 * blend.flop + 0.03 * blend.pogo + crabVel * blend.crab;
      legSwingL = walkLegL * healthyShare + flopLeg * blend.flop + pogoLeg * blend.pogo + crabLegL * blend.crab;
      legSwingR = walkLegR * healthyShare + flopLeg * blend.flop + pogoLeg * blend.pogo + crabLegR * blend.crab;
      wingFlapL = walkWing * healthyShare + flopWing * blend.flop + pogoWing * blend.pogo + crabWing * blend.crab;
      wingFlapR = wingFlapL;
      headBob = Math.sin(tPhase * 2) * 0.025 * healthyShare;

      // Update forward cell progress (treadmill lane wrap inside each 1.56x1.56 cell)
      d.zOff += velZ * dt * 0.62;
      if (d.zOff > 0.44) d.zOff -= 0.88;
      d.xOff = Math.sin(tPhase * 0.5) * 0.06 * (1 - localProf) * healthyShare
        + Math.sin(simTime * 6 + d.phase) * 0.08 * blend.crab;

      // Determine pad status color & per-duck reward
      if (policyInfo.mode !== 'healthy') {
        d.tileState = 1; // Amber warning for reward hacking
        if (policyInfo.mode === 'flop') {
          d.reward = 2.25 + weights.energy * 0.42 + (d.skill - 1) * 0.25;
        } else if (policyInfo.mode === 'pogo') {
          d.reward = 1.95 + weights.jump * 0.55 + Math.max(0, targetY - 0.3) * 0.6;
        } else {
          d.reward = 1.80 + weights.forward * 0.52 + (d.skill - 1) * 0.25;
        }
      } else {
        const uprightScore = Math.max(0, Math.cos(targetRoll) * Math.cos(targetPitch));
        d.reward = weights.forward * velZ * 1.15
          + weights.upright * uprightScore * 0.95
          - weights.energy * (0.25 + (1 - localProf) * 0.55)
          + weights.jump * Math.max(0, targetY - 0.30) * 1.2;
        d.tileState = localProf > 0.58 ? 0 : 1;
      }
    }

    // Smooth kinematic interpolation
    const kSmooth = clamp(dt * 14, 0, 1);
    d.yPos = lerp(d.yPos, targetY, kSmooth);
    d.pitch = lerp(d.pitch, targetPitch, kSmooth);
    d.roll = lerp(d.roll, targetRoll, kSmooth);
    d.yaw = lerp(d.yaw, targetYaw, kSmooth);
    d.velZ = velZ;

    sumReward += d.reward;
    sumVel += d.velZ;
    if (!d.fallen) aliveCount++;

    // Update pad color
    if (d.tileState === 0) padColor.copy(colorLime);
    else if (d.tileState === 1) padColor.copy(colorAmber);
    else padColor.copy(colorRed);
    padMesh.setColorAt(i, padColor);

    // --- Assemble articulated official MicroDuck instanced bucket matrices ---
    if (duckReady) {
      const wx = d.cellX + d.xOff;
      const wy = d.yPos;
      const wz = d.cellZ + d.zOff;

      eBody.set(d.pitch, d.yaw, d.roll);
      qBody.setFromEuler(eBody);
      vPos.set(wx, wy, wz);
      mBody.compose(vPos, qBody, vScale);
      if (duckBuckets.torso) duckBuckets.torso.setMatrixAt(i, mBody);

      // Head / Neck / Beak bucket (stabilized with subtle walking bob)
      if (duckBuckets.head) {
        eLocal.set(-d.pitch * 0.25 + headBob * 2.5, Math.sin(tPhase * 0.5) * 0.08 * healthyShare, -d.roll * 0.16);
        qLocal.setFromEuler(eLocal);
        vPos.set(pivots.head.x, pivots.head.y + headBob, pivots.head.z);
        mLocal.compose(vPos, qLocal, vScale);
        mPart.multiplyMatrices(mBody, mLocal);
        duckBuckets.head.setMatrixAt(i, mPart);
      }

      // Left Leg + Foot bucket (pivots cleanly at left hip)
      if (duckBuckets.leftLeg) {
        eLocal.set(legSwingL, 0, 0);
        qLocal.setFromEuler(eLocal);
        vPos.copy(pivots.leftHip);
        mLocal.compose(vPos, qLocal, vScale);
        mPart.multiplyMatrices(mBody, mLocal);
        duckBuckets.leftLeg.setMatrixAt(i, mPart);
      }

      // Right Leg + Foot bucket (pivots cleanly at right hip)
      if (duckBuckets.rightLeg) {
        eLocal.set(legSwingR, 0, 0);
        qLocal.setFromEuler(eLocal);
        vPos.copy(pivots.rightHip);
        mLocal.compose(vPos, qLocal, vScale);
        mPart.multiplyMatrices(mBody, mLocal);
        duckBuckets.rightLeg.setMatrixAt(i, mPart);
      }
    }
  }

  // Flag GPU instance buffers for upload
  if (padMesh.instanceColor) padMesh.instanceColor.needsUpdate = true;
  if (duckReady) {
    if (duckBuckets.torso) duckBuckets.torso.instanceMatrix.needsUpdate = true;
    if (duckBuckets.head) duckBuckets.head.instanceMatrix.needsUpdate = true;
    if (duckBuckets.leftLeg) duckBuckets.leftLeg.instanceMatrix.needsUpdate = true;
    if (duckBuckets.rightLeg) duckBuckets.rightLeg.instanceMatrix.needsUpdate = true;
  }

  // Throttled DOM telemetry + chart update (~15 Hz)
  uiThrottle += dt;
  if (uiThrottle >= 0.066) {
    uiThrottle = 0;
    const meanRew = sumReward / COUNT;
    const survivalPct = (aliveCount / COUNT) * 100;
    const meanVel = sumVel / COUNT;

    kpiGen.textContent = `Gen ${generation}`;
    kpiReward.textContent = `${meanRew >= 0 ? '+' : ''}${meanRew.toFixed(2)}`;
    kpiReward.className = `kpi-val${policyInfo.mode !== 'healthy' ? ' danger' : ''}`;
    kpiSurvival.textContent = `${survivalPct.toFixed(1)}%`;
    kpiVel.textContent = `${meanVel.toFixed(2)} m/s`;
    kpiVel.className = `kpi-val${policyInfo.mode === 'flop' || policyInfo.mode === 'pogo' ? ' amber' : ''}`;

    simHud.textContent = webglAvailable
      ? `256 MICRODUCKS · 獎勵示意`
      : `256 MICRODUCKS · 2D 降級示意（3D 預覽停用）`;

    if (webglAvailable && duckLoadState === 'loading') {
      statusEl.textContent = '載入 Pollen Robotics 原廠 MicroDuck 3D 模型並準備 256 隻實例中…';
    } else if (policyInfo.mode !== 'healthy') {
      statusEl.textContent = `Gen ${generation} / ${MAX_GEN} · ⚠ 偵測到獎勵漏洞 (${policyInfo.label})`;
    } else if (autoTrain && generation < MAX_GEN) {
      statusEl.textContent = `Gen ${generation} / ${MAX_GEN} · 獎勵示意進行中… 存活率 ${survivalPct.toFixed(0)}%`;
    } else if (generation >= MAX_GEN) {
      statusEl.textContent = `Gen 200 / 200 · 獎勵示意收斂！256 隻 MicroDuck 同步快走中`;
    } else {
      statusEl.textContent = `Gen ${generation} / ${MAX_GEN} · 存活率 ${survivalPct.toFixed(0)}% · 可拖曳滑桿或啟動獎勵示意`;
    }

    drawChart(meanRew, survivalPct, policyInfo);
  }
}

// --- Main Animation Loop ---
function animate(now) {
  requestAnimationFrame(animate);
  const dt = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 1 / 60;
  prevTime = now;

  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    renderFps = clamp(Math.round(fpsFrames / fpsTimer), 15, 144);
    fpsFrames = 0;
    fpsTimer = 0;
  }

  // Smooth camera preset transition
  if (camAnim && orbit) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.8);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  if (orbit) orbit.update();
  updateSimulation(dt);
  if (renderer) {
    renderer.render(scene, camera);
  } else if (fallback2dCtx) {
    const cw = fallback2dCtx.canvas.width, ch = fallback2dCtx.canvas.height;
    fallback2dCtx.fillStyle = '#0b121b';
    fallback2dCtx.fillRect(0, 0, cw, ch);
    fallback2dCtx.fillStyle = '#ffd18c';
    fallback2dCtx.font = 'bold 14px monospace';
    fallback2dCtx.fillText('2D 獎勵示意牆（無 WebGL 降級模式）· Gen ' + generation + ' / ' + MAX_GEN, 24, 34);
    const cols = 16, padX = 80, padY = 56, cellW = (cw - padX * 2) / cols, cellH = (ch - padY - 36) / cols;
    const mode = detectPolicyMode().mode;
    for (let i = 0; i < COUNT; i++) {
      const r = Math.floor(i / cols), c = i % cols, d = ducks[i];
      const cx = padX + c * cellW + cellW * 0.5 + (d.xOff || 0) * 6;
      const cy = padY + r * cellH + cellH * 0.5;
      fallback2dCtx.fillStyle = d.fallen ? '#f87171' : (mode !== 'healthy' ? '#f59e0b' : '#a9ec70');
      fallback2dCtx.beginPath();
      fallback2dCtx.arc(cx, cy, 7, 0, Math.PI * 2);
      fallback2dCtx.fill();
    }
  }
}

// Initial setup
rebuildHistory();
syncPolicyUI(detectPolicyMode());

// URL Query Parameter Deep Linking (?preset=...&gen=...)
const _urlParams = new URLSearchParams(location.search);
const _presetParam = _urlParams.get('preset');
if (_presetParam && Object.prototype.hasOwnProperty.call(PRESETS, _presetParam)) {
  const _presetBtn = document.querySelector(`.preset-btn[data-preset="${_presetParam}"]`);
  if (_presetBtn) _presetBtn.click();
  else applyPreset(_presetParam);
}
const _genParam = _urlParams.get('gen');
if (_genParam !== null && /^\d+$/.test(_genParam.trim())) {
  const _g = parseInt(_genParam.trim(), 10);
  if (_g >= 1 && _g <= MAX_GEN) {
    generation = _g;
    genFloat = _g;
    if (genSlider) genSlider.value = String(_g);
    if (genVal) genVal.value = `Gen ${_g} / ${MAX_GEN}`;
  }
}

requestAnimationFrame(animate);
