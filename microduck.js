import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

// --- Robot Dimensions (meters, Y-up, +Z forward) ---
const HIP_X = 0.062;
const NOMINAL_HIP_Y = 0.215;
const L1 = 0.116; // thigh length
const L2 = 0.116; // shin length
const FOOT_H = 0.022; // ankle-to-sole height

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
scene.fog = new THREE.FogExp2(0x0b121b, 0.26);

const camera = new THREE.PerspectiveCamera(38, 800 / 540, 0.02, 30);
camera.position.set(0.62, 0.46, 0.72);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Studio IBL environment
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.68;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(0, 0.22, 0);
orbit.minDistance = 0.35;
orbit.maxDistance = 3.2;
orbit.maxPolarAngle = Math.PI * 0.49;
orbit.update();

// 3-Point Studio Lighting
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
keyLight.position.set(1.2, 2.1, 1.35);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 7.0;
const shadowBound = 1.6;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-1.3, 1.1, -1.2);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-0.8, 0.65, 1.0);
scene.add(fillLight);

// Matte Studio Workbench Arena
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(14, 14),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.001;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(6.0, 48, 0x2c465c, 0x162634);
grid.position.y = 0.0;
grid.material.transparent = true;
grid.material.opacity = 0.55;
scene.add(grid);

// Origin calibration ring on studio floor
const originRing = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.33, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
);
originRing.rotation.x = -Math.PI / 2;
originRing.position.y = 0.0006;
scene.add(originRing);

// --- MicroDuck PBR Materials ---
const matWhite = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.3, metalness: 0.06 });
const matYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.08 });
const matOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.34, metalness: 0.05 });
const matCharcoal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.46 });
const matMetal = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.78 });
const matVisor = new THREE.MeshStandardMaterial({ color: 0x090f18, roughness: 0.12, metalness: 0.28 });
const matEye = new THREE.MeshStandardMaterial({
  color: 0x38bdf8,
  emissive: 0x38bdf8,
  emissiveIntensity: 1.8,
  roughness: 0.15,
  metalness: 0.1
});
const matLedStrip = new THREE.MeshStandardMaterial({
  color: 0xa9ec70,
  emissive: 0xa9ec70,
  emissiveIntensity: 1.4,
  roughness: 0.2
});

function enableShadows(obj) {
  obj.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

// --- Build Expressive 3D MicroDuck Robot ---
const robotRoot = new THREE.Group();
scene.add(robotRoot);

// Pelvis / Torso root (positioned at hip height & swayed/tilted by balance controller)
const pelvisGroup = new THREE.Group();
pelvisGroup.position.set(0, NOMINAL_HIP_Y, 0);
robotRoot.add(pelvisGroup);

// Torso visual group
const torsoGroup = new THREE.Group();
pelvisGroup.add(torsoGroup);

// Sleek rounded lower pelvis chassis (charcoal)
const pelvisCore = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.048, 0.095), matCharcoal);
pelvisCore.position.set(0, 0.008, 0);
torsoGroup.add(pelvisCore);

// Main rounded duck body shell (white + yellow trim)
const bodyMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.068, 16, 28), matWhite);
bodyMain.position.set(0, 0.088, 0.004);
bodyMain.scale.set(1.06, 0.96, 1.08);
torsoGroup.add(bodyMain);

// Chest yellow bib panel
const chestAccent = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 18), matYellow);
chestAccent.position.set(0, 0.088, 0.024);
chestAccent.scale.set(0.84, 0.82, 0.85);
torsoGroup.add(chestAccent);

// Cute duck tail fin (rear)
const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 16), matWhite);
tailFin.rotation.x = -Math.PI * 0.62;
tailFin.position.set(0, 0.065, -0.088);
torsoGroup.add(tailFin);

// Backpack compute/IMU module (charcoal + glowing lime telemetry LED bar)
const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.076, 0.04), matCharcoal);
backpack.position.set(0, 0.095, -0.072);
torsoGroup.add(backpack);

const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.008, 0.006), matLedStrip);
ledStrip.position.set(0, 0.118, -0.093);
torsoGroup.add(ledStrip);

// Decorative folded wing pods on sides
for (const side of [-1, 1]) {
  const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.055, 10, 16), matYellow);
  wing.position.set(side * 0.082, 0.082, -0.004);
  wing.rotation.z = side * 0.16;
  wing.rotation.x = 0.2;
  wing.scale.set(0.65, 1, 1.15);
  torsoGroup.add(wing);
}

// --- Articulated Neck & Expressive Head (Pitch / Yaw / Roll) ---
const neckBase = new THREE.Group();
neckBase.position.set(0, 0.172, 0.012);
torsoGroup.add(neckBase);

const neckPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.038, 20), matCharcoal);
neckPost.position.set(0, 0.012, 0);
neckBase.add(neckPost);

const headGroup = new THREE.Group();
headGroup.position.set(0, 0.034, 0.006);
neckBase.add(headGroup);

// Rounded BDX-style head shell (white + yellow crest cap)
const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.066, 28, 22), matWhite);
headShell.position.set(0, 0.036, 0.006);
headShell.scale.set(1.08, 0.92, 1.14);
headGroup.add(headShell);

const headCap = new THREE.Mesh(
  new THREE.SphereGeometry(0.064, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
  matYellow
);
headCap.position.set(0, 0.041, 0.004);
headCap.scale.set(1.06, 0.94, 1.12);
headGroup.add(headCap);

// Dark glossy face visor
const visor = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.052, 12, 20), matVisor);
visor.rotation.z = Math.PI / 2;
visor.position.set(0, 0.044, 0.058);
visor.scale.set(0.82, 1.0, 0.55);
headGroup.add(visor);

// Glowing LED eyes (capable of blinking & expression scaling)
const eyeLeft = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 16), matEye);
eyeLeft.position.set(0.025, 0.046, 0.072);
eyeLeft.scale.set(1.0, 1.15, 0.45);
headGroup.add(eyeLeft);

const eyeRight = new THREE.Mesh(new THREE.SphereGeometry(0.013, 16, 16), matEye);
eyeRight.position.set(-0.025, 0.046, 0.072);
eyeRight.scale.set(1.0, 1.15, 0.45);
headGroup.add(eyeRight);

// Articulated Cute Orange Duck Beak (upper + lower jaw)
const upperBeakGroup = new THREE.Group();
upperBeakGroup.position.set(0, 0.024, 0.068);
headGroup.add(upperBeakGroup);

const upperBeak = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 0.054, 18), matOrange);
upperBeak.rotation.x = Math.PI / 2;
upperBeak.scale.set(1.32, 1.0, 0.44);
upperBeak.position.set(0, 0.004, 0.026);
upperBeakGroup.add(upperBeak);

const lowerBeakGroup = new THREE.Group();
lowerBeakGroup.position.set(0, 0.016, 0.064);
headGroup.add(lowerBeakGroup);

const lowerBeak = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.044, 16), matOrange);
lowerBeak.rotation.x = Math.PI / 2;
lowerBeak.scale.set(1.22, 1.0, 0.34);
lowerBeak.position.set(0, -0.003, 0.02);
lowerBeakGroup.add(lowerBeak);

// Expressive Articulated Ear Antennas (Open Duck Mini / BDX signature!)
const earAntennas = [];
for (const side of [-1, 1]) {
  const earPivot = new THREE.Group();
  earPivot.position.set(side * 0.068, 0.056, -0.002);
  headGroup.add(earPivot);

  const earHub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 16), matCharcoal);
  earHub.rotation.z = Math.PI / 2;
  earPivot.add(earHub);

  const earFin = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.044, 8, 12), matYellow);
  earFin.position.set(side * 0.014, 0.026, -0.006);
  earFin.rotation.z = -side * 0.32;
  earFin.rotation.x = -0.22;
  earPivot.add(earFin);

  const earTip = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 12), matOrange);
  earTip.position.set(side * 0.023, 0.052, -0.014);
  earPivot.add(earTip);

  earAntennas.push({ pivot: earPivot, side });
}

// --- Build Two 5-DOF Articulated Legs ---
function createLeg(side) {
  const hipYaw = new THREE.Group();
  hipYaw.position.set(side * HIP_X, 0, 0);
  pelvisGroup.add(hipYaw);

  const hipRoll = new THREE.Group();
  hipYaw.add(hipRoll);

  // Hip servo housing
  const hipServo = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.032, 20), matCharcoal);
  hipServo.rotation.z = Math.PI / 2;
  hipRoll.add(hipServo);

  const hipPitch = new THREE.Group();
  hipRoll.add(hipPitch);

  // Thigh (L1 downward along -Y)
  const thighLink = new THREE.Mesh(new THREE.BoxGeometry(0.024, L1, 0.028), matWhite);
  thighLink.position.set(0, -L1 / 2, 0);
  hipPitch.add(thighLink);

  const thighSideRail = new THREE.Mesh(new THREE.BoxGeometry(0.028, L1 * 0.72, 0.012), matMetal);
  thighSideRail.position.set(0, -L1 / 2, 0);
  hipPitch.add(thighSideRail);

  // Knee joint at (0, -L1, 0)
  const kneePitch = new THREE.Group();
  kneePitch.position.set(0, -L1, 0);
  hipPitch.add(kneePitch);

  const kneeServo = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.03, 18), matCharcoal);
  kneeServo.rotation.z = Math.PI / 2;
  kneePitch.add(kneeServo);

  const kneeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.033, 16), matYellow);
  kneeCap.rotation.z = Math.PI / 2;
  kneePitch.add(kneeCap);

  // Shin (L2 downward along -Y)
  const shinLink = new THREE.Mesh(new THREE.BoxGeometry(0.02, L2, 0.022), matCharcoal);
  shinLink.position.set(0, -L2 / 2, 0);
  kneePitch.add(shinLink);

  const shinAccent = new THREE.Mesh(new THREE.BoxGeometry(0.023, L2 * 0.6, 0.008), matYellow);
  shinAccent.position.set(0, -L2 / 2, 0.008);
  kneePitch.add(shinAccent);

  // Ankle joint at (0, -L2, 0)
  const anklePitch = new THREE.Group();
  anklePitch.position.set(0, -L2, 0);
  kneePitch.add(anklePitch);

  const ankleRoll = new THREE.Group();
  anklePitch.add(ankleRoll);

  const ankleJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.026, 16), matMetal);
  ankleJoint.rotation.z = Math.PI / 2;
  ankleRoll.add(ankleJoint);

  // Duck Foot Pad (sole sits at y = -FOOT_H)
  const footSole = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.106), matOrange);
  footSole.position.set(0, -FOOT_H + 0.006, 0.012);
  ankleRoll.add(footSole);

  const footToe = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.012, 18), matOrange);
  footToe.position.set(0, -FOOT_H + 0.006, 0.056);
  footToe.scale.set(1.0, 1.0, 0.55);
  ankleRoll.add(footToe);

  const footTop = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.064), matCharcoal);
  footTop.position.set(0, -FOOT_H + 0.015, 0.004);
  ankleRoll.add(footTop);

  // Local footprint corners for Support Polygon computation
  const localFootCorners = [
    new THREE.Vector3(-0.035, -FOOT_H, -0.041),
    new THREE.Vector3(0.035, -FOOT_H, -0.041),
    new THREE.Vector3(0.035, -FOOT_H, 0.068),
    new THREE.Vector3(-0.035, -FOOT_H, 0.068)
  ];

  return { side, hipYaw, hipRoll, hipPitch, kneePitch, anklePitch, ankleRoll, localFootCorners };
}

const leftLeg = createLeg(1);
const rightLeg = createLeg(-1);
enableShadows(robotRoot);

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

// CoM floor marker (glowing dot + outer ring) + vertical plumb line
const comMarkerGroup = new THREE.Group();
scene.add(comMarkerGroup);

const comDotMat = new THREE.MeshBasicMaterial({ color: 0xa9ec70, side: THREE.DoubleSide });
const comDot = new THREE.Mesh(new THREE.CircleGeometry(0.015, 24), comDotMat);
comDot.rotation.x = -Math.PI / 2;
comDot.position.y = 0.004;
comMarkerGroup.add(comDot);

const comRingMat = new THREE.MeshBasicMaterial({
  color: 0xa9ec70,
  transparent: true,
  opacity: 0.7,
  side: THREE.DoubleSide
});
const comRing = new THREE.Mesh(new THREE.RingGeometry(0.021, 0.027, 32), comRingMat);
comRing.rotation.x = -Math.PI / 2;
comRing.position.y = 0.0045;
comMarkerGroup.add(comRing);

const comPlumbGeo = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0.28, 0),
  new THREE.Vector3(0, 0.004, 0)
]);
const comPlumbMat = new THREE.LineDashedMaterial({
  color: 0xa9ec70,
  dashSize: 0.016,
  gapSize: 0.012,
  transparent: true,
  opacity: 0.8
});
const comPlumbLine = new THREE.Line(comPlumbGeo, comPlumbMat);
comPlumbLine.computeLineDistances();
scene.add(comPlumbLine);

// --- Glowing 3D Push Perturbation Force Arrow ---
const pushArrowGroup = new THREE.Group();
pushArrowGroup.visible = false;
scene.add(pushArrowGroup);

const pushMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.95 });
const pushShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 16), pushMat);
pushShaft.rotation.z = Math.PI / 2;
pushShaft.position.x = -0.14;
pushArrowGroup.add(pushShaft);

const pushCone = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.064, 18), pushMat);
pushCone.rotation.z = -Math.PI / 2;
pushCone.position.x = -0.025;
pushArrowGroup.add(pushCone);

// --- Analytical 2-Link Leg IK Solver ---
function solveLegIK(leg, fx, fy, fz, hipYawAngle, footPitchOffset) {
  const dx = fx - leg.side * HIP_X;
  const dy = fy + FOOT_H; // negative downward from hip
  const dz = fz;

  const hipRoll = clamp(Math.atan2(dx, Math.max(0.05, -dy)), -0.42, 0.42);
  const u = Math.hypot(dx, dy); // downward reach in leg plane
  const w = -dz; // backward offset
  const r = clamp(Math.hypot(u, w), 0.05, L1 + L2 - 0.002);

  const cosQ2 = clamp((r * r - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  // Negative q2 -> backward-bent bird/BDX knee silhouette
  const q2 = -Math.acos(cosQ2);
  const q1 = Math.atan2(w, u) - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2));
  const q3 = -(q1 + q2) + footPitchOffset;

  leg.hipYaw.rotation.y = hipYawAngle;
  leg.hipRoll.rotation.z = hipRoll;
  leg.hipPitch.rotation.x = q1;
  leg.kneePitch.rotation.x = q2;
  leg.anklePitch.rotation.x = q3;
  leg.ankleRoll.rotation.z = -hipRoll;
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

// Signed distance from point (px, pz) to CCW convex polygon (positive inside)
function signedDistToConvexPoly(px, pz, poly) {
  if (poly.length < 3) return -0.05;
  let minDist = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len = Math.hypot(ex, ez) || 1e-6;
    // In XZ with CCW winding from cross(o,a,b)>0, inward normal is (-ez/len, ex/len)
    const d = ((px - a.x) * -ez + (pz - a.z) * ex) / len;
    if (d < minDist) minDist = d;
  }
  return minDist;
}

const tmpVec = new THREE.Vector3();
const tmpCom = new THREE.Vector3();

function updateSupportAndCoM(leftStance, rightStance) {
  robotRoot.updateMatrixWorld(true);

  const rawPts = [];
  const collectFoot = leg => {
    for (const lc of leg.localFootCorners) {
      tmpVec.copy(lc);
      leg.ankleRoll.localToWorld(tmpVec);
      rawPts.push({ x: tmpVec.x, z: tmpVec.z });
    }
  };
  if (leftStance) collectFoot(leftLeg);
  if (rightStance) collectFoot(rightLeg);
  if (rawPts.length === 0) {
    collectFoot(leftLeg);
    collectFoot(rightLeg);
  }

  const hull = convexHullXZ(rawPts);
  if (hull.length >= 3) {
    // Outline
    const outlinePos = new Float32Array(hull.length * 3);
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < hull.length; i++) {
      outlinePos[i * 3] = hull[i].x;
      outlinePos[i * 3 + 1] = 0.0028;
      outlinePos[i * 3 + 2] = hull[i].z;
      cx += hull[i].x;
      cz += hull[i].z;
    }
    cx /= hull.length;
    cz /= hull.length;
    supportOutlineGeo.setAttribute('position', new THREE.BufferAttribute(outlinePos, 3));

    // Triangle fan from centroid
    const fillPos = new Float32Array(hull.length * 9);
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      const base = i * 9;
      fillPos[base] = cx;
      fillPos[base + 1] = 0.0022;
      fillPos[base + 2] = cz;
      fillPos[base + 3] = a.x;
      fillPos[base + 4] = 0.0022;
      fillPos[base + 5] = a.z;
      fillPos[base + 6] = b.x;
      fillPos[base + 7] = 0.0022;
      fillPos[base + 8] = b.z;
    }
    supportFillGeo.setAttribute('position', new THREE.BufferAttribute(fillPos, 3));
  }

  // World-space CoM (weighted torso center)
  tmpCom.set(0, 0.075, 0.006);
  torsoGroup.localToWorld(tmpCom);

  comMarkerGroup.position.set(tmpCom.x, 0, tmpCom.z);
  const plumbPos = comPlumbGeo.attributes.position;
  plumbPos.setXYZ(0, tmpCom.x, tmpCom.y, tmpCom.z);
  plumbPos.setXYZ(1, tmpCom.x, 0.004, tmpCom.z);
  plumbPos.needsUpdate = true;
  comPlumbLine.computeLineDistances();

  const signedDist = signedDistToConvexPoly(tmpCom.x, tmpCom.z, hull);
  const marginPct = clamp(Math.round((signedDist / 0.04) * 100), 0, 100);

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
  // Blink animation
  blinkTimer: 2.8,
  blinkDur: 0,
  // Camera view mode
  camMode: 'follow',
  camAnim: null
};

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

// --- Camera Presets ---
function getCameraPresetTarget(mode) {
  const rx = state.posX;
  const rz = state.posZ;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  if (mode === 'front') {
    return {
      pos: new THREE.Vector3(rx + sinY * 0.72, 0.32, rz + cosY * 0.72),
      target: new THREE.Vector3(rx, 0.24, rz)
    };
  }
  if (mode === 'side') {
    return {
      pos: new THREE.Vector3(rx + cosY * 0.78, 0.3, rz - sinY * 0.78),
      target: new THREE.Vector3(rx, 0.22, rz)
    };
  }
  if (mode === 'iso') {
    return {
      pos: new THREE.Vector3(rx + 0.62, 0.48, rz + 0.72),
      target: new THREE.Vector3(rx, 0.22, rz)
    };
  }
  // 'follow'
  return {
    pos: new THREE.Vector3(rx + 0.54, 0.44, rz + 0.66),
    target: new THREE.Vector3(rx, 0.22, rz)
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

window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
    heldKeys.add(e.code);
    updateDpadHighlight();
  } else if (e.code === 'Space') {
    e.preventDefault();
    stopMotion();
  }
});

window.addEventListener('keyup', e => {
  heldKeys.delete(e.code);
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
    heldDirs.add(dir);
    updateDpadHighlight();
  };
  const release = () => {
    heldDirs.delete(dir);
    updateDpadHighlight();
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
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
    statusEl.textContent = state.marchMode ? '原地踏步中：觀察單雙腳支撐多邊形切換' : '已停止原地踏步';
  } else if (emote === 'greet') {
    state.emote = 'greet';
    state.emoteTimer = 2.4;
    statusEl.textContent = 'MicroDuck 正在打招呼！（點頭＋天線擺動＋嘎嘎張嘴）';
  } else if (emote === 'happy') {
    state.emote = 'happy';
    state.emoteTimer = 2.6;
    statusEl.textContent = 'MicroDuck 開心搖頭晃腦中！';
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
  state.distRollVel += state.pushDir * 3.9;
  state.distLatVel += state.pushDir * 0.46;
  state.distPitchVel += (Math.random() - 0.5) * 1.4;
  state.pushTimer = 0.78;
  state.recoveryTimer = 0.72;
  statusEl.textContent = `施加${state.pushDir > 0 ? '左側' : '右側'}脈衝推力！彈簧阻尼平衡器正在吸收衝擊…`;
};

$('reset').onclick = () => {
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
  if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || heldDirs.has('forward')) cmdVx = 0.42;
  if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') || heldDirs.has('backward')) cmdVx = -0.32;
  if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') || heldDirs.has('left')) cmdWz = 1.25;
  if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') || heldDirs.has('right')) cmdWz = -1.25;

  // Spring-damper push perturbation recovery dynamics
  const rollAcc = -56 * state.distRoll - 8.2 * state.distRollVel;
  const pitchAcc = -60 * state.distPitch - 8.8 * state.distPitchVel;
  const latAcc = -46 * state.distLat - 7.6 * state.distLatVel;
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

  // Integrate robot world pose (keep within studio arena [-2.2, 2.2])
  state.yaw += cmdWz * dt;
  state.posX = clamp(state.posX + Math.sin(state.yaw) * cmdVx * dt, -2.2, 2.2);
  state.posZ = clamp(state.posZ + Math.cos(state.yaw) * cmdVx * dt, -2.2, 2.2);
  robotRoot.position.set(state.posX, 0, state.posZ);
  robotRoot.rotation.y = state.yaw;

  // Determine walking intensity
  const speedMag = Math.hypot(cmdVx, cmdWz * 0.25);
  const isStepping = speedMag > 0.02 || state.marchMode || state.recoveryTimer > 0.05;
  const stepBlend = isStepping ? 1 : 0;

  if (isStepping) {
    state.gaitPhase = (state.gaitPhase + dt * state.freq * Math.PI * 2) % (Math.PI * 2);
  } else {
    // Smoothly settle gait phase toward double-support neutral (0)
    const diff = Math.atan2(Math.sin(-state.gaitPhase), Math.cos(-state.gaitPhase));
    state.gaitPhase += diff * Math.min(1, dt * 8);
  }

  const phL = state.gaitPhase;
  const phR = (state.gaitPhase + Math.PI) % (Math.PI * 2);

  // Swing trajectories (half-sine lift during [0, pi], planted on floor during [pi, 2pi])
  const swingL = isStepping && Math.sin(phL) > 0 ? Math.sin(phL) : 0;
  const swingR = isStepping && Math.sin(phR) > 0 ? Math.sin(phR) : 0;

  const liftAmp = state.marchMode ? 0.048 : clamp(0.028 + speedMag * 0.04, 0.026, 0.05);
  const liftL = swingL * liftAmp;
  const liftR = swingR * liftAmp;

  const strideZ = clamp(cmdVx / (state.freq * 2.1), -0.068, 0.078);
  const footZL = -Math.cos(phL) * strideZ * stepBlend;
  const footZR = -Math.cos(phR) * strideZ * stepBlend;

  // Lateral CoM sway toward stance foot during stepping + push disturbance
  const swayTarget = isStepping ? -Math.sin(phL) * 0.022 : 0;
  const emoteCrouch = state.emote === 'crouch' ? 0.052 * Math.sin((state.emoteTimer / 2.4) * Math.PI) : 0;
  const emoteBounce =
    state.emote === 'happy'
      ? Math.abs(Math.sin(now * 0.012)) * 0.014
      : state.emote === 'greet'
        ? Math.sin(now * 0.008) * 0.008
        : 0;

  const hipHeight = clamp(
    NOMINAL_HIP_Y - state.crouchCm * 0.01 - emoteCrouch + emoteBounce + (isStepping ? Math.abs(Math.sin(phL)) * 0.007 : 0),
    0.145,
    0.228
  );

  // Pelvis position & IMU orientation
  const pelvisX = swayTarget + state.distLat;
  const pelvisRoll = (isStepping ? -Math.sin(phL) * 0.06 : 0) + state.distRoll;
  const pelvisPitch = clamp(cmdVx * 0.16, -0.1, 0.14) + state.distPitch;

  pelvisGroup.position.set(pelvisX, hipHeight, 0);
  pelvisGroup.rotation.set(pelvisPitch, 0, pelvisRoll);

  // Protective lateral foot offset during push recovery
  const recSpread = state.recoveryTimer > 0 ? Math.sin((state.recoveryTimer / 0.72) * Math.PI) * 0.024 : 0;
  const leftFootX = HIP_X + (state.pushDir > 0 ? recSpread : 0);
  const rightFootX = -HIP_X - (state.pushDir < 0 ? recSpread : 0);

  // Foot targets in pelvis local coordinates (compensating pelvis lateral sway)
  const leftYaw = cmdWz * 0.12 * Math.sin(phL) * stepBlend;
  const rightYaw = cmdWz * 0.12 * Math.sin(phR) * stepBlend;

  solveLegIK(leftLeg, leftFootX - pelvisX, -hipHeight + liftL, footZL, leftYaw, -swingL * 0.16);
  solveLegIK(rightLeg, rightFootX - pelvisX, -hipHeight + liftR, footZR, rightYaw, -swingR * 0.16);

  // Expressive Head, Beak, Eyes & Ear Antennas
  let headP = degToRad(state.headPitchDeg) - pelvisPitch * 0.55;
  let headY = degToRad(state.headYawDeg) + clamp(cmdWz * 0.25, -0.35, 0.35);
  let headR = -pelvisRoll * 0.65;
  let beakOpen = 0;
  let earWiggle = 0;

  if (state.emote === 'greet') {
    const t = now * 0.009;
    headP += Math.sin(t) * 0.26;
    headY += Math.sin(t * 0.65) * 0.22;
    headR += Math.cos(t) * 0.18;
    beakOpen = Math.max(0, Math.sin(t * 1.6)) * 0.28;
    earWiggle = Math.sin(t * 2.2) * 0.42;
  } else if (state.emote === 'happy') {
    const t = now * 0.013;
    headY += Math.sin(t) * 0.45;
    headR += Math.cos(t) * 0.28;
    beakOpen = 0.14 + Math.max(0, Math.sin(t * 2)) * 0.14;
    earWiggle = Math.sin(t * 2.5) * 0.5;
  } else if (state.emote === 'crouch') {
    headP -= 0.24;
    earWiggle = -0.32;
  } else {
    // Subtle organic idle micro-motion
    headP += Math.sin(now * 0.0018) * 0.03;
    earWiggle = Math.sin(now * 0.0032) * 0.08 + (isStepping ? Math.sin(phL) * 0.14 : 0);
  }

  headGroup.rotation.set(headP, headY, headR);
  upperBeakGroup.rotation.x = -beakOpen * 0.45;
  lowerBeakGroup.rotation.x = beakOpen * 0.85;

  for (const { pivot, side } of earAntennas) {
    pivot.rotation.z = side * (earWiggle + state.distRoll * 0.7);
    pivot.rotation.x = -clamp(cmdVx * 0.4, -0.25, 0.35);
  }

  // Periodic natural LED eye blink + status color
  state.blinkTimer -= dt;
  if (state.blinkTimer <= 0) {
    state.blinkDur = 0.12;
    state.blinkTimer = 2.6 + Math.random() * 2.8;
  }
  let eyeScaleY = 1.15;
  if (state.blinkDur > 0) {
    state.blinkDur = Math.max(0, state.blinkDur - dt);
    eyeScaleY = 0.12;
  }
  eyeLeft.scale.y = eyeScaleY;
  eyeRight.scale.y = eyeScaleY;

  if (state.pushTimer > 0.15) {
    matEye.color.setHex(0xf59e0b);
    matEye.emissive.setHex(0xf59e0b);
  } else if (state.emote === 'greet' || state.emote === 'happy') {
    matEye.color.setHex(0xa9ec70);
    matEye.emissive.setHex(0xa9ec70);
  } else {
    matEye.color.setHex(0x38bdf8);
    matEye.emissive.setHex(0x38bdf8);
  }

  // Visible 3D Push Perturbation Force Arrow
  if (state.pushTimer > 0) {
    pushArrowGroup.visible = true;
    const alpha = clamp(state.pushTimer / 0.78, 0, 1);
    pushMat.opacity = alpha;
    const worldSide = new THREE.Vector3(state.pushDir, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw);
    pushArrowGroup.position.set(
      state.posX - worldSide.x * 0.11,
      hipHeight + 0.085,
      state.posZ - worldSide.z * 0.11
    );
    pushArrowGroup.rotation.y = state.yaw + (state.pushDir > 0 ? 0 : Math.PI);
  } else {
    pushArrowGroup.visible = false;
  }

  // Update Floor CoM Projection & Support Polygon
  const leftStance = liftL < 0.008;
  const rightStance = liftR < 0.008;
  const marginPct = updateSupportAndCoM(leftStance, rightStance);

  // Camera follow or preset transition
  if (state.camAnim) {
    state.camAnim.t = Math.min(1, state.camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - state.camAnim.t, 3);
    camera.position.lerpVectors(state.camAnim.startPos, state.camAnim.endPos, ease);
    orbit.target.lerpVectors(state.camAnim.startTarget, state.camAnim.endTarget, ease);
    if (state.camAnim.t >= 1) state.camAnim = null;
  } else if (state.camMode === 'follow') {
    const desiredTarget = new THREE.Vector3(state.posX, 0.22, state.posZ);
    const delta = desiredTarget.clone().sub(orbit.target);
    orbit.target.addScaledVector(delta, Math.min(1, dt * 6));
    camera.position.addScaledVector(delta, Math.min(1, dt * 6));
  }

  orbit.update();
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
    if (metricMargin) metricMargin.textContent = `${marginPct}%`;
    if (metricContact) metricContact.textContent = `L ${leftStance ? '●' : '○'} / R ${rightStance ? '●' : '○'}`;

    const disturbed = state.pushTimer > 0.05 || marginPct < 25;
    if (simDot) {
      simDot.classList.toggle('alert', marginPct < 15);
      simDot.classList.toggle('warn', marginPct >= 15 && disturbed);
    }
    if (simHud) {
      const tag = state.pushTimer > 0.05 ? 'RECOVERING' : isStepping ? 'WALKING' : 'BALANCED';
      simHud.textContent = `${tag} · ${fpsValue} FPS`;
    }
    if (modePill) {
      modePill.classList.toggle('warn', disturbed);
      modePill.textContent = state.pushTimer > 0.05 ? '抗推擠恢復' : isStepping ? '動態步態中' : '穩定平衡';
    }
  }

  requestAnimationFrame(animate);
}

syncSliderOutputs();
syncEmoteButtons();
requestAnimationFrame(animate);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
