import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const mjQuat = (w, x, y, z) => new THREE.Quaternion(x, y, z, w).normalize();

// --- DOM References ---
const stageShell = $('stage-shell');
const canvas = $('scene');
const eqCanvas = $('eq-canvas');
const eqCtx = eqCanvas ? eqCanvas.getContext('2d') : null;
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const bpmHud = $('bpm-hud');
const statusEl = $('status');
const modePill = $('mode-pill');
const energyReadout = $('energy-readout');
const playBtn = $('play-beat');
const micBtn = $('mic-btn');
const fullscreenBtn = $('fullscreen-btn');
const fsExitBtn = $('fs-exit-btn');
const resetBtn = $('reset');
const bpmSlider = $('bpm-slider');
const bpmVal = $('bpm-val');
const gestureLabel = $('gesture-label');
const beatLeds = [0, 1, 2, 3].map(i => $(`beat-led-${i}`));

// --- Official Open-Source Model Asset URLs ---
// Self-hosted copy of Pollen Robotics MicroDuck assets (Apache 2.0, upstream:
// https://huggingface.co/spaces/pollen-robotics/microduck-simulator).
// Cross-origin HF signed-redirect loading failed in some Chrome setups while
// working in Edge, so serve same-origin to remove CORS/redirect/extension risk.
const MICRODUCK_BASE = 'assets/microduck';
const GO2_ASSET_BASE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/unitree_go2/assets/';
const SO101_ROOT = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';
const ALLEGRO_MESH_BASE = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/wonik_allegro/assets/';

const GO2_MESH_FILES = [
  'base_0', 'base_1', 'base_2', 'base_3', 'base_4',
  'hip_0', 'hip_1',
  'thigh_0', 'thigh_1', 'thigh_mirror_0', 'thigh_mirror_1',
  'calf_0', 'calf_1', 'calf_mirror_0', 'calf_mirror_1',
  'foot'
];

// --- Per-URL Asset Caches (Zero Duplicate Fetches for STL/XML) ---
const textCache = new Map();
const stlCache = new Map();

const stlLoader = new STLLoader();

function fetchTextCached(url) {
  if (!textCache.has(url)) {
    textCache.set(url, fetch(url).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return r.text();
    }));
  }
  return textCache.get(url);
}

function loadStlCached(url) {
  if (!stlCache.has(url)) {
    stlCache.set(url, stlLoader.loadAsync(url).then(geo => {
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return geo;
    }));
  }
  return stlCache.get(url);
}

// --- Groove Presets (Web Audio API 16-Step Sequencer) ---
const GROOVES = {
  cyber_funk: {
    name: 'CYBER FUNK',
    defaultBpm: 118,
    kick:  [1, 0, 0, 0,  0, 0, 1, 0,  1, 0, 0, 1,  0, 0, 0, 0],
    snare: [0, 0, 0, 0,  1, 0, 0, 0,  0, 0, 0, 0,  1, 0, 0, 1],
    hat:   [1, 1, 2, 1,  1, 1, 2, 1,  1, 1, 2, 1,  1, 1, 2, 1],
    bass:  [40, 0, 40, 43,  0, 45, 0, 43,  40, 0, 47, 0,  45, 0, 43, 38]
  },
  isaac_synth: {
    name: 'ISAAC SYNTH',
    defaultBpm: 128,
    kick:  [1, 0, 0, 0,  1, 0, 0, 0,  1, 0, 0, 0,  1, 0, 0, 0],
    snare: [0, 0, 0, 0,  1, 0, 0, 0,  0, 0, 0, 0,  1, 0, 0, 0],
    hat:   [1, 0, 2, 0,  1, 0, 2, 0,  1, 0, 2, 0,  1, 1, 2, 1],
    bass:  [36, 36, 48, 36,  39, 39, 51, 39,  41, 41, 53, 41,  43, 43, 55, 43]
  },
  duck_bounce: {
    name: 'DUCK BOUNCE',
    defaultBpm: 105,
    kick:  [1, 0, 0, 1,  0, 0, 1, 0,  0, 0, 1, 0,  0, 1, 0, 0],
    snare: [0, 0, 0, 0,  1, 0, 0, 0,  0, 0, 0, 0,  1, 0, 0, 0],
    hat:   [1, 0, 1, 1,  2, 0, 1, 0,  1, 0, 1, 1,  2, 0, 1, 1],
    bass:  [43, 0, 0, 43,  46, 0, 48, 0,  43, 0, 50, 0,  48, 46, 43, 0]
  }
};

// --- Global Party State ---
const state = {
  grooveId: 'cyber_funk',
  bpm: 118,
  synthPlaying: false,
  micActive: false,
  allegroGesture: 'auto', // 'auto' | 'peace' | 'rock' | 'tap'
  autoOrbit: false,
  view: 'stage',
  // Beat & energy state (always alive via silent pulse even before play)
  beatPhase: 0,      // continuous beat count
  stepIndex: 0,      // 0..15
  lastStep: -1,
  beatIndex: 0,      // 0..3
  barCount: 0,
  kickPulse: 0,
  snarePulse: 0,
  bassEnergy: 0,
  midEnergy: 0,
  trebleEnergy: 0,
  bands16: new Float32Array(16),
  peaks16: new Float32Array(16),
  bands24: new Float32Array(24),
  loadedCount: 0,
  failedCount: 0,
  loadErrors: []
};

// --- Camera Presets ---
const CAMERA_VIEWS = {
  stage: { pos: [0.0, 1.22, 2.95], target: [0.0, 0.28, 0.06] },
  duck:  { pos: [0.22, 0.42, 0.92], target: [0.0, 0.24, 0.24] },
  dj:    { pos: [0.95, 0.56, 1.12], target: [0.46, 0.30, 0.50] },
  orbit: { pos: [0.0, 1.12, 2.32], target: [0.0, 0.28, 0.06] }
};

// =========================================================================
// Three.js Dark PBR Neon Concert Stage
// =========================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b14);
scene.fog = new THREE.FogExp2(0x070b14, 0.14);

const camera = new THREE.PerspectiveCamera(38, 840 / 550, 0.02, 40);
camera.position.set(...CAMERA_VIEWS.stage.pos);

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
scene.environmentIntensity = 0.68;
pmrem.dispose();

let camAnim = null;
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.target.set(...CAMERA_VIEWS.stage.target);
orbit.minDistance = 0.55;
orbit.maxDistance = 5.5;
orbit.maxPolarAngle = Math.PI * 0.49;
orbit.addEventListener('start', () => {
  camAnim = null;
  if (state.autoOrbit) {
    state.autoOrbit = false;
    updateCamPresetUI(null);
  }
});
orbit.update();

// Base Studio Lighting
scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.65));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.75);
keyLight.position.set(1.6, 3.2, 2.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.4;
keyLight.shadow.camera.far = 9.0;
const sb = 2.0;
keyLight.shadow.camera.left = -sb;
keyLight.shadow.camera.right = sb;
keyLight.shadow.camera.top = sb;
keyLight.shadow.camera.bottom = -sb;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.004;
scene.add(keyLight);

// --- Pulsing Cyan / Lime / Magenta Concert Spotlights + Volumetric Cones ---
const trussGroup = new THREE.Group();
scene.add(trussGroup);

const trussRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.48, 0.022, 12, 72),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 })
);
trussRing.rotation.x = Math.PI / 2;
trussRing.position.y = 1.72;
trussGroup.add(trussRing);

const SPOT_DEFS = [
  { name: 'cyan',    color: 0x38bdf8, basePos: [-1.25, 1.70, 0.72], targetPos: [-0.45, 0.12, -0.05] },
  { name: 'magenta', color: 0xec4899, basePos: [ 0.00, 1.74, -1.20], targetPos: [ 0.00, 0.22,  0.22] },
  { name: 'lime',    color: 0xa9ec70, basePos: [ 1.25, 1.70, 0.72], targetPos: [ 0.55, 0.18,  0.15] }
];

const concertSpots = SPOT_DEFS.map(def => {
  const light = new THREE.SpotLight(def.color, 4.5, 6.5, Math.PI * 0.22, 0.65, 1.2);
  light.position.set(...def.basePos);
  const target = new THREE.Object3D();
  target.position.set(...def.targetPos);
  scene.add(target);
  light.target = target;
  scene.add(light);

  // Fixture housing on overhead truss
  const housing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 0.11, 16),
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      emissive: def.color,
      emissiveIntensity: 0.8,
      roughness: 0.3,
      metalness: 0.75
    })
  );
  housing.position.set(...def.basePos);
  scene.add(housing);

  // Translucent volumetric spotlight cone
  const coneLen = 2.15;
  const coneGeo = new THREE.ConeGeometry(0.56, coneLen, 28, 1, true);
  coneGeo.translate(0, -coneLen / 2, 0);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: def.color,
    transparent: true,
    opacity: 0.075,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(...def.basePos);
  scene.add(cone);

  return { def, light, target, housing, cone, coneMat };
});

// --- Stage Floor, Main Neon Circular Plinth & Individual Robot Plinths ---
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 18),
  new THREE.MeshStandardMaterial({ color: 0x080d16, roughness: 0.85, metalness: 0.18 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.005;
floor.receiveShadow = true;
scene.add(floor);

const studioGrid = new THREE.GridHelper(8.0, 40, 0x223852, 0x101c2c);
studioGrid.position.y = -0.003;
studioGrid.material.transparent = true;
studioGrid.material.opacity = 0.42;
scene.add(studioGrid);

// Main circular concert stage
const mainStage = new THREE.Mesh(
  new THREE.CylinderGeometry(1.38, 1.44, 0.036, 96),
  new THREE.MeshStandardMaterial({ color: 0x0f1826, roughness: 0.35, metalness: 0.62 })
);
mainStage.position.y = -0.018;
mainStage.receiveShadow = true;
scene.add(mainStage);

// Gradient Neon Stage Rim Ring (Cyan -> Magenta -> Lime)
function buildNeonGradientRing(innerR, outerR, segments = 128) {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cCyan = new THREE.Color(0x38bdf8);
  const cMag = new THREE.Color(0xec4899);
  const cLime = new THREE.Color(0xa9ec70);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const a = (Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI) / (Math.PI * 2);
    if (a < 0.333) tmp.lerpColors(cCyan, cMag, a / 0.333);
    else if (a < 0.666) tmp.lerpColors(cMag, cLime, (a - 0.333) / 0.333);
    else tmp.lerpColors(cLime, cCyan, (a - 0.666) / 0.334);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  return { mesh, mat };
}

const mainNeonRim = buildNeonGradientRing(1.33, 1.385, 128);
scene.add(mainNeonRim.mesh);

const beatShockRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.35,
  side: THREE.DoubleSide
});
const beatShockRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.45, 72), beatShockRingMat);
beatShockRing.rotation.x = -Math.PI / 2;
beatShockRing.position.y = 0.003;
scene.add(beatShockRing);

// Helper to build individual glowing robot stage plinths
const plinthGlowMats = [];
function createRobotPlinth(x, z, radius, height, neonHex) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.06, height, 64),
    new THREE.MeshStandardMaterial({ color: 0x131f30, roughness: 0.36, metalness: 0.65 })
  );
  body.position.y = height / 2;
  body.receiveShadow = true;
  body.castShadow = true;
  g.add(body);

  const ringMat = new THREE.MeshStandardMaterial({
    color: neonHex,
    emissive: neonHex,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.2
  });
  plinthGlowMats.push(ringMat);

  const topRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.99, 0.008, 12, 64), ringMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = height;
  g.add(topRim);

  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.06, 0.006, 10, 64), ringMat);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = 0.006;
  g.add(baseRim);

  scene.add(g);
  return g;
}

// 4 Stage Plinths
createRobotPlinth( 0.00,  0.24, 0.26, 0.06, 0xa9ec70); // MicroDuck (Center Front)
createRobotPlinth(-0.68, -0.22, 0.44, 0.05, 0x38bdf8); // Unitree Go2 (Stage Left)
createRobotPlinth( 0.68, -0.22, 0.34, 0.05, 0xf59e0b); // SO-101 (Stage Right)
const djPlinth = createRobotPlinth(0.48, 0.50, 0.22, 0.14, 0xec4899); // Allegro Hand DJ Booth

// Mini glowing DJ Turntable Decks on the Allegro DJ Booth
const djJogWheels = [];
{
  const deckBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.30, 0.022, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.32, metalness: 0.72 })
  );
  deckBase.position.set(0, 0.151, 0.08);
  deckBase.rotation.y = -0.28;
  deckBase.castShadow = true;
  djPlinth.add(deckBase);

  for (const sx of [-0.085, 0.085]) {
    const jog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.046, 0.012, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.82 })
    );
    jog.position.set(sx, 0.016, 0);
    const jogRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.0035, 8, 28),
      new THREE.MeshBasicMaterial({ color: sx < 0 ? 0x38bdf8 : 0xec4899 })
    );
    jogRing.rotation.x = Math.PI / 2;
    jogRing.position.y = 0.007;
    jog.add(jogRing);
    deckBase.add(jog);
    djJogWheels.push(jog);
  }
}

// --- 24 Beat-Reactive 3D Equalizer Pillars Around Stage Perimeter ---
const PILLAR_COUNT = 24;
const PILLAR_RADIUS = 1.48;
const eqPillars = [];

{
  const pillarGeo = new THREE.BoxGeometry(0.072, 1.0, 0.072);
  pillarGeo.translate(0, 0.5, 0); // pivot at floor
  const capGeo = new THREE.BoxGeometry(0.078, 0.018, 0.078);
  const cCyan = new THREE.Color(0x38bdf8);
  const cMag = new THREE.Color(0xec4899);
  const cLime = new THREE.Color(0xa9ec70);

  for (let i = 0; i < PILLAR_COUNT; i++) {
    const t = i / PILLAR_COUNT;
    const angle = t * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * PILLAR_RADIUS;
    const z = Math.sin(angle) * PILLAR_RADIUS;

    const col = new THREE.Color();
    if (t < 0.333) col.lerpColors(cCyan, cMag, t / 0.333);
    else if (t < 0.666) col.lerpColors(cMag, cLime, (t - 0.333) / 0.333);
    else col.lerpColors(cLime, cCyan, (t - 0.666) / 0.334);

    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.75,
      roughness: 0.28,
      metalness: 0.35
    });
    const bar = new THREE.Mesh(pillarGeo, mat);
    bar.position.set(x, 0.0, z);
    bar.rotation.y = -angle;
    bar.scale.y = 0.08;
    bar.castShadow = true;
    scene.add(bar);

    const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(x, 0.10, z);
    cap.rotation.y = -angle;
    scene.add(cap);

    // Keep front-most pillars slightly shorter so they never block camera sightline
    const frontFactor = z > 1.05 ? 0.45 : 1.0;
    eqPillars.push({ bar, mat, cap, height: 0.08, peak: 0.10, frontFactor });
  }
}

// --- Floating Beat-Reactive Stage Particles ---
const PARTICLE_COUNT = 120;
const particlePos = new Float32Array(PARTICLE_COUNT * 3);
const particleCol = new Float32Array(PARTICLE_COUNT * 3);
const particleSpeeds = new Float32Array(PARTICLE_COUNT);
{
  const palette = [new THREE.Color(0x38bdf8), new THREE.Color(0xec4899), new THREE.Color(0xa9ec70)];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r = 0.35 + Math.random() * 1.45;
    const a = Math.random() * Math.PI * 2;
    particlePos[i * 3] = Math.cos(a) * r;
    particlePos[i * 3 + 1] = 0.08 + Math.random() * 1.55;
    particlePos[i * 3 + 2] = Math.sin(a) * r;
    particleSpeeds[i] = 0.08 + Math.random() * 0.22;
    const c = palette[i % palette.length];
    particleCol[i * 3] = c.r;
    particleCol[i * 3 + 1] = c.g;
    particleCol[i * 3 + 2] = c.b;
  }
}
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
particleGeo.setAttribute('color', new THREE.BufferAttribute(particleCol, 3));
const particleMat = new THREE.PointsMaterial({
  size: 0.026,
  vertexColors: true,
  transparent: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const stageParticles = new THREE.Points(particleGeo, particleMat);
scene.add(stageParticles);

// --- Pulsing Holographic Loading Rings (Zero Blocky Fallback Boxes) ---
const activeHoloLoaders = new Set();

function createHoloLoadingRing(parent, radius, baseY, colorHex) {
  const group = new THREE.Group();
  group.position.y = baseY;

  const outerMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0055, 12, 64), outerMat);
  outerRing.rotation.x = Math.PI / 2;
  group.add(outerRing);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerArc = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, 0.0038, 10, 48, Math.PI * 1.35), innerMat);
  innerArc.rotation.x = Math.PI / 2;
  innerArc.position.y = 0.025;
  group.add(innerArc);

  const beamMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius * 0.92, 0.18, 32, 1, true), beamMat);
  beam.position.y = 0.09;
  group.add(beam);

  parent.add(group);
  const loaderObj = { group, parent, outerRing, outerMat, innerArc, innerMat, beam, beamMat, disposed: false };
  activeHoloLoaders.add(loaderObj);
  return loaderObj;
}

function disposeHoloLoader(loaderObj) {
  if (!loaderObj || loaderObj.disposed) return;
  loaderObj.disposed = true;
  activeHoloLoaders.delete(loaderObj);
  loaderObj.parent.remove(loaderObj.group);
  loaderObj.group.traverse(o => {
    if (o.isMesh) {
      o.geometry?.dispose();
      o.material?.dispose();
    }
  });
}

function animateHoloLoaders(nowSec, bass) {
  for (const h of activeHoloLoaders) {
    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
    h.outerRing.rotation.z = nowSec * 1.4;
    h.innerArc.rotation.z = -nowSec * 2.8;
    h.innerArc.position.y = 0.025 + Math.sin(nowSec * 3.6) * 0.018;
    const s = 0.94 + pulse * 0.10 + bass * 0.08;
    h.outerRing.scale.setScalar(s);
    h.outerMat.opacity = 0.55 + pulse * 0.4;
    h.beamMat.opacity = 0.08 + pulse * 0.12 + bass * 0.08;
  }
}

// --- Helper for Roster Badges ---
function setRobotStatus(id, label, ready = false) {
  const tag = $(`tag-${id}`);
  const card = $(`card-${id}`);
  if (tag) tag.textContent = label;
  if (card) card.classList.toggle('is-ready', ready);
}

function updateOverallLoadStatus() {
  if (!statusEl) return;
  if (state.loadErrors.length > 0 && state.loadedCount + state.failedCount === 4) {
    statusEl.textContent = `已載入 ${state.loadedCount}/4 原廠模型 · 錯誤：${state.loadErrors.join('；')}`;
    return;
  }
  if (state.loadedCount === 4) {
    statusEl.textContent = '4/4 原廠開源機器人模型全數就緒！按下「▶ 啟動節拍派對」或「🎤 麥克風音樂同步」引爆全場';
  } else if (state.loadErrors.length > 0) {
    statusEl.textContent = `並行載入中 (${state.loadedCount}/4) · ${state.loadErrors[state.loadErrors.length - 1]}`;
  } else {
    statusEl.textContent = `並行載入原廠開源模型中…（已就緒 ${state.loadedCount}/4，舞台已即時律動）`;
  }
}

function reportLoadError(robotName, detail) {
  const msg = `${robotName} 載入失敗：${detail}`;
  state.loadErrors.push(msg);
  console.error(`[BeatParty] ${msg}`);
  updateOverallLoadStatus();
}

// =========================================================================
// ROBOT 1: Pollen MicroDuck (Center Front — GLB + kinematics.json)
// =========================================================================
const DUCK_NOMINAL_Y = 0.12;
const DUCK_L1 = 0.042;
const DUCK_L2 = 0.042;
const DUCK_NEUTRAL_DX = -0.0357771;
const DUCK_NEUTRAL_H = 0.064;
const DUCK_ALPHA1_0 = Math.atan2(0.0357771, 0.022);
const DUCK_JAW_NAMES = new Set(['jaw.stl', 'jaw_soft.stl']);
const DUCK_JAW_HINGE = new THREE.Vector3(0, 0.00004, 0.0075);

const duckStageRoot = new THREE.Group();
duckStageRoot.position.set(0.0, 0.06, 0.24);
duckStageRoot.scale.setScalar(1.65);
scene.add(duckStageRoot);

const duckPoseGroup = new THREE.Group();
duckPoseGroup.position.set(0, DUCK_NOMINAL_Y, 0);
duckStageRoot.add(duckPoseGroup);

const duckModelHolder = new THREE.Group();
duckModelHolder.position.set(0, -DUCK_NOMINAL_Y, 0);
duckModelHolder.rotation.y = -Math.PI / 2; // MJCF +X forward -> World +Z forward
duckPoseGroup.add(duckModelHolder);

// Holographic loading ring on MicroDuck pedestal until official GLB arrives
const duckHoloLoader = createHoloLoadingRing(duckStageRoot, 0.125, 0.012, 0xa9ec70);

const duckState = { loaded: false, rig: null };
const _duckQuat = new THREE.Quaternion();
const _duckJawAxis = new THREE.Vector3();

function duckMaterialPropsForMesh(meshName, rgba) {
  const lower = meshName.toLowerCase();
  const color = [rgba[0], rgba[1], rgba[2]];
  const opacity = rgba[3] ?? 1;
  if (lower.includes('bearing')) {
    return { color, roughness: 0.22, metalness: 0.85, opacity };
  }
  if (lower.includes('xl330')) {
    return { color, roughness: 0.42, metalness: 0.24, opacity };
  }
  if (lower.includes('lens') || lower.includes('noenoeil')) {
    return { color, roughness: 0.08, metalness: 0.25, opacity };
  }
  if (lower.includes('sole')) {
    return { color, roughness: 0.82, metalness: 0.02, opacity };
  }
  if (lower.includes('pcb') || lower.includes('elec_') || lower.includes('speaker')) {
    return { color, roughness: 0.48, metalness: 0.35, opacity };
  }
  return { color, roughness: 0.34, metalness: 0.06, opacity };
}

function setDuckJoint(rig, name, angle) {
  if (!rig) return;
  const j = rig.joints.get(name);
  if (!j) return;
  const a = j.range ? clamp(angle, j.range[0], j.range[1]) : angle;
  _duckQuat.setFromAxisAngle(j.axis, a);
  j.body.quaternion.copy(j.baseQuat).multiply(_duckQuat);
}

function setDuckJaw(rig, open) {
  if (!rig || !rig.jawPivot) return;
  _duckJawAxis.fromArray(rig.jawPivot.userData.jawAxis);
  rig.jawPivot.quaternion.setFromAxisAngle(_duckJawAxis, 0.34 * clamp(open, 0, 1));
}

function solveDuckLegIK(side, strideForward, liftUp, crouchM, lateralOffset, torsoPitch, torsoRoll) {
  if (!duckState.rig) return;
  const dx = DUCK_NEUTRAL_DX + strideForward;
  const dz = -(DUCK_NEUTRAL_H - crouchM - liftUp);
  const u = clamp(-dz, 0.018, DUCK_L1 + DUCK_L2 - 0.002);
  const w = -dx;
  const r = clamp(Math.hypot(u, w), 0.018, DUCK_L1 + DUCK_L2 - 0.0015);
  const beta = Math.acos(clamp(r / (2 * DUCK_L1), -1, 1));
  const gamma = Math.atan2(w, u);
  const phi1 = gamma + beta;
  const phi2 = gamma - beta;
  const qHipPitch = phi1 - DUCK_ALPHA1_0;
  const qKnee = qHipPitch - phi2;
  const qAnkle = -phi2 - torsoPitch * 0.85;
  const qHipRoll = clamp(Math.atan2(lateralOffset, Math.max(0.032, u)) - torsoRoll * 0.85, -0.36, 0.36);

  if (side > 0) {
    setDuckJoint(duckState.rig, 'left_hip_yaw', 0);
    setDuckJoint(duckState.rig, 'left_hip_roll', qHipRoll);
    setDuckJoint(duckState.rig, 'left_hip_pitch', qHipPitch);
    setDuckJoint(duckState.rig, 'left_knee', qKnee);
    setDuckJoint(duckState.rig, 'left_ankle', qAnkle);
  } else {
    setDuckJoint(duckState.rig, 'right_hip_yaw', 0);
    setDuckJoint(duckState.rig, 'right_hip_roll', qHipRoll);
    setDuckJoint(duckState.rig, 'right_hip_pitch', -qHipPitch);
    setDuckJoint(duckState.rig, 'right_knee', -qKnee);
    setDuckJoint(duckState.rig, 'right_ankle', -qAnkle);
  }
}

async function loadMicroDuck() {
  const KINEMATICS_URL = `${MICRODUCK_BASE}/kinematics.json`;
  const GLB_URL = `${MICRODUCK_BASE}/microduck.glb`;
  try {
    // Exact proven loader from microduck.js (dedicated GLTFLoader + fetch kinematics.json)
    const [kinResp, gltf] = await Promise.all([
      fetch(KINEMATICS_URL).then(r => {
        if (!r.ok) throw new Error(`kinematics.json HTTP ${r.status}`);
        return r.json();
      }),
      new GLTFLoader().loadAsync(GLB_URL, evt => {
        if (evt && evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          setRobotStatus('duck', `載入 ${pct}%`, false);
        }
      })
    ]);

    // Index named geometries from microduck.glb and rebuild creased normals
    const geomByName = new Map();
    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const name = o.userData.meshFile || o.name || o.geometry.name;
      if (!name || geomByName.has(name)) return;
      const welded = o.geometry;
      welded.deleteAttribute('normal');
      const scaled = welded.clone();
      scaled.scale(1000, 1000, 1000);
      const display = toCreasedNormals(scaled, Math.PI / 5);
      display.scale(1e-3, 1e-3, 1e-3);
      geomByName.set(name, display);
      if (o.name && o.name !== name) geomByName.set(o.name, display);
    });

    // Build MJCF body hierarchy (exact match to microduck.js)
    const placer = new THREE.Group();
    placer.name = 'duck_placer';
    const root = new THREE.Group();
    root.name = 'duck_root';
    root.rotation.x = -Math.PI / 2;
    placer.add(root);

    const bodies = new Map();
    const joints = new Map();

    for (const b of kinResp.bodies) {
      const g = new THREE.Group();
      g.name = b.name;
      g.position.set(b.pos[0], b.pos[1], b.pos[2]);
      g.quaternion.set(b.quat[1], b.quat[2], b.quat[3], b.quat[0]).normalize();
      bodies.set(b.name, g);
    }

    for (const b of kinResp.bodies) {
      const g = bodies.get(b.name);
      if (b.parent && bodies.has(b.parent)) bodies.get(b.parent).add(g);
      else root.add(g);
    }

    for (const b of kinResp.bodies) {
      if (!b.joint || (b.joint.type && b.joint.type !== 'hinge')) continue;
      const g = bodies.get(b.name);
      joints.set(b.joint.name, {
        body: g,
        axis: new THREE.Vector3(...b.joint.axis).normalize(),
        baseQuat: g.quaternion.clone(),
        range: b.joint.range ?? null
      });
    }

    // Attach meshes with deduplication and cached PBR materials
    const matCache = new Map();
    const getMat = spec => {
      const key = `${spec.color.join(',')}|${spec.roughness}|${spec.metalness}|${spec.opacity}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(...spec.color),
        roughness: spec.roughness,
        metalness: spec.metalness,
        transparent: spec.opacity < 1,
        opacity: spec.opacity
      });
      matCache.set(key, m);
      return m;
    };

    const seenGeoms = new Set();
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
        const spec = duckMaterialPropsForMesh(geom.mesh, rgba);
        const mesh = new THREE.Mesh(displayGeom, getMat(spec));
        mesh.userData.meshName = geom.mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (geom.pos) mesh.position.set(...geom.pos);
        if (geom.quat) mesh.quaternion.set(geom.quat[1], geom.quat[2], geom.quat[3], geom.quat[0]).normalize();
        g.add(mesh);
      }
    }

    const rig = { placer, root, bodies, joints, jawPivot: null };

    // Setup beak jaw hinge while placer is still untransformed (robot forward = +X)
    const jawMeshes = [];
    root.traverse(o => { if (o.isMesh && DUCK_JAW_NAMES.has(o.userData.meshName)) jawMeshes.push(o); });
    if (jawMeshes.length) {
      const body = jawMeshes[0].parent;
      placer.updateWorldMatrix(true, true);
      const jawMesh = jawMeshes.find(m => m.userData.meshName === 'jaw.stl') ?? jawMeshes[0];
      const hingeW = jawMesh.localToWorld(DUCK_JAW_HINGE.clone());
      const axisW = new THREE.Vector3(0, 0, -1);
      const bodyQuatInv = body.getWorldQuaternion(new THREE.Quaternion()).invert();
      const hingeL = body.worldToLocal(hingeW.clone());
      const axisL = axisW.applyQuaternion(bodyQuatInv).normalize();
      const pivot = new THREE.Group();
      pivot.name = 'jaw_pivot';
      pivot.position.copy(hingeL);
      pivot.userData.jawAxis = axisL.toArray();
      body.add(pivot);
      for (const m of jawMeshes) {
        m.position.sub(hingeL);
        pivot.add(m);
      }
      rig.jawPivot = pivot;
    }

    // Ground feet cleanly at y = 0 in modelHolder (top of pedestal)
    placer.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(placer);
    if (Number.isFinite(box.min.y)) {
      placer.position.y = -box.min.y;
    }

    disposeHoloLoader(duckHoloLoader);
    duckModelHolder.add(placer);
    duckState.rig = rig;
    duckState.loaded = true;
    state.loadedCount++;
    setRobotStatus('duck', 'OFFICIAL GLB', true);
    updateOverallLoadStatus();
  } catch (err) {
    state.failedCount++;
    setRobotStatus('duck', '載入失敗', false);
    reportLoadError('Pollen MicroDuck', err?.message || '無法連線取得原廠 GLB');
  }
}

function animateMicroDuck(beatPhase, bass, mid, treble, energyScale) {
  if (!duckState.rig) return;
  const bRad = beatPhase * Math.PI * 2;
  const halfRad = beatPhase * Math.PI;
  const bounce = Math.abs(Math.sin(bRad)) * (0.011 + bass * 0.014) * energyScale;
  const sway = Math.sin(halfRad) * (0.012 + mid * 0.010) * energyScale;
  const roll = Math.sin(halfRad) * (0.09 + mid * 0.08) * energyScale;
  const pitch = (0.04 + Math.sin(bRad) * 0.07 + state.kickPulse * 0.08) * energyScale;

  duckPoseGroup.position.set(sway, DUCK_NOMINAL_Y - bounce * 0.75, 0);
  duckPoseGroup.rotation.set(pitch, Math.sin(halfRad * 0.5) * 0.16 * energyScale, roll);

  const jawOpen = clamp(state.snarePulse * 0.95 + treble * 0.65 + Math.max(0, Math.sin(bRad * 2)) * 0.25, 0, 1) * energyScale;

  const liftL = Math.max(0, Math.sin(halfRad)) * 0.016 * energyScale;
  const liftR = Math.max(0, -Math.sin(halfRad)) * 0.016 * energyScale;
  solveDuckLegIK(1, 0, liftL, bounce, -sway, pitch, roll);
  solveDuckLegIK(-1, 0, liftR, bounce, -sway, pitch, roll);

  const neckP = (0.06 + Math.sin(bRad) * 0.26 + state.kickPulse * 0.14) * energyScale;
  const headP = (Math.sin(bRad - 0.35) * 0.28) * energyScale;
  const headY = Math.sin(halfRad * 0.5) * 0.32 * energyScale;
  const headR = -roll * 1.15;

  setDuckJoint(duckState.rig, 'neck_pitch', neckP);
  setDuckJoint(duckState.rig, 'head_pitch', headP);
  setDuckJoint(duckState.rig, 'head_yaw', headY);
  setDuckJoint(duckState.rig, 'head_roll', headR);
  setDuckJaw(duckState.rig, jawOpen);
}

// =========================================================================
// ROBOT 2: Unitree Go2 (Stage Left — 12-DOF Official OBJ)
// =========================================================================
const GO2_HIP_X = 0.1934;
const GO2_HIP_Y = 0.0465;
const GO2_L_HIP = 0.0955;
const GO2_L1 = 0.213;
const GO2_L2 = 0.213;
const GO2_FOOT_R = 0.022;

const go2StageRoot = new THREE.Group();
go2StageRoot.position.set(-0.68, 0.05, -0.22);
go2StageRoot.rotation.y = -Math.PI / 2 + 0.38; // Facing audience front-right
scene.add(go2StageRoot);

const go2BodyGroup = new THREE.Group();
go2StageRoot.add(go2BodyGroup);

const go2MjRoot = new THREE.Group();
go2MjRoot.rotation.x = -Math.PI / 2;
go2BodyGroup.add(go2MjRoot);

const go2BaseVisual = new THREE.Group();
go2MjRoot.add(go2BaseVisual);

const GO2_LEG_SPECS = [
  { id: 'fl', hipX: +GO2_HIP_X, hipY: +GO2_HIP_Y, sideY: +1, hipQuat: [1, 0, 0, 0], thighMeshes: ['thigh_0', 'thigh_1'], calfMeshes: ['calf_0', 'calf_1'], thighRange: [-1.5708, 3.4907], offset: 0.0 },
  { id: 'fr', hipX: +GO2_HIP_X, hipY: -GO2_HIP_Y, sideY: -1, hipQuat: [4.63268e-5, 1, 0, 0], thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'], calfMeshes: ['calf_mirror_0', 'calf_mirror_1'], thighRange: [-1.5708, 3.4907], offset: 0.5 },
  { id: 'rl', hipX: -GO2_HIP_X, hipY: +GO2_HIP_Y, sideY: +1, hipQuat: [4.63268e-5, 0, 1, 0], thighMeshes: ['thigh_0', 'thigh_1'], calfMeshes: ['calf_0', 'calf_1'], thighRange: [-0.5236, 4.5379], offset: 0.5 },
  { id: 'rr', hipX: -GO2_HIP_X, hipY: -GO2_HIP_Y, sideY: -1, hipQuat: [2.14617e-9, 4.63268e-5, 4.63268e-5, -1], thighMeshes: ['thigh_mirror_0', 'thigh_mirror_1'], calfMeshes: ['calf_mirror_0', 'calf_mirror_1'], thighRange: [-0.5236, 4.5379], offset: 0.0 }
];

// Holographic loading ring on Unitree Go2 pedestal until official OBJs arrive
const go2HoloLoader = createHoloLoadingRing(go2StageRoot, 0.28, 0.018, 0x38bdf8);

const GO2_MATERIALS = {
  metal: new THREE.MeshStandardMaterial({ color: 0xdce6ea, roughness: 0.25, metalness: 0.78 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.12 }),
  gray:  new THREE.MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.36, metalness: 0.55 }),
  black: new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.46, metalness: 0.28 }),
  foot:  new THREE.MeshStandardMaterial({ color: 0x10141a, roughness: 0.82, metalness: 0.08 })
};

const go2Legs = GO2_LEG_SPECS.map(spec => {
  const hipGroup = new THREE.Group();
  hipGroup.position.set(spec.hipX, spec.hipY, 0);
  go2MjRoot.add(hipGroup);

  const hipVisual = new THREE.Group();
  const [qw, qx, qy, qz] = spec.hipQuat;
  hipVisual.quaternion.set(qx, qy, qz, qw).normalize();
  hipGroup.add(hipVisual);

  const thighGroup = new THREE.Group();
  thighGroup.position.set(0, spec.sideY * GO2_L_HIP, 0);
  hipGroup.add(thighGroup);

  const calfGroup = new THREE.Group();
  calfGroup.position.set(0, 0, -GO2_L1);
  thighGroup.add(calfGroup);

  const footVisual = new THREE.Group();
  footVisual.position.set(0, 0, -GO2_L2);
  calfGroup.add(footVisual);

  return { ...spec, hipGroup, hipVisual, thighGroup, calfGroup, footVisual };
});

function solveGo2LegIK(dx, dy, dz, sideY, thighRange) {
  const s = sideY * GO2_L_HIP;
  const dYZ = Math.hypot(dy, dz);
  const safeDYZ = Math.max(dYZ, GO2_L_HIP + 0.02);
  const zLeg = -Math.sqrt(Math.max(0.0004, safeDYZ * safeDYZ - GO2_L_HIP * GO2_L_HIP));
  const qHip = clamp(Math.atan2(dy, -dz) - Math.atan2(s, -zLeg), -1.0472, 1.0472);

  const rRaw = Math.hypot(dx, zLeg);
  const r = clamp(rRaw, 0.10, GO2_L1 + GO2_L2 - 0.036);
  const alpha = Math.atan2(-dx, -zLeg);
  const cosBeta = clamp((GO2_L1 * GO2_L1 + r * r - GO2_L2 * GO2_L2) / (2 * GO2_L1 * r), -1, 1);
  const beta = Math.acos(cosBeta);
  const cosGamma = clamp((GO2_L1 * GO2_L1 + GO2_L2 * GO2_L2 - r * r) / (2 * GO2_L1 * GO2_L2), -1, 1);
  const gamma = Math.acos(cosGamma);

  const qThigh = clamp(alpha + beta, thighRange[0], thighRange[1]);
  const qKnee = clamp(-(Math.PI - gamma), -2.7227, -0.83776);
  return { qHip, qThigh, qKnee };
}

function instantiateObjMesh(template, material, castShadow = true) {
  const clone = template.clone(true);
  clone.traverse(child => {
    if (child.isMesh) {
      if (child.geometry && !child.geometry.attributes.normal) {
        child.geometry.computeVertexNormals();
      }
      child.material = material;
      child.castShadow = castShadow;
      child.receiveShadow = false;
    }
  });
  return clone;
}

// Exact progressive attachment from quadruped.js (attaches each of 16 OBJs on arrival)
function attachGo2Mesh(name, template) {
  if (name === 'base_0') { go2BaseVisual.add(instantiateObjMesh(template, GO2_MATERIALS.black, true)); return; }
  if (name === 'base_1') { go2BaseVisual.add(instantiateObjMesh(template, GO2_MATERIALS.black, false)); return; }
  if (name === 'base_2') { go2BaseVisual.add(instantiateObjMesh(template, GO2_MATERIALS.black, false)); return; }
  if (name === 'base_3') { go2BaseVisual.add(instantiateObjMesh(template, GO2_MATERIALS.white, true)); return; }
  if (name === 'base_4') { go2BaseVisual.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false)); return; }

  for (const leg of go2Legs) {
    if (name === 'hip_0') leg.hipVisual.add(instantiateObjMesh(template, GO2_MATERIALS.metal, false));
    else if (name === 'hip_1') leg.hipVisual.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false));
    else if (name === leg.thighMeshes[0]) leg.thighGroup.add(instantiateObjMesh(template, GO2_MATERIALS.metal, true));
    else if (name === leg.thighMeshes[1]) leg.thighGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, false));
    else if (name === leg.calfMeshes[0]) leg.calfGroup.add(instantiateObjMesh(template, GO2_MATERIALS.gray, true));
    else if (name === leg.calfMeshes[1]) leg.calfGroup.add(instantiateObjMesh(template, GO2_MATERIALS.black, false));
    else if (name === 'foot') leg.footVisual.add(instantiateObjMesh(template, GO2_MATERIALS.foot, true));
  }
}

async function loadGo2() {
  const loader = new OBJLoader();
  const total = GO2_MESH_FILES.length;
  let loaded = 0;
  let failed = 0;
  let lastErr = null;

  // Fetch all 16 OBJ files in parallel, parse & attach each immediately on arrival (quadruped.js pattern)
  await Promise.all(
    GO2_MESH_FILES.map(async name => {
      try {
        const res = await fetch(`${GO2_ASSET_BASE}${name}.obj`);
        if (!res.ok) throw new Error(`${name}.obj HTTP ${res.status}`);
        const text = await res.text();
        const template = loader.parse(text);
        attachGo2Mesh(name, template);
        disposeHoloLoader(go2HoloLoader);
        loaded++;
        if (loaded < total) {
          setRobotStatus('go2', `載入 ${loaded}/${total}`, false);
        }
      } catch (err) {
        failed++;
        lastErr = err;
        console.error(`[Go2] Failed to load ${name}.obj:`, err);
      }
    })
  );

  if (loaded === total) {
    state.loadedCount++;
    setRobotStatus('go2', 'OFFICIAL OBJ', true);
    updateOverallLoadStatus();
  } else if (loaded > 0) {
    state.loadedCount++;
    setRobotStatus('go2', `OBJ ${loaded}/${total}`, true);
    reportLoadError('Unitree Go2', `${failed} 個網格失敗 (${lastErr?.message || 'network'})`);
  } else {
    state.failedCount++;
    setRobotStatus('go2', '載入失敗', false);
    reportLoadError('Unitree Go2', lastErr?.message || '無法連線取得原廠 OBJ');
  }
}

function animateGo2(beatPhase, bass, mid, energyScale) {
  const gaitPhase = (beatPhase * 0.5) % 1; // 2 beats per full trot cycle
  const bRad = beatPhase * Math.PI * 2;
  const dip = (Math.max(0, Math.sin(bRad)) * 0.032 + state.kickPulse * 0.038 + bass * 0.025) * energyScale;
  const bodyH = clamp(0.305 - dip, 0.21, 0.33);
  const bodyPitch = (Math.sin(beatPhase * Math.PI) * 0.08 + state.kickPulse * 0.06) * energyScale;
  const bodyRoll = Math.sin(beatPhase * Math.PI * 0.5) * (0.06 + mid * 0.05) * energyScale;

  go2BodyGroup.position.set(0, bodyH, 0);
  go2BodyGroup.rotation.set(bodyRoll, 0, bodyPitch);

  const liftAmp = (0.045 + bass * 0.048) * energyScale;
  const strideAmp = 0.038 * energyScale;

  for (const leg of go2Legs) {
    const p = (gaitPhase + leg.offset) % 1;
    const duty = 0.55;
    let dx = 0;
    let lift = 0;
    if (p < duty) {
      dx = strideAmp * (0.5 - p / duty);
    } else {
      const sw = (p - duty) / (1 - duty);
      dx = strideAmp * (-0.5 + sw);
      lift = Math.sin(sw * Math.PI) * liftAmp;
    }
    const dz = -(bodyH - GO2_FOOT_R - lift);
    const { qHip, qThigh, qKnee } = solveGo2LegIK(dx, leg.sideY * GO2_L_HIP, dz, leg.sideY, leg.thighRange);
    leg.hipGroup.rotation.x = qHip;
    leg.thighGroup.rotation.y = qThigh;
    leg.calfGroup.rotation.y = qKnee;
  }
}

// =========================================================================
// ROBOT 3: SO-101 6-DOF Arm (Stage Right — Official XML + STL)
// =========================================================================
const so101StageRoot = new THREE.Group();
so101StageRoot.position.set(0.68, 0.05, -0.22);
so101StageRoot.rotation.y = -0.52; // Facing audience front-left
so101StageRoot.scale.setScalar(1.38);
scene.add(so101StageRoot);

const so101State = {
  loaded: false,
  joints: new Map(),
  jointOrder: ['shoulder_pan', 'shoulder_lift', 'elbow_flex', 'wrist_flex', 'wrist_roll', 'gripper']
};

// Holographic loading ring on SO-101 pedestal until official STLs arrive
const so101HoloLoader = createHoloLoadingRing(so101StageRoot, 0.15, 0.012, 0xf59e0b);

function parseVec(str, def) {
  if (!str) return def.slice();
  return str.trim().split(/\s+/).map(Number);
}

async function loadSO101() {
  try {
    const xmlText = await fetchTextCached(SO101_ROOT + 'so101.xml');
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

    const uniqueFiles = [...new Set(meshFiles.values())];
    const loadedEntries = await Promise.all(
      uniqueFiles.map(async file => [file, await loadStlCached(SO101_ROOT + 'assets/' + file)])
    );
    const geomByFile = new Map(loadedEntries);

    const matYellowPLA = new THREE.MeshStandardMaterial({ color: 0xf5c831, roughness: 0.36, metalness: 0.08 });
    const matDarkServo = new THREE.MeshStandardMaterial({ color: 0x202731, roughness: 0.36, metalness: 0.52 });
    const matMetalPin = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.78 });

    function pickSO101Mat(matName, meshName) {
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

    const mjRoot = new THREE.Group();
    mjRoot.rotation.x = -Math.PI / 2;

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
          const mat = pickSO101Mat(child.getAttribute('material'), meshName);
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
    }

    const worldbody = doc.querySelector('worldbody');
    if (worldbody) {
      for (const child of worldbody.children) {
        if (child.tagName === 'body') buildBody(child, mjRoot);
      }
    }

    mjRoot.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(mjRoot);
    if (Number.isFinite(box.min.y)) {
      mjRoot.position.y = -box.min.y;
    }

    disposeHoloLoader(so101HoloLoader);
    so101StageRoot.add(mjRoot);
    so101State.loaded = true;
    state.loadedCount++;
    setRobotStatus('so101', 'OFFICIAL STL', true);
    updateOverallLoadStatus();
  } catch (err) {
    state.failedCount++;
    setRobotStatus('so101', '載入失敗', false);
    reportLoadError('SO-101', err?.message || '無法連線取得原廠 STL');
  }
}

const _soQuat = new THREE.Quaternion();
function animateSO101(beatPhase, bass, mid, treble, energyScale) {
  if (!so101State.loaded) return;
  const bRad = beatPhase * Math.PI * 2;
  const halfRad = beatPhase * Math.PI;
  const pan = Math.sin(halfRad * 0.5) * (0.65 + mid * 0.35) * energyScale;
  const lift = (-0.28 + Math.sin(bRad) * 0.24 - state.kickPulse * 0.14) * energyScale;
  const elbow = (0.38 - Math.sin(bRad) * 0.32 + bass * 0.18) * energyScale;
  const wristFlex = (0.20 + Math.cos(bRad) * 0.42 + mid * 0.25) * energyScale;
  const wristRoll = Math.sin(halfRad) * (0.85 + treble * 0.55) * energyScale;
  const gripSnap = clamp(0.15 + Math.max(0, Math.sin(bRad)) * 0.95 + state.snarePulse * 0.55, 0.05, 1.35);

  const qArr = [pan, lift, elbow, wristFlex, wristRoll, gripSnap];
  for (let i = 0; i < so101State.jointOrder.length; i++) {
    const j = so101State.joints.get(so101State.jointOrder[i]);
    if (!j) continue;
    const a = clamp(qArr[i], j.range[0], j.range[1]);
    _soQuat.setFromAxisAngle(j.axis, a);
    j.group.quaternion.copy(j.baseQuat).multiply(_soQuat);
  }
}

// =========================================================================
// ROBOT 4: Wonik Allegro Hand (Foreground DJ Booth — 16-DOF Official STL)
// =========================================================================
const allegroStageRoot = new THREE.Group();
allegroStageRoot.position.set(0.48, 0.14, 0.50);
allegroStageRoot.rotation.y = -0.32;
allegroStageRoot.scale.setScalar(1.55);
scene.add(allegroStageRoot);

const allegroWristGroup = new THREE.Group();
allegroWristGroup.position.set(0, 0.145, -0.02);
allegroStageRoot.add(allegroWristGroup);

// Upright palm facing audience (+Z), fingers pointing UP (+Y)
const allegroPalm = new THREE.Group();
const allegroBasis = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0, 1), // local +X (palmar)     -> World +Z (audience)
  new THREE.Vector3(1, 0, 0), // local +Y (thumb/idx)  -> World +X
  new THREE.Vector3(0, 1, 0)  // local +Z (fingertips) -> World +Y (up)
);
allegroPalm.quaternion.setFromRotationMatrix(allegroBasis);
allegroWristGroup.add(allegroPalm);

const matAnodizedBlack = new THREE.MeshStandardMaterial({ color: 0x222a35, roughness: 0.34, metalness: 0.62 });
const matAnodizedSilver = new THREE.MeshStandardMaterial({ color: 0x909eae, roughness: 0.27, metalness: 0.78 });
const matSiliconeTip = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.55, metalness: 0.05 });

// Glowing DJ wrist stanchion connecting Allegro palm to pedestal
{
  const stanchion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.026, 0.072, 24),
    new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.38, metalness: 0.68 })
  );
  stanchion.position.set(0, 0.036, -0.02);
  stanchion.castShadow = true;
  allegroStageRoot.add(stanchion);

  const wristLed = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.0032, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 1.4 })
  );
  wristLed.rotation.x = Math.PI / 2;
  wristLed.position.set(0, 0.068, -0.02);
  allegroStageRoot.add(wristLed);
}

const ALLEGRO_FINGER_SPECS = [
  {
    id: 'thumb',
    basePos: [-0.0182, 0.019333, -0.045987],
    baseQuat: [0.477714, -0.521334, -0.521334, -0.477714],
    joints: [
      { axis: [-1, 0, 0], nextPos: [-0.027, 0.005, 0.0399], mesh: 'link_12.0_right.stl', mat: matAnodizedBlack },
      { axis: [0, 0, 1],  nextPos: [0, 0, 0.0177],          mesh: 'link_13.0.stl',       mat: matAnodizedSilver },
      { axis: [0, 1, 0],  nextPos: [0, 0, 0.0514],          mesh: 'link_14.0.stl',       mat: matAnodizedBlack },
      { axis: [0, 1, 0],  nextPos: [0, 0, 0.049],           mesh: 'link_15.0.stl',       mat: matAnodizedSilver }
    ],
    tipMesh: 'link_15.0_tip.stl',
    tipOffset: [0, 0, 0.0423]
  },
  {
    id: 'index',
    basePos: [0, 0.0435, -0.001542],
    baseQuat: [0.999048, -0.0436194, 0, 0],
    joints: [
      { axis: [0, 0, 1], nextPos: [0, 0, 0.0164], mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.054],  mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.0384], mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.034],  mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267]
  },
  {
    id: 'middle',
    basePos: [0, 0, 0.0007],
    baseQuat: [1, 0, 0, 0],
    joints: [
      { axis: [0, 0, 1], nextPos: [0, 0, 0.0164], mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.054],  mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.0384], mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.034],  mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267]
  },
  {
    id: 'ring',
    basePos: [0, -0.0435, -0.001542],
    baseQuat: [0.999048, 0.0436194, 0, 0],
    joints: [
      { axis: [0, 0, 1], nextPos: [0, 0, 0.0164], mesh: 'link_0.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.054],  mesh: 'link_1.0.stl', mat: matAnodizedBlack },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.0384], mesh: 'link_2.0.stl', mat: matAnodizedSilver },
      { axis: [0, 1, 0], nextPos: [0, 0, 0.034],  mesh: 'link_3.0.stl', mat: matAnodizedBlack }
    ],
    tipMesh: 'link_3.0_tip.stl',
    tipOffset: [0, 0, 0.0267]
  }
];

// Holographic loading ring on Allegro DJ pedestal until official STLs arrive
const allegroHoloLoader = createHoloLoadingRing(allegroStageRoot, 0.095, 0.075, 0xec4899);

const allegroMeshTasks = [];
function attachAllegroMesh(parent, filename, material, offset = null) {
  const task = loadStlCached(ALLEGRO_MESH_BASE + filename).then(geo => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (offset) mesh.position.set(offset[0], offset[1], offset[2]);
    parent.add(mesh);
    disposeHoloLoader(allegroHoloLoader);
    return true;
  });
  allegroMeshTasks.push(task);
  return task;
}

// Palm
attachAllegroMesh(allegroPalm, 'base_link.stl', matAnodizedBlack);

// 4 articulated fingers (16-DOF)
const allegroFingers = ALLEGRO_FINGER_SPECS.map(spec => {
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
    jointPivots.push(rotGroup);
    axisVecs.push(new THREE.Vector3(...jd.axis).normalize());

    attachAllegroMesh(rotGroup, jd.mesh, jd.mat);
    parentNode = rotGroup;
  }

  attachAllegroMesh(parentNode, spec.tipMesh, matSiliconeTip, spec.tipOffset);
  return { id: spec.id, jointPivots, axisVecs, currentQ: [0, 0.2, 0.2, 0.2] };
});

async function loadAllegro() {
  const results = await Promise.allSettled(allegroMeshTasks);
  const ok = results.filter(r => r.status === 'fulfilled').length;
  if (ok >= 6) {
    state.loadedCount++;
    setRobotStatus('allegro', 'OFFICIAL STL', true);
    updateOverallLoadStatus();
  } else {
    state.failedCount++;
    setRobotStatus('allegro', '載入失敗', false);
    reportLoadError('Wonik Allegro', `僅載入 ${ok}/${results.length} 個 STL`);
  }
}

// Target finger poses for Peace ✌️, Rock 🤘, Open/Wave, and Finger Tap
function getAllegroTargets(mode, beatPhase, bass, treble, energyScale) {
  const bRad = beatPhase * Math.PI * 2;
  const tap = idx => {
    const wave = 0.5 + 0.5 * Math.sin(bRad * 2 - idx * 1.25);
    const curl = (0.12 + wave * 1.15 + treble * 0.25) * energyScale;
    return [0, curl * 0.85, curl * 1.05, curl * 0.9];
  };

  if (mode === 'peace') {
    const pulse = (0.05 + state.kickPulse * 0.14) * energyScale;
    return {
      thumb:  [0.95, 0.85, 1.05, 1.10],
      index:  [ 0.26, 0.06 + pulse, 0.06, 0.05], // Spread V-sign!
      middle: [-0.26, 0.06 + pulse, 0.06, 0.05],
      ring:   [ 0.05, 1.38, 1.48, 1.32]
    };
  }
  if (mode === 'rock') {
    const pulse = (0.05 + state.kickPulse * 0.16) * energyScale;
    return {
      thumb:  [0.52, 0.25, 0.15, 0.12],         // Thumb out!
      index:  [ 0.16, 0.05 + pulse, 0.05, 0.05], // Index up!
      middle: [ 0.00, 1.42, 1.52, 1.35],         // Middle curled!
      ring:   [-0.18, 0.06 + pulse, 0.06, 0.06]  // Outer finger up (4-finger rock horns)!
    };
  }
  // 'tap' sequential beat tapping
  return {
    thumb:  [0.55 + Math.sin(bRad) * 0.28 * energyScale, 0.32, 0.25 + bass * 0.45, 0.35 + bass * 0.5],
    index:  tap(0),
    middle: tap(1),
    ring:   tap(2)
  };
}

function animateAllegro(dt, beatPhase, bass, treble, energyScale) {
  let effectiveMode = state.allegroGesture;
  if (effectiveMode === 'auto') {
    const cycle = Math.floor(beatPhase / 4) % 4; // Switch gesture every 4 beats
    effectiveMode = cycle === 0 ? 'tap' : cycle === 1 ? 'peace' : cycle === 2 ? 'tap' : 'rock';
  }
  if (gestureLabel) {
    gestureLabel.textContent = state.allegroGesture === 'auto'
      ? `AUTO · ${effectiveMode.toUpperCase()}`
      : effectiveMode.toUpperCase();
  }

  const targets = getAllegroTargets(effectiveMode, beatPhase, bass, treble, energyScale);
  const k = Math.min(1, dt * 16);

  for (const f of allegroFingers) {
    const tgt = targets[f.id];
    for (let j = 0; j < 4; j++) {
      f.currentQ[j] = lerp(f.currentQ[j], tgt[j], k);
      f.jointPivots[j].quaternion.setFromAxisAngle(f.axisVecs[j], f.currentQ[j]);
    }
  }

  // Rhythmic DJ wrist bob & rock tilt
  const bRad = beatPhase * Math.PI * 2;
  allegroWristGroup.position.y = 0.145 + Math.abs(Math.sin(bRad)) * (0.012 + bass * 0.014) * energyScale;
  allegroWristGroup.rotation.z = Math.sin(beatPhase * Math.PI) * 0.16 * energyScale;
  allegroWristGroup.rotation.x = (-0.08 + state.kickPulse * 0.18) * energyScale;

  // Spin DJ jog wheels
  for (let i = 0; i < djJogWheels.length; i++) {
    djJogWheels[i].rotation.y += dt * (2.2 + bass * 6.0) * (i === 0 ? 1 : -1);
  }
}

// Kick off ALL 4 official open-source model loads in parallel immediately!
Promise.allSettled([loadMicroDuck(), loadGo2(), loadSO101(), loadAllegro()]);

// =========================================================================
// Web Audio API Groove Synthesizer + Live Microphone FFT Engine
// =========================================================================
let audioCtx = null;
let synthGain = null;
let masterComp = null;
let synthAnalyser = null;
let noiseBuffer = null;

let micStream = null;
let micSource = null;
let micAnalyser = null;

const fftData = new Uint8Array(128);
let schedTimer = null;
let nextNoteTime = 0;
let currentStep = 0;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('此瀏覽器不支援 Web Audio API');
    audioCtx = new AudioCtx();

    masterComp = audioCtx.createDynamicsCompressor();
    masterComp.threshold.value = -12;
    masterComp.ratio.value = 6;

    synthGain = audioCtx.createGain();
    synthGain.gain.value = 0.78;

    synthAnalyser = audioCtx.createAnalyser();
    synthAnalyser.fftSize = 256;
    synthAnalyser.smoothingTimeConstant = 0.72;

    synthGain.connect(masterComp);
    masterComp.connect(synthAnalyser);
    synthAnalyser.connect(audioCtx.destination);

    // Pre-generate 0.5s white noise buffer for snare & hi-hat
    const sr = audioCtx.sampleRate;
    noiseBuffer = audioCtx.createBuffer(1, Math.floor(sr * 0.5), sr);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function triggerKick(time) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
  gain.gain.setValueAtTime(1.0, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
  osc.connect(gain);
  gain.connect(synthGain);
  osc.start(time);
  osc.stop(time + 0.25);
}

function triggerSnare(time) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1850;
  bp.Q.value = 0.85;
  const nGain = audioCtx.createGain();
  nGain.gain.setValueAtTime(0.62, time);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  src.connect(bp);
  bp.connect(nGain);
  nGain.connect(synthGain);
  src.start(time);
  src.stop(time + 0.17);

  const body = audioCtx.createOscillator();
  const bGain = audioCtx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(210, time);
  body.frequency.exponentialRampToValueAtTime(110, time + 0.08);
  bGain.gain.setValueAtTime(0.45, time);
  bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.10);
  body.connect(bGain);
  bGain.connect(synthGain);
  body.start(time);
  body.stop(time + 0.11);
}

function triggerHat(time, open = false) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = audioCtx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7400;
  const gain = audioCtx.createGain();
  const dur = open ? 0.15 : 0.045;
  gain.gain.setValueAtTime(open ? 0.26 : 0.16, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(hp);
  hp.connect(gain);
  gain.connect(synthGain);
  src.start(time);
  src.stop(time + dur + 0.01);
}

function triggerBass(time, midiNote, stepDur) {
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(midiToFreq(midiNote), time);

  filter.type = 'lowpass';
  filter.Q.value = 4.2;
  filter.frequency.setValueAtTime(1150, time);
  filter.frequency.exponentialRampToValueAtTime(240, time + stepDur * 0.9);

  gain.gain.setValueAtTime(0.36, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.95);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(synthGain);
  osc.start(time);
  osc.stop(time + stepDur);
}

function scheduleStep(step, time) {
  const groove = GROOVES[state.grooveId] || GROOVES.cyber_funk;
  const stepDur = 60 / state.bpm / 4; // 16th note duration

  if (groove.kick[step]) triggerKick(time);
  if (groove.snare[step]) triggerSnare(time);
  if (groove.hat[step]) triggerHat(time, groove.hat[step] === 2);
  if (groove.bass[step]) triggerBass(time, groove.bass[step], stepDur);

  // Sync visual pulses cleanly with audio step
  const delayMs = Math.max(0, (time - audioCtx.currentTime) * 1000);
  setTimeout(() => {
    if (!state.synthPlaying) return;
    if (groove.kick[step]) state.kickPulse = 1.0;
    if (groove.snare[step]) state.snarePulse = 1.0;
    state.stepIndex = step;
    if (step % 4 === 0) {
      updateBeatLed(step / 4);
    }
  }, delayMs);
}

function runScheduler() {
  if (!state.synthPlaying || !audioCtx) return;
  const stepDur = 60 / state.bpm / 4;
  while (nextNoteTime < audioCtx.currentTime + 0.12) {
    scheduleStep(currentStep, nextNoteTime);
    nextNoteTime += stepDur;
    currentStep = (currentStep + 1) % 16;
  }
}

function startSynth() {
  try {
    ensureAudioContext();
    if (state.micActive) stopMic();
    state.synthPlaying = true;
    currentStep = 0;
    nextNoteTime = audioCtx.currentTime + 0.04;
    if (schedTimer) clearInterval(schedTimer);
    schedTimer = setInterval(runScheduler, 25);

    if (playBtn) {
      playBtn.textContent = '⏸ 暫停節拍派對';
      playBtn.classList.add('is-playing');
    }
    if (modePill) {
      modePill.textContent = '合成器 LIVE';
      modePill.className = 'mode-pill is-synth';
    }
    if (simDot) simDot.className = 'hud-dot live';
    if (simHud) simHud.textContent = 'SYNTH LIVE · 4 ROBOTS';
    if (statusEl) statusEl.textContent = `正在播放 ${GROOVES[state.grooveId].name} (${state.bpm} BPM) · 四台機器人即時編舞中！`;
  } catch (err) {
    if (statusEl) statusEl.textContent = `無法啟動音訊合成器：${err.message}`;
  }
}

function stopSynth() {
  state.synthPlaying = false;
  if (schedTimer) {
    clearInterval(schedTimer);
    schedTimer = null;
  }
  if (playBtn) {
    playBtn.textContent = '▶ 啟動節拍派對';
    playBtn.classList.remove('is-playing');
  }
  if (!state.micActive) {
    if (modePill) {
      modePill.textContent = '視覺脈動';
      modePill.className = 'mode-pill';
    }
    if (simDot) simDot.className = 'hud-dot';
    if (simHud) simHud.textContent = 'VISUAL PULSE · 4 ROBOTS';
  }
}

async function startMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (statusEl) statusEl.textContent = '此瀏覽器不支援麥克風存取（getUserMedia），請使用內建合成器節拍。';
    return;
  }
  try {
    if (state.synthPlaying) stopSynth();
    ensureAudioContext();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    micSource = audioCtx.createMediaStreamSource(micStream);
    micAnalyser = audioCtx.createAnalyser();
    micAnalyser.fftSize = 256;
    micAnalyser.smoothingTimeConstant = 0.72;
    micSource.connect(micAnalyser); // Do NOT connect to destination to avoid feedback!

    state.micActive = true;
    if (micBtn) {
      micBtn.textContent = '🛑 關閉麥克風同步';
      micBtn.classList.add('is-active');
    }
    if (modePill) {
      modePill.textContent = 'MIC FFT LIVE';
      modePill.className = 'mode-pill is-mic';
    }
    if (simDot) simDot.className = 'hud-dot mic';
    if (simHud) simHud.textContent = 'MIC FFT SYNC · LIVE';
    if (statusEl) statusEl.textContent = '🎤 麥克風即時 FFT 同步中！播放現場音樂或拍手，四台機器人與 24 根燈柱將同步起舞！';
  } catch (err) {
    console.warn('[Mic] permission denied or unavailable:', err);
    state.micActive = false;
    if (statusEl) statusEl.textContent = '無法取得麥克風權限（已拒絕或無裝置），已保持視覺節拍脈動，可改按「▶ 啟動節拍派對」。';
  }
}

function stopMic() {
  state.micActive = false;
  if (micSource) {
    try { micSource.disconnect(); } catch {}
    micSource = null;
  }
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
    micStream = null;
  }
  micAnalyser = null;
  if (micBtn) {
    micBtn.textContent = '🎤 麥克風音樂同步';
    micBtn.classList.remove('is-active');
  }
  if (!state.synthPlaying) {
    if (modePill) {
      modePill.textContent = '視覺脈動';
      modePill.className = 'mode-pill';
    }
    if (simDot) simDot.className = 'hud-dot';
    if (simHud) simHud.textContent = 'VISUAL PULSE · 4 ROBOTS';
    if (statusEl) statusEl.textContent = '已關閉麥克風同步 · 回到視覺節拍脈動模式';
  }
}

function updateBeatLed(beatIdx) {
  state.beatIndex = beatIdx % 4;
  for (let i = 0; i < 4; i++) {
    const led = beatLeds[i];
    if (!led) continue;
    led.classList.remove('is-on', 'is-accent');
    if (i === state.beatIndex) {
      led.classList.add(i === 0 ? 'is-accent' : 'is-on');
    }
  }
  if (simDot) {
    simDot.classList.add('beat-hit');
    setTimeout(() => simDot.classList.remove('beat-hit'), 90);
  }
}

// =========================================================================
// Audio Energy & 16-Band Spectrum Analyzer (#eq-canvas)
// =========================================================================
function updateAudioMetrics(dt, nowSec) {
  const activeAnalyser = state.micActive ? micAnalyser : state.synthPlaying ? synthAnalyser : null;

  // Always advance visual beat clock so stage grooves smoothly on load
  const beatsPerSec = state.bpm / 60;
  state.beatPhase += dt * beatsPerSec;

  // Decay impulse triggers
  state.kickPulse = Math.max(0, state.kickPulse - dt * 5.2);
  state.snarePulse = Math.max(0, state.snarePulse - dt * 6.0);

  if (activeAnalyser) {
    activeAnalyser.getByteFrequencyData(fftData);
    // Compute Bass (bins 1..7), Mid (8..28), Treble (29..72)
    let bSum = 0, mSum = 0, tSum = 0;
    for (let i = 1; i <= 7; i++) bSum += fftData[i];
    for (let i = 8; i <= 28; i++) mSum += fftData[i];
    for (let i = 29; i <= 72; i++) tSum += fftData[i];

    const gainBoost = state.micActive ? 1.35 : 1.05;
    const rawBass = clamp((bSum / (7 * 255)) * gainBoost, 0, 1);
    const rawMid = clamp((mSum / (21 * 255)) * gainBoost, 0, 1);
    const rawTreble = clamp((tSum / (44 * 255)) * gainBoost * 1.25, 0, 1);

    state.bassEnergy = lerp(state.bassEnergy, rawBass, Math.min(1, dt * 22));
    state.midEnergy = lerp(state.midEnergy, rawMid, Math.min(1, dt * 20));
    state.trebleEnergy = lerp(state.trebleEnergy, rawTreble, Math.min(1, dt * 20));

    // In Mic mode, detect percussive peaks for kick/snare visual triggers
    if (state.micActive) {
      if (rawBass > 0.56 && state.kickPulse < 0.35) {
        state.kickPulse = clamp(rawBass, 0.5, 1.0);
        updateBeatLed(Math.floor(state.beatPhase) % 4);
      }
      if (rawTreble > 0.42 && state.snarePulse < 0.35) {
        state.snarePulse = clamp(rawTreble, 0.45, 1.0);
      }
    }

    // Populate 16-band spectrum & 24-pillar spectrum
    for (let i = 0; i < 16; i++) {
      const binStart = Math.floor(1 + i * 3.8);
      const binEnd = Math.min(fftData.length - 1, binStart + 3);
      let acc = 0;
      for (let b = binStart; b <= binEnd; b++) acc += fftData[b];
      const val = clamp((acc / ((binEnd - binStart + 1) * 255)) * gainBoost * (1 + i * 0.03), 0, 1);
      state.bands16[i] = lerp(state.bands16[i], val, Math.min(1, dt * 24));
      state.peaks16[i] = Math.max(state.bands16[i], state.peaks16[i] - dt * 0.55);
    }
    for (let i = 0; i < 24; i++) {
      const bin = Math.min(fftData.length - 1, 1 + Math.floor(i * 2.5));
      const val = clamp((fftData[bin] / 255) * gainBoost * (1 + i * 0.02), 0, 1);
      state.bands24[i] = lerp(state.bands24[i], val, Math.min(1, dt * 20));
    }
  } else {
    // Subtle silent visual beat pulse on initial load (stage is alive immediately!)
    const step = Math.floor(state.beatPhase * 4) % 16;
    if (step !== state.lastStep) {
      state.lastStep = step;
      const groove = GROOVES[state.grooveId] || GROOVES.cyber_funk;
      if (groove.kick[step]) state.kickPulse = 0.55;
      if (groove.snare[step]) state.snarePulse = 0.50;
      if (step % 4 === 0) updateBeatLed(step / 4);
    }

    const pulseWave = Math.pow(Math.max(0, Math.sin(state.beatPhase * Math.PI * 2)), 2);
    state.bassEnergy = lerp(state.bassEnergy, 0.16 + state.kickPulse * 0.42, Math.min(1, dt * 12));
    state.midEnergy = lerp(state.midEnergy, 0.14 + pulseWave * 0.24, Math.min(1, dt * 12));
    state.trebleEnergy = lerp(state.trebleEnergy, 0.10 + state.snarePulse * 0.34, Math.min(1, dt * 12));

    for (let i = 0; i < 16; i++) {
      const wave = 0.12 + 0.24 * (0.5 + 0.5 * Math.sin(nowSec * 3.8 - i * 0.48)) + (i < 5 ? state.kickPulse * 0.35 : state.snarePulse * 0.22);
      state.bands16[i] = lerp(state.bands16[i], clamp(wave, 0.06, 0.78), Math.min(1, dt * 16));
      state.peaks16[i] = Math.max(state.bands16[i], state.peaks16[i] - dt * 0.45);
    }
    for (let i = 0; i < 24; i++) {
      const wave = 0.10 + 0.22 * (0.5 + 0.5 * Math.sin(nowSec * 3.4 - i * 0.36)) + state.kickPulse * 0.28;
      state.bands24[i] = lerp(state.bands24[i], clamp(wave, 0.06, 0.72), Math.min(1, dt * 16));
    }
  }

  if (energyReadout) {
    const b = String(Math.round(state.bassEnergy * 99)).padStart(2, '0');
    const m = String(Math.round(state.midEnergy * 99)).padStart(2, '0');
    const t = String(Math.round(state.trebleEnergy * 99)).padStart(2, '0');
    energyReadout.textContent = `BASS ${b} · MID ${m} · HI ${t}`;
  }
}

function drawEqCanvas() {
  if (!eqCtx || !eqCanvas) return;
  const w = eqCanvas.width;
  const h = eqCanvas.height;
  eqCtx.clearRect(0, 0, w, h);

  // Subtle horizontal grid lines
  eqCtx.strokeStyle = 'rgba(148, 184, 209, 0.10)';
  eqCtx.lineWidth = 1;
  for (let y = h * 0.25; y < h; y += h * 0.25) {
    eqCtx.beginPath();
    eqCtx.moveTo(0, y);
    eqCtx.lineTo(w, y);
    eqCtx.stroke();
  }

  const count = 16;
  const padX = 8;
  const gap = 4;
  const barW = (w - padX * 2 - gap * (count - 1)) / count;
  const maxH = h - 12;

  for (let i = 0; i < count; i++) {
    const val = state.bands16[i];
    const peak = state.peaks16[i];
    const x = padX + i * (barW + gap);
    const barH = Math.max(3, val * maxH);
    const y = h - 4 - barH;

    const grad = eqCtx.createLinearGradient(0, h - 4, 0, 6);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.55, '#ec4899');
    grad.addColorStop(1, '#a9ec70');

    eqCtx.fillStyle = grad;
    eqCtx.fillRect(x, y, barW, barH);

    // Peak cap
    const peakY = h - 4 - Math.max(3, peak * maxH) - 2;
    eqCtx.fillStyle = '#f8fafc';
    eqCtx.fillRect(x, peakY, barW, 2);
  }
}

// =========================================================================
// Stage Lights, 24 Equalizer Pillars & Particles Animation
// =========================================================================
function animateStageEffects(dt, nowSec, energyScale) {
  const bass = state.bassEnergy;
  const mid = state.midEnergy;
  const treble = state.trebleEnergy;

  // Rotate main neon stage ring slowly & pulse shockwave on kick
  mainNeonRim.mesh.rotation.z = nowSec * 0.35;
  mainNeonRim.mat.opacity = 0.72 + bass * 0.28;

  const shockScale = 1.0 + (1 - state.kickPulse) * 2.15;
  beatShockRing.scale.setScalar(shockScale);
  beatShockRingMat.opacity = state.kickPulse * 0.55;

  // Pulse individual robot plinth rings
  for (let i = 0; i < plinthGlowMats.length; i++) {
    plinthGlowMats[i].emissiveIntensity = 0.85 + bass * 1.45 + state.kickPulse * 0.8;
  }

  // Update 24 3D Equalizer Pillars
  for (let i = 0; i < PILLAR_COUNT; i++) {
    const p = eqPillars[i];
    const targetH = (0.06 + state.bands24[i] * 0.58 * energyScale) * p.frontFactor;
    p.height = lerp(p.height, targetH, Math.min(1, dt * 22));
    p.peak = Math.max(p.height + 0.02, p.peak - dt * 0.42);
    p.bar.scale.y = p.height;
    p.mat.emissiveIntensity = 0.45 + state.bands24[i] * 1.85;
    p.cap.position.y = p.peak;
  }

  // Sweep & pulse the 3 Cyan/Magenta/Lime concert spotlights
  const energies = [bass, mid, treble];
  for (let i = 0; i < concertSpots.length; i++) {
    const sp = concertSpots[i];
    const e = energies[i];
    const sweep = Math.sin(nowSec * (0.9 + i * 0.35) + i * 2.1) * 0.45;
    sp.target.position.set(
      sp.def.targetPos[0] + sweep,
      sp.def.targetPos[1],
      sp.def.targetPos[2] + Math.cos(nowSec * 0.75 + i) * 0.28
    );
    sp.light.intensity = 2.6 + e * 6.5 + state.kickPulse * 2.8;
    sp.cone.lookAt(sp.target.position);
    sp.coneMat.opacity = 0.035 + e * 0.11 + state.kickPulse * 0.04;
  }

  // Rise & sparkle stage particles
  const posAttr = particleGeo.attributes.position;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    let y = posAttr.getY(i) + dt * (particleSpeeds[i] + bass * 0.55);
    if (y > 1.75) y = 0.06;
    posAttr.setY(i, y);
  }
  posAttr.needsUpdate = true;
  stageParticles.rotation.y = nowSec * 0.12;
  particleMat.opacity = 0.45 + treble * 0.5;
}

// =========================================================================
// Camera Presets, Fullscreen Presentation Mode & UI Event Bindings
// =========================================================================
function updateCamPresetUI(activeView) {
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === activeView);
  });
}

function goToCameraView(viewName) {
  const preset = CAMERA_VIEWS[viewName];
  if (!preset) return;
  state.view = viewName;
  state.autoOrbit = viewName === 'orbit';
  updateCamPresetUI(viewName);
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...preset.pos),
    startTarget: orbit.target.clone(),
    endTarget: new THREE.Vector3(...preset.target),
    t: 0
  };
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => goToCameraView(btn.dataset.view));
});

function setGroove(grooveId) {
  const g = GROOVES[grooveId];
  if (!g) return;
  state.grooveId = grooveId;
  state.bpm = g.defaultBpm;
  if (bpmSlider) bpmSlider.value = String(state.bpm);
  if (bpmVal) bpmVal.textContent = `${state.bpm} BPM`;
  if (bpmHud) bpmHud.textContent = `${state.bpm} BPM · ${g.name}`;

  document.querySelectorAll('.groove-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.groove === grooveId);
  });

  if (state.synthPlaying && statusEl) {
    statusEl.textContent = `已切換曲風：${g.name} (${state.bpm} BPM)`;
  }
}

document.querySelectorAll('.groove-btn').forEach(btn => {
  btn.addEventListener('click', () => setGroove(btn.dataset.groove));
});

if (bpmSlider) {
  bpmSlider.addEventListener('input', () => {
    state.bpm = Number(bpmSlider.value) || 118;
    if (bpmVal) bpmVal.textContent = `${state.bpm} BPM`;
    if (bpmHud) bpmHud.textContent = `${state.bpm} BPM · ${GROOVES[state.grooveId].name}`;
  });
}

document.querySelectorAll('.gesture-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    state.allegroGesture = btn.dataset.gesture || 'auto';
    document.querySelectorAll('.gesture-btn').forEach(b => {
      b.classList.toggle('is-active', b === btn);
    });
  });
});

if (playBtn) {
  playBtn.addEventListener('click', () => {
    if (state.synthPlaying) stopSynth();
    else startSynth();
  });
}

if (micBtn) {
  micBtn.addEventListener('click', () => {
    if (state.micActive) stopMic();
    else startMic();
  });
}

function togglePresentationMode() {
  if (!stageShell) return;
  const isFs = Boolean(document.fullscreenElement) || stageShell.classList.contains('is-presentation');
  if (isFs) {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    stageShell.classList.remove('is-presentation');
  } else {
    if (stageShell.requestFullscreen) {
      stageShell.requestFullscreen().catch(() => {
        stageShell.classList.add('is-presentation');
        resizeRenderer();
      });
    } else {
      stageShell.classList.add('is-presentation');
      resizeRenderer();
    }
  }
}

if (fullscreenBtn) fullscreenBtn.addEventListener('click', togglePresentationMode);
if (fsExitBtn) fsExitBtn.addEventListener('click', togglePresentationMode);
document.addEventListener('fullscreenchange', () => setTimeout(resizeRenderer, 50));

if (resetBtn) {
  resetBtn.addEventListener('click', () => {
    stopSynth();
    stopMic();
    setGroove('cyber_funk');
    state.allegroGesture = 'auto';
    document.querySelectorAll('.gesture-btn').forEach(b => {
      b.classList.toggle('is-active', b.dataset.gesture === 'auto');
    });
    goToCameraView('stage');
    if (statusEl) statusEl.textContent = '舞台已重置 · 4 台機器人保持視覺節拍脈動';
  });
}

// Spacebar play/pause shortcut for live keynote presentation
window.addEventListener('keydown', e => {
  if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'BUTTON', 'SELECT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    if (state.synthPlaying) stopSynth();
    else startSynth();
  }
  if (e.code === 'Escape' && stageShell?.classList.contains('is-presentation')) {
    stageShell.classList.remove('is-presentation');
    resizeRenderer();
  }
});

// =========================================================================
// Resize & Main 60fps Render Loop
// =========================================================================
function resizeRenderer() {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(240, Math.round(rect.width));
  const h = Math.max(200, Math.round(rect.height));
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

window.addEventListener('resize', resizeRenderer);
if (typeof ResizeObserver !== 'undefined' && stageShell) {
  new ResizeObserver(resizeRenderer).observe(stageShell);
}
resizeRenderer();

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = clamp((now - lastTime) * 0.001, 0.001, 0.05);
  lastTime = now;
  const nowSec = now * 0.001;

  // Smooth camera transitions or keynote auto-orbit
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.4);
    const s = camAnim.t * camAnim.t * (3 - 2 * camAnim.t);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, s);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, s);
    if (camAnim.t >= 1) camAnim = null;
  } else if (state.autoOrbit) {
    const a = nowSec * 0.28;
    const r = 2.32;
    camera.position.set(Math.sin(a) * r, 0.98 + Math.sin(nowSec * 0.45) * 0.14, Math.cos(a) * r);
    orbit.target.set(0, 0.28, 0.06);
  }
  orbit.update();

  // Audio / silent visual pulse metrics
  updateAudioMetrics(dt, nowSec);
  drawEqCanvas();

  // Subtle motion in standby, full hype energy when synth or mic is live
  const energyScale = (state.synthPlaying || state.micActive) ? 1.0 : 0.58;

  // Animate concert stage, holographic loaders & all 4 robots in tight beat sync
  animateStageEffects(dt, nowSec, energyScale);
  animateHoloLoaders(nowSec, state.bassEnergy);
  animateMicroDuck(state.beatPhase, state.bassEnergy, state.midEnergy, state.trebleEnergy, energyScale);
  animateGo2(state.beatPhase, state.bassEnergy, state.midEnergy, energyScale);
  animateSO101(state.beatPhase, state.bassEnergy, state.midEnergy, state.trebleEnergy, energyScale);
  animateAllegro(dt, state.beatPhase, state.bassEnergy, state.trebleEnergy, energyScale);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
