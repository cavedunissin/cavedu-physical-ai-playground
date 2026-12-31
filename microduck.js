import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);

const canvas = $('scene');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const imuHud = $('imu-hud');
const modePill = $('mode-pill');
const statusEl = $('status');
const metricImu = $('metric-imu');
const metricMargin = $('metric-margin');
const metricContact = $('metric-contact');
const metricProps = $('metric-props');
const toggleMarchBtn = $('toggle-march');

const speedSlider = $('speed');
const turnSlider = $('turn');
const freqSlider = $('freq');
const crouchSlider = $('crouch');
const headPitchSlider = $('head-pitch');
const headYawSlider = $('head-yaw');

const speedVal = $('speed-val');
const turnVal = $('turn-val');
const freqVal = $('freq-val');
const crouchVal = $('crouch-val');
const headPitchVal = $('head-pitch-val');
const headYawVal = $('head-yaw-val');

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => (r * 180) / Math.PI;
const degToRad = d => (d * Math.PI) / 180;
const fmtSignedDeg = d => `${d >= 0 ? '+' : ''}${d.toFixed(1)}°`;

// --- Official Pollen Robotics MicroDuck Assets (Apache 2.0) ---
// Self-hosted copy of Pollen Robotics MicroDuck assets (Apache 2.0, upstream:
// https://huggingface.co/spaces/pollen-robotics/microduck-simulator).
// Cross-origin HF signed-redirect loading failed in some Chrome setups while
// working in Edge, so serve same-origin to remove CORS/redirect/extension risk.
const MICRODUCK_BASE = 'assets/microduck';
const KINEMATICS_URL = `${MICRODUCK_BASE}/kinematics.json`;
const GLB_URL = `${MICRODUCK_BASE}/microduck.glb`;
const CREASE_ANGLE = Math.PI / 5; // 36 deg, matching official duck.js

// Jaw hinge geometry from official duck.js (RANSAC-fitted to jaw.stl axle bosses)
const JAW_MESH_NAMES = new Set(['jaw.stl', 'jaw_soft.stl']);
const JAW_MAX_OPEN = 0.32;
const JAW_HINGE_LOCAL = new THREE.Vector3(0, 0.00004, 0.0075);

// --- Real MicroDuck Kinematics Constants (meters, from kinematics.json) ---
const NOMINAL_TRUNK_Y = 0.12;
const L1 = 0.042; // hip_pitch -> knee length
const L2 = 0.042; // knee -> ankle length
const NEUTRAL_DX = -0.0357771; // neutral ankle X offset from hip_pitch (MJCF +X forward)
const NEUTRAL_H = 0.064; // neutral vertical drop from hip_pitch (0.1025) to ankle (0.0385)
const ALPHA1_0 = Math.atan2(0.0357771, 0.022); // neutral backward thigh angle (~1.0198 rad)

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.32);

const camera = new THREE.PerspectiveCamera(36, 800 / 540, 0.01, 25);
camera.position.set(0.52, 0.36, 0.62);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

// Studio IBL environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(0, 0.14, 0);
orbit.minDistance = 0.22;
orbit.maxDistance = 2.4;
orbit.maxPolarAngle = Math.PI * 0.49;
orbit.update();

// 3-Point Studio Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.85));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(1.0, 1.8, 1.15);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.1;
keyLight.shadow.camera.far = 6.0;
const shadowBound = 1.1;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0003;
keyLight.shadow.normalBias = 0.003;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(-1.1, 0.95, -1.0);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.52);
fillLight.position.set(-0.7, 0.55, 0.9);
scene.add(fillLight);

// Headlamp for duck-eye POV (scene reads very dark from eye height);
// only on in head cam mode, positioned at the eye each frame.
const headlamp = new THREE.PointLight(0xfff2d9, 0, 3.0, 1.0);
scene.add(headlamp);

// Matte Studio Floor & Turntable Pedestal
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 12),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.002;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(4.8, 48, 0x2c465c, 0x162634);
grid.position.y = -0.0012;
grid.material.transparent = true;
grid.material.opacity = 0.5;
scene.add(grid);

// Subtle brushed studio turntable disc at origin
const turntable = new THREE.Mesh(
  new THREE.CylinderGeometry(0.24, 0.25, 0.002, 64),
  new THREE.MeshStandardMaterial({ color: 0x132030, roughness: 0.55, metalness: 0.25 })
);
turntable.position.y = -0.001;
turntable.receiveShadow = true;
scene.add(turntable);

const originRing = new THREE.Mesh(
  new THREE.RingGeometry(0.242, 0.248, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
);
originRing.rotation.x = -Math.PI / 2;
originRing.position.y = 0.0005;
scene.add(originRing);

// Arena props for Isaac Lab Vision / Semantic Segmentation / Depth perception
const targetBall = new THREE.Mesh(
  new THREE.SphereGeometry(0.055, 28, 20),
  new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.1 })
);
targetBall.position.set(0, 0.055, 0.34);
targetBall.castShadow = true;
targetBall.receiveShadow = true;
targetBall.userData.semClass = 'ball';
scene.add(targetBall);

// Ball physics state (XZ plane): the duck pushes/rolls it, it never clips through.
const BALL_R = 0.055;
const BALL_HOME = { x: 0, z: 0.34 }; // directly ahead of duck (+Z): W walks straight into it, and inside initial camera frame
const ballState = { x: BALL_HOME.x, z: BALL_HOME.z, vx: 0, vz: 0, touched: false };
// Duck collider: ellipse in duck frame (feet excluded), fitted to body:
// forward semi-axis 0.085 (beak/body front), lateral 0.048 (body width),
// centre shifted 0.015 forward. Old 0.075 circle was wider than the body,
// so props reacted before visually touching.
const DUCK_A = 0.085, DUCK_B = 0.048, DUCK_C = 0.015;
let inflation = 0; // inflation margin (m), slider 0-5cm: wireframes + contact test grow together
// Ellipse (duck) vs circle (prop r): returns null or {nx,nz,overlap}
// with normal pointing from duck to prop. Approx via scaled space.
function duckContact(px, pz, r) {
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw); // forward
  const lx = fz, lz = -fx; // lateral
  const cx = state.posX + fx * DUCK_C, cz = state.posZ + fz * DUCK_C;
  const dx = px - cx, dz = pz - cz;
  const u = dx * fx + dz * fz, v = dx * lx + dz * lz;
  const a = DUCK_A + r + inflation, b = DUCK_B + r + inflation;
  const q = (u / a) ** 2 + (v / b) ** 2;
  if (q >= 1) return null;
  const t = Math.sqrt(q) || 1e-6;
  // push prop to ellipse boundary along radial direction (scaled space)
  const pu = u / t, pv = v / t;
  const wx = fx * pu + lx * pv, wz = fz * pu + lz * pv;
  const ox = cx + wx - px, oz = cz + wz - pz;
  const overlap = Math.hypot(ox, oz);
  const inv = overlap > 1e-9 ? 1 / overlap : 0;
  return { nx: overlap > 1e-9 ? ox * inv : fx, nz: overlap > 1e-9 ? oz * inv : fz, overlap };
}

const obstacleCone = new THREE.Mesh(
  new THREE.ConeGeometry(0.06, 0.18, 24),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.05 }) // traffic-cone orange in RGB (cyan is only its Seg class color)
);
obstacleCone.position.set(-0.26, 0.09, 0.16);
obstacleCone.castShadow = true;
obstacleCone.receiveShadow = true;
obstacleCone.userData.semClass = 'obstacle';
scene.add(obstacleCone);
const CONE_POS = { x: -0.26, z: 0.16 };
// White reflective band so it reads as a traffic cone in RGB mode.
const coneBand = new THREE.Mesh(
  new THREE.CylinderGeometry(0.030, 0.041, 0.038, 24, 1, true),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, side: THREE.DoubleSide })
);
coneBand.position.set(CONE_POS.x, 0.085, CONE_POS.z);
coneBand.userData.semClass = 'obstacle';
scene.add(coneBand);

// Second cone ahead-left of the duck. The first cone sits beside the duck
// (yaw ~86 deg from the eye), so a forward duck-eye POV can never see it;
// this one is inside the POV frame and gives the eye view a depth reference.
const CONE2_POS = { x: -0.24, z: 0.46 };
const obstacleCone2 = new THREE.Mesh(
  new THREE.ConeGeometry(0.06, 0.18, 24),
  new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.05 })
);
obstacleCone2.position.set(CONE2_POS.x, 0.09, CONE2_POS.z);
obstacleCone2.castShadow = true;
obstacleCone2.receiveShadow = true;
obstacleCone2.userData.semClass = 'obstacle';
scene.add(obstacleCone2);
const coneBand2 = new THREE.Mesh(
  new THREE.CylinderGeometry(0.030, 0.041, 0.038, 24, 1, true),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, side: THREE.DoubleSide })
);
coneBand2.position.set(CONE2_POS.x, 0.085, CONE2_POS.z);
coneBand2.userData.semClass = 'obstacle';
scene.add(coneBand2);
const CONE_POSITIONS = [CONE_POS, CONE2_POS];

// --- Prop mass / inertia concept model (teaching values, not real specs) ---
// Ball mass = 1 unit, cone mass = 6 units. Same duck push: the light ball
// kicks away and rolls far (low rolling friction); the heavy cone only
// creeps (duck shoves it at ~1/5 speed), slides a short way and stops
// (high sliding friction), and never bounces off walls.
const BALL_MASS = 1;
const CONE_MASS = 6;
const CONE_R = 0.06;
// --- Collider debug view (toggle, default off) ---
const colliderGroup = new THREE.Group();
colliderGroup.visible = false;
scene.add(colliderGroup);
function colliderLine(points, color, parent = colliderGroup) {
  const g = new THREE.BufferGeometry().setFromPoints(points);
  const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }));
  l.renderOrder = 999; parent.add(l); return l;
}
function colliderSegments(pairs, color, parent) {
  const g = new THREE.BufferGeometry().setFromPoints(pairs);
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.8 }));
  l.renderOrder = 999; parent.add(l); return l;
}
function wireMesh(geo, color, parent = colliderGroup) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, wireframe: true, depthTest: false, transparent: true, opacity: 0.55 }));
  m.renderOrder = 998; parent.add(m); return m;
}
function ellipsePoints(a, b, y = 0.012) {
  const pts = [];
  for (let i = 0; i < 64; i++) { const t = i / 64 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(t) * b, y, Math.cos(t) * a)); }
  return pts;
}
function labelSprite(text, color, w = 0.13) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'); x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,0.7)'; x.fillRect(8, 6, 240, 52);
  x.strokeStyle = color; x.lineWidth = 3; x.strokeRect(8, 6, 240, 52);
  x.fillStyle = color; x.fillText(text, 128, 34);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.center.set(0.5, 0.5); sp.scale.set(w, w / 4, 1); sp.renderOrder = 1000; colliderGroup.add(sp); return sp;
}
// Duck: tight per-part oriented bounding boxes built dynamically from the real
// loaded MJCF bodies (head, neck, trunk, legs, feet) + thin XZ ground contact
// footprint showing the inflation-adjusted push radius.
const duckColliderGroup = new THREE.Group(); colliderGroup.add(duckColliderGroup);
const duckFootprintLine = colliderLine(ellipsePoints(DUCK_A, DUCK_B, 0.008), 0x38bdf8, duckColliderGroup);
duckFootprintLine.material.opacity = 0.72;
const duckPartBoxes = []; // { body, localBox, mesh }
const partBoxLineMat = new THREE.LineBasicMaterial({ color: 0xa9ec70, depthTest: false, transparent: true, opacity: 0.92 });
const partBoxFillMat = new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.08, depthWrite: false });
const _tmpBox = new THREE.Box3();
const _tmpMat = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpSize = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3();
const _invBody = new THREE.Matrix4();

function buildDuckPartColliders(rig) {
  while (duckPartBoxes.length) {
    const item = duckPartBoxes.pop();
    colliderGroup.remove(item.group);
    item.edges.dispose();
    item.boxGeo.dispose();
  }
  if (!rig || !rig.bodies) return;
  rig.placer.updateWorldMatrix(true, true);
  // Group tight AABBs around each MJCF body that actually owns meshes
  for (const [, body] of rig.bodies) {
    const ownMeshes = body.children.filter(c => c.isMesh && c.geometry);
    if (!ownMeshes.length) continue;
    _invBody.copy(body.matrixWorld).invert();
    _tmpBox.makeEmpty();
    for (const m of ownMeshes) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      if (!m.geometry.boundingBox) continue;
      _tmpMat.multiplyMatrices(_invBody, m.matrixWorld);
      const b = m.geometry.boundingBox.clone().applyMatrix4(_tmpMat);
      _tmpBox.union(b);
    }
    if (_tmpBox.isEmpty()) continue;
    _tmpBox.getSize(_tmpSize);
    _tmpBox.getCenter(_tmpCenter);
    if (_tmpSize.x < 0.008 && _tmpSize.y < 0.008 && _tmpSize.z < 0.008) continue;

    const g = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(
      Math.max(0.012, _tmpSize.x + 0.003),
      Math.max(0.012, _tmpSize.y + 0.003),
      Math.max(0.012, _tmpSize.z + 0.003)
    );
    const edges = new THREE.EdgesGeometry(boxGeo);
    const line = new THREE.LineSegments(edges, partBoxLineMat);
    line.renderOrder = 999;
    const fill = new THREE.Mesh(boxGeo, partBoxFillMat);
    fill.renderOrder = 996;
    g.add(fill);
    g.add(line);
    colliderGroup.add(g);
    duckPartBoxes.push({ body, center: _tmpCenter.clone(), group: g, edges, boxGeo });
  }
}

const duckColliderLabel = labelSprite('DUCK', '#a9ec70', 0.13);
// Ball: 3D sphere wireframe (not just a ground ring, which props occlude)
const ballColliderGroup = new THREE.Group(); colliderGroup.add(ballColliderGroup);
colliderLine(ellipsePoints(BALL_R, BALL_R), 0xef4444, ballColliderGroup);
wireMesh(new THREE.SphereGeometry(BALL_R * 1.03, 12, 8), 0xef4444, ballColliderGroup)
  .position.y = BALL_R;
const ballColliderLabel = labelSprite('BALL', '#ef4444', 0.12);
const coneColliderGroups = [], coneColliderLabels = [];
const arenaColliderLine = colliderLine([
  new THREE.Vector3(-1.6, 0.012, -1.6), new THREE.Vector3(1.6, 0.012, -1.6),
  new THREE.Vector3(1.6, 0.012, 1.6), new THREE.Vector3(-1.6, 0.012, 1.6)], 0x38bdf8);
const arenaColliderLabel = labelSprite('WALL ±1.6m', '#38bdf8', 0.28);
arenaColliderLabel.position.set(0, 0.08, -1.6);
function syncColliders() {
  if (!colliderGroup.visible) return;
  const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
  duckColliderGroup.position.set(state.posX + fx * DUCK_C, 0, state.posZ + fz * DUCK_C);
  duckColliderGroup.rotation.y = state.yaw;
  duckColliderGroup.scale.set((DUCK_B + inflation) / DUCK_B, 1, (DUCK_A + inflation) / DUCK_A);
  // Keep every articulated limb bounding box locked onto its live world transform
  if (duckRig && duckPartBoxes.length) {
    duckRig.placer.updateWorldMatrix(true, true);
    for (const item of duckPartBoxes) {
      item.body.matrixWorld.decompose(_tmpPos, _tmpQuat, _tmpScale);
      _tmpOffset.copy(item.center).multiply(_tmpScale).applyQuaternion(_tmpQuat);
      item.group.position.copy(_tmpPos).add(_tmpOffset);
      item.group.quaternion.copy(_tmpQuat);
      const pad = 1 + inflation * 1.6;
      item.group.scale.set(pad, pad, pad);
    }
  }
  ballColliderGroup.scale.setScalar((BALL_R + inflation) / BALL_R);
  coneColliderGroups.forEach(g => g.scale.set((CONE_R + inflation) / CONE_R, 1 + inflation / 0.185, (CONE_R + inflation) / CONE_R));
  arenaColliderLine.scale.set((1.6 - inflation) / 1.6, 1, (1.6 - inflation) / 1.6);
  duckColliderLabel.position.set(state.posX + fx * DUCK_C, 0.31, state.posZ + fz * DUCK_C);
  ballColliderGroup.position.set(ballState.x, 0, ballState.z);
  ballColliderLabel.position.set(ballState.x, 0.16, ballState.z);
  coneStates.forEach((c, i) => {
    coneColliderGroups[i].position.set(c.x, 0, c.z);
    coneColliderLabels[i].position.set(c.x, 0.24, c.z);
  });
}
const coneStates = [
  { mesh: obstacleCone, band: coneBand, home: CONE_POS, x: CONE_POS.x, z: CONE_POS.z, vx: 0, vz: 0, touched: false },
  { mesh: obstacleCone2, band: coneBand2, home: CONE2_POS, x: CONE2_POS.x, z: CONE2_POS.z, vx: 0, vz: 0, touched: false },
];
for (let i = 0; i < coneStates.length; i++) {
  const g = new THREE.Group(); colliderGroup.add(g);
  colliderLine(ellipsePoints(CONE_R, CONE_R), 0xf97316, g);
  wireMesh(new THREE.ConeGeometry(CONE_R * 1.03, 0.185, 12, 3), 0xf97316, g).position.y = 0.0925;
  coneColliderGroups.push(g);
  coneColliderLabels.push(labelSprite('CONE', '#f97316'));
}
document.getElementById('inflation')?.addEventListener('input', (e) => {
  inflation = parseFloat(e.currentTarget.value) / 100;
  document.getElementById('inflation-val').textContent = `${parseFloat(e.currentTarget.value).toFixed(1)} cm`;
  if (inflation > 0 && !colliderGroup.visible) document.getElementById('toggle-colliders')?.click();
  syncColliders();
});
document.getElementById('toggle-colliders')?.addEventListener('click', (e) => {
  colliderGroup.visible = !colliderGroup.visible;
  e.currentTarget.classList.toggle('is-active', colliderGroup.visible);
  e.currentTarget.textContent = colliderGroup.visible ? '隱藏碰撞邊界' : '顯示碰撞邊界';
  syncColliders();
});

floor.userData.semClass = 'floor';
originRing.userData.semClass = 'floor';

// --- Robot Hierarchy Root ---
// robotRoot: world position (posX, 0, posZ) & heading (yaw), +Z forward, +Y up, +X left
const robotRoot = new THREE.Group();
scene.add(robotRoot);

// poseGroup: pivots around trunk/hip height for torso sway, crouch, pitch & roll
const poseGroup = new THREE.Group();
poseGroup.position.set(0, NOMINAL_TRUNK_Y, 0);
robotRoot.add(poseGroup);

// modelHolder: aligns MJCF/duck.js (+X forward, +Y up, -Z left) -> simulator (+Z forward, +Y up, +X left)
const modelHolder = new THREE.Group();
modelHolder.position.set(0, -NOMINAL_TRUNK_Y, 0);
modelHolder.rotation.y = -Math.PI / 2;
poseGroup.add(modelHolder);

// --- Official MicroDuck Rig Loader (ported from Pollen Robotics duck.js) ---
let duckRig = null;
let rigLoaded = false;
let rigLoadFailed = false;
let baseGroundY = 0;

function materialPropsForMesh(meshName, rgba) {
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

function setupJawPivot(rig) {
  const meshes = [];
  rig.root.traverse(o => {
    if (o.isMesh && JAW_MESH_NAMES.has(o.userData.meshName)) meshes.push(o);
  });
  if (!meshes.length) return;
  const body = meshes[0].parent;
  rig.placer.updateWorldMatrix(true, true);
  const jawMesh = meshes.find(m => m.userData.meshName === 'jaw.stl') ?? meshes[0];
  const hingeW = jawMesh.localToWorld(JAW_HINGE_LOCAL.clone());
  const axisW = new THREE.Vector3(0, 0, -1);
  const bodyQuatInv = body.getWorldQuaternion(new THREE.Quaternion()).invert();
  const hingeL = body.worldToLocal(hingeW.clone());
  const axisL = axisW.applyQuaternion(bodyQuatInv).normalize();

  const pivot = new THREE.Group();
  pivot.name = 'jaw_pivot';
  pivot.position.copy(hingeL);
  pivot.userData.jawAxis = axisL.toArray();
  body.add(pivot);
  for (const m of meshes) {
    m.position.sub(hingeL);
    pivot.add(m);
  }
  rig.jawPivot = pivot;
}

const _jawAxis = new THREE.Vector3();
function setJawOpen(rig, open) {
  if (!rig || !rig.jawPivot) return;
  _jawAxis.fromArray(rig.jawPivot.userData.jawAxis);
  rig.jawPivot.quaternion.setFromAxisAngle(_jawAxis, JAW_MAX_OPEN * clamp(open, 0, 1));
}

const _jointQuat = new THREE.Quaternion();
function setJoint(rig, name, angle) {
  if (!rig) return;
  const j = rig.joints.get(name);
  if (!j) return;
  let a = angle;
  if (j.range) a = clamp(a, j.range[0], j.range[1]);
  _jointQuat.setFromAxisAngle(j.axis, a);
  j.body.quaternion.copy(j.baseQuat).multiply(_jointQuat);
}

function computeFootCornersLocal(ankleBody, soleMeshName) {
  ankleBody.updateWorldMatrix(true, true);
  const invWorld = ankleBody.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  let found = false;

  ankleBody.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    if (soleMeshName && o.userData.meshName !== soleMeshName) return;
    const pos = o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(invWorld);
      box.expandByPoint(v);
      found = true;
    }
  });

  if (!found || box.isEmpty()) {
    return [
      new THREE.Vector3(-0.025, -0.02, -0.04),
      new THREE.Vector3(0.025, -0.02, -0.04),
      new THREE.Vector3(0.025, -0.02, 0.04),
      new THREE.Vector3(-0.025, -0.02, 0.04)
    ];
  }

  // Foot sole lies on the lowest face in world Y; project all 8 box corners to find sole footprint
  const corners = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        corners.push(new THREE.Vector3(x, y, z));
      }
    }
  }
  return corners;
}

async function loadOfficialMicroDuck() {
  if (statusEl) statusEl.textContent = '載入 Pollen Robotics 原廠 MicroDuck 3D 模型中…';
  try {
    const [kinResp, gltf] = await Promise.all([
      fetch(KINEMATICS_URL).then(r => {
        if (!r.ok) throw new Error(`kinematics.json HTTP ${r.status}`);
        return r.json();
      }),
      new GLTFLoader().loadAsync(GLB_URL)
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
      const display = toCreasedNormals(scaled, CREASE_ANGLE);
      display.scale(1e-3, 1e-3, 1e-3);
      geomByName.set(name, display);
      if (o.name && o.name !== name) geomByName.set(o.name, display);
    });

    // Build MJCF body hierarchy (exact match to official duck.js)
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
      if (b.parent && bodies.has(b.parent)) {
        bodies.get(b.parent).add(g);
      } else {
        root.add(g);
      }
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
        const spec = materialPropsForMesh(geom.mesh, rgba);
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
    setupJawPivot(rig);

    // Ground the rig cleanly at y = 0 in neutral pose
    placer.updateWorldMatrix(true, true);
    const neutralBox = new THREE.Box3().setFromObject(placer);
    baseGroundY = Number.isFinite(neutralBox.min.y) ? -neutralBox.min.y : 0;
    placer.position.y = baseGroundY;

    // Extract exact sole footprint corners in ankle body local space
    const ankleL = bodies.get('ankle_left');
    const ankleR = bodies.get('ankle_right');
    rig.ankleLeft = ankleL;
    rig.ankleRight = ankleR;
    rig.trunkBody = bodies.get('trunk_base');
    rig.leftFootCorners = ankleL ? computeFootCornersLocal(ankleL, 'sole_left.stl') : [];
    rig.rightFootCorners = ankleR ? computeFootCornersLocal(ankleR, 'sole_right.stl') : [];

    modelHolder.add(placer);
    duckRig = rig;
    rigLoaded = true;
    buildDuckPartColliders(rig);
    if (state.visionMode !== 'rgb') {
      applyVisionMode(state.visionMode);
    }
    if (statusEl) {
      statusEl.textContent = '原廠 MicroDuck 3D 模型已就緒：可使用 WASD / 方向鍵或右側控制台操作';
    }
  } catch (err) {
    rigLoadFailed = true;
    console.warn('[MicroDuck] Failed to load official GLB/kinematics:', err);
    if (statusEl) {
      statusEl.textContent = '無法連線載入原廠 MicroDuck 模型，請確認網路連線後重新整理';
    }
  }
}

loadOfficialMicroDuck();

// --- Live Floor CoM Projection & Support Polygon Overlay ---
const supportFillMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.22,
  side: THREE.DoubleSide,
  depthWrite: false
});
const supportFillGeo = new THREE.BufferGeometry();
const supportFillMesh = new THREE.Mesh(supportFillGeo, supportFillMat);
supportFillMesh.renderOrder = 1;
scene.add(supportFillMesh);

const supportOutlineMat = new THREE.LineBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.88
});
const supportOutlineGeo = new THREE.BufferGeometry();
const supportOutline = new THREE.LineLoop(supportOutlineGeo, supportOutlineMat);
supportOutline.renderOrder = 2;
scene.add(supportOutline);

const comMarkerGroup = new THREE.Group();
scene.add(comMarkerGroup);

const comDotMat = new THREE.MeshBasicMaterial({ color: 0xa9ec70, side: THREE.DoubleSide });
const comDot = new THREE.Mesh(new THREE.CircleGeometry(0.011, 24), comDotMat);
comDot.rotation.x = -Math.PI / 2;
comDot.position.y = 0.003;
comMarkerGroup.add(comDot);

const comRingMat = new THREE.MeshBasicMaterial({
  color: 0xa9ec70,
  transparent: true,
  opacity: 0.72,
  side: THREE.DoubleSide
});
const comRing = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.021, 32), comRingMat);
comRing.rotation.x = -Math.PI / 2;
comRing.position.y = 0.0035;
comMarkerGroup.add(comRing);

const comPlumbGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0.16, 0),
  new THREE.Vector3(0, 0.003, 0)
]);
const comPlumbMat = new THREE.LineDashedMaterial({
  color: 0xa9ec70,
  dashSize: 0.012,
  gapSize: 0.009,
  transparent: true,
  opacity: 0.82
});
const comPlumbLine = new THREE.Line(comPlumbGeo, comPlumbMat);
comPlumbLine.computeLineDistances();
scene.add(comPlumbLine);

// --- Glowing 3D Push Perturbation Force Arrow ---
const pushArrowGroup = new THREE.Group();
pushArrowGroup.visible = false;
scene.add(pushArrowGroup);

const pushMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 });
const pushShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 16), pushMat);
pushShaft.rotation.z = Math.PI / 2;
pushShaft.position.x = -0.1;
pushArrowGroup.add(pushShaft);

const pushCone = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 18), pushMat);
pushCone.rotation.z = -Math.PI / 2;
pushCone.position.x = -0.018;
pushArrowGroup.add(pushCone);

// --- Analytical 2-Link Leg IK Solver for Official MicroDuck ---
function solveMicroDuckLegIK(side, strideForward, liftUp, crouchM, lateralOffset, hipYawAngle, footPitchOffset, torsoPitch, torsoRoll) {
  if (!duckRig) return;

  // Target ankle position relative to hip_pitch in MJCF sagittal plane (+X forward, +Z up)
  const dx = NEUTRAL_DX + strideForward;
  const dz = -(NEUTRAL_H - crouchM - liftUp);

  const u = clamp(-dz, 0.018, L1 + L2 - 0.002);
  const w = -dx;
  const r = clamp(Math.hypot(u, w), 0.018, L1 + L2 - 0.0015);

  const beta = Math.acos(clamp(r / (2 * L1), -1, 1));
  const gamma = Math.atan2(w, u);
  // Backward-bent bird/duck knee silhouette
  const phi1 = gamma + beta;
  const phi2 = gamma - beta;

  const qHipPitch = phi1 - ALPHA1_0;
  const qKnee = qHipPitch - phi2;
  const qAnkle = -phi2 + footPitchOffset - torsoPitch * 0.85;
  const qHipRoll = clamp(Math.atan2(lateralOffset, Math.max(0.032, u)) - torsoRoll * 0.85, -0.36, 0.36);

  if (side > 0) {
    setJoint(duckRig, 'left_hip_yaw', -hipYawAngle);
    setJoint(duckRig, 'left_hip_roll', qHipRoll);
    setJoint(duckRig, 'left_hip_pitch', qHipPitch);
    setJoint(duckRig, 'left_knee', qKnee);
    setJoint(duckRig, 'left_ankle', qAnkle);
  } else {
    setJoint(duckRig, 'right_hip_yaw', -hipYawAngle);
    setJoint(duckRig, 'right_hip_roll', qHipRoll);
    setJoint(duckRig, 'right_hip_pitch', -qHipPitch);
    setJoint(duckRig, 'right_knee', -qKnee);
    setJoint(duckRig, 'right_ankle', -qAnkle);
  }
}

// --- 2D Convex Hull (Monotone Chain in XZ plane) ---
function convexHullXZ(points) {
  if (points.length <= 3) return points;
  const pts = points.slice().sort((a, b) => (a.x === b.x ? a.z - b.z : a.x - b.x));
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);

  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function signedDistToConvexPoly(px, pz, poly) {
  if (poly.length < 3) return -0.03;
  // Winding-independent: unsigned distance to nearest edge, sign from a
  // consistent-sign cross-product inside test. (Previous version assumed a
  // hull winding; in XZ the hull came out the other way, so a centred CoM
  // read negative and the margin stuck at 0% while BALANCED.)
  let minDist = Infinity;
  let sign = 0;
  let inside = true;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len = Math.hypot(ex, ez) || 1e-6;
    const cross = (ex * (pz - a.z) - ez * (px - a.x)) / len;
    if (Math.abs(cross) < minDist) minDist = Math.abs(cross);
    const s = Math.sign(cross);
    if (s !== 0) {
      if (sign === 0) sign = s;
      else if (s !== sign) inside = false;
    }
  }
  return inside ? minDist : -minDist;
}

const tmpVec = new THREE.Vector3();
const tmpCom = new THREE.Vector3();
let marginSmooth = 60;

function updateSupportAndCoM(leftStance, rightStance) {
  if (!duckRig) return 100;

  robotRoot.updateMatrixWorld(true);

  const rawPts = [];
  const collectFoot = (ankleBody, corners) => {
    if (!ankleBody || !corners.length) return;
    for (const lc of corners) {
      tmpVec.copy(lc);
      ankleBody.localToWorld(tmpVec);
      rawPts.push({ x: tmpVec.x, z: tmpVec.z });
    }
  };

  if (leftStance) collectFoot(duckRig.ankleLeft, duckRig.leftFootCorners);
  if (rightStance) collectFoot(duckRig.ankleRight, duckRig.rightFootCorners);
  if (rawPts.length === 0) {
    collectFoot(duckRig.ankleLeft, duckRig.leftFootCorners);
    collectFoot(duckRig.ankleRight, duckRig.rightFootCorners);
  }

  const hull = convexHullXZ(rawPts);
  if (hull.length >= 3) {
    const outlinePos = new Float32Array(hull.length * 3);
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < hull.length; i++) {
      outlinePos[i * 3] = hull[i].x;
      outlinePos[i * 3 + 1] = 0.0022;
      outlinePos[i * 3 + 2] = hull[i].z;
      cx += hull[i].x;
      cz += hull[i].z;
    }
    cx /= hull.length;
    cz /= hull.length;
    supportOutlineGeo.setAttribute('position', new THREE.BufferAttribute(outlinePos, 3));

    const fillPos = new Float32Array(hull.length * 9);
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      const base = i * 9;
      fillPos[base] = cx;
      fillPos[base + 1] = 0.0018;
      fillPos[base + 2] = cz;
      fillPos[base + 3] = a.x;
      fillPos[base + 4] = 0.0018;
      fillPos[base + 5] = a.z;
      fillPos[base + 6] = b.x;
      fillPos[base + 7] = 0.0018;
      fillPos[base + 8] = b.z;
    }
    supportFillGeo.setAttribute('position', new THREE.BufferAttribute(fillPos, 3));
  }

  // World-space CoM (MJCF trunk_base local: +X forward, +Z up). Trunk origin
  // sits at the toe edge of the sole footprint (world z 0 vs sole z
  // -0.052..+0.002 from kinematics.json + GLB sole bounds), so a forward
  // bias put the CoM projection permanently outside the support polygon
  // and the margin stuck at 0%. Centre it over the feet instead.
  tmpCom.set(-0.025, 0, 0.025);
  if (duckRig.trunkBody) {
    duckRig.trunkBody.localToWorld(tmpCom);
  } else {
    tmpCom.set(state.posX, NOMINAL_TRUNK_Y, state.posZ);
  }

  comMarkerGroup.position.set(tmpCom.x, 0, tmpCom.z);
  const plumbPos = comPlumbGeo.attributes.position;
  plumbPos.setXYZ(0, tmpCom.x, tmpCom.y, tmpCom.z);
  plumbPos.setXYZ(1, tmpCom.x, 0.003, tmpCom.z);
  plumbPos.needsUpdate = true;
  comPlumbLine.computeLineDistances();

  const signedDist = signedDistToConvexPoly(tmpCom.x, tmpCom.z, hull);
  const rawMargin = clamp((signedDist / 0.032) * 100, 0, 100);
  // Low-pass: single-support phases legitimately dip toward 0 while
  // walking; smoothing keeps the readout legible instead of flickering.
  marginSmooth += (rawMargin - marginSmooth) * 0.12;
  const marginPct = clamp(Math.round(marginSmooth), 0, 100);

  const colorHex = marginPct > 45 ? 0xa9ec70 : marginPct > 15 ? 0xf59e0b : 0xf87171;
  const polyHex = marginPct > 45 ? 0x38bdf8 : marginPct > 15 ? 0xf59e0b : 0xf87171;
  comDotMat.color.setHex(colorHex);
  comRingMat.color.setHex(colorHex);
  comPlumbMat.color.setHex(colorHex);
  supportFillMat.color.setHex(polyHex);
  supportOutlineMat.color.setHex(polyHex);

  return marginPct;
}

// --- Simulation, Gait, Emote & Perturbation State ---
const state = {
  posX: 0,
  posZ: 0,
  yaw: 0,
  vxSlider: 0,
  wzSlider: 0,
  freq: 2.2,
  crouchCm: 0,
  headPitchDeg: 0,
  headYawDeg: 0,
  gaitPhase: 0,
  marchMode: false,
  emote: null,
  emoteTimer: 0,
  // Spring-damper push perturbation state
  distRoll: 0,
  distRollVel: 0,
  distPitch: 0,
  distPitchVel: 0,
  distLat: 0,
  distLatVel: 0,
  pushTimer: 0,
  pushDir: 1,
  recoveryTimer: 0,
  // Camera view mode
  camMode: 'follow',
  camAnim: null,
  visionMode: 'rgb'
};

// --- Isaac Lab Vision / Semantic Segmentation / Depth Render Modes ---
const SEMANTIC_COLORS = {
  head: 0xf59e0b,
  torso: 0x38bdf8,
  left_leg: 0xa9ec70,
  right_leg: 0xa855f7,
  feet: 0xec4899,
  ball: 0xef4444,
  obstacle: 0x22d3ee,
  floor: 0x1e293b
};
const PART_PALETTE = [
  0x38bdf8, 0xf59e0b, 0xa9ec70, 0xa855f7, 0xec4899,
  0x22d3ee, 0xf97316, 0x84cc16, 0x6366f1, 0xef4444,
  0x14b8a6, 0xeab308, 0xf43f5e, 0x60a5fa
];
const semanticMatCache = new Map();
const partMatCache = new Map();
// Custom linear-depth shader: MeshDepthMaterial maps the nonlinear depth
// buffer, and with camera near=0.01 everything past ~0.3 m saturates to
// black. Linear view-space depth normalised to the current camera distance
// (uniforms updated per frame) keeps near=bright / far=dark readable.
const depthOverrideMat = new THREE.ShaderMaterial({
  uniforms: { uNear: { value: 0.35 }, uFar: { value: 1.8 } },
  vertexShader: `
    varying float vViewZ;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vViewZ = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uNear;
    uniform float uFar;
    varying float vViewZ;
    void main() {
      float t = clamp((vViewZ - uNear) / max(uFar - uNear, 0.001), 0.0, 1.0);
      float b = pow(1.0 - t, 1.35);
      vec3 farCol = vec3(0.02, 0.05, 0.12);
      vec3 midCol = vec3(0.10, 0.45, 0.85);
      vec3 nearCol = vec3(1.0, 0.98, 0.90);
      vec3 col = b < 0.5 ? mix(farCol, midCol, b * 2.0) : mix(midCol, nearCol, (b - 0.5) * 2.0);
      gl_FragColor = vec4(col, 1.0);
    }`
});
const segLegendEl = $('seg-legend');

function getSemanticMat(cls) {
  if (!semanticMatCache.has(cls)) {
    semanticMatCache.set(cls, new THREE.MeshBasicMaterial({ color: SEMANTIC_COLORS[cls] ?? 0x64748b }));
  }
  return semanticMatCache.get(cls);
}

function getPartMat(idx) {
  const k = idx % PART_PALETTE.length;
  if (!partMatCache.has(k)) {
    partMatCache.set(k, new THREE.MeshBasicMaterial({ color: PART_PALETTE[k] }));
  }
  return partMatCache.get(k);
}

function classifyMicroDuckMesh(mesh) {
  if (mesh.userData.semClass) return mesh.userData.semClass;
  const names = [];
  let cur = mesh;
  while (cur) {
    if (cur.name) names.push(cur.name.toLowerCase());
    if (cur.userData?.meshName) names.push(String(cur.userData.meshName).toLowerCase());
    cur = cur.parent;
  }
  const full = names.join(' ');
  if (full.includes('sole') || full.includes('foot') || full.includes('ankle')) return 'feet';
  if (full.includes('head') || full.includes('neck') || full.includes('jaw') || full.includes('beak') || full.includes('eye') || full.includes('lens') || full.includes('antenna')) return 'head';
  if (full.includes('left')) return 'left_leg';
  if (full.includes('right')) return 'right_leg';
  return 'torso';
}

function applyVisionMode(mode) {
  state.visionMode = mode;
  document.querySelectorAll('.vision-preset').forEach(b => {
    b.classList.toggle('is-active', b.dataset.vision === mode);
  });
  if (segLegendEl) segLegendEl.hidden = mode !== 'semantic';

  if (mode === 'depth') {
    scene.overrideMaterial = depthOverrideMat;
    scene.background = new THREE.Color(0x000000);
    scene.fog = null;
    return;
  }

  scene.overrideMaterial = null;
  if (mode === 'rgb') {
    scene.background = new THREE.Color(0x0b121b);
    scene.fog = new THREE.FogExp2(0x0b121b, 0.24);
  } else {
    scene.background = new THREE.Color(0x050911);
    scene.fog = null;
  }

  let partIdx = 0;
  const bodyIndexMap = new Map();
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    if (obj === originRing || obj.parent === pushArrowGroup) return;
    if (!obj.userData._rgbMat) obj.userData._rgbMat = obj.material;
    if (mode === 'rgb') {
      obj.material = obj.userData._rgbMat;
    } else if (mode === 'semantic') {
      obj.material = getSemanticMat(classifyMicroDuckMesh(obj));
    } else if (mode === 'part') {
      const key = obj.parent?.name || obj.uuid;
      if (!bodyIndexMap.has(key)) bodyIndexMap.set(key, partIdx++);
      obj.material = obj.userData.semClass === 'floor'
        ? getSemanticMat('floor')
        : getPartMat(bodyIndexMap.get(key));
    }
  });
}

document.querySelectorAll('.vision-preset').forEach(btn => {
  btn.addEventListener('click', () => applyVisionMode(btn.dataset.vision));
});

const heldKeys = new Set();
const heldDirs = new Set();

function syncSliderOutputs() {
  speedVal.textContent = `${state.vxSlider.toFixed(2)} m/s`;
  turnVal.textContent = `${state.wzSlider.toFixed(2)} rad/s`;
  freqVal.textContent = `${state.freq.toFixed(1)} Hz`;
  crouchVal.textContent = `${state.crouchCm.toFixed(1)} cm`;
  headPitchVal.textContent = `${Math.round(state.headPitchDeg)}°`;
  headYawVal.textContent = `${Math.round(state.headYawDeg)}°`;
}

speedSlider.oninput = () => {
  state.vxSlider = +speedSlider.value;
  syncSliderOutputs();
};
turnSlider.oninput = () => {
  state.wzSlider = +turnSlider.value;
  syncSliderOutputs();
};
freqSlider.oninput = () => {
  state.freq = +freqSlider.value;
  syncSliderOutputs();
};
crouchSlider.oninput = () => {
  state.crouchCm = +crouchSlider.value;
  syncSliderOutputs();
};
headPitchSlider.oninput = () => {
  state.headPitchDeg = +headPitchSlider.value;
  syncSliderOutputs();
};
headYawSlider.oninput = () => {
  state.headYawDeg = +headYawSlider.value;
  syncSliderOutputs();
};

// --- Camera Presets (framed for real ~28 cm MicroDuck) ---
function getCameraPresetTarget(mode) {
  const rx = state.posX;
  const rz = state.posZ;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  if (mode === 'front') {
    return {
      pos: new THREE.Vector3(rx + sinY * 0.48, 0.21, rz + cosY * 0.48),
      target: new THREE.Vector3(rx, 0.145, rz)
    };
  }
  if (mode === 'side') {
    return {
      pos: new THREE.Vector3(rx + cosY * 0.52, 0.2, rz - sinY * 0.52),
      target: new THREE.Vector3(rx, 0.14, rz)
    };
  }
  if (mode === 'iso') {
    return {
      pos: new THREE.Vector3(rx + 0.52, 0.36, rz + 0.62),
      target: new THREE.Vector3(rx, 0.14, rz)
    };
  }
  return {
    pos: new THREE.Vector3(rx + 0.52, 0.36, rz + 0.62),
    target: new THREE.Vector3(rx, 0.14, rz)
  };
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.view;
    state.camMode = mode;
    document.querySelectorAll('.cam-preset').forEach(b => b.classList.toggle('is-active', b === btn));
    const goal = getCameraPresetTarget(mode);
    state.camAnim = {
      startPos: camera.position.clone(),
      endPos: goal.pos,
      startTarget: orbit.target.clone(),
      endTarget: goal.target,
      t: 0
    };
  });
});

orbit.addEventListener('start', () => {
  state.camAnim = null;
});

// --- Keyboard & On-screen D-Pad ---
function updateDpadHighlight() {
  const activeForward = heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldDirs.has('forward');
  const activeBackward = heldKeys.has('KeyS') || heldKeys.has('ArrowDown') || heldDirs.has('backward');
  const activeLeft = heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') || heldDirs.has('left');
  const activeRight = heldKeys.has('KeyD') || heldKeys.has('ArrowRight') || heldDirs.has('right');

  document.querySelectorAll('.dpad-btn').forEach(btn => {
    const dir = btn.dataset.dir;
    const pressed =
      (dir === 'forward' && activeForward) ||
      (dir === 'backward' && activeBackward) ||
      (dir === 'left' && activeLeft) ||
      (dir === 'right' && activeRight);
    btn.classList.toggle('is-pressed', pressed);
  });
}

// Normalise by e.code, falling back to e.key (some synthetic/automation
// key events carry key only, code empty — W then appeared dead).
const KEY_ALIASES = {
  w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight'
};
function normaliseKey(e) {
  if (e.code && KEY_ALIASES[Object.keys(KEY_ALIASES).find(k => KEY_ALIASES[k] === e.code)]) return e.code;
  return KEY_ALIASES[(e.key || '').toLowerCase()] || KEY_ALIASES[e.key] || null;
}

window.addEventListener('keydown', e => {
  const tag = e.target && e.target.tagName;
  const type = e.target && e.target.type;
  // Only text entry blocks driving keys; a focused range slider must not
  // swallow WASD/arrows (that made W look dead after touching a slider).
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && type !== 'range')) return;
  const code = normaliseKey(e);
  if (code) {
    e.preventDefault();
    heldKeys.add(code);
    updateDpadHighlight();
  } else if (e.code === 'Space' || e.key === ' ') {
    if (tag === 'BUTTON') return; // let focused buttons keep Space
    e.preventDefault();
    stopMotion();
  }
});

window.addEventListener('keyup', e => {
  const code = normaliseKey(e);
  if (code) heldKeys.delete(code);
  updateDpadHighlight();
});

window.addEventListener('blur', () => {
  heldKeys.clear();
  heldDirs.clear();
  updateDpadHighlight();
});

function stopMotion() {
  state.vxSlider = 0;
  state.wzSlider = 0;
  state.marchMode = false;
  state.emote = null;
  state.emoteTimer = 0;
  speedSlider.value = '0';
  turnSlider.value = '0';
  syncSliderOutputs();
  syncEmoteButtons();
  statusEl.textContent = '已停止移動，恢復雙足靜態平衡';
}

document.querySelectorAll('.dpad-btn').forEach(btn => {
  const dir = btn.dataset.dir;
  if (dir === 'stop') {
    btn.addEventListener('click', stopMotion);
    return;
  }
  const press = e => {
    e.preventDefault();
    // Capture so a slight pointer drift doesn't fire pointerleave and
    // cancel the hold mid-press.
    try { btn.setPointerCapture(e.pointerId); } catch (_) { /* mouse fallback below */ }
    heldDirs.add(dir);
    updateDpadHighlight();
  };
  const release = () => {
    heldDirs.delete(dir);
    updateDpadHighlight();
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('mousedown', press);
  btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', release);
  btn.addEventListener('contextmenu', e => e.preventDefault());
});

// --- Emotes ---
function syncEmoteButtons() {
  document.querySelectorAll('.emote-btn').forEach(btn => {
    const em = btn.dataset.emote;
    const active = (em === 'march' && state.marchMode) || (state.emote === em && state.emoteTimer > 0);
    btn.classList.toggle('is-active', active);
  });
  if (toggleMarchBtn) {
    toggleMarchBtn.textContent = state.marchMode ? '停止踏步' : '原地踏步';
  }
}

function triggerEmote(emote) {
  if (emote === 'march') {
    state.marchMode = !state.marchMode;
    state.emote = null;
    state.emoteTimer = 0;
    statusEl.textContent = state.marchMode ? '原地踏步中：觀察原廠 MicroDuck 單雙腳支撐多邊形切換' : '已停止原地踏步';
  } else if (emote === 'greet') {
    state.emote = 'greet';
    state.emoteTimer = 2.4;
    statusEl.textContent = 'MicroDuck 正在打招呼！（頸部點頭＋鳥喙開合嘎嘎叫）';
  } else if (emote === 'happy') {
    state.emote = 'happy';
    state.emoteTimer = 2.6;
    statusEl.textContent = 'MicroDuck 開心搖頭晃腦＋張嘴鳴叫中！';
  } else if (emote === 'crouch') {
    state.emote = 'crouch';
    state.emoteTimer = 2.4;
    statusEl.textContent = 'MicroDuck 蹲下降低質心高度，提升抗干擾穩定性';
  }
  syncEmoteButtons();
}

document.querySelectorAll('.emote-btn').forEach(btn => {
  btn.addEventListener('click', () => triggerEmote(btn.dataset.emote));
});

if (toggleMarchBtn) {
  toggleMarchBtn.addEventListener('click', () => triggerEmote('march'));
}

// --- Push Perturbation ("推一下測試平衡") ---
$('push').onclick = () => {
  state.pushDir = -state.pushDir;
  state.distRollVel += state.pushDir * 3.8;
  state.distLatVel += state.pushDir * 0.30;
  state.distPitchVel += (Math.random() - 0.5) * 1.2;
  state.pushTimer = 0.78;
  state.recoveryTimer = 0.72;
  statusEl.textContent = `施加${state.pushDir > 0 ? '左側' : '右側'}脈衝推力！彈簧阻尼平衡器正在吸收衝擊…`;
};

$('reset').onclick = () => {
  ballState.x = BALL_HOME.x; ballState.z = BALL_HOME.z;
  ballState.vx = 0; ballState.vz = 0; ballState.touched = false;
  targetBall.position.set(ballState.x, BALL_R, ballState.z);
  targetBall.rotation.set(0, 0, 0);
  for (const c of coneStates) {
    c.x = c.home.x; c.z = c.home.z; c.vx = 0; c.vz = 0; c.touched = false;
    c.mesh.position.set(c.x, 0.09, c.z); c.mesh.rotation.set(0, 0, 0);
    c.band.position.set(c.x, 0.085, c.z); c.band.rotation.set(0, 0, 0);
  }
  state.posX = 0;
  state.posZ = 0;
  state.yaw = 0;
  state.vxSlider = 0;
  state.wzSlider = 0;
  state.crouchCm = 0;
  state.headPitchDeg = 0;
  state.headYawDeg = 0;
  state.marchMode = false;
  state.emote = null;
  state.emoteTimer = 0;
  state.distRoll = 0;
  state.distRollVel = 0;
  state.distPitch = 0;
  state.distPitchVel = 0;
  state.distLat = 0;
  state.distLatVel = 0;
  state.pushTimer = 0;
  state.recoveryTimer = 0;
  speedSlider.value = '0';
  turnSlider.value = '0';
  crouchSlider.value = '0';
  headPitchSlider.value = '0';
  headYawSlider.value = '0';
  syncSliderOutputs();
  syncEmoteButtons();
  statusEl.textContent = '已重置 MicroDuck 位置與所有平衡狀態';
};

// --- Resize Handler ---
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

// --- Main Physics, Gait & Render Loop ---
let prev = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;
let lastDomUpdate = 0;

function animate(now) {
  const dt = prev ? Math.min(0.04, (now - prev) / 1000) : 0.016;
  prev = now;

  // Combine slider + keyboard/D-pad commands
  let cmdVx = state.vxSlider;
  let cmdWz = state.wzSlider;
  if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldDirs.has('forward')) cmdVx = 0.28;
  if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') || heldDirs.has('backward')) cmdVx = -0.22;
  if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') || heldDirs.has('left')) cmdWz = 1.25;
  if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') || heldDirs.has('right')) cmdWz = -1.25;

  // Spring-damper push perturbation recovery dynamics
  const rollAcc = -56 * state.distRoll - 8.2 * state.distRollVel;
  const pitchAcc = -60 * state.distPitch - 8.8 * state.distPitchVel;
  const latAcc = -48 * state.distLat - 7.8 * state.distLatVel;
  state.distRollVel += rollAcc * dt;
  state.distRoll += state.distRollVel * dt;
  state.distPitchVel += pitchAcc * dt;
  state.distPitch += state.distPitchVel * dt;
  state.distLatVel += latAcc * dt;
  state.distLat += state.distLatVel * dt;

  if (state.pushTimer > 0) state.pushTimer = Math.max(0, state.pushTimer - dt);
  if (state.recoveryTimer > 0) state.recoveryTimer = Math.max(0, state.recoveryTimer - dt);

  // Emote timer
  if (state.emoteTimer > 0) {
    state.emoteTimer = Math.max(0, state.emoteTimer - dt);
    if (state.emoteTimer === 0) {
      state.emote = null;
      syncEmoteButtons();
    }
  }

  // Integrate robot world pose (keep within studio arena [-1.6, 1.6])
  state.yaw += cmdWz * dt;
  const duckVx = Math.sin(state.yaw) * cmdVx;
  const duckVz = Math.cos(state.yaw) * cmdVx;
  state.posX = clamp(state.posX + duckVx * dt, -1.6, 1.6);
  state.posZ = clamp(state.posZ + duckVz * dt, -1.6, 1.6);

  // --- Ball physics + duck/ball collision (no clip-through) ---
  // Integrate ball with rolling friction, bounce off arena walls and the cone.
  ballState.x += ballState.vx * dt;
  ballState.z += ballState.vz * dt;
  const friction = Math.exp(-1.6 * dt);
  ballState.vx *= friction;
  ballState.vz *= friction;
  if (Math.hypot(ballState.vx, ballState.vz) < 0.004) { ballState.vx = 0; ballState.vz = 0; }
  const ARENA = 1.6;
  if (ballState.x < -ARENA + BALL_R) { ballState.x = -ARENA + BALL_R; ballState.vx = Math.abs(ballState.vx) * 0.55; }
  if (ballState.x > ARENA - BALL_R) { ballState.x = ARENA - BALL_R; ballState.vx = -Math.abs(ballState.vx) * 0.55; }
  if (ballState.z < -ARENA + BALL_R) { ballState.z = -ARENA + BALL_R; ballState.vz = Math.abs(ballState.vz) * 0.55; }
  if (ballState.z > ARENA - BALL_R) { ballState.z = ARENA - BALL_R; ballState.vz = -Math.abs(ballState.vz) * 0.55; }
  // --- Cone physics: heavy props (mass 6x ball), high sliding friction ---
  for (const c of coneStates) {
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    const coneFriction = Math.exp(-4.5 * dt); // sliding >> ball rolling (1.6)
    c.vx *= coneFriction;
    c.vz *= coneFriction;
    if (Math.hypot(c.vx, c.vz) < 0.01) { c.vx = 0; c.vz = 0; }
    // Walls: heavy cone thuds to a stop, no bounce.
    if (c.x < -ARENA + CONE_R) { c.x = -ARENA + CONE_R; c.vx = Math.max(0, c.vx); }
    if (c.x > ARENA - CONE_R) { c.x = ARENA - CONE_R; c.vx = Math.min(0, c.vx); }
    if (c.z < -ARENA + CONE_R) { c.z = -ARENA + CONE_R; c.vz = Math.max(0, c.vz); }
    if (c.z > ARENA - CONE_R) { c.z = ARENA - CONE_R; c.vz = Math.min(0, c.vz); }
  }
  // Cone vs cone: equal mass, split overlap, damped velocity exchange.
  {
    const [a, b] = coneStates;
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz), minD = CONE_R * 2;
    if (d > 1e-6 && d < minD) {
      const nx = dx / d, nz = dz / d, push = (minD - d) / 2;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel < 0) {
        const imp = -rel * 0.6; // inelastic-ish shove
        a.vx -= imp * nx; a.vz -= imp * nz;
        b.vx += imp * nx; b.vz += imp * nz;
      }
    }
  }
  // Ball vs cones: light ball bounces off, heavy cone barely budges
  // (impulse scaled by mass ratio ball/cone = 1/6).
  for (const c of coneStates) {
    const dx = ballState.x - c.x, dz = ballState.z - c.z;
    const d = Math.hypot(dx, dz), minD = BALL_R + CONE_R;
    if (d > 1e-6 && d < minD) {
      const nx = dx / d, nz = dz / d;
      ballState.x = c.x + nx * minD;
      ballState.z = c.z + nz * minD;
      const vn = ballState.vx * nx + ballState.vz * nz;
      if (vn < 0) {
        ballState.vx -= 1.55 * vn * nx; ballState.vz -= 1.55 * vn * nz;
        c.vx += (-vn) * (BALL_MASS / CONE_MASS) * nx;
        c.vz += (-vn) * (BALL_MASS / CONE_MASS) * nz;
      }
    }
  }
  // Duck vs cones: duck can shove a cone, but mass resists — cone takes
  // only ~1/5 of the overlap and ~1/5 of duck speed, duck is pushed back
  // the rest, so it creeps instead of kicking away like the ball.
  for (const c of coneStates) {
    for (let iter = 0; iter < 2; iter++) {
      const hit = duckContact(c.x, c.z, CONE_R);
      if (!hit) break;
      const { nx, nz, overlap } = hit;
      c.x = clamp(c.x + nx * overlap * 0.18, -ARENA + CONE_R, ARENA - CONE_R);
      c.z = clamp(c.z + nz * overlap * 0.18, -ARENA + CONE_R, ARENA - CONE_R);
      state.posX = clamp(state.posX - nx * overlap * 0.82, -ARENA, ARENA);
      state.posZ = clamp(state.posZ - nz * overlap * 0.82, -ARENA, ARENA);
      const approach = duckVx * nx + duckVz * nz;
      const coneVn = c.vx * nx + c.vz * nz;
      const targetVn = Math.max(coneVn, approach * 0.18); // no kick nudge
      c.vx += (targetVn - coneVn) * nx;
      c.vz += (targetVn - coneVn) * nz;
      if (!c.touched) {
        c.touched = true;
        statusEl.textContent = '鴨子推到三角錐了！錐比球重很多，只能慢慢推、推不遠（質量大 → 慣性大、滑動摩擦大）';
      }
    }
    // Sync meshes + slight lean while sliding (heavy drag look).
    c.mesh.position.set(c.x, 0.09, c.z);
    c.band.position.set(c.x, 0.085, c.z);
    const leanX = clamp(c.vz * 0.35, -0.12, 0.12);
    const leanZ = clamp(-c.vx * 0.35, -0.12, 0.12);
    c.mesh.rotation.x += (leanX - c.mesh.rotation.x) * Math.min(1, dt * 10);
    c.mesh.rotation.z += (leanZ - c.mesh.rotation.z) * Math.min(1, dt * 10);
    c.band.rotation.copy(c.mesh.rotation);
  }
  // Duck (circle) vs ball (circle): push ball out along contact normal and
  // impart the duck's approach velocity so it rolls away; if the ball is
  // pinned against a wall, push the duck back instead so neither penetrates.
  for (let iter = 0; iter < 2; iter++) {
    const hit = duckContact(ballState.x, ballState.z, BALL_R);
    if (!hit) break;
    const { nx, nz, overlap } = hit;
    ballState.x = clamp(ballState.x + nx * overlap, -ARENA + BALL_R, ARENA - BALL_R);
    ballState.z = clamp(ballState.z + nz * overlap, -ARENA + BALL_R, ARENA - BALL_R);
    // Kick: ball leaves at least as fast as the duck approaches, plus a nudge.
    const approach = duckVx * nx + duckVz * nz;
    const ballVn = ballState.vx * nx + ballState.vz * nz;
    const targetVn = Math.max(ballVn, approach) + 0.12;
    ballState.vx += (targetVn - ballVn) * nx;
    ballState.vz += (targetVn - ballVn) * nz;
    if (!ballState.touched) {
      ballState.touched = true;
      statusEl.textContent = '鴨子踢到球了！球會被推著滾、撞牆反彈（重置可把球放回原位）';
    }
    // Still overlapping (ball pinned): move duck out of penetration.
    const hit2 = duckContact(ballState.x, ballState.z, BALL_R);
    if (hit2) { // ball pinned: move duck back out of penetration
      state.posX = clamp(state.posX - hit2.nx * hit2.overlap, -ARENA, ARENA);
      state.posZ = clamp(state.posZ - hit2.nz * hit2.overlap, -ARENA, ARENA);
    }
  }
  targetBall.position.set(ballState.x, BALL_R, ballState.z);
  // Rolling rotation: axis = up x velocity, angle = distance / r.
  const ballSpeed = Math.hypot(ballState.vx, ballState.vz);
  if (ballSpeed > 1e-4) {
    const axis = new THREE.Vector3(ballState.vz / ballSpeed, 0, -ballState.vx / ballSpeed);
    targetBall.rotateOnWorldAxis(axis, (ballSpeed * dt) / BALL_R);
  }

  robotRoot.position.set(state.posX, 0, state.posZ);
  syncColliders();
  robotRoot.rotation.y = state.yaw;

  // Determine walking intensity
  const speedMag = Math.hypot(cmdVx, cmdWz * 0.22);
  const isStepping = speedMag > 0.02 || state.marchMode || state.recoveryTimer > 0.05;
  const stepBlend = isStepping ? 1 : 0;

  if (isStepping) {
    state.gaitPhase = (state.gaitPhase + dt * state.freq * Math.PI * 2) % (Math.PI * 2);
  } else {
    const diff = Math.atan2(Math.sin(-state.gaitPhase), Math.cos(-state.gaitPhase));
    state.gaitPhase += diff * Math.min(1, dt * 8);
  }

  const phL = state.gaitPhase;
  const phR = (state.gaitPhase + Math.PI) % (Math.PI * 2);

  // Swing trajectories (half-sine lift during [0, pi], planted during [pi, 2pi])
  const swingL = isStepping && Math.sin(phL) > 0 ? Math.sin(phL) : 0;
  const swingR = isStepping && Math.sin(phR) > 0 ? Math.sin(phR) : 0;

  const liftAmp = state.marchMode ? 0.022 : clamp(0.014 + speedMag * 0.022, 0.012, 0.024);
  const liftL = swingL * liftAmp;
  const liftR = swingR * liftAmp;

  const strideForwardAmp = clamp(cmdVx / (state.freq * 4.5), -0.026, 0.03);
  const strideL = -Math.cos(phL) * strideForwardAmp * stepBlend;
  const strideR = -Math.cos(phR) * strideForwardAmp * stepBlend;

  // Lateral CoM sway toward stance foot + crouch + bounce
  const swayTarget = isStepping ? -Math.sin(phL) * 0.013 : 0;
  const emoteCrouch = state.emote === 'crouch' ? 0.024 * Math.sin((state.emoteTimer / 2.4) * Math.PI) : 0;
  const emoteBounce =
    state.emote === 'happy'
      ? Math.abs(Math.sin(now * 0.012)) * 0.007
      : state.emote === 'greet'
        ? Math.sin(now * 0.008) * 0.004
        : 0;

  const crouchM = clamp(state.crouchCm * 0.01 + emoteCrouch - emoteBounce, -0.008, 0.032);
  const gaitBob = isStepping ? Math.abs(Math.sin(phL)) * 0.004 : 0;

  const pelvisX = swayTarget + state.distLat;
  const pelvisRoll = (isStepping ? -Math.sin(phL) * 0.075 : 0) + state.distRoll;
  const pelvisPitch = clamp(cmdVx * 0.22, -0.1, 0.14) + state.distPitch;

  poseGroup.position.set(pelvisX, NOMINAL_TRUNK_Y - crouchM + gaitBob, 0);
  poseGroup.rotation.set(pelvisPitch, 0, pelvisRoll);

  // Protective lateral foot spread during push recovery
  const recSpread = state.recoveryTimer > 0 ? Math.sin((state.recoveryTimer / 0.72) * Math.PI) * 0.014 : 0;
  const latL = (state.pushDir > 0 ? recSpread : 0) - pelvisX;
  const latR = -(state.pushDir < 0 ? recSpread : 0) - pelvisX;

  const leftYaw = cmdWz * 0.14 * Math.sin(phL) * stepBlend;
  const rightYaw = cmdWz * 0.14 * Math.sin(phR) * stepBlend;

  if (duckRig) {
    solveMicroDuckLegIK(1, strideL, liftL, crouchM - gaitBob, latL, leftYaw, -swingL * 0.18, pelvisPitch, pelvisRoll);
    solveMicroDuckLegIK(-1, strideR, liftR, crouchM - gaitBob, latR, rightYaw, -swingR * 0.18, pelvisPitch, pelvisRoll);

    // Expressive Neck, Head & Articulated Beak
    // Note: in official kinematics.json, neck_pitch (+) leans back, head_pitch (+) nods nose down,
    // head_yaw (+) turns left, head_roll (+) tilts top of head left.
    let neckP = 0.08;
    let headP = degToRad(state.headPitchDeg) - pelvisPitch * 0.5;
    // Slider sign negated (2027-01-01 David: 偏航方向反了) so dragging the
    // slider right turns the head the way the user expects on screen.
    let headY = -degToRad(state.headYawDeg) + clamp(cmdWz * 0.28, -0.45, 0.45);
    let headR = -pelvisRoll * 0.7;
    let jawOpen = 0;

    if (state.emote === 'greet') {
      const t = now * 0.009;
      neckP += Math.sin(t) * 0.22;
      headP += Math.sin(t) * 0.26;
      headY += Math.sin(t * 0.65) * 0.24;
      headR += Math.cos(t) * 0.18;
      jawOpen = Math.max(0, Math.sin(t * 1.8));
    } else if (state.emote === 'happy') {
      const t = now * 0.013;
      neckP += Math.cos(t * 0.8) * 0.16;
      headY += Math.sin(t) * 0.52;
      headR += Math.cos(t) * 0.26;
      jawOpen = 0.3 + Math.max(0, Math.sin(t * 2.1)) * 0.65;
    } else if (state.emote === 'crouch') {
      neckP += 0.34;
      headP += 0.12;
      jawOpen = 0.12;
    } else {
      // Subtle organic idle breathing
      neckP += Math.sin(now * 0.0022) * 0.035;
      headP += Math.sin(now * 0.0018) * 0.03;
      headR += isStepping ? Math.sin(phL) * 0.06 : 0;
    }

    setJoint(duckRig, 'neck_pitch', neckP);
    setJoint(duckRig, 'head_pitch', headP);
    setJoint(duckRig, 'head_yaw', headY);
    setJoint(duckRig, 'head_roll', headR);
    setJawOpen(duckRig, jawOpen);
  }

  // Visible 3D Push Perturbation Force Arrow
  if (state.pushTimer > 0) {
    pushArrowGroup.visible = true;
    const alpha = clamp(state.pushTimer / 0.78, 0, 1);
    pushMat.opacity = alpha;
    const worldSide = new THREE.Vector3(state.pushDir, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw);
    pushArrowGroup.position.set(
      state.posX - worldSide.x * 0.075,
      NOMINAL_TRUNK_Y - crouchM + 0.04,
      state.posZ - worldSide.z * 0.075
    );
    pushArrowGroup.rotation.y = state.yaw + (state.pushDir > 0 ? 0 : Math.PI);
  } else {
    pushArrowGroup.visible = false;
  }

  // Update Floor CoM Projection & Support Polygon
  const leftStance = liftL < 0.004;
  const rightStance = liftR < 0.004;
  const marginPct = updateSupportAndCoM(leftStance, rightStance);

  // Camera follow, head POV, or preset transition
  if (state.camMode === 'head') {
    state.camAnim = null;
    const headPitchRad = (state.headPitchDeg * Math.PI) / 180;
    const headYawRad = -(state.headYawDeg * Math.PI) / 180; // match negated slider sign above
    const totalYaw = state.yaw + headYawRad;
    const eyeY = NOMINAL_TRUNK_Y - crouchM + 0.145;
    // Duck-eye view must look DOWN at the ground ahead: the ball sits 46 deg
    // below the eye axis, so the old near-horizontal aim (7 deg down) with
    // the 36 deg studio FOV framed only dark background/horizon. Base tilt
    // ~29 deg down + wide POV FOV (below) puts ball, cone and floor in frame.
    const tilt = headPitchRad + 0.50;
    const fwdX = Math.sin(totalYaw) * Math.cos(tilt);
    const fwdY = -Math.sin(tilt);
    const fwdZ = Math.cos(totalYaw) * Math.cos(tilt);
    camera.position.set(state.posX + Math.sin(totalYaw) * 0.14, eyeY, state.posZ + Math.cos(totalYaw) * 0.14); // ahead of beak, not inside head mesh
    orbit.target.set(camera.position.x + fwdX * 0.45, Math.max(0.02, eyeY + fwdY * 0.45), camera.position.z + fwdZ * 0.45);
    headlamp.intensity = 1.6;
    headlamp.position.copy(camera.position).y += 0.03;
    renderer.toneMappingExposure = 1.5;
    if (scene.fog) scene.fog.density = 0.10;
  } else if (state.camAnim) {
    state.camAnim.t = Math.min(1, state.camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - state.camAnim.t, 3);
    camera.position.lerpVectors(state.camAnim.startPos, state.camAnim.endPos, ease);
    orbit.target.lerpVectors(state.camAnim.startTarget, state.camAnim.endTarget, ease);
    if (state.camAnim.t >= 1) state.camAnim = null;
  } else if (state.camMode === 'follow') {
    const desiredTarget = new THREE.Vector3(state.posX, 0.14, state.posZ);
    const delta = desiredTarget.clone().sub(orbit.target);
    orbit.target.addScaledVector(delta, Math.min(1, dt * 6));
    camera.position.addScaledVector(delta, Math.min(1, dt * 6));
  }

  if (state.camMode !== 'head') {
    headlamp.intensity = 0;
    renderer.toneMappingExposure = 1.1;
    if (scene.fog) scene.fog.density = 0.24;
  }

  // POV gets a wide eye-like FOV; studio views keep the narrow 36 deg.
  const desiredFov = state.camMode === 'head' ? 72 : 36;
  if (Math.abs(camera.fov - desiredFov) > 0.05) {
    camera.fov += (desiredFov - camera.fov) * Math.min(1, dt * 8);
    camera.updateProjectionMatrix();
  }

  orbit.update();
  if (state.visionMode === 'depth') {
    // Normalise depth range around the current camera distance so the duck
    // stays mid-bright whether zoomed in or out (near bright, far dark).
    const dist = camera.position.distanceTo(orbit.target);
    depthOverrideMat.uniforms.uNear.value = Math.max(0.05, dist * 0.45);
    depthOverrideMat.uniforms.uFar.value = dist * 2.1;
  }
  renderer.render(scene, camera);

  // FPS & throttled HUD telemetry updates (~15 Hz)
  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    fpsValue = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
  }

  if (now - lastDomUpdate > 66) {
    lastDomUpdate = now;
    const rollDeg = radToDeg(pelvisRoll);
    const pitchDeg = radToDeg(pelvisPitch);
    const imuStr = `${fmtSignedDeg(rollDeg)} / ${fmtSignedDeg(pitchDeg)}`;

    if (imuHud) imuHud.textContent = `IMU R ${fmtSignedDeg(rollDeg)} · P ${fmtSignedDeg(pitchDeg)}`;
    if (metricImu) metricImu.textContent = imuStr;
    if (metricMargin) { metricMargin.textContent = `${marginPct}%`; metricMargin.style.color = marginPct > 45 ? '' : marginPct > 15 ? '#d97706' : '#dc2626'; }
    if (metricContact) metricContact.textContent = `L ${leftStance ? '●' : '○'} / R ${rightStance ? '●' : '○'}`;
    if (metricProps) {
      const coneSpeed = Math.max(...coneStates.map(c => Math.hypot(c.vx, c.vz)));
      metricProps.textContent = `球 ${Math.hypot(ballState.vx, ballState.vz).toFixed(2)} · 錐 ${coneSpeed.toFixed(2)} m/s`;
    }
    // Show the actual commanded VX (keyboard/D-pad included), not just the
    // slider value — otherwise W-held still reads 0.00 m/s.
    if (speedVal) speedVal.textContent = `${cmdVx.toFixed(2)} m/s`;

    const disturbed = state.pushTimer > 0.05 || marginPct < 25;
    if (simDot) {
      simDot.classList.toggle('alert', marginPct < 15);
      simDot.classList.toggle('warn', marginPct >= 15 && disturbed);
    }
    if (simHud) {
      const tag = !rigLoaded
        ? rigLoadFailed
          ? 'OFFLINE'
          : 'LOADING GLB'
        : state.pushTimer > 0.05
          ? 'RECOVERING'
          : isStepping
            ? 'WALKING'
            : 'BALANCED';
      simHud.textContent = `${tag} · ${fpsValue} FPS`;
    }
    if (modePill) {
      modePill.classList.toggle('warn', disturbed);
      modePill.textContent = !rigLoaded
        ? rigLoadFailed
          ? '模型載入失敗'
          : '模型載入中'
        : state.pushTimer > 0.05
          ? '抗推擠恢復'
          : isStepping
            ? '動態步態中'
            : '穩定平衡';
    }
  }

  requestAnimationFrame(animate);
}

syncSliderOutputs();
syncEmoteButtons();

// URL Query Parameter Deep Linking (?view=...&vision=...)
const _urlParams = new URLSearchParams(location.search);
const _viewParam = _urlParams.get('view');
if (_viewParam && ['follow', 'iso', 'front', 'side', 'head'].includes(_viewParam)) {
  const _viewBtn = document.querySelector(`.cam-preset[data-view="${_viewParam}"]`);
  if (_viewBtn) _viewBtn.click();
}
const _visionParam = _urlParams.get('vision');
if (_visionParam && ['rgb', 'semantic', 'depth', 'part'].includes(_visionParam)) {
  applyVisionMode(_visionParam);
}

requestAnimationFrame(animate);

// --- Fun Easter Egg Hook: Saint Seiya-style Gold Cloth armor ---
(() => {
  let cloth = null, clothOn = false, pieces = [];
  window.__CAVEDU_FUN_HOOK__ = (active) => {
    clothOn = typeof active === 'boolean' ? active : !clothOn;
    if (!cloth) {
      cloth = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({ color: 0xf5c542, metalness: 0.95, roughness: 0.18, emissive: 0x92400e, emissiveIntensity: 0.35 });
      const gem = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.2, roughness: 0.2 });
      const mk = (geo, x, y, z, mat = gold) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.home = m.position.clone(); cloth.add(m); pieces.push(m); return m; };
      mk(new THREE.ConeGeometry(0.035, 0.09, 6), 0, 0.42, 0.02);                 // helmet crest
      mk(new THREE.SphereGeometry(0.016, 12, 10), 0, 0.40, 0.065, gem);          // forehead gem
      mk(new THREE.BoxGeometry(0.11, 0.09, 0.025), 0, 0.27, 0.055);              // chest plate
      mk(new THREE.SphereGeometry(0.02, 14, 12), 0, 0.27, 0.075, gem);           // chest gem
      mk(new THREE.SphereGeometry(0.045, 14, 10), -0.085, 0.30, 0);              // shoulder L
      mk(new THREE.SphereGeometry(0.045, 14, 10), 0.085, 0.30, 0);               // shoulder R
      mk(new THREE.TorusGeometry(0.055, 0.012, 10, 24), 0, 0.20, 0.01).rotation.x = Math.PI / 2; // belt
      mk(new THREE.BoxGeometry(0.05, 0.02, 0.09), -0.045, 0.02, 0.02);           // boot L
      mk(new THREE.BoxGeometry(0.05, 0.02, 0.09), 0.045, 0.02, 0.02);            // boot R
      robotRoot.add(cloth);
    }
    cloth.visible = clothOn;
    if (clothOn) { // pieces fly in from afar and assemble
      const t0 = performance.now();
      pieces.forEach((m, i) => {
        const ang = i / pieces.length * Math.PI * 2;
        m.position.copy(m.userData.home).add(new THREE.Vector3(Math.cos(ang) * 0.55, 0.35 + (i % 3) * 0.12, Math.sin(ang) * 0.55));
      });
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 850), e = 1 - Math.pow(1 - k, 3);
        pieces.forEach((m) => m.position.lerp(m.userData.home, e * 0.35 + 0.08));
        if (k < 1 && clothOn) requestAnimationFrame(step);
        else pieces.forEach((m) => m.position.copy(m.userData.home));
      };
      requestAnimationFrame(step);
    }
    return clothOn;
  };
})();

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
