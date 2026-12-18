import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

const $ = id => document.getElementById(id);

const SO101_ROOT = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';
const SO101_ASSETS = SO101_ROOT + 'assets/';

const CAMERA_VIEWS = {
  iso: { pos: [0.54, 0.39, 0.48], target: [0.15, 0.11, 0.0] },
  front: { pos: [0.68, 0.26, 0.0], target: [0.14, 0.12, 0.0] },
  side: { pos: [0.16, 0.26, 0.64], target: [0.16, 0.11, 0.0] },
  top: { pos: [0.16, 0.74, 0.06], target: [0.16, 0.04, 0.0] }
};

const TASKS = {
  lift_cube: {
    id: 'LeIsaac-SO101-LiftCube-v0',
    envFile: 'envs/so101_lift_cube.py',
    label: '舉升橘色方塊',
    prompt: 'Lift the orange cube above 14 cm target height.',
    nominalSteps: 118
  },
  pick_orange: {
    id: 'LeIsaac-SO101-PickOrange-v0',
    envFile: 'envs/so101_pick_orange.py',
    label: '抓取橘子入盤',
    prompt: 'Pick up the orange fruit and place it into the ceramic plate.',
    nominalSteps: 164
  },
  clean_desk: {
    id: 'LeIsaac-SO101-CleanDesk-v0',
    envFile: 'envs/so101_clean_toytable.py',
    label: '整理桌面收納',
    prompt: 'Sort the cyan cube and stylus pen into the organizer tray.',
    nominalSteps: 248
  }
};

const POLICIES = {
  act: {
    name: 'ACT',
    subtitle: 'Action Chunking Transformer',
    chunkHorizon: 16,
    latencyMs: 18,
    smoothness: 'Chunked Spline',
    speedMult: 1.0,
    noiseAmp: 0.0022,
    chunkQuant: 0.065,
    policyPath: taskKey => `LightwheelAI/act_so101_${taskKey}`,
    successRate: { lift_cube: 0.90, pick_orange: 0.84, clean_desk: 0.74 }
  },
  diffusion: {
    name: 'Diffusion Policy',
    subtitle: 'Denoising Action Diffusion',
    chunkHorizon: 8,
    latencyMs: 34,
    smoothness: 'Denoised SDE',
    speedMult: 0.94,
    noiseAmp: 0.0052,
    chunkQuant: 0.03,
    policyPath: taskKey => `LightwheelAI/diffusion_so101_${taskKey}`,
    successRate: { lift_cube: 0.86, pick_orange: 0.80, clean_desk: 0.70 }
  },
  smolvla: {
    name: 'SmolVLA',
    subtitle: '450M Vision-Language-Action',
    chunkHorizon: 10,
    latencyMs: 46,
    smoothness: 'VLA Autoregressive',
    speedMult: 0.84,
    noiseAmp: 0.0036,
    chunkQuant: 0.04,
    policyPath: () => 'lerobot/smolvla_base',
    successRate: { lift_cube: 0.80, pick_orange: 0.75, clean_desk: 0.68 }
  },
  groot: {
    name: 'GR00T N1.5',
    subtitle: 'NVIDIA Foundation Policy',
    chunkHorizon: 16,
    latencyMs: 28,
    smoothness: 'Min-Jerk Diffusion',
    speedMult: 1.12,
    noiseAmp: 0.0008,
    chunkQuant: 0.0,
    policyPath: () => 'nvidia/GR00T-N1.5-3B',
    successRate: { lift_cube: 0.96, pick_orange: 0.92, clean_desk: 0.86 }
  }
};

const READY_Q = [0.0, -0.45, 0.72, 0.85, 0.0, 0.95];

// --- DOM References ---
const canvas = $('scene');
const frontCanvas = $('front-cam');
const wristCanvas = $('wrist-cam');
const frontCtx = frontCanvas.getContext('2d');
const wristCtx = wristCanvas.getContext('2d');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const taskHud = $('task-hud');
const phaseHud = $('phase-hud');
const policyPill = $('policy-pill');
const policyMetaEl = $('policy-meta');
const statusEl = $('status');
const cliCodeEl = $('cli-code');
const episodeStripEl = $('episode-strip');
const mSr = $('m-sr');
const mSteps = $('m-steps');
const mReward = $('m-reward');

let currentTask = 'lift_cube';
let currentPolicy = 'groot';

// --- Three.js PBR Studio Scene ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0b121b);
threeScene.fog = new THREE.FogExp2(0x0b121b, 0.42);

const camera = new THREE.PerspectiveCamera(38, 820 / 500, 0.01, 20);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Dedicated offscreen WebGL renderer for crisp dual observation cameras (#front-cam & #wrist-cam)
const auxRenderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
auxRenderer.setSize(320, 200, false);
auxRenderer.shadowMap.enabled = true;
auxRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
auxRenderer.toneMapping = THREE.ACESFilmicToneMapping;
auxRenderer.toneMappingExposure = 1.12;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
threeScene.environment = envRT.texture;
threeScene.environmentIntensity = 0.68;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.22;
orbit.maxDistance = 1.75;
orbit.maxPolarAngle = Math.PI * 0.492;
let camAnim = null;
orbit.addEventListener('start', () => {
  camAnim = null;
});
orbit.update();

// Studio 3-point lighting
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(0.85, 1.35, 0.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 3.6;
const shadowBound = 0.58;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.0035;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
rimLight.position.set(-0.9, 0.7, -0.8);
threeScene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xa9ec70, 0.35);
fillLight.position.set(-0.45, 0.45, 0.75);
threeScene.add(fillLight);

// --- Isaac-Sim-Inspired Tabletop Workbench ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(6, 6),
  new THREE.MeshStandardMaterial({ color: 0x091018, roughness: 0.92, metalness: 0.1 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.022;
floor.receiveShadow = true;
threeScene.add(floor);

// Workbench slab
const benchTop = new THREE.Mesh(
  new THREE.BoxGeometry(0.92, 0.02, 0.76),
  new THREE.MeshStandardMaterial({ color: 0x121d2b, roughness: 0.78, metalness: 0.18 })
);
benchTop.position.set(0.16, -0.0102, 0);
benchTop.receiveShadow = true;
threeScene.add(benchTop);

// Isaac Lab emerald/cyan edge trim around workbench
const benchTrim = new THREE.Mesh(
  new THREE.BoxGeometry(0.928, 0.004, 0.768),
  new THREE.MeshStandardMaterial({
    color: 0x1e2e40,
    emissive: 0x163428,
    emissiveIntensity: 0.6,
    roughness: 0.35,
    metalness: 0.65
  })
);
benchTrim.position.set(0.16, -0.018, 0);
threeScene.add(benchTrim);

// Subtle metric workbench grid
const grid = new THREE.GridHelper(0.86, 22, 0x2c465c, 0x18293a);
grid.position.set(0.16, 0.0003, 0);
grid.material.transparent = true;
grid.material.opacity = 0.55;
threeScene.add(grid);

// Precision circular robotics turntable mat under SO-101 base
const basePad = new THREE.Mesh(
  new THREE.CylinderGeometry(0.105, 0.112, 0.004, 64),
  new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.42, metalness: 0.58 })
);
basePad.position.set(0.015, -0.0018, 0);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.108, 0.113, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.set(0.015, 0.0006, 0);
threeScene.add(baseRing);

// Front Observation Camera (observation.images.front)
const frontCam = new THREE.PerspectiveCamera(42, 320 / 200, 0.02, 4.5);
frontCam.position.set(0.57, 0.27, 0.01);
frontCam.lookAt(0.16, 0.08, 0.0);

// Wrist Observation Camera (observation.images.wrist — attached dynamically to SO-101 gripper body)
const wristCam = new THREE.PerspectiveCamera(64, 320 / 200, 0.012, 3.5);
wristCam.position.set(0.18, 0.24, 0.0);
wristCam.lookAt(0.20, 0.02, 0.0);
threeScene.add(wristCam);

// MuJoCo Z-up -> Three.js Y-up root container for SO-101
const worldGroup = new THREE.Group();
worldGroup.rotation.x = -Math.PI / 2;
threeScene.add(worldGroup);

// --- SO-101 Exact MJCF Kinematic Loader (DOMParser + STLLoader) ---
const joints = []; // [{ name, pivot, axis, min, max, q }]
let tcpMarker = new THREE.Object3D();
let gripperBodyRef = null;
let armReady = false;

function parseVec(str, fallback) {
  if (!str) return fallback.slice();
  const parts = str.trim().split(/\s+/).map(Number);
  return parts.length >= fallback.length ? parts : fallback.slice();
}

function makePbrMaterial(rgba) {
  const [r, g, b, a] = rgba;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const isServoDark = lum < 0.2;
  const color = new THREE.Color();
  if (isServoDark) {
    color.setRGB(0.14, 0.16, 0.20, THREE.SRGBColorSpace);
  } else {
    color.setRGB(r, g, b, THREE.SRGBColorSpace);
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: isServoDark ? 0.32 : 0.38,
    metalness: isServoDark ? 0.42 : 0.08,
    transparent: a < 0.99,
    opacity: a
  });
}


// MuJoCo quaternions are (w,x,y,z) and are NOT always unit length in the
// source MJCF (e.g. quat="1 1 1 1", "1 -1 -1 -1"). THREE assumes unit
// quaternions; feeding those raw scales/shears every link (broken model).
// Always normalize when converting MJCF -> THREE.
function setMjcfQuat(obj, q) {
  obj.quaternion.set(q[1], q[2], q[3], q[0]).normalize();
}

function parseDefaults(doc) {
  const defaults = new Map();
  function walkDefault(el, inherited) {
    const cls = el.getAttribute('class') || 'main';
    const next = {
      geom: { ...inherited.geom },
      joint: { ...inherited.joint }
    };
    for (const child of el.children) {
      if (child.tagName === 'geom') {
        for (const attr of child.attributes) next.geom[attr.name] = attr.value;
      } else if (child.tagName === 'joint') {
        for (const attr of child.attributes) next.joint[attr.name] = attr.value;
      }
    }
    defaults.set(cls, next);
    for (const child of el.children) {
      if (child.tagName === 'default') walkDefault(child, next);
    }
  }
  const topDefaults = doc.querySelectorAll('mujoco > default');
  for (const d of topDefaults) {
    walkDefault(d, { geom: {}, joint: {} });
  }
  return defaults;
}

async function loadOfficialSO101() {
  const res = await fetch(SO101_ROOT + 'so101.xml');
  if (!res.ok) throw new Error(`無法讀取 so101.xml (${res.status})`);
  const xmlText = await res.text();
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('so101.xml 解析失敗');

  const defaults = parseDefaults(doc);

  // Materials
  const materials = new Map();
  for (const mEl of doc.querySelectorAll('asset > material')) {
    const name = mEl.getAttribute('name');
    const rgba = parseVec(mEl.getAttribute('rgba'), [0.85, 0.85, 0.85, 1]);
    if (name) materials.set(name, makePbrMaterial(rgba));
  }
  const fallbackMat = makePbrMaterial([0.92, 0.72, 0.14, 1]);

  // Meshes
  const meshDefs = new Map();
  const uniqueFiles = new Set();
  for (const meshEl of doc.querySelectorAll('asset > mesh')) {
    const file = meshEl.getAttribute('file');
    if (!file) continue;
    const baseName = file.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
    const name = meshEl.getAttribute('name') || baseName;
    const scale = parseVec(meshEl.getAttribute('scale'), [1, 1, 1]);
    meshDefs.set(name, { file, scale });
    uniqueFiles.add(file);
  }

  // Load all STL meshes in parallel
  const loader = new STLLoader();
  const geoByFile = new Map();
  const entries = await Promise.all(
    [...uniqueFiles].map(async file => {
      const geo = await loader.loadAsync(SO101_ASSETS + file);
      geo.computeBoundingBox();
      const bbSize = new THREE.Vector3();
      geo.boundingBox?.getSize(bbSize);
      if (Math.max(bbSize.x, bbSize.y, bbSize.z) > 1.5) {
        geo.scale(0.001, 0.001, 0.001);
      }
      geo.computeVertexNormals();
      return [file, geo];
    })
  );
  for (const [file, geo] of entries) geoByFile.set(file, geo);

  const worldbody = doc.querySelector('worldbody');
  if (!worldbody) throw new Error('so101.xml 缺少 worldbody');

  let foundSite = null;

  function buildBody(bodyEl, parentObj, inheritedClass) {
    const childClass = bodyEl.getAttribute('childclass') || inheritedClass;
    const bName = bodyEl.getAttribute('name') || '';

    const bodyGroup = new THREE.Group();
    bodyGroup.name = bName;
    const pos = parseVec(bodyEl.getAttribute('pos'), [0, 0, 0]);
    bodyGroup.position.set(pos[0], pos[1], pos[2]);
    if (bodyEl.hasAttribute('quat')) {
      const q = parseVec(bodyEl.getAttribute('quat'), [1, 0, 0, 0]);
      setMjcfQuat(bodyGroup, q);
    }
    parentObj.add(bodyGroup);

    // Check direct child hinge joint
    let contentParent = bodyGroup;
    const jointEl = [...bodyEl.children].find(c => c.tagName === 'joint');
    if (jointEl) {
      const jCls = jointEl.getAttribute('class') || childClass || 'main';
      const jDef = defaults.get(jCls)?.joint || defaults.get('main')?.joint || {};
      const jName = jointEl.getAttribute('name') || `joint_${joints.length}`;
      const jPos = parseVec(jointEl.getAttribute('pos') || jDef.pos, [0, 0, 0]);
      const jAxisArr = parseVec(jointEl.getAttribute('axis') || jDef.axis, [0, 0, 1]);
      const jRange = parseVec(jointEl.getAttribute('range') || jDef.range, [-1.7, 1.7]);

      const pivot = new THREE.Group();
      pivot.name = `pivot_${jName}`;
      pivot.position.set(jPos[0], jPos[1], jPos[2]);
      bodyGroup.add(pivot);

      const content = new THREE.Group();
      content.position.set(-jPos[0], -jPos[1], -jPos[2]);
      pivot.add(content);
      contentParent = content;

      joints.push({
        name: jName,
        pivot,
        axis: new THREE.Vector3(jAxisArr[0], jAxisArr[1], jAxisArr[2]).normalize(),
        min: jRange[0],
        max: jRange[1],
        q: 0
      });
    }

    if (bName === 'gripper' || bName.includes('gripper')) {
      if (!gripperBodyRef) gripperBodyRef = contentParent;
    }

    // Attach visual geoms
    for (const child of bodyEl.children) {
      if (child.tagName === 'geom') {
        const gCls = child.getAttribute('class') || childClass || 'main';
        const gDef = defaults.get(gCls)?.geom || defaults.get('main')?.geom || {};
        const groupStr = child.getAttribute('group') ?? gDef.group;
        const groupNum = groupStr !== undefined ? Number(groupStr) : 0;
        if (gCls === 'collision' || groupNum > 2) continue;

        const meshName = child.getAttribute('mesh');
        if (!meshName) continue;
        const def = meshDefs.get(meshName);
        if (!def) continue;
        const geo = geoByFile.get(def.file);
        if (!geo) continue;

        const matName = child.getAttribute('material') || gDef.material;
        let mat = matName && materials.has(matName) ? materials.get(matName) : fallbackMat;
        if (child.hasAttribute('rgba')) {
          mat = makePbrMaterial(parseVec(child.getAttribute('rgba'), [0.85, 0.85, 0.85, 1]));
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.scale.set(def.scale[0], def.scale[1], def.scale[2]);
        const gPos = parseVec(child.getAttribute('pos'), [0, 0, 0]);
        mesh.position.set(gPos[0], gPos[1], gPos[2]);
        if (child.hasAttribute('quat')) {
          const gq = parseVec(child.getAttribute('quat'), [1, 0, 0, 0]);
          setMjcfQuat(mesh, gq);
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        contentParent.add(mesh);
      } else if (child.tagName === 'site') {
        const sName = child.getAttribute('name') || '';
        const siteObj = new THREE.Object3D();
        siteObj.name = sName;
        const sPos = parseVec(child.getAttribute('pos'), [0, 0, 0]);
        siteObj.position.set(sPos[0], sPos[1], sPos[2]);
        if (child.hasAttribute('quat')) {
          const sq = parseVec(child.getAttribute('quat'), [1, 0, 0, 0]);
          setMjcfQuat(siteObj, sq);
        }
        contentParent.add(siteObj);
        if (sName === 'gripperframe' || sName.includes('gripper')) {
          foundSite = siteObj;
        }
      } else if (child.tagName === 'body') {
        buildBody(child, contentParent, childClass);
      }
    }
  }

  for (const child of worldbody.children) {
    if (child.tagName === 'body') {
      buildBody(child, worldGroup, 'main');
    }
  }

  // Attach TCP marker & Wrist Camera directly to the SO-101 gripper link
  if (foundSite) {
    tcpMarker = foundSite;
  } else if (gripperBodyRef) {
    tcpMarker = new THREE.Object3D();
    tcpMarker.position.set(0.0, 0.0, -0.095);
    gripperBodyRef.add(tcpMarker);
  }

  if (gripperBodyRef) {
    threeScene.remove(wristCam);
    gripperBodyRef.add(wristCam);
    // Compute TCP local position inside gripperBodyRef so wristCam always looks straight at the jaws
    worldGroup.updateMatrixWorld(true);
    const tcpWorld = new THREE.Vector3();
    tcpMarker.getWorldPosition(tcpWorld);
    const tcpLocal = gripperBodyRef.worldToLocal(tcpWorld.clone());
    // Place wrist camera slightly offset behind & above the jaw housing, aiming right at TCP
    const dir = tcpLocal.lengthSq() > 1e-6 ? tcpLocal.clone().normalize() : new THREE.Vector3(0, 0, -1);
    const upHint = Math.abs(dir.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3().crossVectors(dir, upHint).normalize();
    const mountOffset = new THREE.Vector3().crossVectors(side, dir).normalize();
    wristCam.position.copy(tcpLocal).addScaledVector(dir, -0.095).addScaledVector(mountOffset, 0.048);
    wristCam.up.copy(mountOffset);
    wristCam.lookAt(tcpLocal.clone().addScaledVector(dir, 0.04));
  }

  // Sanity guard: a correctly assembled SO-101 spans ~0.45 m. If the
  // bounding box is absurd, something in the MJCF->THREE conversion broke;
  // throw so the caller swaps in the procedural fallback instead of
  // showing a mangled model.
  worldGroup.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(worldGroup);
  const bboxSize = bbox.getSize(new THREE.Vector3());
  const maxSpan = Math.max(bboxSize.x, bboxSize.y, bboxSize.z);
  if (joints.length !== 6 || !(maxSpan > 0.15 && maxSpan < 1.2)) {
    throw new Error(`SO-101 模型組裝異常 (joints=${joints.length}, span=${maxSpan.toFixed(3)}m)`);
  }

  // Apply initial ready pose
  setJointAngles(READY_Q);
  armReady = true;
}

// Offline fallback procedural SO-101 (only used if GitHub CDN is unreachable)
function buildFallbackSO101() {
  // Clear any partially-built official model so fallback never stacks on it.
  while (worldGroup.children.length > 0) worldGroup.remove(worldGroup.children[0]);
  joints.length = 0;
  gripperBodyRef = null;
  const yellowMat = makePbrMaterial([0.95, 0.76, 0.16, 1]);
  const darkMat = makePbrMaterial([0.12, 0.14, 0.18, 1]);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.055, 24), darkMat);
  base.rotation.x = Math.PI / 2;
  base.position.z = 0.0275;
  base.castShadow = true;
  worldGroup.add(base);

  const specs = [
    { name: 'shoulder_pan', pos: [0.02, 0, 0.06], axis: [0, 0, 1], min: -1.92, max: 1.92, len: 0.05, dir: 'z' },
    { name: 'shoulder_lift', pos: [0, 0, 0.045], axis: [0, 1, 0], min: -1.74, max: 1.74, len: 0.115, dir: 'z' },
    { name: 'elbow_flex', pos: [0, 0, 0.115], axis: [0, 1, 0], min: -1.69, max: 1.69, len: 0.135, dir: 'x' },
    { name: 'wrist_flex', pos: [0.135, 0, 0], axis: [0, 1, 0], min: -1.66, max: 1.66, len: 0.06, dir: 'x' },
    { name: 'wrist_roll', pos: [0.06, 0, 0], axis: [1, 0, 0], min: -2.74, max: 2.84, len: 0.045, dir: 'x' },
    { name: 'gripper', pos: [0.045, 0, 0], axis: [0, 0, 1], min: -0.17, max: 1.74, len: 0.045, dir: 'x' }
  ];

  let parent = worldGroup;
  for (const s of specs) {
    const body = new THREE.Group();
    body.position.set(...s.pos);
    parent.add(body);
    const pivot = new THREE.Group();
    body.add(pivot);

    const linkGeo = s.dir === 'z'
      ? new THREE.BoxGeometry(0.032, 0.032, s.len)
      : new THREE.BoxGeometry(s.len, 0.028, 0.028);
    const link = new THREE.Mesh(linkGeo, s.name === 'gripper' ? darkMat : yellowMat);
    if (s.dir === 'z') link.position.z = s.len * 0.5;
    else link.position.x = s.len * 0.5;
    link.castShadow = true;
    pivot.add(link);

    joints.push({
      name: s.name,
      pivot,
      axis: new THREE.Vector3(...s.axis),
      min: s.min,
      max: s.max,
      q: 0
    });
    if (s.name === 'wrist_roll') {
      gripperBodyRef = pivot;
      tcpMarker = new THREE.Object3D();
      tcpMarker.position.set(0.085, 0, 0);
      pivot.add(tcpMarker);
      threeScene.remove(wristCam);
      pivot.add(wristCam);
      wristCam.position.set(0.01, 0, 0.048);
      wristCam.up.set(0, 0, 1);
      wristCam.lookAt(0.11, 0, -0.01);
    }
    parent = pivot;
  }
  setJointAngles(READY_Q);
  armReady = true;
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function setJointAngles(qArr) {
  for (let i = 0; i < Math.min(joints.length, qArr.length); i++) {
    const j = joints[i];
    j.q = clamp(qArr[i], j.min, j.max);
    j.pivot.setRotationFromAxisAngle(j.axis, j.q);
  }
  worldGroup.updateMatrixWorld(true);
}

// --- 3D Damped-Least-Squares Geometric Jacobian IK ---
const _pE = new THREE.Vector3();
const _pJ = new THREE.Vector3();
const _aJ = new THREE.Vector3();
const _qJ = new THREE.Quaternion();
const _diff = new THREE.Vector3();
const _err = new THREE.Vector3();
const _mat3 = new THREE.Matrix3();
const _inv3 = new THREE.Matrix3();
const _yVec = new THREE.Vector3();

function solveIKStep(targetWorldPos, gripperQ, iterations = 6) {
  if (joints.length < 5) return;
  const nArm = Math.min(5, joints.length);
  const lambdaSq = 0.0028;
  const J = new Array(nArm);
  for (let j = 0; j < nArm; j++) J[j] = new THREE.Vector3();

  // Preferred natural elbow-up / downward-wrist posture
  const qRest = [0.0, -0.35, 0.65, 0.95, 0.0];

  for (let iter = 0; iter < iterations; iter++) {
    worldGroup.updateMatrixWorld(true);
    tcpMarker.getWorldPosition(_pE);
    _err.subVectors(targetWorldPos, _pE);
    const dist = _err.length();
    if (dist < 0.0018) break;
    if (dist > 0.05) _err.multiplyScalar(0.05 / dist);

    // Build 3 x nArm geometric Jacobian
    let a00 = lambdaSq, a01 = 0, a02 = 0;
    let a11 = lambdaSq, a12 = 0, a22 = lambdaSq;

    for (let j = 0; j < nArm; j++) {
      const jt = joints[j];
      jt.pivot.getWorldPosition(_pJ);
      jt.pivot.getWorldQuaternion(_qJ);
      _aJ.copy(jt.axis).applyQuaternion(_qJ).normalize();
      _diff.subVectors(_pE, _pJ);
      J[j].crossVectors(_aJ, _diff);

      const x = J[j].x, y = J[j].y, z = J[j].z;
      a00 += x * x; a01 += x * y; a02 += x * z;
      a11 += y * y; a12 += y * z; a22 += z * z;
    }

    _mat3.set(a00, a01, a02, a01, a11, a12, a02, a12, a22);
    _inv3.copy(_mat3).invert();
    _yVec.copy(_err).applyMatrix3(_inv3);

    for (let j = 0; j < nArm; j++) {
      const jt = joints[j];
      let dq = J[j].dot(_yVec);
      // Gentle posture bias toward natural elbow-up configuration
      dq += (qRest[j] - jt.q) * 0.018;
      dq = clamp(dq, -0.18, 0.18);
      jt.q = clamp(jt.q + dq, jt.min, jt.max);
      jt.pivot.setRotationFromAxisAngle(jt.axis, jt.q);
    }
  }

  if (joints.length >= 6) {
    const g = joints[5];
    const targetG = clamp(gripperQ, g.min, g.max);
    g.q += (targetG - g.q) * 0.25;
    g.pivot.setRotationFromAxisAngle(g.axis, g.q);
  }
  worldGroup.updateMatrixWorld(true);
}

// --- LeIsaac Task Props Builder ---
const taskPropsGroup = new THREE.Group();
threeScene.add(taskPropsGroup);

let sceneProps = {}; // Dynamic references for active task props

function clearTaskProps() {
  while (taskPropsGroup.children.length > 0) {
    const obj = taskPropsGroup.children[0];
    taskPropsGroup.remove(obj);
    obj.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }
  sceneProps = {};
}

function buildTaskProps(taskKey, jitter = { x: 0, z: 0 }) {
  clearTaskProps();

  if (taskKey === 'lift_cube') {
    const cx = 0.21 + jitter.x;
    const cz = -0.02 + jitter.z;

    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.036, 0.036),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.08 })
    );
    cube.position.set(cx, 0.018, cz);
    cube.castShadow = true;
    cube.receiveShadow = true;
    taskPropsGroup.add(cube);

    // Subtle start zone ring on tabletop
    const startRing = new THREE.Mesh(
      new THREE.RingGeometry(0.03, 0.034, 48),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    startRing.rotation.x = -Math.PI / 2;
    startRing.position.set(cx, 0.0008, cz);
    taskPropsGroup.add(startRing);

    // Target lift height hologram ring at y = 0.14m
    const goalRing = new THREE.Mesh(
      new THREE.RingGeometry(0.042, 0.048, 48),
      new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    goalRing.rotation.x = -Math.PI / 2;
    goalRing.position.set(cx, 0.14, cz);
    taskPropsGroup.add(goalRing);

    const goalDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 48),
      new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.1, side: THREE.DoubleSide })
    );
    goalDisc.rotation.x = -Math.PI / 2;
    goalDisc.position.set(cx, 0.14, cz);
    taskPropsGroup.add(goalDisc);

    // Vertical laser height reference line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(cx, 0.002, cz),
      new THREE.Vector3(cx, 0.14, cz)
    ]);
    const lineMat = new THREE.LineDashedMaterial({ color: 0xa9ec70, dashSize: 0.012, gapSize: 0.008, transparent: true, opacity: 0.55 });
    const guideLine = new THREE.Line(lineGeo, lineMat);
    guideLine.computeLineDistances();
    taskPropsGroup.add(guideLine);

    sceneProps = {
      cube,
      goalRing,
      cubeHome: new THREE.Vector3(cx, 0.018, cz),
      liftTarget: new THREE.Vector3(cx, 0.165, cz)
    };
  } else if (taskKey === 'pick_orange') {
    const ox = 0.20 + jitter.x;
    const oz = -0.085 + jitter.z;
    const px = 0.215;
    const pz = 0.085;

    // Orange fruit group
    const orangeGroup = new THREE.Group();
    const fruit = new THREE.Mesh(
      new THREE.SphereGeometry(0.023, 28, 20),
      new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.48, metalness: 0.04 })
    );
    fruit.scale.set(1.04, 0.94, 1.04);
    fruit.castShadow = true;
    fruit.receiveShadow = true;
    orangeGroup.add(fruit);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.002, 0.003, 0.008, 8),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.7 })
    );
    stem.position.y = 0.022;
    orangeGroup.add(stem);

    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.002, 0.007),
      new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.5 })
    );
    leaf.position.set(0.007, 0.024, 0);
    leaf.rotation.z = 0.3;
    orangeGroup.add(leaf);

    orangeGroup.position.set(ox, 0.022, oz);
    taskPropsGroup.add(orangeGroup);

    // Ceramic plate
    const plateGroup = new THREE.Group();
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.08 });
    const plateBase = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.046, 0.007, 48), plateMat);
    plateBase.position.y = 0.0035;
    plateBase.castShadow = true;
    plateBase.receiveShadow = true;
    plateGroup.add(plateBase);

    const plateRim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.006, 16, 48), plateMat);
    plateRim.rotation.x = Math.PI / 2;
    plateRim.position.y = 0.009;
    plateRim.castShadow = true;
    plateRim.receiveShadow = true;
    plateGroup.add(plateRim);

    const plateGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.064, 0.069, 48),
      new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    plateGlow.rotation.x = -Math.PI / 2;
    plateGlow.position.y = 0.0008;
    plateGroup.add(plateGlow);

    plateGroup.position.set(px, 0, pz);
    taskPropsGroup.add(plateGroup);

    sceneProps = {
      orange: orangeGroup,
      orangeHome: new THREE.Vector3(ox, 0.022, oz),
      plateTarget: new THREE.Vector3(px, 0.029, pz)
    };
  } else if (taskKey === 'clean_desk') {
    const cx = 0.19 + jitter.x * 0.8;
    const cz = -0.095 + jitter.z * 0.8;
    const penX = 0.245 + jitter.x * 0.5;
    const penZ = -0.025 + jitter.z * 0.5;
    const tx = 0.205;
    const tz = 0.095;

    // Cyan cube
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.03, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.32, metalness: 0.12 })
    );
    cube.position.set(cx, 0.015, cz);
    cube.castShadow = true;
    cube.receiveShadow = true;
    taskPropsGroup.add(cube);

    // Stylus pen
    const penGroup = new THREE.Group();
    const penBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0065, 0.0065, 0.088, 16),
      new THREE.MeshStandardMaterial({ color: 0x818cf8, roughness: 0.28, metalness: 0.45 })
    );
    penBody.rotation.z = Math.PI / 2;
    penBody.castShadow = true;
    penGroup.add(penBody);

    const penTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.0065, 0.018, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.8 })
    );
    penTip.rotation.z = -Math.PI / 2;
    penTip.position.x = 0.053;
    penGroup.add(penTip);

    penGroup.position.set(penX, 0.007, penZ);
    penGroup.rotation.y = 0.28;
    taskPropsGroup.add(penGroup);

    // Desk organizer tray
    const trayGroup = new THREE.Group();
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.35 });
    const trayFloor = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.006, 0.12), trayMat);
    trayFloor.position.y = 0.003;
    trayFloor.receiveShadow = true;
    trayGroup.add(trayFloor);

    const wallH = 0.018;
    const wallT = 0.006;
    const walls = [
      [0, wallH / 2, 0.057, 0.115, wallH, wallT],
      [0, wallH / 2, -0.057, 0.115, wallH, wallT],
      [0.0545, wallH / 2, 0, wallT, wallH, 0.12],
      [-0.0545, wallH / 2, 0, wallT, wallH, 0.12],
      [0, wallH / 2, 0, 0.11, wallH * 0.85, 0.004] // divider
    ];
    for (const [wx, wy, wz, sx, sy, sz] of walls) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), trayMat);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      w.receiveShadow = true;
      trayGroup.add(w);
    }

    const trayOutline = new THREE.Mesh(
      new THREE.PlaneGeometry(0.128, 0.132),
      new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.12, side: THREE.DoubleSide })
    );
    trayOutline.rotation.x = -Math.PI / 2;
    trayOutline.position.y = 0.0008;
    trayGroup.add(trayOutline);

    trayGroup.position.set(tx, 0, tz);
    taskPropsGroup.add(trayGroup);

    sceneProps = {
      cube,
      pen: penGroup,
      cubeHome: new THREE.Vector3(cx, 0.015, cz),
      penHome: new THREE.Vector3(penX, 0.007, penZ),
      slotA: new THREE.Vector3(tx, 0.022, tz - 0.028),
      slotB: new THREE.Vector3(tx, 0.016, tz + 0.028)
    };
  }
}

// --- Rollout & 10-Episode Benchmark State Machine ---
const stats = {
  episodes: 0,
  successes: 0,
  totalSteps: 0,
  results: [] // array of booleans up to 10
};

let rollout = null;
let batchQueue = 0;
let batchSpeed = 1.0;

function renderEpisodeStrip() {
  episodeStripEl.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const dot = document.createElement('span');
    dot.className = 'ep-dot';
    if (i < stats.results.length) {
      dot.classList.add(stats.results[i] ? 'pass' : 'fail');
    } else if (rollout && i === stats.results.length) {
      dot.classList.add('active');
    }
    episodeStripEl.append(dot);
  }
}

function updateTelemetryUI(liveReward = null) {
  if (stats.episodes > 0) {
    const sr = Math.round((stats.successes / stats.episodes) * 100);
    mSr.textContent = `${sr}%`;
    mSteps.textContent = `${Math.round(stats.totalSteps / stats.episodes)}`;
  } else {
    mSr.textContent = '--';
    mSteps.textContent = '--';
  }
  if (liveReward !== null) {
    mReward.textContent = liveReward.toFixed(2);
  }
  renderEpisodeStrip();
}

function buildWaypointsForTask(taskKey, willSucceed) {
  const missOffset = willSucceed ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(0.026, 0, -0.024);

  if (taskKey === 'lift_cube') {
    const c = sceneProps.cubeHome;
    const goal = sceneProps.liftTarget;
    return [
      { label: 'APPROACH · HOVER', pos: new THREE.Vector3(c.x, 0.11, c.z).add(missOffset), grip: 1.05, dur: 0.9, hold: null },
      { label: 'DESCEND · PRE-GRASP', pos: new THREE.Vector3(c.x, 0.028, c.z).add(missOffset), grip: 1.05, dur: 0.7, hold: null },
      { label: 'CLOSE GRIPPER', pos: new THREE.Vector3(c.x, 0.025, c.z).add(missOffset), grip: 0.12, dur: 0.45, hold: willSucceed ? 'cube' : null },
      { label: 'LIFT ABOVE 14 CM', pos: goal.clone(), grip: 0.12, dur: 1.05, hold: willSucceed ? 'cube' : null },
      { label: 'HOLD & VERIFY', pos: goal.clone().add(new THREE.Vector3(0, 0.01, 0)), grip: 0.12, dur: 0.65, hold: willSucceed ? 'cube' : null }
    ];
  }

  if (taskKey === 'pick_orange') {
    const o = sceneProps.orangeHome;
    const p = sceneProps.plateTarget;
    return [
      { label: 'APPROACH ORANGE', pos: new THREE.Vector3(o.x, 0.115, o.z).add(missOffset), grip: 1.15, dur: 0.85, hold: null },
      { label: 'DESCEND TO FRUIT', pos: new THREE.Vector3(o.x, 0.032, o.z).add(missOffset), grip: 1.15, dur: 0.65, hold: null },
      { label: 'GRASP ORANGE', pos: new THREE.Vector3(o.x, 0.03, o.z).add(missOffset), grip: 0.18, dur: 0.45, hold: willSucceed ? 'orange' : null },
      { label: 'LIFT & CLEAR', pos: new THREE.Vector3(o.x, 0.145, o.z), grip: 0.18, dur: 0.65, hold: willSucceed ? 'orange' : null },
      { label: 'TRANSPORT TO PLATE', pos: new THREE.Vector3(p.x, 0.145, p.z), grip: 0.18, dur: 0.95, hold: willSucceed ? 'orange' : null },
      { label: 'LOWER INTO PLATE', pos: new THREE.Vector3(p.x, 0.042, p.z), grip: 0.18, dur: 0.65, hold: willSucceed ? 'orange' : null },
      { label: 'RELEASE & RETRACT', pos: new THREE.Vector3(p.x, 0.13, p.z), grip: 1.1, dur: 0.65, hold: null, place: willSucceed ? ['orange', p] : null }
    ];
  }

  // clean_desk: sort cube then stylus pen into organizer tray
  const c = sceneProps.cubeHome;
  const pen = sceneProps.penHome;
  const sA = sceneProps.slotA;
  const sB = sceneProps.slotB;
  return [
    { label: 'STAGE 1 · REACH CUBE', pos: new THREE.Vector3(c.x, 0.11, c.z), grip: 1.05, dur: 0.7, hold: null },
    { label: 'STAGE 1 · GRASP CUBE', pos: new THREE.Vector3(c.x, 0.025, c.z), grip: 0.12, dur: 0.55, hold: 'cube' },
    { label: 'STAGE 1 · MOVE TO TRAY', pos: new THREE.Vector3(sA.x, 0.135, sA.z), grip: 0.12, dur: 0.85, hold: 'cube' },
    { label: 'STAGE 1 · PLACE CUBE', pos: new THREE.Vector3(sA.x, 0.04, sA.z), grip: 1.0, dur: 0.55, hold: null, place: ['cube', sA] },
    { label: 'STAGE 2 · REACH PEN', pos: new THREE.Vector3(pen.x, 0.11, pen.z).add(missOffset), grip: 1.05, dur: 0.75, hold: null },
    { label: 'STAGE 2 · GRASP PEN', pos: new THREE.Vector3(pen.x, 0.018, pen.z).add(missOffset), grip: 0.06, dur: 0.55, hold: willSucceed ? 'pen' : null },
    { label: 'STAGE 2 · MOVE TO TRAY', pos: new THREE.Vector3(sB.x, 0.13, sB.z), grip: 0.06, dur: 0.85, hold: willSucceed ? 'pen' : null },
    { label: 'STAGE 2 · PLACE PEN', pos: new THREE.Vector3(sB.x, 0.036, sB.z), grip: 1.05, dur: 0.55, hold: null, place: willSucceed ? ['pen', sB] : null }
  ];
}

function startEpisode(isBatch = false) {
  if (!armReady) return;
  const policy = POLICIES[currentPolicy];
  const task = TASKS[currentTask];

  const jitter = {
    x: (Math.random() - 0.5) * 0.035,
    z: (Math.random() - 0.5) * 0.04
  };
  buildTaskProps(currentTask, jitter);
  setJointAngles(READY_Q);

  const pSuccess = policy.successRate[currentTask];
  const willSucceed = Math.random() < pSuccess;
  const waypoints = buildWaypointsForTask(currentTask, willSucceed);

  worldGroup.updateMatrixWorld(true);
  const startTcp = new THREE.Vector3();
  tcpMarker.getWorldPosition(startTcp);

  rollout = {
    taskKey: currentTask,
    policyKey: currentPolicy,
    willSucceed,
    waypoints,
    wpIdx: 0,
    wpT: 0,
    fromPos: startTcp,
    curTarget: startTcp.clone(),
    heldProp: null,
    elapsed: 0,
    steps: 0,
    reward: 0,
    isBatch,
    chunkTimer: 0
  };

  simDot.classList.add('running');
  phaseHud.textContent = `ROLLOUT · ${waypoints[0].label}`;
  statusEl.textContent = isBatch
    ? `基準測試進行中：回合 ${stats.results.length + 1} / 10（${policy.name}）`
    : `執行中：${task.id} × ${policy.name}（Chunk=${policy.chunkHorizon}）`;
  renderEpisodeStrip();
}

function finishEpisode() {
  if (!rollout) return;
  const { willSucceed, steps, isBatch } = rollout;
  const finalReward = willSucceed ? 1.0 : Number((0.28 + Math.random() * 0.25).toFixed(2));

  stats.episodes++;
  if (willSucceed) stats.successes++;
  stats.totalSteps += steps;
  stats.results.push(willSucceed);
  if (stats.results.length > 10) stats.results.shift();

  rollout = null;
  simDot.classList.remove('running');
  phaseHud.textContent = willSucceed ? 'EVAL COMPLETE · SUCCESS ✓' : 'EVAL COMPLETE · GRASP SLIP ✗';
  updateTelemetryUI(finalReward);

  if (isBatch && batchQueue > 0) {
    batchQueue--;
    startEpisode(true);
  } else {
    batchSpeed = 1.0;
    $('run').disabled = false;
    $('batch').disabled = false;
    statusEl.textContent = isBatch
      ? `10 回合基準測試完成：成功率 ${Math.round((stats.successes / stats.episodes) * 100)}%（${POLICIES[currentPolicy].name}）`
      : `Rollout 完成：${willSucceed ? '任務成功 ✓' : '夾取偏移失敗 ✗'} · Reward ${finalReward.toFixed(2)} · ${steps} steps`;
  }
}

function stepRollout(dtFrame) {
  if (!rollout) return;
  const policy = POLICIES[rollout.policyKey];
  const task = TASKS[rollout.taskKey];
  const dt = dtFrame * policy.speedMult * batchSpeed;

  const wp = rollout.waypoints[rollout.wpIdx];
  rollout.wpT += dt / wp.dur;
  rollout.elapsed += dt;
  rollout.steps = Math.max(1, Math.round(rollout.elapsed * (task.nominalSteps / 4.2)));

  // Policy-specific trajectory interpolation
  const rawT = Math.min(1, rollout.wpT);
  // Minimum-jerk smoothstep for GR00T, cubic ease for others
  const ease = rollout.policyKey === 'groot'
    ? rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10)
    : rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

  rollout.chunkTimer += dt;
  const chunkPeriod = policy.chunkQuant;
  if (chunkPeriod <= 0 || rollout.chunkTimer >= chunkPeriod || rawT >= 1) {
    rollout.chunkTimer = 0;
    rollout.curTarget.lerpVectors(rollout.fromPos, wp.pos, ease);
    if (policy.noiseAmp > 0 && rawT < 0.92) {
      rollout.curTarget.x += Math.sin(rollout.elapsed * 22) * policy.noiseAmp;
      rollout.curTarget.z += Math.cos(rollout.elapsed * 19) * policy.noiseAmp;
    }
  }

  solveIKStep(rollout.curTarget, wp.grip, 7);

  // Attach held prop to gripper TCP
  if (wp.hold && sceneProps[wp.hold]) {
    rollout.heldProp = wp.hold;
  } else if (wp.hold === null && wp.place) {
    const [propKey, destPos] = wp.place;
    if (sceneProps[propKey]) {
      sceneProps[propKey].position.copy(destPos);
      if (propKey === 'pen') sceneProps[propKey].rotation.y = 0;
    }
    rollout.heldProp = null;
  }

  if (rollout.heldProp && sceneProps[rollout.heldProp]) {
    const tcpW = new THREE.Vector3();
    tcpMarker.getWorldPosition(tcpW);
    sceneProps[rollout.heldProp].position.set(tcpW.x, Math.max(0.015, tcpW.y - 0.008), tcpW.z);
  }

  // Live dense reward shaping
  const progress = (rollout.wpIdx + rawT) / rollout.waypoints.length;
  rollout.reward = rollout.willSucceed
    ? Math.min(1.0, progress * 1.02)
    : Math.min(0.48, progress * 0.52);
  mReward.textContent = rollout.reward.toFixed(2);
  phaseHud.textContent = `STEP ${rollout.steps} · ${wp.label}`;

  if (rollout.wpT >= 1) {
    rollout.fromPos = wp.pos.clone();
    rollout.wpIdx++;
    rollout.wpT = 0;
    if (rollout.wpIdx >= rollout.waypoints.length) {
      finishEpisode();
    }
  }
}

// --- CLI Generator & Console Sync ---
function updateCLI() {
  const task = TASKS[currentTask];
  const policy = POLICIES[currentPolicy];
  const pPath = policy.policyPath(currentTask);

  cliCodeEl.textContent =
`lerobot-eval \\
  --policy.path=${pPath} \\
  --env.type=hub \\
  --env.hub_path=LightwheelAI/leisaac_env \\
  --env.task=${task.id} \\
  --eval.n_episodes=10 \\
  --eval.batch_size=1`;

  taskHud.textContent = task.id;
  policyPill.textContent = policy.name;
  policyMetaEl.innerHTML =
    `<span>Chunk: <b>${policy.chunkHorizon}</b></span>` +
    `<span>Latency: <b>${policy.latencyMs} ms</b></span>` +
    `<span>Trajectory: <b>${policy.smoothness}</b></span>`;
}

function resetAll() {
  rollout = null;
  batchQueue = 0;
  batchSpeed = 1.0;
  stats.episodes = 0;
  stats.successes = 0;
  stats.totalSteps = 0;
  stats.results = [];
  $('run').disabled = false;
  $('batch').disabled = false;
  simDot.classList.remove('running');
  buildTaskProps(currentTask);
  if (armReady) setJointAngles(READY_Q);
  phaseHud.textContent = 'IDLE · READY FOR ROLLOUT';
  statusEl.textContent = `已就緒：${TASKS[currentTask].id} × ${POLICIES[currentPolicy].name}`;
  updateTelemetryUI(0.0);
  animateCameraTo('iso');
}

// --- Dual Observation Camera PiP Rendering ---
function drawObsOverlay(ctx, w, h, label, isWrist) {
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 1.2;
  const m = 10;
  const len = 12;
  // Corner brackets
  ctx.beginPath();
  ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m);
  ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len);
  ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m);
  ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len);
  ctx.stroke();

  if (isWrist) {
    // Center grasp crosshair on wrist camera
    const cx = w / 2, cy = h / 2;
    ctx.strokeStyle = rollout ? 'rgba(169, 236, 112, 0.72)' : 'rgba(56, 189, 248, 0.45)';
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 20, cy);
    ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy - 8);
    ctx.moveTo(cx, cy + 8); ctx.lineTo(cx, cy + 20);
    ctx.stroke();
  }

  // Live REC stamp
  ctx.fillStyle = 'rgba(7, 11, 16, 0.68)';
  ctx.fillRect(10, h - 24, 108, 16);
  ctx.fillStyle = rollout ? '#a9ec70' : '#38bdf8';
  ctx.beginPath();
  ctx.arc(18, h - 16, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eef4f8';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(`${label} · 30Hz`, 26, h - 12);
  ctx.restore();
}

function renderDualCameras() {
  // Front Tabletop RGB
  auxRenderer.render(threeScene, frontCam);
  frontCtx.drawImage(auxRenderer.domElement, 0, 0, frontCanvas.width, frontCanvas.height);
  drawObsOverlay(frontCtx, frontCanvas.width, frontCanvas.height, 'FRONT RGB', false);

  // SO-101 Wrist-Mount RGB
  auxRenderer.render(threeScene, wristCam);
  wristCtx.drawImage(auxRenderer.domElement, 0, 0, wristCanvas.width, wristCanvas.height);
  drawObsOverlay(wristCtx, wristCanvas.width, wristCanvas.height, 'WRIST RGB', true);
}

// --- Camera Presets & UI Events ---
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

document.querySelectorAll('[data-task]').forEach(btn => {
  btn.addEventListener('click', () => {
    const tKey = btn.dataset.task;
    if (!TASKS[tKey] || tKey === currentTask) return;
    currentTask = tKey;
    document.querySelectorAll('[data-task]').forEach(b => b.classList.toggle('is-active', b.dataset.task === tKey));
    updateCLI();
    resetAll();
  });
});

document.querySelectorAll('[data-policy]').forEach(btn => {
  btn.addEventListener('click', () => {
    const pKey = btn.dataset.policy;
    if (!POLICIES[pKey] || pKey === currentPolicy) return;
    currentPolicy = pKey;
    document.querySelectorAll('[data-policy]').forEach(b => b.classList.toggle('is-active', b.dataset.policy === pKey));
    updateCLI();
    if (!rollout) {
      statusEl.textContent = `已切換策略：${POLICIES[currentPolicy].name}（Chunk=${POLICIES[currentPolicy].chunkHorizon}）`;
    }
  });
});

$('run').addEventListener('click', () => {
  if (!armReady || rollout) return;
  batchQueue = 0;
  batchSpeed = 1.0;
  $('run').disabled = true;
  $('batch').disabled = true;
  startEpisode(false);
});

$('batch').addEventListener('click', () => {
  if (!armReady || rollout) return;
  stats.episodes = 0;
  stats.successes = 0;
  stats.totalSteps = 0;
  stats.results = [];
  batchQueue = 9; // 1 immediate + 9 queued = 10 episodes
  batchSpeed = 2.9;
  $('run').disabled = true;
  $('batch').disabled = true;
  startEpisode(true);
});

$('reset').addEventListener('click', resetAll);

$('copy-cli').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(cliCodeEl.textContent);
    const btn = $('copy-cli');
    btn.textContent = '已複製 ✓';
    setTimeout(() => { btn.textContent = '複製指令'; }, 1600);
  } catch {
    statusEl.textContent = '無法自動複製，請手動選取 CLI 指令';
  }
});

// --- Resize & Main Animation Loop ---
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

let prevTime = 0;
let frameCount = 0;

function animate(now) {
  const dtFrame = prevTime ? Math.min(0.05, (now - prevTime) / 1000) : 0.016;
  prevTime = now;
  frameCount++;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dtFrame * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Subtle idle breathing pulse on target ring when idle
  if (sceneProps.goalRing) {
    const s = 1 + Math.sin(now * 0.004) * 0.04;
    sceneProps.goalRing.scale.set(s, s, 1);
  }

  if (rollout) {
    stepRollout(dtFrame);
  }

  orbit.update();
  renderer.render(threeScene, camera);

  // Render dual observation cameras at ~30Hz
  if (frameCount % 2 === 0) {
    renderDualCameras();
  }

  requestAnimationFrame(animate);
}

// --- Bootstrap ---
updateCLI();
buildTaskProps(currentTask);
updateTelemetryUI(0.0);
requestAnimationFrame(animate);

(async () => {
  const overlay = $('scene-overlay');
  try {
    await loadOfficialSO101();
    simDot.classList.add('live');
    simHud.textContent = 'LIVE · SO-101 STL · 6-DOF';
    statusEl.textContent = `原廠 SO-101 STL 已載入（${joints.length} 軸精確運動學）· 選擇任務與策略即可評估`;
  } catch (err) {
    buildFallbackSO101();
    simDot.classList.add('live');
    simHud.textContent = 'LIVE · SO-101 FALLBACK';
    statusEl.textContent = `離線備援模型已載入（CDN 讀取失敗：${err.message}）`;
  } finally {
    if (overlay) overlay.hidden = true;
    renderDualCameras();
  }
})();

addEventListener('pagehide', () => {
  clearTaskProps();
  envRT.dispose();
  renderer.dispose();
  auxRenderer.dispose();
});
