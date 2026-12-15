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

// --- Asset Specifications (Metric, 1 unit = 1 meter) ---
const ASSETS = {
  mug: {
    id: 'mug',
    usdName: 'CeramicMug',
    fileBase: 'ceramic_mug_simready',
    zhName: '馬克杯 Ceramic Mug',
    defaultMat: 'ceramic',
    dims: [0.124, 0.088, 0.102], // L (X), W (Z), H (Y) in meters
    volumeM3: 0.000165,
    com: [0.006, 0.049, 0.0], // Three.js [x, y, z]
    camDist: 0.34,
    camTargetY: 0.052,
    prompt: 'A studio-lit ceramic coffee mug with ergonomic D-handle, watertight manifold mesh, robotics manipulation benchmark'
  },
  crate: {
    id: 'crate',
    usdName: 'IndustrialCrate',
    fileBase: 'industrial_crate_simready',
    zhName: '工業料箱 Industrial Crate',
    defaultMat: 'abs',
    dims: [0.320, 0.220, 0.150],
    volumeM3: 0.00098,
    com: [0.0, 0.062, 0.0],
    camDist: 0.64,
    camTargetY: 0.075,
    prompt: 'Heavy-duty stackable industrial logistics tote crate with reinforced side ribs and grip cutouts, hollow interior'
  },
  drill: {
    id: 'drill',
    usdName: 'PowerDrill',
    fileBase: 'power_drill_simready',
    zhName: '無刷電鑽 Power Drill',
    defaultMat: 'abs',
    dims: [0.210, 0.076, 0.224],
    volumeM3: 0.00056,
    com: [0.008, 0.116, 0.0],
    camDist: 0.50,
    camTargetY: 0.112,
    prompt: 'Cordless brushless power drill with 3-jaw keyless chuck, ergonomic pistol grip, trigger, and lithium battery base'
  },
  bottle: {
    id: 'bottle',
    usdName: 'GlassBottle',
    fileBase: 'glass_bottle_simready',
    zhName: '玻璃瓶 Glass Bottle',
    defaultMat: 'ceramic',
    dims: [0.074, 0.074, 0.240],
    volumeM3: 0.00021,
    com: [0.0, 0.102, 0.0],
    camDist: 0.46,
    camTargetY: 0.120,
    prompt: 'Cylindrical laboratory reagent glass bottle with tapered shoulder, narrow neck collar, and ribbed screw cap'
  }
};

// --- PBR + Physics Material Presets ---
const MATERIALS = {
  ceramic: {
    id: 'ceramic',
    label: '陶瓷 Ceramic',
    tag: 'CERAMIC',
    usdName: 'SimReady_Ceramic',
    color: 0xe6edf5,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    density: 2400,
    staticFriction: 0.42,
    dynamicFriction: 0.35,
    restitution: 0.28
  },
  aluminum: {
    id: 'aluminum',
    label: '拉絲鋁 Aluminum',
    tag: 'ALUMINUM',
    usdName: 'SimReady_BrushedAluminum',
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.92,
    clearcoat: 0.22,
    clearcoatRoughness: 0.26,
    density: 2700,
    staticFriction: 0.48,
    dynamicFriction: 0.38,
    restitution: 0.36
  },
  abs: {
    id: 'abs',
    label: '霧面 ABS Plastic',
    tag: 'ABS PLASTIC',
    usdName: 'SimReady_MatteABS',
    color: 0xd97706,
    roughness: 0.54,
    metalness: 0.05,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
    density: 1050,
    staticFriction: 0.55,
    dynamicFriction: 0.45,
    restitution: 0.44
  },
  rubber: {
    id: 'rubber',
    label: '防滑橡膠 Rubber',
    tag: 'RUBBER',
    usdName: 'SimReady_GripRubber',
    color: 0x263140,
    roughness: 0.84,
    metalness: 0.02,
    clearcoat: 0.04,
    clearcoatRoughness: 0.72,
    density: 1200,
    staticFriction: 0.92,
    dynamicFriction: 0.82,
    restitution: 0.68
  }
};

// --- Pipeline State ---
const state = {
  assetId: 'mug',
  step: 1,
  matId: 'ceramic',
  scale: 1.0,
  hullCount: 10,
  friction: 0.42,
  restitution: 0.28,
  exportTab: 'usd',
  isCanonical: false,
  showWire: true,
  showCaliper: false,
  showHulls: false,
  ghostMesh: false,
  autoPipelineTimers: [],
  // Step 1 reveal animation
  revealProgress: 0,
  revealing: true,
  // Pose interpolation (Raw <-> Canonical)
  poseBlend: 0, // 0 = raw unaligned, 1 = canonical
  // Step 5 drop & settle physics
  dropSim: {
    active: false,
    settled: false,
    y: 0,
    vy: 0,
    rx: 0,
    rz: 0,
    vrx: 0,
    vrz: 0,
    bounces: 0,
    elapsed: 0
  }
};

// --- DOM References ---
const canvas = $('scene');
const overlay2d = $('overlay-2d');
const ctx2d = overlay2d.getContext('2d');
const simHud = $('sim-hud');
const valHud = $('val-hud');
const statusEl = $('status');
const stepPill = $('step-pill');
const promptInput = $('prompt-input');
const scaleSlider = $('scale-slider');
const scaleVal = $('scale-val');
const hullSlider = $('hull-slider');
const hullVal = $('hull-val');
const frictionSlider = $('friction-slider');
const frictionVal = $('friction-val');
const restitutionSlider = $('restitution-slider');
const restitutionVal = $('restitution-val');
const exportCodeEl = $('export-code');
const exportMetaEl = $('export-meta');
const exportFilenameEl = $('export-filename');

// --- Three.js Dark PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090f18);
scene.fog = new THREE.FogExp2(0x090f18, 0.36);

const camera = new THREE.PerspectiveCamera(36, 840 / 540, 0.005, 20);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.localClippingEnabled = true;

// RoomEnvironment Studio IBL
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
orbit.minDistance = 0.14;
orbit.maxDistance = 2.4;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => { camAnim = null; });

// 3-Point + NVIDIA Green/Cyan Studio Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.85));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.35);
keyLight.position.set(0.85, 1.45, 0.95);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.1;
keyLight.shadow.camera.far = 4.5;
const sb = 0.55;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.002;
scene.add(keyLight);

const rimCyan = new THREE.DirectionalLight(0x38bdf8, 1.15);
rimCyan.position.set(-1.1, 0.85, -0.9);
scene.add(rimCyan);

const rimLime = new THREE.DirectionalLight(0x76b900, 0.85);
rimLime.position.set(1.0, 0.65, -1.0);
scene.add(rimLime);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.48);
fillLight.position.set(-0.7, 0.6, 0.9);
scene.add(fillLight);

// --- Studio Floor, Plinth & Metric Grid ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshStandardMaterial({ color: 0x0a111b, roughness: 0.88, metalness: 0.16 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.0012;
floor.receiveShadow = true;
scene.add(floor);

const studioGrid = new THREE.GridHelper(3.2, 64, 0x26415e, 0x122030);
studioGrid.position.y = -0.0006;
studioGrid.material.transparent = true;
studioGrid.material.opacity = 0.45;
scene.add(studioGrid);

// Subtle circular calibration plinth ring
const plinthRing = new THREE.Mesh(
  new THREE.RingGeometry(0.24, 0.244, 72),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
);
plinthRing.rotation.x = -Math.PI / 2;
plinthRing.position.y = 0.0003;
scene.add(plinthRing);

const innerRing = new THREE.Mesh(
  new THREE.RingGeometry(0.14, 0.142, 64),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
);
innerRing.rotation.x = -Math.PI / 2;
innerRing.position.y = 0.0003;
scene.add(innerRing);

// Impact ripple ring for Drop & Settle test
const rippleMat = new THREE.MeshBasicMaterial({
  color: 0xa9ec70,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false
});
const rippleMesh = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.042, 48), rippleMat);
rippleMesh.rotation.x = -Math.PI / 2;
rippleMesh.position.y = 0.0008;
scene.add(rippleMesh);
let ripplePhase = 1;

// Step 1 Laser Scan Ring
const scanClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.0);
const scanRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false
});
const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.104, 64), scanRingMat);
scanRing.rotation.x = -Math.PI / 2;
scene.add(scanRing);

// --- Root Groups for Active Asset & Overlays ---
const assetRoot = new THREE.Group();
scene.add(assetRoot);

const visualGroup = new THREE.Group();
assetRoot.add(visualGroup);

const wireGroup = new THREE.Group();
assetRoot.add(wireGroup);

const hullGroup = new THREE.Group();
assetRoot.add(hullGroup);

const caliperGroup = new THREE.Group();
scene.add(caliperGroup);

// Shared primary & secondary PBR materials
const primaryMat = new THREE.MeshPhysicalMaterial({
  color: MATERIALS.ceramic.color,
  roughness: MATERIALS.ceramic.roughness,
  metalness: MATERIALS.ceramic.metalness,
  clearcoat: MATERIALS.ceramic.clearcoat,
  clearcoatRoughness: MATERIALS.ceramic.clearcoatRoughness,
  clippingPlanes: [scanClipPlane],
  clipShadows: true
});

const accentMetalMat = new THREE.MeshPhysicalMaterial({
  color: 0x94a3b8,
  roughness: 0.25,
  metalness: 0.92,
  clearcoat: 0.2,
  clippingPlanes: [scanClipPlane],
  clipShadows: true
});

const darkTrimMat = new THREE.MeshPhysicalMaterial({
  color: 0x1e293b,
  roughness: 0.65,
  metalness: 0.15,
  clearcoat: 0.1,
  clippingPlanes: [scanClipPlane],
  clipShadows: true
});

const accentGreenMat = new THREE.MeshPhysicalMaterial({
  color: 0x76b900,
  roughness: 0.35,
  metalness: 0.18,
  clearcoat: 0.4,
  clippingPlanes: [scanClipPlane],
  clipShadows: true
});

// --- Utility: Dispose Group Children ---
function clearGroup(grp) {
  while (grp.children.length > 0) {
    const obj = grp.children[0];
    grp.remove(obj);
    obj.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material && child.material !== primaryMat && child.material !== accentMetalMat && child.material !== darkTrimMat && child.material !== accentGreenMat) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }
}

// --- Procedural 3D Robotics Asset Builders ---
function buildMugMeshes(target) {
  // Hollow lathe mug body: outer r=0.044m, h=0.102m, inner r=0.037m
  const pts = [
    new THREE.Vector2(0.0, 0.003),
    new THREE.Vector2(0.036, 0.003),
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.041, 0.0),
    new THREE.Vector2(0.0435, 0.006),
    new THREE.Vector2(0.044, 0.025),
    new THREE.Vector2(0.044, 0.096),
    new THREE.Vector2(0.0425, 0.1015),
    new THREE.Vector2(0.0395, 0.102),
    new THREE.Vector2(0.0372, 0.098),
    new THREE.Vector2(0.037, 0.014),
    new THREE.Vector2(0.034, 0.010),
    new THREE.Vector2(0.0, 0.010)
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 48);
  const bodyMesh = new THREE.Mesh(bodyGeo, primaryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  target.add(bodyMesh);

  // D-Handle along CubicBezierCurve3 on +X
  const handleCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0.041, 0.082, 0),
    new THREE.Vector3(0.082, 0.084, 0),
    new THREE.Vector3(0.082, 0.022, 0),
    new THREE.Vector3(0.041, 0.024, 0)
  );
  const handleGeo = new THREE.TubeGeometry(handleCurve, 28, 0.0072, 16, false);
  const handleMesh = new THREE.Mesh(handleGeo, primaryMat);
  handleMesh.castShadow = true;
  handleMesh.receiveShadow = true;
  target.add(handleMesh);

  // Subtle decorative metallic lip ring
  const rimGeo = new THREE.TorusGeometry(0.0408, 0.0014, 12, 48);
  const rimMesh = new THREE.Mesh(rimGeo, accentMetalMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.1012;
  target.add(rimMesh);
}

function buildCrateMeshes(target) {
  const L = 0.32, W = 0.22, H = 0.15, t = 0.012;
  const addBox = (w, h, d, x, y, z, mat = primaryMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    target.add(m);
  };

  // Floor slab
  addBox(L, t, W, 0, t / 2, 0);
  // 4 Side walls
  addBox(L, H - t, t, 0, t + (H - t) / 2, W / 2 - t / 2);
  addBox(L, H - t, t, 0, t + (H - t) / 2, -W / 2 + t / 2);
  addBox(t, H - t, W - 2 * t, L / 2 - t / 2, t + (H - t) / 2, 0);
  addBox(t, H - t, W - 2 * t, -L / 2 + t / 2, t + (H - t) / 2, 0);

  // Top flange rim (dark trim)
  const rimH = 0.014, rimOut = 0.006;
  addBox(L + rimOut * 2, rimH, t + rimOut, 0, H - rimH / 2, W / 2 - t / 2 + rimOut / 2, darkTrimMat);
  addBox(L + rimOut * 2, rimH, t + rimOut, 0, H - rimH / 2, -W / 2 + t / 2 - rimOut / 2, darkTrimMat);
  addBox(t + rimOut, rimH, W + rimOut * 2, L / 2 - t / 2 + rimOut / 2, H - rimH / 2, 0, darkTrimMat);
  addBox(t + rimOut, rimH, W + rimOut * 2, -L / 2 + t / 2 - rimOut / 2, H - rimH / 2, 0, darkTrimMat);

  // Structural vertical ribs on front/back
  for (const sx of [-0.10, -0.035, 0.035, 0.10]) {
    addBox(0.010, H - 0.024, 0.006, sx, H / 2, W / 2 + 0.002);
    addBox(0.010, H - 0.024, 0.006, sx, H / 2, -W / 2 - 0.002);
  }
  // Side grip handle bars
  addBox(0.008, 0.016, 0.088, L / 2 + 0.003, H - 0.032, 0, accentGreenMat);
  addBox(0.008, 0.016, 0.088, -L / 2 - 0.003, H - 0.032, 0, accentGreenMat);
}

function buildDrillMeshes(target) {
  // Lithium battery base resting cleanly on y = 0
  const bat = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.044, 0.074), darkTrimMat);
  bat.position.set(-0.012, 0.022, 0);
  bat.castShadow = true;
  bat.receiveShadow = true;
  target.add(bat);

  const batStripe = new THREE.Mesh(new THREE.BoxGeometry(0.110, 0.008, 0.075), accentGreenMat);
  batStripe.position.set(-0.012, 0.034, 0);
  target.add(batStripe);

  // Ergonomic angled pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.118, 0.036), primaryMat);
  grip.position.set(-0.008, 0.096, 0);
  grip.rotation.z = -0.18;
  grip.castShadow = true;
  grip.receiveShadow = true;
  target.add(grip);

  const gripPad = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.086, 0.030), darkTrimMat);
  gripPad.position.set(-0.012, 0.094, 0);
  gripPad.rotation.z = -0.18;
  target.add(gripPad);

  // Trigger
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, 0.014), accentGreenMat);
  trigger.position.set(0.022, 0.132, 0);
  trigger.rotation.z = 0.25;
  target.add(trigger);

  // Brushless motor housing barrel
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.128, 28), primaryMat);
  motor.rotation.z = Math.PI / 2;
  motor.position.set(-0.016, 0.178, 0);
  motor.castShadow = true;
  motor.receiveShadow = true;
  target.add(motor);

  // Rear vent cap
  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.031, 0.020, 24), darkTrimMat);
  rearCap.rotation.z = Math.PI / 2;
  rearCap.position.set(-0.088, 0.178, 0);
  rearCap.castShadow = true;
  target.add(rearCap);

  // Torque clutch collar
  const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.031, 0.026, 24), darkTrimMat);
  clutch.rotation.z = Math.PI / 2;
  clutch.position.set(0.058, 0.178, 0);
  clutch.castShadow = true;
  target.add(clutch);

  // 3-jaw metallic chuck
  const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.036, 20), accentMetalMat);
  chuck.rotation.z = Math.PI / 2;
  chuck.position.set(0.088, 0.178, 0);
  chuck.castShadow = true;
  target.add(chuck);

  // Drill bit
  const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0045, 0.052, 16), accentMetalMat);
  bit.rotation.z = Math.PI / 2;
  bit.position.set(0.128, 0.178, 0);
  bit.castShadow = true;
  target.add(bit);
}

function buildBottleMeshes(target) {
  const pts = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.028, 0.004),
    new THREE.Vector2(0.033, 0.0),
    new THREE.Vector2(0.0365, 0.004),
    new THREE.Vector2(0.037, 0.020),
    new THREE.Vector2(0.037, 0.142),
    new THREE.Vector2(0.034, 0.160),
    new THREE.Vector2(0.022, 0.180),
    new THREE.Vector2(0.0145, 0.194),
    new THREE.Vector2(0.0145, 0.214),
    new THREE.Vector2(0.0165, 0.218),
    new THREE.Vector2(0.0135, 0.220),
    new THREE.Vector2(0.0, 0.220)
  ];
  const bottleGeo = new THREE.LatheGeometry(pts, 48);
  const bottleMesh = new THREE.Mesh(bottleGeo, primaryMat);
  bottleMesh.castShadow = true;
  bottleMesh.receiveShadow = true;
  target.add(bottleMesh);

  // Label band
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0374, 0.0374, 0.064, 48, 1, true),
    darkTrimMat
  );
  label.position.y = 0.082;
  target.add(label);

  // Screw cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0168, 0.0172, 0.024, 28), accentGreenMat);
  cap.position.y = 0.228;
  cap.castShadow = true;
  cap.receiveShadow = true;
  target.add(cap);
}

// --- Build Step 1 Wireframe & Point Cloud Overlay ---
function buildWireAndPoints() {
  clearGroup(wireGroup);

  const wireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42
  });

  const pointPositions = [];
  visualGroup.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const edges = new THREE.EdgesGeometry(obj.geometry, 24);
    const line = new THREE.LineSegments(edges, wireMat.clone());
    line.position.copy(obj.position);
    line.rotation.copy(obj.rotation);
    line.scale.copy(obj.scale);
    wireGroup.add(line);

    // Subsample vertices for glowing Frontier AI point cloud
    const posAttr = obj.geometry.attributes.position;
    if (posAttr) {
      const step = Math.max(1, Math.floor(posAttr.count / 140));
      const v = new THREE.Vector3();
      obj.updateMatrix();
      for (let i = 0; i < posAttr.count; i += step) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrix);
        pointPositions.push(v.x, v.y, v.z);
      }
    }
  });

  if (pointPositions.length > 0) {
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.Float32BufferAttribute(pointPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa9ec70,
      size: 0.0045,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85
    });
    wireGroup.add(new THREE.Points(pGeo, pMat));
  }
}

// --- Step 3: Procedural Multi-Hull CoACD Collision Decomposition (4–16 Convex Parts) ---
function buildCoACDHulls(assetId, count) {
  clearGroup(hullGroup);

  const addHullBox = (w, h, d, x, y, z, idx, rotZ = 0, rotY = 0) => {
    const isLime = idx % 2 === 1;
    const color = isLime ? 0xa9ec70 : 0x38bdf8;
    const geo = new THREE.BoxGeometry(w, h, d);
    const fillMat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, fillMat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, rotY, rotZ);

    const edges = new THREE.EdgesGeometry(geo);
    const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
    mesh.add(new THREE.LineSegments(edges, edgeMat));
    hullGroup.add(mesh);
  };

  const addHullCyl = (rTop, rBot, h, segs, x, y, z, idx, rotZ = 0) => {
    const isLime = idx % 2 === 1;
    const color = isLime ? 0xa9ec70 : 0x38bdf8;
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    const fillMat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, fillMat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotZ;

    const edges = new THREE.EdgesGeometry(geo);
    const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
    mesh.add(new THREE.LineSegments(edges, edgeMat));
    hullGroup.add(mesh);
  };

  let idx = 0;

  if (assetId === 'mug') {
    // 1 base disc + handle segments + radial hollow-wall segments = exactly count
    const handleParts = count >= 10 ? 3 : count >= 6 ? 2 : 1;
    const wallParts = Math.max(2, count - 1 - handleParts);

    // Base disc
    addHullCyl(0.044, 0.043, 0.013, 12, 0, 0.0065, 0, idx++);

    // Hollow cup wall ring segments
    const rMid = 0.0408;
    const arcLen = (2 * Math.PI * rMid) / wallParts;
    for (let i = 0; i < wallParts; i++) {
      const a = (i / wallParts) * Math.PI * 2;
      addHullBox(0.009, 0.090, arcLen * 0.96, Math.cos(a) * rMid, 0.056, Math.sin(a) * rMid, idx++, 0, -a);
    }

    // Handle convex parts
    if (handleParts === 1) {
      addHullBox(0.036, 0.068, 0.016, 0.060, 0.053, 0, idx++);
    } else if (handleParts === 2) {
      addHullBox(0.034, 0.032, 0.016, 0.059, 0.070, 0, idx++, -0.25);
      addHullBox(0.034, 0.032, 0.016, 0.059, 0.036, 0, idx++, 0.25);
    } else {
      addHullBox(0.032, 0.016, 0.016, 0.058, 0.080, 0, idx++, -0.1);
      addHullBox(0.017, 0.046, 0.016, 0.073, 0.053, 0, idx++);
      addHullBox(0.032, 0.016, 0.016, 0.058, 0.026, 0, idx++, 0.1);
    }
  } else if (assetId === 'crate') {
    const L = 0.324, W = 0.224, H = 0.152, t = 0.018;
    // Always 1 floor + walls/subdivisions totaling exact count
    if (count === 4) {
      addHullBox(L, 0.02, W, 0, 0.01, 0, idx++);
      addHullBox(L, H - 0.02, t, 0, 0.02 + (H - 0.02) / 2, W / 2 - t / 2, idx++);
      addHullBox(L, H - 0.02, t, 0, 0.02 + (H - 0.02) / 2, -W / 2 + t / 2, idx++);
      addHullBox(L, H - 0.02, W - 2 * t, 0, 0.02 + (H - 0.02) / 2, 0, idx++);
    } else {
      addHullBox(L, 0.016, W, 0, 0.008, 0, idx++);
      const rem = count - 1;
      const longSplits = rem >= 12 ? 3 : rem >= 8 ? 2 : 1;
      const shortSplits = rem >= 14 ? 2 : 1;
      const wallSlots = longSplits * 2 + shortSplits * 2;
      const extraHulls = Math.max(0, rem - wallSlots);

      for (let i = 0; i < longSplits; i++) {
        const segL = L / longSplits;
        const cx = -L / 2 + segL * (i + 0.5);
        addHullBox(segL * 0.98, H - 0.016, t, cx, 0.016 + (H - 0.016) / 2, W / 2 - t / 2, idx++);
        addHullBox(segL * 0.98, H - 0.016, t, cx, 0.016 + (H - 0.016) / 2, -W / 2 + t / 2, idx++);
      }
      for (let i = 0; i < shortSplits; i++) {
        const segW = (W - 2 * t) / shortSplits;
        const cz = -(W - 2 * t) / 2 + segW * (i + 0.5);
        addHullBox(t, H - 0.016, segW * 0.98, L / 2 - t / 2, 0.016 + (H - 0.016) / 2, cz, idx++);
        addHullBox(t, H - 0.016, segW * 0.98, -L / 2 + t / 2, 0.016 + (H - 0.016) / 2, cz, idx++);
      }
      // Extra top flange & handle rim hulls to match exact count
      const flangeSpecs = [
        [L + 0.01, 0.016, 0.02, 0, H - 0.008, W / 2],
        [L + 0.01, 0.016, 0.02, 0, H - 0.008, -W / 2],
        [0.02, 0.016, W + 0.01, L / 2, H - 0.008, 0],
        [0.02, 0.016, W + 0.01, -L / 2, H - 0.008, 0],
        [0.016, 0.024, 0.092, L / 2 + 0.004, H - 0.032, 0],
        [0.016, 0.024, 0.092, -L / 2 - 0.004, H - 0.032, 0]
      ];
      for (let i = 0; i < extraHulls && i < flangeSpecs.length; i++) {
        const f = flangeSpecs[i];
        addHullBox(f[0], f[1], f[2], f[3], f[4], f[5], idx++);
      }
    }
  } else if (assetId === 'drill') {
    // Ordered list of 16 progressively finer convex parts for the power drill
    const parts = [
      () => addHullBox(0.112, 0.046, 0.076, -0.012, 0.023, 0, idx++),
      () => addHullBox(0.046, 0.118, 0.040, -0.008, 0.098, 0, idx++, -0.18),
      () => addHullCyl(0.035, 0.035, 0.132, 10, -0.016, 0.178, 0, idx++, Math.PI / 2),
      () => addHullCyl(0.022, 0.028, 0.096, 10, 0.096, 0.178, 0, idx++, Math.PI / 2),
      () => addHullCyl(0.031, 0.031, 0.024, 10, -0.089, 0.178, 0, idx++, Math.PI / 2),
      () => addHullBox(0.022, 0.028, 0.018, 0.022, 0.132, 0, idx++, 0.2),
      () => addHullCyl(0.007, 0.007, 0.056, 8, 0.128, 0.178, 0, idx++, Math.PI / 2),
      () => addHullCyl(0.028, 0.032, 0.028, 10, 0.058, 0.178, 0, idx++, Math.PI / 2),
      () => addHullBox(0.056, 0.022, 0.078, -0.040, 0.012, 0, idx++),
      () => addHullBox(0.056, 0.022, 0.078, 0.016, 0.012, 0, idx++),
      () => addHullBox(0.046, 0.042, 0.038, -0.016, 0.068, 0, idx++, -0.18),
      () => addHullBox(0.046, 0.042, 0.038, -0.001, 0.124, 0, idx++, -0.18),
      () => addHullCyl(0.034, 0.034, 0.060, 10, -0.046, 0.178, 0, idx++, Math.PI / 2),
      () => addHullCyl(0.034, 0.034, 0.060, 10, 0.016, 0.178, 0, idx++, Math.PI / 2),
      () => addHullCyl(0.020, 0.025, 0.038, 10, 0.088, 0.178, 0, idx++, Math.PI / 2),
      () => addHullBox(0.024, 0.016, 0.044, -0.012, 0.044, 0, idx++)
    ];
    for (let i = 0; i < Math.min(count, parts.length); i++) parts[i]();
  } else if (assetId === 'bottle') {
    // Stacked convex frustum slices from y=0 to y=0.240
    const profileR = y => {
      if (y < 0.142) return 0.0375;
      if (y < 0.194) return lerp(0.0375, 0.015, smoothstep((y - 0.142) / 0.052));
      if (y < 0.218) return 0.0155;
      return 0.0175;
    };
    const totalH = 0.240;
    const sliceH = totalH / count;
    for (let i = 0; i < count; i++) {
      const y0 = i * sliceH;
      const y1 = (i + 1) * sliceH;
      const r0 = profileR(y0);
      const r1 = profileR(y1);
      addHullCyl(r1, r0, sliceH * 0.96, 12, 0, (y0 + y1) / 2, 0, idx++);
    }
  }
}

// --- Step 2: 3D Metric Caliper Lines, Principal Axes & CoM Crosshair ---
let caliperAnchors = { xMid: null, zMid: null, yMid: null, comPos: null, groundPos: null };

function buildMetricCalipers() {
  clearGroup(caliperGroup);
  const spec = ASSETS[state.assetId];
  const s = state.scale;
  const L = spec.dims[0] * s;
  const W = spec.dims[1] * s;
  const H = spec.dims[2] * s;
  const halfL = L / 2;
  const halfW = W / 2;
  const pad = 0.024;
  const tick = 0.008;

  // Wireframe metric AABB
  const boxGeo = new THREE.BoxGeometry(L, H, W);
  const boxEdges = new THREE.EdgesGeometry(boxGeo);
  const boxLines = new THREE.LineSegments(
    boxEdges,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
  );
  boxLines.position.set(0, H / 2, 0);
  caliperGroup.add(boxLines);

  const addLine = (a, b, color) => {
    const geo = new THREE.BufferGeometry().setFromPoints([a, b]);
    caliperGroup.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color })));
  };

  // X (Length) caliper along front (+Z)
  const zC = halfW + pad;
  addLine(new THREE.Vector3(-halfL, 0.002, zC), new THREE.Vector3(halfL, 0.002, zC), 0xf87171);
  addLine(new THREE.Vector3(-halfL, 0.002, zC - tick), new THREE.Vector3(-halfL, 0.002, zC + tick), 0xf87171);
  addLine(new THREE.Vector3(halfL, 0.002, zC - tick), new THREE.Vector3(halfL, 0.002, zC + tick), 0xf87171);

  // Z (Width) caliper along right (+X)
  const xC = halfL + pad;
  addLine(new THREE.Vector3(xC, 0.002, -halfW), new THREE.Vector3(xC, 0.002, halfW), 0x38bdf8);
  addLine(new THREE.Vector3(xC - tick, 0.002, -halfW), new THREE.Vector3(xC + tick, 0.002, -halfW), 0x38bdf8);
  addLine(new THREE.Vector3(xC - tick, 0.002, halfW), new THREE.Vector3(xC + tick, 0.002, halfW), 0x38bdf8);

  // Y (Height) caliper along back-left corner
  const xH = -halfL - pad;
  const zH = -halfW;
  addLine(new THREE.Vector3(xH, 0, zH), new THREE.Vector3(xH, H, zH), 0xa9ec70);
  addLine(new THREE.Vector3(xH - tick, 0, zH), new THREE.Vector3(xH + tick, 0, zH), 0xa9ec70);
  addLine(new THREE.Vector3(xH - tick, H, zH), new THREE.Vector3(xH + tick, H, zH), 0xa9ec70);

  // Principal axes at canonical origin
  const axes = new THREE.AxesHelper(Math.max(L, H) * 0.55);
  axes.position.set(0, 0.001, 0);
  caliperGroup.add(axes);

  // Ground-plane snap ring (Z=0 / Y=0)
  const rSnap = Math.hypot(halfL, halfW) * 1.05;
  const snapRing = new THREE.Mesh(
    new THREE.RingGeometry(rSnap, rSnap + 0.004, 56),
    new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  snapRing.rotation.x = -Math.PI / 2;
  snapRing.position.y = 0.001;
  caliperGroup.add(snapRing);

  // Center of Mass (CoM) 3D Crosshair
  const cx = spec.com[0] * s;
  const cy = spec.com[1] * s;
  const cz = spec.com[2] * s;
  const arm = 0.022;
  addLine(new THREE.Vector3(cx - arm, cy, cz), new THREE.Vector3(cx + arm, cy, cz), 0xf59e0b);
  addLine(new THREE.Vector3(cx, cy - arm, cz), new THREE.Vector3(cx, cy + arm, cz), 0xf59e0b);
  addLine(new THREE.Vector3(cx, cy, cz - arm), new THREE.Vector3(cx, cy, cz + arm), 0xf59e0b);
  const comDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0065, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b })
  );
  comDot.position.set(cx, cy, cz);
  caliperGroup.add(comDot);

  caliperAnchors = {
    xMid: new THREE.Vector3(0, 0.005, zC + 0.012),
    zMid: new THREE.Vector3(xC + 0.012, 0.005, 0),
    yMid: new THREE.Vector3(xH - 0.012, H / 2, zH),
    comPos: new THREE.Vector3(cx, cy, cz),
    groundPos: new THREE.Vector3(-rSnap * 0.72, 0.004, rSnap * 0.72)
  };
}

// --- Compute Physics Metrics ---
function getPhysicsData() {
  const spec = ASSETS[state.assetId];
  const mat = MATERIALS[state.matId];
  const s = state.scale;
  const L = spec.dims[0] * s;
  const W = spec.dims[1] * s;
  const H = spec.dims[2] * s;
  const mass = mat.density * spec.volumeM3 * (s * s * s);
  const dynFric = clamp(state.friction * 0.82, 0.08, 1.15);
  // Diagonal inertia approximation (box/shell)
  const ixx = (mass / 12) * (W * W + H * H);
  const iyy = (mass / 12) * (L * L + H * H);
  const izz = (mass / 12) * (L * L + W * W);
  const comUsd = [spec.com[0] * s, spec.com[2] * s, spec.com[1] * s]; // Z-up [x, y, z]
  return { spec, mat, L, W, H, mass, dynFric, ixx, iyy, izz, comUsd };
}

// --- Generate OpenUSD (.usda) & MuJoCo MJCF (.xml) ---
function buildOpenUSD() {
  const { spec, mat, L, W, H, mass, dynFric, ixx, iyy, izz, comUsd } = getPhysicsData();
  const c = new THREE.Color(mat.color);
  const hullRefs = Array.from({ length: state.hullCount }, (_, i) =>
    `        def Mesh "CoACD_Hull_${String(i).padStart(2, '0')}" (\n` +
    `            prepend apiSchemas = ["PhysicsCollisionAPI", "PhysicsMeshCollisionAPI"]\n` +
    `        ) {\n` +
    `            uniform token physics:approximation = "convexHull"\n` +
    `            token purpose = "guide"\n` +
    `        }`
  ).join('\n');

  return `#usda 1.0
(
    defaultPrim = "${spec.usdName}"
    metersPerUnit = 1.0
    upAxis = "Z"
    doc = "Generated by NVIDIA 5-Step SimReady Asset Pipeline Studio (CAVEDU)"
)

def Xform "${spec.usdName}" (
    prepend apiSchemas = ["PhysicsRigidBodyAPI", "PhysicsMassAPI"]
)
{
    double3 xformOp:translate = (0.0, 0.0, 0.0)
    float3 xformOp:scale = (${state.scale.toFixed(2)}, ${state.scale.toFixed(2)}, ${state.scale.toFixed(2)})
    uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]

    # Step 2: Canonical Metric Bounds (${(L * 100).toFixed(1)} x ${(W * 100).toFixed(1)} x ${(H * 100).toFixed(1)} cm)
    float physics:mass = ${mass.toFixed(4)}
    float physics:density = ${mat.density.toFixed(1)}
    point3f physics:centerOfMass = (${comUsd[0].toFixed(4)}, ${comUsd[1].toFixed(4)}, ${comUsd[2].toFixed(4)})
    float3 physics:diagonalInertia = (${ixx.toExponential(3)}, ${iyy.toExponential(3)}, ${izz.toExponential(3)})

    def Scope "Visual"
    {
        def Mesh "${spec.usdName}_VisualMesh"
        {
            rel material:binding = </${spec.usdName}/Looks/${mat.usdName}>
        }
    }

    # Step 3: CoACD Convex Collision Decomposition (${state.hullCount} convex parts)
    def Scope "Collision"
    {
        rel material:binding:physics = </${spec.usdName}/PhysicsMaterials/${mat.usdName}_Phys>
${hullRefs}
    }

    # Step 4: PBR Material & Physical Material API
    def Scope "Looks"
    {
        def Material "${mat.usdName}"
        {
            token outputs:surface.connect = </${spec.usdName}/Looks/${mat.usdName}/PBRShader.outputs:surface>
            def Shader "PBRShader"
            {
                uniform token info:id = "UsdPreviewSurface"
                color3f inputs:diffuseColor = (${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})
                float inputs:roughness = ${mat.roughness.toFixed(2)}
                float inputs:metallic = ${mat.metalness.toFixed(2)}
                float inputs:clearcoat = ${mat.clearcoat.toFixed(2)}
            }
        }
    }

    def Scope "PhysicsMaterials"
    {
        def Material "${mat.usdName}_Phys" (
            prepend apiSchemas = ["PhysicsMaterialAPI"]
        )
        {
            float physics:staticFriction = ${state.friction.toFixed(2)}
            float physics:dynamicFriction = ${dynFric.toFixed(2)}
            float physics:restitution = ${state.restitution.toFixed(2)}
            float physics:density = ${mat.density.toFixed(1)}
        }
    }
}`;
}

function buildMuJoCoMJCF() {
  const { spec, mat, L, W, H, mass, dynFric, ixx, iyy, izz, comUsd } = getPhysicsData();
  const c = new THREE.Color(mat.color);
  // Map restitution e to MuJoCo solref damping ratio
  const dampRatio = clamp(1.0 - state.restitution * 0.85, 0.15, 0.98);

  const hullAssets = Array.from({ length: state.hullCount }, (_, i) =>
    `    <mesh name="${spec.id}_hull_${String(i).padStart(2, '0')}" file="coacd/${spec.id}_hull_${String(i).padStart(2, '0')}.obj" scale="${state.scale.toFixed(2)} ${state.scale.toFixed(2)} ${state.scale.toFixed(2)}"/>`
  ).join('\n');

  const hullGeoms = Array.from({ length: state.hullCount }, (_, i) =>
    `      <geom name="col_hull_${String(i).padStart(2, '0')}" type="mesh" mesh="${spec.id}_hull_${String(i).padStart(2, '0')}" class="simready_col"/>`
  ).join('\n');

  return `<mujoco model="${spec.fileBase}">
  <!-- Generated by NVIDIA 5-Step SimReady Asset Pipeline Studio (CAVEDU) -->
  <!-- Canonical Metric Bounds: ${(L * 100).toFixed(1)} x ${(W * 100).toFixed(1)} x ${(H * 100).toFixed(1)} cm | Ground Z=0 -->
  <compiler angle="radian" autolimits="true"/>
  <option timestep="0.002" gravity="0 0 -9.81" integrator="implicitfast"/>

  <default>
    <default class="simready_vis">
      <geom type="mesh" contype="0" conaffinity="0" group="2"/>
    </default>
    <default class="simready_col">
      <geom type="mesh" group="3" contype="1" conaffinity="1"
            friction="${dynFric.toFixed(2)} 0.005 0.0001"
            solref="0.008 ${dampRatio.toFixed(2)}" solimp="0.95 0.99 0.001"/>
    </default>
  </default>

  <asset>
    <material name="${mat.usdName}" rgba="${c.r.toFixed(3)} ${c.g.toFixed(3)} ${c.b.toFixed(3)} 1.0"
              roughness="${mat.roughness.toFixed(2)}" metallic="${mat.metalness.toFixed(2)}"/>
    <mesh name="${spec.id}_visual" file="visual/${spec.id}.obj" scale="${state.scale.toFixed(2)} ${state.scale.toFixed(2)} ${state.scale.toFixed(2)}"/>
${hullAssets}
  </asset>

  <worldbody>
    <body name="${spec.usdName}" pos="0 0 0">
      <freejoint name="${spec.id}_free"/>
      <inertial pos="${comUsd[0].toFixed(4)} ${comUsd[1].toFixed(4)} ${comUsd[2].toFixed(4)}"
                mass="${mass.toFixed(4)}"
                diaginertia="${ixx.toExponential(3)} ${iyy.toExponential(3)} ${izz.toExponential(3)}"/>
      <geom name="${spec.id}_vis" mesh="${spec.id}_visual" material="${mat.usdName}" class="simready_vis"/>
      <!-- CoACD Convex Collision Decomposition (${state.hullCount} convex hulls) -->
${hullGeoms}
    </body>
  </worldbody>
</mujoco>`;
}

function updateExportInspector() {
  const spec = ASSETS[state.assetId];
  if (state.exportTab === 'usd') {
    exportMetaEl.textContent = 'USD 24.08 · PhysicsRigidBodyAPI · PhysicsMassAPI · PhysicsMaterialAPI';
    exportFilenameEl.textContent = `${spec.fileBase}.usda`;
    exportCodeEl.textContent = buildOpenUSD();
  } else {
    exportMetaEl.textContent = `MuJoCo MJCF 3.x · ${state.hullCount} CoACD Geoms · implicitfast`;
    exportFilenameEl.textContent = `${spec.fileBase}.xml`;
    exportCodeEl.textContent = buildMuJoCoMJCF();
  }
}

// --- Sync PBR Material & UI Telemetry ---
function applyMaterial() {
  const mat = MATERIALS[state.matId];
  primaryMat.color.setHex(mat.color);
  primaryMat.roughness = mat.roughness;
  primaryMat.metalness = mat.metalness;
  primaryMat.clearcoat = mat.clearcoat;
  primaryMat.clearcoatRoughness = mat.clearcoatRoughness;
  primaryMat.transparent = state.ghostMesh;
  primaryMat.opacity = state.ghostMesh ? 0.34 : 1.0;
  primaryMat.depthWrite = !state.ghostMesh;
  primaryMat.needsUpdate = true;

  // Update material buttons
  document.querySelectorAll('.mat-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.mat === state.matId);
  });
  $('state-4').textContent = mat.tag;
  updateMetricsUI();
}

function updateMetricsUI() {
  const { L, W, H, mass, dynFric, comUsd } = getPhysicsData();
  const mat = MATERIALS[state.matId];

  $('metric-dims').textContent = `${(L * 100).toFixed(1)} × ${(W * 100).toFixed(1)} × ${(H * 100).toFixed(1)}`;
  $('metric-ground').textContent = state.isCanonical ? 'Z=0 / Y=0 ✓' : 'UNALIGNED';
  $('metric-com').textContent = `${(comUsd[0] * 100).toFixed(1)}, ${(comUsd[1] * 100).toFixed(1)}, ${(comUsd[2] * 100).toFixed(1)}`;
  $('state-2').textContent = state.isCanonical ? 'ALIGNED' : 'RAW POSE';

  $('phys-density').textContent = `${mat.density} kg/m³`;
  $('phys-mass').textContent = `${mass.toFixed(3)} kg`;
  $('phys-mu-e').textContent = `${state.friction.toFixed(2)}/${dynFric.toFixed(2)}/${state.restitution.toFixed(2)}`;

  $('hud-mass').textContent = `${mass.toFixed(3)} kg`;
  $('hud-hulls').textContent = `${state.hullCount}`;
  $('hud-phys').textContent = `${state.friction.toFixed(2)} / ${state.restitution.toFixed(2)}`;

  // CoACD Fidelity vs Physics Speed tradeoff
  const t = (state.hullCount - 4) / 12;
  const fidelity = Math.round(lerp(72, 98, Math.pow(t, 0.72)));
  const speed = Math.round(lerp(96, 56, t));
  $('hull-val').textContent = `${state.hullCount} hulls`;
  $('state-3').textContent = `${state.hullCount} HULLS`;
  $('fidelity-val').textContent = `${fidelity}%`;
  $('fidelity-bar').style.width = `${fidelity}%`;
  $('speed-val').textContent = `${speed}%`;
  $('speed-bar').style.width = `${speed}%`;

  updateExportInspector();
}

function syncOverlayButtons() {
  $('toggle-wire').classList.toggle('is-on', state.showWire);
  $('toggle-caliper').classList.toggle('is-on', state.showCaliper);
  $('toggle-hulls').classList.toggle('is-on', state.showHulls);
  $('toggle-ghost').classList.toggle('is-on', state.ghostMesh);

  wireGroup.visible = state.showWire || state.revealing;
  caliperGroup.visible = state.showCaliper;
  hullGroup.visible = state.showHulls;
  applyMaterial();
}

// --- Load / Rebuild Active Asset ---
function loadAsset(assetId, triggerReveal = true) {
  state.assetId = assetId;
  const spec = ASSETS[assetId];

  // Update asset tabs
  document.querySelectorAll('.asset-btn').forEach(btn => {
    const active = btn.dataset.asset === assetId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Set default material & prompt for asset
  state.matId = spec.defaultMat;
  const mat = MATERIALS[state.matId];
  state.friction = mat.staticFriction;
  state.restitution = mat.restitution;
  frictionSlider.value = state.friction;
  frictionVal.textContent = state.friction.toFixed(2);
  restitutionSlider.value = state.restitution;
  restitutionVal.textContent = state.restitution.toFixed(2);
  promptInput.value = spec.prompt;

  // Rebuild 3D geometry
  clearGroup(visualGroup);
  if (assetId === 'mug') buildMugMeshes(visualGroup);
  else if (assetId === 'crate') buildCrateMeshes(visualGroup);
  else if (assetId === 'drill') buildDrillMeshes(visualGroup);
  else if (assetId === 'bottle') buildBottleMeshes(visualGroup);

  assetRoot.scale.setScalar(state.scale);
  buildWireAndPoints();
  buildCoACDHulls(assetId, state.hullCount);
  buildMetricCalipers();
  resetDropState();

  if (triggerReveal) {
    triggerMeshGeneration();
  }
  setCameraView(currentView, true);
  syncOverlayButtons();
  updateMetricsUI();
}

function triggerMeshGeneration() {
  state.revealProgress = 0;
  state.revealing = true;
  state.isCanonical = false;
  state.poseBlend = 0;
  $('state-1').textContent = 'SYNTHESIZING';
  statusEl.textContent = `STEP 1：Frontier AI 正在合成 ${ASSETS[state.assetId].zhName} 3D 網格…`;
  syncOverlayButtons();
}

// --- Step Navigation ---
const STEP_LABELS = {
  1: 'STEP 1 · FRONTIER 3D GEN',
  2: 'STEP 2 · CANONICAL & METRIC',
  3: 'STEP 3 · COACD HULLS',
  4: 'STEP 4 · PBR & PHYSICS',
  5: 'STEP 5 · VALIDATE & EXPORT'
};

function goToStep(stepNum) {
  state.step = stepNum;
  stepPill.textContent = `STEP ${stepNum} / 5`;
  simHud.textContent = STEP_LABELS[stepNum];

  document.querySelectorAll('.step-tab').forEach(tab => {
    const n = Number(tab.dataset.step);
    tab.classList.toggle('is-active', n === stepNum);
    tab.classList.toggle('is-done', n < stepNum);
    tab.setAttribute('aria-selected', String(n === stepNum));
  });

  document.querySelectorAll('.pipe-card').forEach(card => {
    card.classList.toggle('is-focus', Number(card.dataset.card) === stepNum);
  });

  if (stepNum === 1) {
    state.showWire = true;
    state.showCaliper = false;
    state.showHulls = false;
    state.ghostMesh = false;
    statusEl.textContent = 'STEP 1：Frontier AI 生成原始 3D 網格（未對齊原始姿態，可點選重新生成）';
  } else if (stepNum === 2) {
    state.isCanonical = true;
    state.showWire = false;
    state.showCaliper = true;
    state.showHulls = false;
    state.ghostMesh = false;
    statusEl.textContent = 'STEP 2：已完成公制尺度校正、主軸對齊與貼地（Z=0 / Y=0），顯示 CoM 重心十字';
  } else if (stepNum === 3) {
    state.isCanonical = true;
    state.showWire = false;
    state.showCaliper = false;
    state.showHulls = true;
    state.ghostMesh = true;
    statusEl.textContent = `STEP 3：CoACD 凸包碰撞分解完成（${state.hullCount} 個凸包，保留凹腔結構）`;
  } else if (stepNum === 4) {
    state.isCanonical = true;
    state.showWire = false;
    state.showCaliper = false;
    state.showHulls = false;
    state.ghostMesh = false;
    statusEl.textContent = `STEP 4：已套用 ${MATERIALS[state.matId].label} PBR 材質與自動計算質量 / 摩擦 / 彈性`;
  } else if (stepNum === 5) {
    state.isCanonical = true;
    state.showWire = false;
    state.showCaliper = true;
    state.showHulls = true;
    state.ghostMesh = false;
    statusEl.textContent = 'STEP 5：點擊「Drop & Settle 物理測試」驗證落地穩定度，並即時匯出 OpenUSD / MJCF';
  }

  syncOverlayButtons();
  updateMetricsUI();
}

// --- Step 5: Drop & Settle Rigid-Body Physics Validation ---
function resetDropState() {
  const d = state.dropSim;
  d.active = false;
  d.settled = false;
  d.y = 0;
  d.vy = 0;
  d.rx = 0;
  d.rz = 0;
  d.vrx = 0;
  d.vrz = 0;
  d.bounces = 0;
  d.elapsed = 0;
  $('val-card').classList.remove('is-pass');
  $('val-badge').textContent = 'STANDBY';
  $('val-height').textContent = '0.0';
  $('val-bounces').textContent = '0';
  $('val-time').textContent = '0.00 s';
  valHud.textContent = 'VALIDATION: STANDBY';
  valHud.classList.remove('pass-pill');
  valHud.classList.add('sim-pill');
  $('state-5').textContent = 'READY';
}

function startDropTest() {
  state.isCanonical = true;
  state.poseBlend = 1;
  state.revealing = false;
  state.revealProgress = 1;
  scanClipPlane.constant = 2.0;
  scanRingMat.opacity = 0;

  if (state.step !== 5) goToStep(5);

  const d = state.dropSim;
  d.active = true;
  d.settled = false;
  d.y = 0.36;
  d.vy = 0;
  d.rx = 0.24;
  d.rz = -0.19;
  d.vrx = 1.4;
  d.vrz = -1.2;
  d.bounces = 0;
  d.elapsed = 0;

  $('val-card').classList.remove('is-pass');
  $('val-badge').textContent = 'SIMULATING…';
  valHud.textContent = 'VALIDATION: DROPPING';
  valHud.classList.remove('pass-pill');
  valHud.classList.add('sim-pill');
  $('state-5').textContent = 'TESTING';
  statusEl.textContent = `STEP 5：正在執行 Drop & Settle 物理落地驗證（μ=${state.friction.toFixed(2)}, e=${state.restitution.toFixed(2)}）…`;
}

function stepDropPhysics(dt) {
  const d = state.dropSim;
  if (!d.active) return;

  const substeps = 4;
  const h = Math.min(dt, 0.04) / substeps;
  const g = 9.81;
  const e = state.restitution;
  const mu = state.friction;

  for (let i = 0; i < substeps; i++) {
    d.elapsed += h;
    d.vy -= g * h;
    d.y += d.vy * h;
    d.rx += d.vrx * h;
    d.rz += d.vrz * h;

    // Restoring torque when resting or bouncing near floor
    const restoreK = 28 + mu * 18;
    const angDamp = 3.2 + mu * 6.5;

    if (d.y <= 0) {
      d.y = 0;
      if (d.vy < -0.12) {
        d.bounces += 1;
        d.vy = -d.vy * e;
        // Impact excites slight rock then damped by friction
        d.vrx = d.vrx * (0.55 - mu * 0.25) - d.rx * 3.5;
        d.vrz = d.vrz * (0.55 - mu * 0.25) - d.rz * 3.5;
        // Trigger visual impact ripple
        ripplePhase = 0;
      } else {
        d.vy = 0;
        d.vrx += (-restoreK * d.rx - angDamp * d.vrx) * h;
        d.vrz += (-restoreK * d.rz - angDamp * d.vrz) * h;
      }
    } else {
      // Mild aerodynamic damping in air
      d.vrx *= 1 - 0.5 * h;
      d.vrz *= 1 - 0.5 * h;
    }
  }

  $('val-height').textContent = (d.y * 100).toFixed(1);
  $('val-bounces').textContent = String(d.bounces);
  $('val-time').textContent = `${d.elapsed.toFixed(2)} s`;

  const settled =
    d.elapsed > 0.35 &&
    d.y < 0.0008 &&
    Math.abs(d.vy) < 0.015 &&
    Math.abs(d.rx) < 0.012 &&
    Math.abs(d.rz) < 0.012 &&
    Math.abs(d.vrx) < 0.06 &&
    Math.abs(d.vrz) < 0.06;

  if (settled) {
    d.active = false;
    d.settled = true;
    d.y = 0;
    d.vy = 0;
    d.rx = 0;
    d.rz = 0;
    $('val-height').textContent = '0.0';
    $('val-card').classList.add('is-pass');
    $('val-badge').textContent = 'PASS / SETTLED';
    valHud.textContent = 'PASS / SETTLED ✓';
    valHud.classList.remove('sim-pill');
    valHud.classList.add('pass-pill');
    $('state-5').textContent = 'PASS ✓';
    statusEl.textContent = `STEP 5：物理驗證通過 PASS / SETTLED！（彈跳 ${d.bounces} 次，穩定耗時 ${d.elapsed.toFixed(2)} s，零穿透）`;
  }
}

// --- Camera Presets ---
function setCameraView(view, instant = false) {
  currentView = view;
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === view);
  });
  const spec = ASSETS[state.assetId];
  const dist = spec.camDist * (0.7 + 0.3 * state.scale);
  const ty = spec.camTargetY * state.scale;
  const target = new THREE.Vector3(0, ty, 0);
  let pos;
  if (view === 'front') pos = new THREE.Vector3(0, ty + dist * 0.22, dist * 1.12);
  else if (view === 'side') pos = new THREE.Vector3(dist * 1.12, ty + dist * 0.22, 0);
  else if (view === 'top') pos = new THREE.Vector3(0, ty + dist * 1.38, dist * 0.22);
  else pos = new THREE.Vector3(dist * 0.78, ty + dist * 0.62, dist * 0.84);

  if (instant) {
    camera.position.copy(pos);
    orbit.target.copy(target);
    orbit.update();
    camAnim = null;
  } else {
    camAnim = {
      startPos: camera.position.clone(),
      endPos: pos,
      startTarget: orbit.target.clone(),
      endTarget: target,
      t: 0
    };
  }
}

// --- 2D Projected Metric Caliper & CoM Labels ---
function projectTo2D(vec3, w, h) {
  const v = vec3.clone().project(camera);
  if (v.z > 1) return null;
  return {
    x: (v.x * 0.5 + 0.5) * w,
    y: (-v.y * 0.5 + 0.5) * h
  };
}

function drawTag(x, y, text, borderColor, textColor = '#eef4f8') {
  ctx2d.font = '600 11px "JetBrains Mono", monospace';
  const padX = 7;
  const tw = ctx2d.measureText(text).width;
  const bw = tw + padX * 2;
  const bh = 20;
  const bx = x - bw / 2;
  const by = y - bh / 2;

  ctx2d.fillStyle = 'rgba(7, 11, 16, 0.82)';
  ctx2d.strokeStyle = borderColor;
  ctx2d.lineWidth = 1.2;
  ctx2d.beginPath();
  ctx2d.roundRect(bx, by, bw, bh, 6);
  ctx2d.fill();
  ctx2d.stroke();

  ctx2d.fillStyle = textColor;
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  ctx2d.fillText(text, x, y + 0.5);
}

function render2DOverlay() {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  if (overlay2d.width !== w || overlay2d.height !== h) {
    overlay2d.width = w;
    overlay2d.height = h;
  }
  ctx2d.clearRect(0, 0, w, h);

  if (!state.showCaliper || !caliperAnchors.xMid) return;

  const { L, W, H, comUsd } = getPhysicsData();
  const pX = projectTo2D(caliperAnchors.xMid, w, h);
  const pZ = projectTo2D(caliperAnchors.zMid, w, h);
  const pY = projectTo2D(caliperAnchors.yMid, w, h);
  const pCom = projectTo2D(caliperAnchors.comPos, w, h);
  const pGnd = projectTo2D(caliperAnchors.groundPos, w, h);

  if (pX) drawTag(pX.x, pX.y, `L ${(L * 100).toFixed(1)} cm`, 'rgba(248,113,113,0.75)', '#fecaca');
  if (pZ) drawTag(pZ.x, pZ.y, `W ${(W * 100).toFixed(1)} cm`, 'rgba(56,189,248,0.75)', '#bae6fd');
  if (pY) drawTag(pY.x, pY.y, `H ${(H * 100).toFixed(1)} cm`, 'rgba(169,236,112,0.75)', '#d9f99d');
  if (pCom) {
    drawTag(
      pCom.x + 48,
      pCom.y - 16,
      `CoM (${(comUsd[0] * 100).toFixed(1)}, ${(comUsd[2] * 100).toFixed(1)}) cm`,
      'rgba(245,158,11,0.8)',
      '#fde68a'
    );
  }
  if (pGnd) drawTag(pGnd.x, pGnd.y, 'Z=0 / Y=0 SNAP', 'rgba(169,236,112,0.65)', '#a9ec70');
}

// --- Auto 5-Step Pipeline Walkthrough ---
function clearAutoPipeline() {
  state.autoPipelineTimers.forEach(id => clearTimeout(id));
  state.autoPipelineTimers = [];
}

function runAutoPipeline() {
  clearAutoPipeline();
  goToStep(1);
  triggerMeshGeneration();
  state.autoPipelineTimers.push(setTimeout(() => goToStep(2), 1850));
  state.autoPipelineTimers.push(setTimeout(() => goToStep(3), 3600));
  state.autoPipelineTimers.push(setTimeout(() => goToStep(4), 5400));
  state.autoPipelineTimers.push(setTimeout(() => {
    goToStep(5);
    startDropTest();
  }, 7000));
}

// --- Resize Handler ---
function handleResize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width));
  const h = Math.max(200, Math.round(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', handleResize);

// --- Event Listeners ---
document.querySelectorAll('.asset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    clearAutoPipeline();
    loadAsset(btn.dataset.asset, true);
    goToStep(1);
  });
});

document.querySelectorAll('.step-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    clearAutoPipeline();
    goToStep(Number(tab.dataset.step));
  });
});

document.querySelectorAll('.pipe-card-head').forEach(head => {
  head.addEventListener('click', () => {
    clearAutoPipeline();
    goToStep(Number(head.dataset.goto));
  });
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => setCameraView(btn.dataset.view, false));
});

$('gen-mesh').addEventListener('click', () => {
  clearAutoPipeline();
  goToStep(1);
  triggerMeshGeneration();
});

$('next-to-2').addEventListener('click', () => {
  clearAutoPipeline();
  goToStep(2);
});

$('snap-canonical').addEventListener('click', () => {
  state.isCanonical = true;
  goToStep(2);
});

scaleSlider.addEventListener('input', () => {
  state.scale = Number(scaleSlider.value);
  scaleVal.textContent = `${state.scale.toFixed(2)}×`;
  assetRoot.scale.setScalar(state.scale);
  buildMetricCalipers();
  updateMetricsUI();
});

hullSlider.addEventListener('input', () => {
  state.hullCount = Number(hullSlider.value);
  buildCoACDHulls(state.assetId, state.hullCount);
  if (!state.showHulls) {
    state.showHulls = true;
    syncOverlayButtons();
  }
  updateMetricsUI();
});

document.querySelectorAll('.mat-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.matId = btn.dataset.mat;
    const mat = MATERIALS[state.matId];
    state.friction = mat.staticFriction;
    state.restitution = mat.restitution;
    frictionSlider.value = state.friction;
    frictionVal.textContent = state.friction.toFixed(2);
    restitutionSlider.value = state.restitution;
    restitutionVal.textContent = state.restitution.toFixed(2);
    applyMaterial();
  });
});

frictionSlider.addEventListener('input', () => {
  state.friction = Number(frictionSlider.value);
  frictionVal.textContent = state.friction.toFixed(2);
  updateMetricsUI();
});

restitutionSlider.addEventListener('input', () => {
  state.restitution = Number(restitutionSlider.value);
  restitutionVal.textContent = state.restitution.toFixed(2);
  updateMetricsUI();
});

$('drop-test').addEventListener('click', () => {
  clearAutoPipeline();
  startDropTest();
});

$('reset-pose').addEventListener('click', () => {
  clearAutoPipeline();
  resetDropState();
  state.isCanonical = true;
  state.poseBlend = 1;
  statusEl.textContent = '已重置資產至標準貼地位置（Z=0 / Y=0）';
});

$('toggle-wire').addEventListener('click', () => {
  state.showWire = !state.showWire;
  syncOverlayButtons();
});

$('toggle-caliper').addEventListener('click', () => {
  state.showCaliper = !state.showCaliper;
  syncOverlayButtons();
});

$('toggle-hulls').addEventListener('click', () => {
  state.showHulls = !state.showHulls;
  syncOverlayButtons();
});

$('toggle-ghost').addEventListener('click', () => {
  state.ghostMesh = !state.ghostMesh;
  syncOverlayButtons();
});

$('run-pipeline').addEventListener('click', runAutoPipeline);

// Export Tabs, Copy & Download
document.querySelectorAll('.insp-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    state.exportTab = tab.dataset.export;
    document.querySelectorAll('.insp-tab').forEach(t => {
      const active = t.dataset.export === state.exportTab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    updateExportInspector();
  });
});

$('copy-export').addEventListener('click', async () => {
  const btn = $('copy-export');
  try {
    await navigator.clipboard.writeText(exportCodeEl.textContent);
    btn.textContent = '已複製 ✓';
    setTimeout(() => { btn.textContent = '複製程式碼'; }, 1500);
  } catch {
    btn.textContent = '複製失敗';
    setTimeout(() => { btn.textContent = '複製程式碼'; }, 1500);
  }
});

$('download-export').addEventListener('click', () => {
  const filename = exportFilenameEl.textContent;
  const mime = state.exportTab === 'usd' ? 'text/plain;charset=utf-8' : 'application/xml;charset=utf-8';
  const blob = new Blob([exportCodeEl.textContent], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  statusEl.textContent = `已匯出 SimReady 資產檔案：${filename}`;
});

// --- Main Animation Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Smooth camera preset animation
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.6);
    const k = smoothstep(camAnim.t);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, k);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, k);
    if (camAnim.t >= 1) camAnim = null;
  }
  orbit.update();

  // Step 1 Frontier AI Mesh Reveal Sweep
  const spec = ASSETS[state.assetId];
  const maxH = spec.dims[2] * state.scale + 0.06;
  if (state.revealing) {
    state.revealProgress = Math.min(1, state.revealProgress + dt * 0.72);
    const sweepY = lerp(-0.01, maxH, smoothstep(state.revealProgress));
    scanClipPlane.constant = sweepY;
    scanRing.position.y = Math.max(0.002, sweepY);
    const r = Math.max(spec.dims[0], spec.dims[1]) * state.scale * 0.72;
    scanRing.scale.setScalar(r / 0.10);
    scanRingMat.opacity = Math.sin(state.revealProgress * Math.PI) * 0.85;

    if (state.revealProgress >= 1) {
      state.revealing = false;
      scanClipPlane.constant = 2.0;
      scanRingMat.opacity = 0;
      $('state-1').textContent = 'READY';
      statusEl.textContent = `STEP 1：${spec.zhName} 原始 3D 網格生成完成，請前往 STEP 2 進行標準化對齊`;
      syncOverlayButtons();
    }
  } else {
    scanClipPlane.constant = 2.0;
    scanRingMat.opacity = 0;
  }

  // Raw Pose <-> Canonical Pose Blend (when not in Drop Test)
  const targetBlend = state.isCanonical ? 1 : 0;
  state.poseBlend = lerp(state.poseBlend, targetBlend, clamp(dt * 6.5, 0, 1));

  if (state.dropSim.active) {
    stepDropPhysics(dt);
    assetRoot.position.set(0, state.dropSim.y, 0);
    assetRoot.rotation.set(state.dropSim.rx, 0, state.dropSim.rz);
  } else {
    const rawFactor = 1 - state.poseBlend;
    const hoverY = rawFactor * (0.032 + Math.sin(t * 2.2) * 0.005);
    assetRoot.position.set(rawFactor * 0.018, hoverY, rawFactor * -0.014);
    assetRoot.rotation.set(rawFactor * 0.22, rawFactor * (0.48 + t * 0.25), rawFactor * -0.18);
  }

  // Impact ripple animation
  if (ripplePhase < 1) {
    ripplePhase = Math.min(1, ripplePhase + dt * 2.4);
    const s = lerp(1.0, 5.2, smoothstep(ripplePhase));
    rippleMesh.scale.setScalar(s);
    rippleMat.opacity = (1 - ripplePhase) * 0.72;
  } else {
    rippleMat.opacity = 0;
  }

  renderer.render(scene, camera);
  render2DOverlay();
}

// --- Initialize Studio ---
handleResize();
loadAsset('mug', true);
goToStep(1);
animate();
