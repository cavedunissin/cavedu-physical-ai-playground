import * as T from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const objects = {
  balloon: [0xe97182, 0.64, 0.68, 0.27, 0.14, 0.28],
  berry:   [0xd94156, 0.48, 0.60, 0.55, 0.10, 0.34],
  sponge:  [0xe5bc48, 0.60, 0.48, 0.15, 0.22, 0.85],
  tofu:    [0xece2cc, 0.58, 0.48, 0.45, 0.17, 0.23],
  egg:     [0xf2e0c5, 0.47, 0.67, 0.96, 0.12, 0.13],
  water:   [0x62b9dd, 0.61, 0.54, 0.20, 0.19, 0.45]
};

const grippers = {
  franka:  [0xdce4e7, 1.00, 0.19, 1.00],
  robotiq: [0x536779, 0.78, 0.27, 0.85],
  onrobot: [0x4fa99c, 0.46, 0.39, 0.65],
  festo:   [0x7bb8aa, 0.55, 0.36, 0.72],
  so101:   [0xe2b56f, 1.12, 0.13, 0.80]
};

const CAMERA_VIEWS = {
  iso:   { pos: [3.6, 2.75, 5.2], target: [0.15, 1.1, 0] },
  front: { pos: [0.15, 1.55, 5.8], target: [0.15, 1.1, 0] },
  side:  { pos: [5.6, 1.65, 0.2], target: [0.15, 1.1, 0] }
};

// --- Three.js Dark PBR Studio Scene ---
const scene = new T.Scene();
scene.background = new T.Color(0x0b121b);
scene.fog = new T.FogExp2(0x0b121b, 0.045);

const cam = new T.PerspectiveCamera(40, 1, 0.1, 100);
cam.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
$('scene').append(renderer.domElement);

// Studio IBL environment map
const pmrem = new T.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.65;
pmrem.dispose();

let camAnim = null;

const controls = new OrbitControls(cam, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.target.set(...CAMERA_VIEWS.iso.target);
controls.minDistance = 2.2;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI * 0.492;
controls.addEventListener('start', () => {
  camAnim = null;
});
controls.update();

// Studio 3-point lighting
scene.add(new T.HemisphereLight(0xe0f2fe, 0x162230, 0.75));

const keyLight = new T.DirectionalLight(0xfff7ed, 2.1);
keyLight.position.set(4.5, 8.0, 5.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
const shadowBound = 4.2;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);

const rimLight = new T.DirectionalLight(0x38bdf8, 1.05);
rimLight.position.set(-5.0, 4.2, -4.5);
scene.add(rimLight);

const fillLight = new T.DirectionalLight(0xcbd5e1, 0.45);
fillLight.position.set(-3.5, 2.8, 4.0);
scene.add(fillLight);

// Matte workbench floor
const floor = new T.Mesh(
  new T.PlaneGeometry(24, 24),
  new T.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.015;
floor.receiveShadow = true;
scene.add(floor);

// Subtle metric workbench grid
const grid = new T.GridHelper(12, 24, 0x2c465c, 0x162634);
grid.position.y = -0.002;
grid.material.transparent = true;
grid.material.opacity = 0.48;
scene.add(grid);

// Precision circular stage pad under pickup zone
const stagePad = new T.Mesh(
  new T.CylinderGeometry(1.05, 1.12, 0.024, 64),
  new T.MeshStandardMaterial({ color: 0x162230, roughness: 0.45, metalness: 0.55 })
);
stagePad.position.set(0, -0.014, 0);
stagePad.receiveShadow = true;
scene.add(stagePad);

const stageRing = new T.Mesh(
  new T.RingGeometry(1.08, 1.12, 64),
  new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: T.DoubleSide })
);
stageRing.rotation.x = -Math.PI / 2;
stageRing.position.set(0, 0.002, 0);
scene.add(stageRing);

// Subtle drop-off target ring at carry destination (x = 0.8)
const dropRing = new T.Mesh(
  new T.RingGeometry(0.40, 0.44, 48),
  new T.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.32, side: T.DoubleSide })
);
dropRing.rotation.x = -Math.PI / 2;
dropRing.position.set(0.8, 0.002, 0);
scene.add(dropRing);

function animateCameraTo(viewKey) {
  const view = CAMERA_VIEWS[viewKey];
  if (!view) return;
  camAnim = {
    startPos: cam.position.clone(),
    endPos: new T.Vector3(...view.pos),
    startTarget: controls.target.clone(),
    endTarget: new T.Vector3(...view.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

// --- Simulation State ---
let mesh, geo, rest, points, edges, jaws, rig, mat, kind, profile;
let so101Pivot = null;
let robotiqRig = null;
let onrobotRig = null;
let festoRig = null;
let berryExtras = null;
let damage = 0, load = 0, gap = 1.8, height = 0, travel = 0, goal = 0;
let held = false, broken = false;
let history = [];
let tick = 0;

const assetCache = {
  franka: null,
  so101: null,
  robotiq: null
};

const v = (x, y, z) => new T.Vector3(x, y, z);

function enableShadows(obj) {
  obj.traverse(child => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function box(w, h, d, color, roughness = 0.42, metalness = 0.18) {
  const m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color, roughness, metalness })
  );
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// --- Procedural OnRobot SG-a 4-Finger Soft Silicone Gripper ---
function buildOnRobotRig(parent) {
  const group = new T.Group();
  parent.add(group);

  const matAlum = new T.MeshStandardMaterial({ color: 0xb8c4cf, roughness: 0.28, metalness: 0.78 });
  const matDarkMetal = new T.MeshStandardMaterial({ color: 0x252d38, roughness: 0.36, metalness: 0.62 });
  const matCollar = new T.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.48, metalness: 0.45 });
  const matLed = new T.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.1
  });
  const matSilicone = new T.MeshPhysicalMaterial({
    color: 0x34b8ad,
    roughness: 0.30,
    metalness: 0.02,
    transmission: 0.24,
    thickness: 0.38,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22
  });

  // Top ISO flange & brushed aluminum actuator body
  const flange = new T.Mesh(new T.CylinderGeometry(0.32, 0.36, 0.14, 32), matDarkMetal);
  flange.position.y = 2.12;
  group.add(flange);

  // 4 mounting bolt heads on flange
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const bolt = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 0.04, 12), matAlum);
    bolt.position.set(Math.cos(ang) * 0.24, 2.20, Math.sin(ang) * 0.24);
    group.add(bolt);
  }

  // Main brushed aluminum servo cylinder
  const body = new T.Mesh(new T.CylinderGeometry(0.46, 0.48, 0.42, 36), matAlum);
  body.position.y = 1.84;
  group.add(body);

  // Machined dark accent ring + cyan status LED ring
  const band = new T.Mesh(new T.CylinderGeometry(0.49, 0.49, 0.06, 36), matDarkMetal);
  band.position.y = 1.93;
  group.add(band);

  const ledRing = new T.Mesh(new T.TorusGeometry(0.475, 0.014, 12, 48), matLed);
  ledRing.rotation.x = Math.PI / 2;
  ledRing.position.y = 1.72;
  group.add(ledRing);

  // Lower conical silicone retention collar
  const collar = new T.Mesh(new T.CylinderGeometry(0.50, 0.58, 0.18, 36), matCollar);
  collar.position.y = 1.54;
  group.add(collar);

  // Ribbed silicone segment profile via LatheGeometry (organic bellows cross-section)
  const segH = 0.165;
  const lathePts = [
    new T.Vector2(0.065, 0.0),
    new T.Vector2(0.092, 0.025),
    new T.Vector2(0.112, 0.055),
    new T.Vector2(0.084, 0.082),
    new T.Vector2(0.108, 0.115),
    new T.Vector2(0.082, 0.145),
    new T.Vector2(0.062, segH)
  ];
  const segGeo = new T.LatheGeometry(lathePts, 18);
  // Flip so segment grows downward along -Y
  segGeo.rotateX(Math.PI);
  const tipGeo = new T.SphereGeometry(0.072, 16, 12);
  tipGeo.scale(1.05, 1.35, 0.92);

  const fingers = [];
  const mountRadius = 0.44;
  const segCount = 6;

  for (let f = 0; f < 4; f++) {
    const azim = (f * Math.PI) / 2; // 0, 90, 180, 270 deg
    const mount = new T.Group();
    mount.rotation.y = azim;
    group.add(mount);

    // Molded dark socket clamp on collar
    const socket = new T.Mesh(new T.CylinderGeometry(0.105, 0.115, 0.11, 16), matDarkMetal);
    socket.position.set(mountRadius, 1.44, 0);
    socket.rotation.z = 0.18;
    mount.add(socket);

    const rootPivot = new T.Group();
    rootPivot.position.set(mountRadius, 1.43, 0);
    mount.add(rootPivot);

    const segments = [];
    let curParent = rootPivot;
    for (let s = 0; s < segCount; s++) {
      const segPivot = new T.Group();
      if (s > 0) segPivot.position.y = -segH * 0.92;
      curParent.add(segPivot);

      const taper = 1 - s * 0.075;
      const segMesh = new T.Mesh(segGeo, matSilicone);
      segMesh.scale.set(taper * 1.12, 1.0, taper * 0.88);
      segPivot.add(segMesh);

      if (s === segCount - 1) {
        const tip = new T.Mesh(tipGeo, matSilicone);
        tip.position.y = -segH * 0.94;
        tip.scale.multiplyScalar(taper * 0.95);
        segPivot.add(tip);
      }
      segments.push(segPivot);
      curParent = segPivot;
    }
    fingers.push({ rootPivot, segments });
  }

  enableShadows(group);
  return { group, fingers };
}

// --- Procedural Festo DHAS Adaptive Fin Ray Gripper ---
function buildFestoRig(parent, jawGroups) {
  const matSilver = new T.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.26, metalness: 0.80 });
  const matFestoBlue = new T.MeshStandardMaterial({ color: 0x0091dc, roughness: 0.34, metalness: 0.25 });
  const matRail = new T.MeshStandardMaterial({ color: 0x334155, roughness: 0.30, metalness: 0.72 });
  const matFinBody = new T.MeshPhysicalMaterial({
    color: 0x5cc4b8,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35
  });
  const matFinRib = new T.MeshStandardMaterial({ color: 0x2c8c85, roughness: 0.48, metalness: 0.08 });

  // Sleek Festo actuator base
  const baseGroup = new T.Group();
  parent.add(baseGroup);

  const wrist = new T.Mesh(new T.CylinderGeometry(0.24, 0.29, 0.32, 28), matSilver);
  wrist.position.y = 1.98;
  baseGroup.add(wrist);

  const blueCollar = new T.Mesh(new T.CylinderGeometry(0.30, 0.30, 0.07, 28), matFestoBlue);
  blueCollar.position.y = 1.82;
  baseGroup.add(blueCollar);

  const housing = new T.Mesh(new T.BoxGeometry(1.72, 0.24, 0.48), matSilver);
  housing.position.y = 1.66;
  baseGroup.add(housing);

  // Festo signature corporate-blue side stripes on actuator
  for (const zSign of [-1, 1]) {
    const stripe = new T.Mesh(new T.BoxGeometry(1.66, 0.065, 0.025), matFestoBlue);
    stripe.position.set(0, 1.66, zSign * 0.242);
    baseGroup.add(stripe);
  }

  // Precision linear guide rail underneath housing
  const rail = new T.Mesh(new T.BoxGeometry(1.64, 0.07, 0.16), matRail);
  rail.position.y = 1.505;
  baseGroup.add(rail);

  enableShadows(baseGroup);

  // Two hollow triangular Fin Ray truss fingers attached to jaws[0] (-1) and jaws[1] (+1)
  const [, , pad] = profile; // 0.36 for festo
  const numSegs = 7;
  const fingerTopY = 1.40;
  const fingerBotY = 0.22;
  const fingerDepth = 0.36;
  const wallThick = 0.036;
  const ribThick = 0.028;

  const unitBox = new T.BoxGeometry(1, 1, 1);
  const finData = [];

  jawGroups.forEach((jg, idx) => {
    const sign = idx === 0 ? -1 : 1; // -1 = left jaw, +1 = right jaw
    const fg = new T.Group();
    jg.add(fg);

    // Sliding carriage mount block on the rail
    const carriage = new T.Mesh(new T.BoxGeometry(0.38, 0.14, 0.38), matSilver);
    carriage.position.set(-sign * (pad - 0.14), 1.46, 0);
    fg.add(carriage);

    const clampBlue = new T.Mesh(new T.BoxGeometry(0.40, 0.055, 0.40), matFestoBlue);
    clampBlue.position.set(-sign * (pad - 0.14), 1.38, 0);
    fg.add(clampBlue);

    const frontWalls = [];
    const backWalls = [];
    const ribs = [];

    for (let i = 0; i < numSegs; i++) {
      const fw = new T.Mesh(unitBox, matFinBody);
      fg.add(fw);
      frontWalls.push(fw);

      const bw = new T.Mesh(unitBox, matFinBody);
      fg.add(bw);
      backWalls.push(bw);

      if (i > 0 && i < numSegs) {
        const rb = new T.Mesh(unitBox, matFinRib);
        fg.add(rb);
        ribs.push(rb);
      }
    }

    // Rounded flexible silicone tip cap where front & back walls meet
    const tipCap = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, fingerDepth, 14), matFinBody);
    tipCap.rotation.x = Math.PI / 2;
    fg.add(tipCap);

    enableShadows(fg);
    finData.push({ sign, pad, frontWalls, backWalls, ribs, tipCap, fingerTopY, fingerBotY, fingerDepth, wallThick, ribThick, numSegs });
  });

  return { baseGroup, finData };
}

function updateFestoFlex(festo, contactLoad) {
  if (!festo) return;
  const flex = clamp(contactLoad, 0, 1);
  for (const f of festo.finData) {
    const { sign, pad, frontWalls, backWalls, ribs, tipCap, fingerTopY, fingerBotY, fingerDepth, wallThick, ribThick, numSegs } = f;
    const h = fingerTopY - fingerBotY;
    const frontPts = [];
    const backPts = [];

    for (let i = 0; i <= numSegs; i++) {
      const t = i / numSegs; // 0 = top base, 1 = bottom tip
      const y = fingerTopY - t * h;
      // Fin Ray effect: object presses mid-wall slightly outward, causing the lower half & tip to curl INWARD around the berry!
      const bulgeOut = Math.sin(t * Math.PI) * 0.045 * flex;
      const tipWrapIn = Math.pow(t, 1.85) * 0.24 * flex;
      const bendX = sign * (bulgeOut - tipWrapIn);

      // Front wall faces the object at local x = -sign * pad
      const fx = -sign * pad + bendX;
      // Back wall tapers from base width 0.34 down to tip
      const widthAtT = 0.34 * (1 - t);
      const bx = -sign * (pad - widthAtT) + bendX * (1 - 0.18 * (1 - t));

      frontPts.push({ x: fx, y });
      backPts.push({ x: bx, y });
    }

    const placeBar = (meshObj, p0, p1, thick, depth) => {
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      meshObj.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, 0);
      meshObj.rotation.z = Math.atan2(dy, dx);
      meshObj.scale.set(Math.max(0.001, len + thick * 0.35), thick, depth);
    };

    for (let i = 0; i < numSegs; i++) {
      placeBar(frontWalls[i], frontPts[i], frontPts[i + 1], wallThick, fingerDepth);
      placeBar(backWalls[i], backPts[i], backPts[i + 1], wallThick, fingerDepth);
      if (i > 0) {
        placeBar(ribs[i - 1], frontPts[i], backPts[i], ribThick, fingerDepth * 0.86);
      }
    }
    const tipPt = frontPts[numSegs];
    tipCap.position.set(tipPt.x, tipPt.y, 0);
  }
}

function updateOnRobotFingers(onrobot, curGap, contactLoad) {
  if (!onrobot) return;
  // closeFrac: 0 when wide open (gap=1.8), 1 when tightly closed (gap=0.18)
  const closeFrac = clamp((1.8 - curGap) / 1.45, 0, 1);
  const wrapExtra = clamp(contactLoad, 0, 1) * 0.12;
  for (const finger of onrobot.fingers) {
    // Open outward slightly at gap=1.8, sweep inward as gap closes
    finger.rootPivot.rotation.z = 0.24 - closeFrac * 0.42;
    finger.segments.forEach((seg, s) => {
      // Progressive inward curl along the 6 silicone bellows segments
      const baseCurl = -0.05 - closeFrac * (0.095 + s * 0.022) - wrapExtra * (s / 5);
      seg.rotation.z = baseCurl;
    });
  }
}

function updateRobotiqLinkage(rRig, bound) {
  if (!rRig) return;
  const { S, sides, theta0 } = rRig;
  // Map physics bound -> driver angle q in [0, 0.8] rad
  // At q=0, pad inner face half-opening = 0.0427 * S; at q=0.8, half-opening = 0
  const maxHalf = 0.0427 * S;
  const q = clamp(1 - bound / maxHalf, 0, 1) * 0.8;

  const cq = Math.cos(q);
  const sq = Math.sin(q);
  // Exact 4-bar coupler endpoint alignment in base Y-Z plane
  const cy = 0.0306011 + 0.0315 * cq + 0.0041 * sq;
  const cz = 0.054904 + 0.0315 * sq - 0.0041 * cq;
  const fjY = 0.0132 + 0.037 * cq - 0.044 * sq;
  const fjZ = 0.0609 + 0.037 * sq + 0.044 * cq;
  const f0Y = fjY + 0.018;
  const f0Z = fjZ - 0.0065;
  const theta = Math.atan2(f0Z - cz, f0Y - cy);
  const couplerAngle = theta - theta0 - q;

  for (const s of sides) {
    s.driverPivot.rotation.x = q;
    s.springPivot.rotation.x = q;
    s.followerJointPivot.rotation.x = -q;
    s.couplerPivot.rotation.x = couplerAngle;
  }
}

// --- Strawberry 3D Leafy Calyx Crown & Achenes (Seeds) ---
function buildBerryExtras(restPts, ry) {
  const group = new T.Group();

  // Calyx crown group (moves with top of deformed strawberry)
  const calyx = new T.Group();
  group.add(calyx);

  const matLeaf = new T.MeshStandardMaterial({
    color: 0x2f8f3b,
    roughness: 0.42,
    metalness: 0.04,
    side: T.DoubleSide
  });
  const matStem = new T.MeshStandardMaterial({
    color: 0x3b7a2c,
    roughness: 0.55,
    metalness: 0.04
  });

  // Curved short stem
  const stemCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, -0.02, 0),
    new T.Vector3(0.01, 0.08, 0.005),
    new T.Vector3(0.035, 0.17, 0.015)
  ]);
  const stem = new T.Mesh(new T.TubeGeometry(stemCurve, 8, 0.026, 8, false), matStem);
  calyx.add(stem);

  // Small central calyx hub
  const hub = new T.Mesh(new T.CylinderGeometry(0.085, 0.11, 0.04, 12), matLeaf);
  hub.position.y = 0.0;
  calyx.add(hub);

  // 8 sculpted pointed sepal leaves radiating around top of strawberry
  const leafShape = new T.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.068, 0.08, 0.042, 0.20);
  leafShape.quadraticCurveTo(0.015, 0.27, 0, 0.31);
  leafShape.quadraticCurveTo(-0.015, 0.27, -0.042, 0.20);
  leafShape.quadraticCurveTo(-0.068, 0.08, 0, 0);

  const leafGeo = new T.ExtrudeGeometry(leafShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2
  });
  leafGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8 + (i % 2) * 0.08;
    const holder = new T.Group();
    holder.rotation.y = ang;
    const leaf = new T.Mesh(leafGeo, matLeaf);
    leaf.position.set(0, 0.012, 0.04);
    // Hug the top shoulder of the berry with alternating slight lift
    leaf.rotation.x = 0.34 + (i % 2) * 0.12;
    leaf.scale.set(0.92 + (i % 3) * 0.08, 1, 0.90 + ((i + 1) % 2) * 0.16);
    holder.add(leaf);
    calyx.add(holder);
  }

  // Golden-yellow achene seeds distributed on mid/lower berry vertices (1 InstancedMesh draw call)
  const seedIndices = [];
  for (let i = 0; i < restPts.length; i++) {
    const p = restPts[i];
    if (p.y > -ry * 0.82 && p.y < ry * 0.72 && (i % 5 === 2)) {
      seedIndices.push(i);
    }
  }
  const seedGeo = new T.SphereGeometry(0.016, 6, 6);
  seedGeo.scale(0.85, 1.35, 0.55);
  const seedMat = new T.MeshStandardMaterial({ color: 0xf4d26b, roughness: 0.48, metalness: 0.06 });
  const seeds = new T.InstancedMesh(seedGeo, seedMat, seedIndices.length);
  seeds.castShadow = false;
  seeds.receiveShadow = true;
  group.add(seeds);

  enableShadows(calyx);
  return {
    group,
    calyx,
    seeds,
    seedIndices,
    dummy: new T.Object3D(),
    tmpNormal: new T.Vector3(),
    upVec: new T.Vector3(0, 0, 1)
  };
}

function updateBerryExtras(extras, pts, ry, travelX, liftY) {
  if (!extras) return;
  extras.group.position.set(travelX, ry + liftY, 0);
  // Track top of deformed strawberry for calyx crown
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].y > maxY) maxY = pts[i].y;
  }
  extras.calyx.position.y = maxY - 0.018;

  // Update golden seeds to ride on the deformed PBD surface
  const { seeds, seedIndices, dummy, tmpNormal, upVec } = extras;
  for (let k = 0; k < seedIndices.length; k++) {
    const p = pts[seedIndices[k]];
    tmpNormal.copy(p).normalize();
    dummy.position.copy(p).addScaledVector(tmpNormal, 0.004);
    dummy.quaternion.setFromUnitVectors(upVec, tmpNormal);
    dummy.updateMatrix();
    seeds.setMatrixAt(k, dummy.matrix);
  }
  seeds.instanceMatrix.needsUpdate = true;
}

function buildRig() {
  if (rig) scene.remove(rig);
  rig = new T.Group();
  scene.add(rig);
  robotiqRig = null;
  onrobotRig = null;
  festoRig = null;

  const gType = $('gripper').value;
  const [col, , pad] = profile;

  jaws = [-1, 1].map(() => {
    const g = new T.Group();
    rig.add(g);
    return g;
  });

  if (gType === 'onrobot') {
    onrobotRig = buildOnRobotRig(rig);
    return;
  }

  if (gType === 'festo') {
    festoRig = buildFestoRig(rig, jaws);
    return;
  }

  // Sleek mechanical fallback while external official meshes (Franka / Robotiq / SO-101) load
  const fallbackBase = new T.Group();
  fallbackBase.userData.isFallback = true;
  rig.add(fallbackBase);

  const wrist = new T.Mesh(
    new T.CylinderGeometry(0.24, 0.30, 0.34, 24),
    new T.MeshStandardMaterial({ color: col, roughness: 0.34, metalness: 0.42 })
  );
  wrist.position.y = 1.92;
  fallbackBase.add(wrist);

  const housing = new T.Mesh(
    new T.CylinderGeometry(0.38, 0.44, 0.30, 24),
    new T.MeshStandardMaterial({ color: col, roughness: 0.36, metalness: 0.38 })
  );
  housing.position.y = 1.62;
  fallbackBase.add(housing);
  enableShadows(fallbackBase);

  jaws.forEach((g, idx) => {
    const sign = idx === 0 ? -1 : 1;
    const finger = new T.Mesh(
      new T.CylinderGeometry(0.08, 0.065, 0.96, 16),
      new T.MeshStandardMaterial({ color: col, roughness: 0.36, metalness: 0.35 })
    );
    finger.position.y = 0.96;
    finger.userData.isFallback = true;
    g.add(finger);

    const p = box(pad, 0.48, 0.36, 0x3b4856, 0.65, 0.12);
    p.position.set(-sign * pad / 2, 0.66, 0);
    p.userData.isFallback = true;
    g.add(p);
    enableShadows(g);
  });
}

function hideFallback() {
  rig.children.forEach(o => {
    if (o.userData.isFallback) o.visible = false;
  });
  jaws.forEach(j => j.children.forEach(o => {
    if (o.userData.isFallback) o.visible = false;
  }));
}

let assetEpoch = 0;

async function loadFranka(epoch) {
  if ($('gripper').value !== 'franka') return;
  const root = 'https://raw.githubusercontent.com/frankarobotics/franka_description/main/meshes/robot_ee/franka_hand_white/visual/';
  try {
    if (!assetCache.franka) {
      const loader = new ColladaLoader();
      const [hand, finger] = await Promise.all([
        loader.loadAsync(root + 'hand.dae'),
        loader.loadAsync(root + 'finger.dae')
      ]);
      assetCache.franka = { hand: hand.scene, finger: finger.scene };
    }
    if (epoch !== assetEpoch) return;
    const orient = o => {
      o.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      o.updateMatrixWorld(true);
      return o;
    };
    function fit(o, w, h, d) {
      orient(o);
      const b = new T.Box3().setFromObject(o);
      const sz = b.getSize(new T.Vector3());
      const ct = b.getCenter(new T.Vector3());
      const holder = new T.Group();
      o.position.sub(ct);
      holder.add(o);
      holder.scale.setScalar(
        Math.min(w / Math.max(sz.x, 0.0001), h / Math.max(sz.y, 0.0001), d / Math.max(sz.z, 0.0001))
      );
      enableShadows(holder);
      return holder;
    }
    const body = fit(assetCache.franka.hand.clone(true), 1.8, 0.55, 0.9);
    body.position.y = 1.65;
    hideFallback();
    rig.add(body);
    jaws.forEach((j, i) => {
      const f = fit(assetCache.franka.finger.clone(true), 0.42, 1.04, 0.55);
      f.position.y = 0.85;
      if (i === 1) f.rotation.y = Math.PI;
      j.add(f);
    });
    $('assetstatus').textContent = 'Franka 原廠白色 Hand / finger DAE 已載入（視覺比例近似，碰撞仍使用教學模型）';
  } catch (e) {
    if (epoch === assetEpoch) $('assetstatus').textContent = 'Franka 原廠模型載入失敗，保留程序化夾爪';
  }
}

async function loadRobotiq(epoch) {
  if ($('gripper').value !== 'robotiq') return;
  const root = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotiq_2f85/assets/';
  const partNames = [
    'base_mount', 'base', 'driver', 'coupler',
    'follower', 'pad', 'silicone_pad', 'spring_link'
  ];
  try {
    if (!assetCache.robotiq) {
      const loader = new STLLoader();
      const geos = await Promise.all(partNames.map(n => loader.loadAsync(root + n + '.stl')));
      const map = {};
      partNames.forEach((n, i) => {
        geos[i].computeVertexNormals();
        map[n] = geos[i];
      });
      assetCache.robotiq = map;
    }
    if (epoch !== assetEpoch) return;

    const gMap = assetCache.robotiq;
    const matBlack = new T.MeshStandardMaterial({ color: 0x222831, roughness: 0.34, metalness: 0.64 });
    const matGray = new T.MeshStandardMaterial({ color: 0x7b8794, roughness: 0.30, metalness: 0.74 });
    const matPadMetal = new T.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.80 });
    const matSilicone = new T.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.86, metalness: 0.05 });

    const mmMesh = (name, material) => {
      const m = new T.Mesh(gMap[name], material);
      m.scale.setScalar(0.001);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    const S = 15.2;
    const robotiqRoot = new T.Group();
    // Map MuJoCo base frame (+Y -> rig +X, +Z -> rig -Y pointing down at strawberry)
    robotiqRoot.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
    robotiqRoot.scale.setScalar(S);
    // Align silicone pad center (z ≈ 0.131 m) to strawberry center (y ≈ 0.60)
    robotiqRoot.position.set(0, 0.60 + 0.131 * S, 0);

    // Base mount sits at z = -0.0038 relative to base with +90 deg Z offset (inverse of base quat="1 0 0 -1")
    const baseMount = mmMesh('base_mount', matBlack);
    baseMount.position.set(0, 0, -0.0038);
    baseMount.rotation.z = Math.PI / 2;
    robotiqRoot.add(baseMount);

    robotiqRoot.add(mmMesh('base', matBlack));

    const sides = [];
    for (const side of [1, -1]) {
      const sideGroup = new T.Group();
      if (side === -1) sideGroup.rotation.z = Math.PI;
      robotiqRoot.add(sideGroup);

      // Driver -> Coupler chain
      const driverPivot = new T.Group();
      driverPivot.position.set(0, 0.0306011, 0.054904);
      driverPivot.add(mmMesh('driver', matGray));
      sideGroup.add(driverPivot);

      const couplerPivot = new T.Group();
      couplerPivot.position.set(0, 0.0315, -0.0041);
      couplerPivot.add(mmMesh('coupler', matBlack));
      driverPivot.add(couplerPivot);

      // Spring Link -> Follower -> Pad -> Silicone Pad chain
      const springPivot = new T.Group();
      springPivot.position.set(0, 0.0132, 0.0609);
      springPivot.add(mmMesh('spring_link', matBlack));
      sideGroup.add(springPivot);

      // Follower joint pivot is at (0, -0.018, 0.0065) in follower frame => (0, 0.037, 0.044) in spring_link frame
      const followerJointPivot = new T.Group();
      followerJointPivot.position.set(0, 0.037, 0.044);
      springPivot.add(followerJointPivot);

      const followerBody = new T.Group();
      followerBody.position.set(0, 0.018, -0.0065);
      followerBody.add(mmMesh('follower', matBlack));
      followerJointPivot.add(followerBody);

      const padGroup = new T.Group();
      padGroup.position.set(0, -0.0189, 0.01352);
      padGroup.add(mmMesh('pad', matPadMetal));
      padGroup.add(mmMesh('silicone_pad', matSilicone));
      followerBody.add(padGroup);

      sides.push({ driverPivot, couplerPivot, springPivot, followerJointPivot });
    }

    enableShadows(robotiqRoot);
    hideFallback();
    rig.add(robotiqRoot);

    const theta0 = Math.atan2(0.0984 - 0.050804, 0.0682 - 0.0621011);
    robotiqRig = { root: robotiqRoot, S, sides, theta0 };
    updateRobotiqLinkage(robotiqRig, Math.max(0.04, gap / 2 - profile[2]));

    $('assetstatus').textContent = 'Robotiq 2F-85 原廠 STL 已載入（MuJoCo Menagerie 8 零件四連桿機構；碰撞仍使用教學模型）';
  } catch (e) {
    if (epoch === assetEpoch) $('assetstatus').textContent = 'Robotiq 2F-85 模型載入失敗，保留程序化夾爪';
  }
}

async function loadSO101(epoch) {
  if ($('gripper').value !== 'so101') return;
  const root = 'https://raw.githubusercontent.com/TheRobotStudio/SO-ARM100/main/Simulation/SO101/assets/';
  try {
    if (!assetCache.so101) {
      const loader = new STLLoader();
      const [folGeo, jawGeo] = await Promise.all([
        loader.loadAsync(root + 'wrist_roll_follower_so101_v1.stl'),
        loader.loadAsync(root + 'moving_jaw_so101_v1.stl')
      ]);
      folGeo.computeVertexNormals();
      jawGeo.computeVertexNormals();
      assetCache.so101 = { folGeo, jawGeo };
    }
    if (epoch !== assetEpoch) return;
    const { folGeo, jawGeo } = assetCache.so101;
    const S = 12;
    const matBody = new T.MeshPhysicalMaterial({
      color: 0xe2b56f,
      roughness: 0.34,
      metalness: 0.18,
      clearcoat: 0.22,
      clearcoatRoughness: 0.32
    });
    const matJaw = new T.MeshPhysicalMaterial({
      color: 0xd9a44f,
      roughness: 0.32,
      metalness: 0.22,
      clearcoat: 0.25,
      clearcoatRoughness: 0.30
    });
    const toScene = o => {
      const holder = new T.Group();
      const inner = new T.Group();
      inner.rotation.x = -Math.PI / 2;
      inner.add(o);
      holder.add(inner);
      holder.scale.setScalar(S);
      enableShadows(holder);
      return holder;
    };
    const fol = new T.Mesh(folGeo, matBody);
    fol.rotation.x = -Math.PI;
    fol.position.set(0, -0.0002, 0.0009);
    const folHolder = toScene(fol);
    folHolder.position.set(0.03, 1.62, 0);
    rig.add(folHolder);

    const jaw = new T.Mesh(jawGeo, matJaw);
    jaw.position.z = 0.0189;
    const jawInner = new T.Group();
    jawInner.rotation.x = Math.PI / 2;
    jawInner.position.set(0.0202, 0.0188, -0.0234);
    jawInner.add(jaw);
    so101Pivot = new T.Group();
    so101Pivot.position.set(0.0202 * S + 0.03, 1.62 + 0.0234 * S, 0.0188 * S);
    const jawHolder = toScene(jawInner);
    jawHolder.position.set(-0.0202 * S, -0.0234 * S, -0.0188 * S);
    so101Pivot.add(jawHolder);
    rig.add(so101Pivot);

    hideFallback();
    $('assetstatus').textContent = 'SO-101 原廠 STL 已載入（Wrist Roll Follower 固定顎＋Moving Jaw，Apache-2.0；碰撞仍使用教學模型）';
  } catch (e) {
    if (epoch === assetEpoch) $('assetstatus').textContent = 'SO-101 模型載入失敗，保留程序化夾爪';
  }
}

function syncModePill() {
  const pill = $('mode-pill');
  if (!pill || pill.classList.contains('hand')) return;
  pill.textContent = $('mode').value === 'force' ? '力回授' : '手動開合';
}

function init() {
  so101Pivot = null;
  robotiqRig = null;
  onrobotRig = null;
  festoRig = null;
  kind = $('target').value;
  profile = grippers[$('gripper').value];
  const [, rx, ry] = objects[kind];
  if (mesh) {
    scene.remove(mesh);
    geo.dispose();
    mat.dispose();
  }
  if (berryExtras) {
    scene.remove(berryExtras.group);
    berryExtras = null;
  }
  geo = new T.SphereGeometry(1, 24, 16);
  const a = geo.attributes.position;
  rest = [];
  points = [];
  for (let i = 0; i < a.count; i++) {
    const p = v(a.getX(i), a.getY(i), a.getZ(i));
    if (kind === 'sponge' || kind === 'tofu') {
      p.set(
        Math.sign(p.x) * Math.pow(Math.abs(p.x), 0.32),
        Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.32),
        Math.sign(p.z) * Math.pow(Math.abs(p.z), 0.32)
      );
    }
    if (kind === 'berry') {
      const q = 0.78 + 0.22 * p.y;
      p.x *= q;
      p.z *= q;
    }
    p.multiply(v(rx, ry, rx * 0.83));
    rest.push(p);
    points.push(p.clone());
  }
  edges = [];
  const seen = new Set();
  const idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    for (const [ia, ib] of [[idx[i], idx[i + 1]], [idx[i + 1], idx[i + 2]], [idx[i + 2], idx[i]]]) {
      const k = Math.min(ia, ib) + ':' + Math.max(ia, ib);
      if (!seen.has(k)) {
        seen.add(k);
        const d = rest[ia].distanceTo(rest[ib]);
        if (d > 0.00001) edges.push([ia, ib, d]);
      }
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(a.count * 3), 3));
  mat = kind === 'berry'
    ? new T.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.55,
        clearcoatRoughness: 0.22
      })
    : new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: kind === 'water' || kind === 'balloon' ? 0.28 : 0.56,
        metalness: 0.04
      });
  mesh = new T.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  if (kind === 'berry') {
    berryExtras = buildBerryExtras(rest, ry);
    scene.add(berryExtras.group);
    updateBerryExtras(berryExtras, points, ry, 0, 0);
  }

  gap = 1.8;
  height = travel = goal = damage = load = 0;
  held = broken = false;
  history = [];
  $('force').value = 0;
  $('fv').value = 0;
  $('results').textContent = '';
  buildRig();
  const gVal = $('gripper').value;
  if (gVal === 'onrobot') {
    $('assetstatus').textContent = 'OnRobot SG-a 四指柔性矽膠夾爪（程序化波紋矽膠指＋陽極金屬法蘭）';
    updateOnRobotFingers(onrobotRig, gap, 0);
  } else if (gVal === 'festo') {
    $('assetstatus').textContent = 'Festo DHAS Fin Ray 仿生自適應夾爪（程序化中空三角桁架＋動態包覆形變）';
    updateFestoFlex(festoRig, 0);
  } else {
    $('assetstatus').textContent = '載入原廠 3D 夾爪網格中…';
  }
  syncModePill();
  const epoch = ++assetEpoch;
  if (gVal === 'franka') loadFranka(epoch);
  else if (gVal === 'robotiq') loadRobotiq(epoch);
  else if (gVal === 'so101') loadSO101(epoch);
  drawPlot();
}

function predict(f, g, fr) {
  const o = objects[kind];
  const p = grippers[g];
  const stress = (f / 100) * p[1];
  const support = (f / 100) * fr * p[3];
  return { stress, success: stress < o[5] && support >= o[4] };
}

function best(g) {
  const safe = [];
  for (let f = 1; f <= 100; f++) {
    if (predict(f, g, +$('friction').value).success) safe.push(f);
  }
  return safe.length ? safe[Math.floor(safe.length / 2)] : null;
}

function step() {
  const [color, rx, ry, stiff, weight, limit] = objects[kind];
  const [, stressScale, pad, supportScale] = profile;
  const f = +$('force').value / 100;
  const fr = +$('friction').value;
  $('fv').value = Math.round(f * 100);

  const boundOf = g => Math.max(0.04, g / 2 - pad);
  const loadTarget = () => clamp((rx - boundOf(gap)) / rx, 0, 1);
  load += (loadTarget() - load) * 0.25;

  const desired = $('mode').value === 'force'
    ? (f <= 0.001 ? 1.8 : gap + clamp((load - f) * 0.25, -0.04, 0.04))
    : 2 * (pad + (rx + 0.08) + f * (0.04 - rx - 0.08));
  gap = clamp(gap + (desired - gap) * 0.35, 0.18, 1.8);
  const bound = boundOf(gap);

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    p.lerp(rest[i], 0.065 * stiff);
    p.x = clamp(p.x, -bound, bound);
  }
  for (let k = 0; k < 4; k++) {
    for (const [i, j, d] of edges) {
      const a = points[i], b = points[j];
      const delta = b.clone().sub(a);
      const len = delta.length();
      if (len > 1e-7) {
        delta.multiplyScalar(((len - d) / len) * 0.22 * stiff);
        a.add(delta);
        b.sub(delta);
      }
    }
    for (const p of points) {
      p.x = clamp(p.x, -bound, bound);
      p.y = Math.max(-ry, p.y);
    }
  }

  load += (loadTarget() - load) * 0.35;
  const stress = load * stressScale;
  damage = clamp(damage + Math.max(0, stress - limit) * 0.045, 0, 1);
  if (damage >= 0.95) broken = true;

  const supported = !broken && load * fr * supportScale >= weight;
  held = supported && goal > 0;
  if (goal > 0 && held) {
    height += (1 - height) * 0.035;
    travel += (0.8 - travel) * 0.02;
  } else {
    height += (0 - height) * 0.07;
    travel += (0 - travel) * 0.07;
  }

  rig.position.set(travel, height, 0);
  jaws[0].position.x = -gap / 2;
  jaws[1].position.x = gap / 2;
  if (so101Pivot) so101Pivot.rotation.z = -(1 - gap / 1.8) * 0.8;
  if (robotiqRig) updateRobotiqLinkage(robotiqRig, bound);
  if (onrobotRig) updateOnRobotFingers(onrobotRig, gap, load);
  if (festoRig) updateFestoFlex(festoRig, load);
  mesh.position.set(travel, ry + height, 0);
  if (berryExtras) updateBerryExtras(berryExtras, points, ry, travel, height);

  const a = geo.attributes.position;
  const c = geo.attributes.color;
  const base = new T.Color(color);
  const red = new T.Color(0xff2615);
  let strain = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    strain = Math.max(strain, p.distanceTo(rest[i]));
    a.setXYZ(i, p.x, p.y, p.z);
    const hot = $('heat').checked
      ? clamp(stress * Math.pow(Math.abs(p.x) / Math.max(bound, 0.01), 4) * 2 + damage * 0.45, 0, 1)
      : 0;
    const cc = base.clone().lerp(red, hot);
    c.setXYZ(i, cc.r, cc.g, cc.b);
  }
  a.needsUpdate = c.needsUpdate = true;
  geo.computeVertexNormals();
  mesh.visible = !(broken && kind === 'balloon');

  $('metrics').textContent =
    '接觸負荷 ' + (load * 100).toFixed(1) + ' / 100 ｜ 變形 ' + (strain * 100).toFixed(1) + '（相對值）｜ 損傷 ' + (damage * 100).toFixed(1) + '%\n' +
    (broken ? '物體破損' : goal ? (held ? '成功抬升／搬運' : '夾力不足，滑落或無法抬升') : '調整夾爪後按抬升');

  const simDot = $('sim-dot');
  const simHud = $('sim-hud');
  if (simDot && simHud) {
    simDot.classList.toggle('warn', broken);
    simDot.classList.toggle('live', !broken);
    const stateLabel = broken ? 'DAMAGED' : held ? 'HOLDING' : goal ? 'SLIP' : 'READY';
    simHud.textContent = `${stateLabel} · ${kind.toUpperCase()} · ${$('gripper').value.toUpperCase()}`;
  }

  if (tick++ % 5 === 0) {
    history.push([load, damage, strain]);
    if (history.length > 160) history.shift();
    drawPlot();
  }
}

function drawPlot() {
  const c = $('plot');
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  ctx.clearRect(0, 0, w, h);

  // Subtle dark studio background gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c1520');
  bg.addColorStop(1, '#081018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Crisp horizontal & vertical gridlines
  ctx.save();
  ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';

  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  for (const frac of yTicks) {
    const py = Math.round(padT + (1 - frac) * plotH) + 0.5;
    ctx.strokeStyle = frac === 0 ? 'rgba(148, 184, 209, 0.24)' : 'rgba(148, 184, 209, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, py);
    ctx.lineTo(w - padR, py);
    ctx.stroke();

    if (frac === 0 || frac === 0.5 || frac === 1.0) {
      ctx.fillStyle = 'rgba(147, 167, 184, 0.75)';
      ctx.fillText(String(Math.round(frac * 100)), padL - 7, py);
    }
  }

  for (let i = 1; i <= 4; i++) {
    const px = Math.round(padL + (plotW * i) / 5) + 0.5;
    ctx.strokeStyle = 'rgba(148, 184, 209, 0.06)';
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, padT + plotH);
    ctx.stroke();
  }

  // Series curves with subtle vertical gradient area fill
  const series = [
    { idx: 0, color: '#a9ec70', fillTop: 'rgba(169, 236, 112, 0.22)', fillBot: 'rgba(169, 236, 112, 0.0)' },
    { idx: 2, color: '#38bdf8', fillTop: 'rgba(56, 189, 248, 0.18)', fillBot: 'rgba(56, 189, 248, 0.0)' },
    { idx: 1, color: '#ff697a', fillTop: 'rgba(255, 105, 122, 0.22)', fillBot: 'rgba(255, 105, 122, 0.0)' }
  ];

  if (history.length > 0) {
    const stepX = plotW / 159;
    const baseY = padT + plotH;

    for (const s of series) {
      ctx.beginPath();
      let lastX = padL;
      let lastY = baseY;
      history.forEach((pt, i) => {
        const px = padL + i * stepX;
        const py = baseY - clamp(pt[s.idx], 0, 1) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
        lastX = px;
        lastY = py;
      });

      // Area fill
      if (history.length > 1) {
        ctx.save();
        ctx.lineTo(lastX, baseY);
        ctx.lineTo(padL, baseY);
        ctx.closePath();
        const areaGrad = ctx.createLinearGradient(0, padT, 0, baseY);
        areaGrad.addColorStop(0, s.fillTop);
        areaGrad.addColorStop(1, s.fillBot);
        ctx.fillStyle = areaGrad;
        ctx.fill();
        ctx.restore();
      }

      // Stroke line
      ctx.beginPath();
      history.forEach((pt, i) => {
        const px = padL + i * stepX;
        const py = baseY - clamp(pt[s.idx], 0, 1) * plotH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Live endpoint dot
      ctx.beginPath();
      ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
    }
  }
  ctx.restore();
}

// --- Event Bindings ---
$('target').onchange = init;
$('gripper').onchange = init;
$('mode').onchange = syncModePill;
$('reset').onclick = () => {
  init();
  animateCameraTo('iso');
};
$('lift').onclick = () => { goal = 1; };
$('place').onclick = () => {
  goal = 0;
  $('force').value = 0;
  $('fv').value = 0;
};
$('auto').onclick = () => {
  const f = best($('gripper').value);
  $('results').textContent = f === null
    ? '假設模型中無安全夾力區間'
    : '策略搜尋建議 ' + f + ' / 100（安全區間中點）；請觀察實際近似接觸回授';
  if (f !== null) $('force').value = f;
};
$('benchmark').onclick = () => {
  $('results').textContent =
    Object.keys(grippers).map(g => g + ': ' + (best(g) ?? '無安全區間')).join('\n') +
    '\n離散代理模型比較，非實測或訓練結果。';
};

function resize() {
  const el = $('scene');
  if (!el) return;
  const w = Math.max(1, el.clientWidth);
  const h = Math.max(1, el.clientHeight);
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}

window.addEventListener('resize', resize);

// URL Query Parameter Deep Linking (?target=...&gripper=...)
const _urlParams = new URLSearchParams(location.search);
const _targetParam = _urlParams.get('target');
if (_targetParam && Object.prototype.hasOwnProperty.call(objects, _targetParam) && $('target')) {
  $('target').value = _targetParam;
}
const _gripperParam = _urlParams.get('gripper');
if (_gripperParam && Object.prototype.hasOwnProperty.call(grippers, _gripperParam) && $('gripper')) {
  $('gripper').value = _gripperParam;
}

init();
resize();

let prevFrame = 0;
let simAcc = 0;
const FIXED_DT = 1 / 60;

function frame(t) {
  const rawDt = prevFrame ? (t - prevFrame) / 1000 : FIXED_DT;
  prevFrame = t;
  const dtFrame = Math.min(0.05, Math.max(0, rawDt));

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dtFrame * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    cam.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  // Fixed 60Hz physics catch-up so PBD & gripper converge at real-time speed even under low-FPS software WebGL
  simAcc = Math.min(simAcc + Math.min(0.25, Math.max(0, rawDt)), 0.25);
  let substeps = 0;
  while (simAcc >= FIXED_DT && substeps < 15) {
    step();
    simAcc -= FIXED_DT;
    substeps++;
  }

  controls.update();
  renderer.render(scene, cam);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

addEventListener('pagehide', () => {
  envRT.dispose();
  renderer.dispose();
});
