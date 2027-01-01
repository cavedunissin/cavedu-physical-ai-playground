import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const windPill = $('wind-pill');
const attHud = $('att-hud');
const modePill = $('mode-pill');
const statusEl = $('status');
const metricsEl = $('metrics');

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => (r * 180) / Math.PI;

// --- Parameters & Simulation State ---
const params = {
  kp: 5.2,
  kd: 3.4,
  ki: 0.8,
  windStrength: 4.5,
  targetX: 0.0,
  targetY: 2.2,
  targetZ: 0.0
};

let running = true;
let autopilot = true;
let windOn = true;
let camMode = 'iso';
let simTime = 0;
let gustTimer = 0;
let gustDir = new THREE.Vector3(1, 0, 0.35).normalize();

// 6-DOF Rigid-Body State
const MASS = 1.25; // kg
const GRAVITY = 9.81;
const DRAG_LIN = 0.38;
const MAX_TILT = 0.64; // ~36.6 deg

const drone = {
  pos: new THREE.Vector3(0, 1.4, 0),
  vel: new THREE.Vector3(0, 0, 0),
  roll: 0,
  pitch: 0,
  yaw: 0,
  p: 0,
  q: 0,
  r: 0,
  errInt: new THREE.Vector3(0, 0, 0),
  motorThrust: [3.1, 3.1, 3.1, 3.1],
  windForce: new THREE.Vector3(0, 0, 0)
};

// Racing Gates (6 elevated 3D gates forming an arena loop)
// Gate yaw is derived from the course, not hand-tuned: the ring normal
// (sin yaw, 0, cos yaw) points along the bisector of the incoming and
// outgoing course directions, so the drone actually flies through the
// ring opening. (Hand-set yaws left gates 1 and 4 nearly edge-on to the
// incoming course: inDir·normal ≈ 0.08 / -0.01, i.e. side-on rings.)
const GATE_DEFS = [
  { pos: new THREE.Vector3(4.2, 2.3, -2.4) },
  { pos: new THREE.Vector3(3.8, 3.3, 2.8) },
  { pos: new THREE.Vector3(-0.2, 2.7, 4.4) },
  { pos: new THREE.Vector3(-4.4, 2.0, 2.2) },
  { pos: new THREE.Vector3(-4.0, 3.4, -2.8) },
  { pos: new THREE.Vector3(0.0, 2.2, -4.3) }
];
GATE_DEFS.forEach((def, i) => {
  const prev = GATE_DEFS[(i + GATE_DEFS.length - 1) % GATE_DEFS.length].pos;
  const next = GATE_DEFS[(i + 1) % GATE_DEFS.length].pos;
  const inDir = def.pos.clone().sub(prev).normalize();
  const outDir = next.clone().sub(def.pos).normalize();
  const bisector = inDir.add(outDir); // horizontal course direction at this gate
  def.yaw = Math.atan2(bisector.x, bisector.z);
  def.normal = new THREE.Vector3(Math.sin(def.yaw), 0, Math.cos(def.yaw));
});
let activeGate = 0;
let gatesPassed = 0;
let gateFlashTimer = 0;
let lastPassedGate = -1;

// --- Three.js PBR Studio Scene ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x091018);
scene.fog = new THREE.FogExp2(0x091018, 0.032);

const camera = new THREE.PerspectiveCamera(45, 800 / 540, 0.05, 100);
camera.position.set(8.8, 6.2, 9.2);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.maxPolarAngle = Math.PI * 0.485;
orbit.minDistance = 2.0;
orbit.maxDistance = 24.0;
orbit.target.set(0, 1.8, 0);

// 3-Point Studio Arena Lighting
scene.add(new THREE.HemisphereLight(0xbce6ff, 0x101a24, 0.85));

const keyLight = new THREE.DirectionalLight(0xfff4e4, 2.2);
keyLight.position.set(9, 15, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 36;
keyLight.shadow.camera.left = -10;
keyLight.shadow.camera.right = 10;
keyLight.shadow.camera.top = 10;
keyLight.shadow.camera.bottom = -10;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(-10, 7, -9);
scene.add(rimLight);

// --- Studio Arena Floor & Helipad ---
const floor = new THREE.Mesh(
  new THREE.CylinderGeometry(11.5, 11.8, 0.2, 64),
  new THREE.MeshStandardMaterial({ color: 0x0e1824, roughness: 0.86, metalness: 0.14 })
);
floor.position.y = -0.1;
floor.receiveShadow = true;
scene.add(floor);

const arenaRing = new THREE.Mesh(
  new THREE.RingGeometry(10.8, 10.95, 72),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
);
arenaRing.rotation.x = -Math.PI / 2;
arenaRing.position.y = 0.006;
scene.add(arenaRing);

const gridHelper = new THREE.GridHelper(18, 18, 0x2c475c, 0x162534);
gridHelper.position.y = 0.004;
scene.add(gridHelper);

// Center Helipad
const padOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.68, 0.78, 48),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
);
padOuter.rotation.x = -Math.PI / 2;
padOuter.position.y = 0.008;
scene.add(padOuter);

const padInner = new THREE.Mesh(
  new THREE.CircleGeometry(0.68, 48),
  new THREE.MeshStandardMaterial({ color: 0x142433, roughness: 0.75, metalness: 0.2 })
);
padInner.rotation.x = -Math.PI / 2;
padInner.position.y = 0.007;
padInner.receiveShadow = true;
scene.add(padInner);

// --- Build 6 Racing Gates ---
const gateMeshes = [];
const gateOuterMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3a, roughness: 0.42, metalness: 0.65 });
const gatePillarMat = new THREE.MeshStandardMaterial({ color: 0x263848, roughness: 0.5, metalness: 0.5 });

GATE_DEFS.forEach((def, idx) => {
  const g = new THREE.Group();
  g.position.copy(def.pos);
  g.rotation.y = def.yaw;

  // Outer carbon torus
  const outer = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.065, 16, 48), gateOuterMat);
  outer.castShadow = true;
  g.add(outer);

  // Glowing neon inner ring
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.1
  });
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.028, 12, 48), glowMat);
  g.add(inner);

  // Support pylon down to studio floor
  const pylonH = def.pos.y - 0.95;
  if (pylonH > 0.05) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, pylonH, 12), gatePillarMat);
    pylon.position.y = -0.95 - pylonH / 2;
    pylon.castShadow = true;
    g.add(pylon);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 16), gateOuterMat);
    foot.position.y = -def.pos.y + 0.03;
    foot.receiveShadow = true;
    g.add(foot);
  }

  scene.add(g);
  gateMeshes.push({ group: g, glowMat, idx });
});

// --- Build Detailed 3D Quadrotor ---
const droneGroup = new THREE.Group();
scene.add(droneGroup);

const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1a222b, roughness: 0.35, metalness: 0.55 });
const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b6275, roughness: 0.28, metalness: 0.8 });
const batteryMat = new THREE.MeshStandardMaterial({ color: 0x132638, roughness: 0.45, metalness: 0.25 });
const accentMat = new THREE.MeshStandardMaterial({
  color: 0xa9ec70,
  emissive: 0xa9ec70,
  emissiveIntensity: 0.9,
  roughness: 0.3
});

// Central carbon plates & avionics stack
const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.28), carbonMat);
topPlate.position.y = 0.032;
topPlate.castShadow = true;
droneGroup.add(topPlate);

const botPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.24), carbonMat);
botPlate.position.y = -0.022;
botPlate.castShadow = true;
droneGroup.add(botPlate);

const fcCore = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.16), metalMat);
fcCore.position.y = 0.005;
droneGroup.add(fcCore);

const battery = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.20), batteryMat);
battery.position.y = -0.058;
battery.castShadow = true;
droneGroup.add(battery);

// Forward camera pod + orientation LEDs
const camPod = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.07), metalMat);
camPod.position.set(0, 0.01, -0.15);
droneGroup.add(camPod);

const frontLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
const rearLedMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
for (const sx of [-0.07, 0.07]) {
  const fLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), frontLedMat);
  fLed.position.set(sx, 0.035, -0.145);
  droneGroup.add(fLed);

  const rLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), rearLedMat);
  rLed.position.set(sx, 0.035, 0.145);
  droneGroup.add(rLed);
}

// 4 Carbon X-Frame Arms, Motors, Spinning Rotors & Thrust Vector Arrows
// Motor order: 0=Front-Left (-x,-z), 1=Front-Right (+x,-z), 2=Rear-Right (+x,+z), 3=Rear-Left (-x,+z)
const MOTOR_OFFSETS = [
  [-0.26, -0.26, 1],
  [0.26, -0.26, -1],
  [0.26, 0.26, 1],
  [-0.26, 0.26, -1]
];

const rotors = [];
const thrustArrows = [];

const propMat = new THREE.MeshStandardMaterial({ color: 0xdbe8f1, roughness: 0.3, metalness: 0.4 });
const discMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.18,
  side: THREE.DoubleSide,
  depthWrite: false
});
const thrustShaftMat = new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.85 });

MOTOR_OFFSETS.forEach(([mx, mz, spinDir]) => {
  // Arm strut
  const armLen = Math.hypot(mx, mz);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, armLen), carbonMat);
  arm.position.set(mx * 0.5, 0.0, mz * 0.5);
  arm.rotation.y = Math.atan2(mx, mz);
  arm.castShadow = true;
  droneGroup.add(arm);

  // Motor bell
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.05, 16), metalMat);
  motor.position.set(mx, 0.028, mz);
  motor.castShadow = true;
  droneGroup.add(motor);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.02, 12), accentMat);
  cap.position.set(mx, 0.062, mz);
  droneGroup.add(cap);

  // Rotor group (2-blade prop + translucent motion blur disc)
  const rotor = new THREE.Group();
  rotor.position.set(mx, 0.06, mz);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.006, 0.026), propMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.32), propMat);
  rotor.add(blade1, blade2);

  const disc = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.165, 24), discMat);
  disc.rotation.x = -Math.PI / 2;
  rotor.add(disc);

  droneGroup.add(rotor);
  rotors.push({ mesh: rotor, spinDir });

  // Glowing 3D thrust vector arrow above each rotor
  const arrowGroup = new THREE.Group();
  arrowGroup.position.set(mx, 0.08, mz);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 8), thrustShaftMat);
  shaft.position.y = 0.5;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 10), thrustShaftMat);
  cone.position.y = 1.02;
  arrowGroup.add(shaft, cone);
  droneGroup.add(arrowGroup);
  thrustArrows.push(arrowGroup);
});

// 3D Wind Disturbance Arrow (attached in world space at drone position)
const windArrow = new THREE.ArrowHelper(
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 2, 0),
  1.0,
  0xf59e0b,
  0.22,
  0.12
);
scene.add(windArrow);

// Target Setpoint 3D Reticle
const targetReticle = new THREE.Group();
const reticleRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.24, 0.014, 10, 32),
  new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.78 })
);
reticleRing.rotation.x = Math.PI / 2;
targetReticle.add(reticleRing);
scene.add(targetReticle);

// Flight Trajectory Trail
const TRAIL_LEN = 180;
const trailPos = new Float32Array(TRAIL_LEN * 3);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trailLine = new THREE.Line(
  trailGeo,
  new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
);
scene.add(trailLine);
let trailCount = 0;

function resetTrail() {
  trailCount = 0;
  for (let i = 0; i < TRAIL_LEN; i++) {
    trailPos[i * 3] = drone.pos.x;
    trailPos[i * 3 + 1] = drone.pos.y;
    trailPos[i * 3 + 2] = drone.pos.z;
  }
  trailGeo.attributes.position.needsUpdate = true;
}

// --- Animated 3D Wind Particles ---
const WIND_COUNT = 200;
const windSeeds = Array.from({ length: WIND_COUNT }, () => ({
  x: (Math.random() - 0.5) * 18,
  y: 0.4 + Math.random() * 5.0,
  z: (Math.random() - 0.5) * 18,
  len: 0.45 + Math.random() * 0.65
}));
const windLinePos = new Float32Array(WIND_COUNT * 6);
const windGeo = new THREE.BufferGeometry();
windGeo.setAttribute('position', new THREE.BufferAttribute(windLinePos, 3));
const windMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.35 });
const windLines = new THREE.LineSegments(windGeo, windMat);
scene.add(windLines);

// --- Physics & 6-DOF Cascade PD/PID Controller ---
const targetPos = new THREE.Vector3(0, 2.2, 0);

function getWindVelocity(t) {
  if (!windOn || params.windStrength <= 0.01) return new THREE.Vector3(0, 0, 0);
  // Base crosswind + slow turbulence + optional triggered gust impulse
  const baseSpeed = params.windStrength * (0.75 + 0.35 * Math.sin(t * 1.15) + 0.2 * Math.cos(t * 2.7));
  const angle = 0.25 * Math.sin(t * 0.4);
  const wv = new THREE.Vector3(Math.cos(angle) * baseSpeed, 0.25 * Math.sin(t * 1.9) * params.windStrength * 0.15, Math.sin(angle) * baseSpeed);
  if (gustTimer > 0) {
    const gustMag = (params.windStrength + 6.5) * Math.sin((gustTimer / 1.4) * Math.PI);
    wv.addScaledVector(gustDir, Math.max(0, gustMag));
  }
  return wv;
}

function stepPhysics(dt) {
  simTime += dt;
  if (gustTimer > 0) gustTimer = Math.max(0, gustTimer - dt);
  if (gateFlashTimer > 0) gateFlashTimer = Math.max(0, gateFlashTimer - dt);
  const prevPos = drone.pos.clone();

  // Determine target setpoint (Autopilot gate racing vs Manual hover)
  if (autopilot) {
    targetPos.copy(GATE_DEFS[activeGate].pos);
  } else {
    targetPos.set(params.targetX, params.targetY, params.targetZ);
  }

  // Outer-loop Position PID
  const err = new THREE.Vector3().subVectors(targetPos, drone.pos);
  drone.errInt.addScaledVector(err, dt);
  drone.errInt.x = clamp(drone.errInt.x, -4, 4);
  drone.errInt.y = clamp(drone.errInt.y, -4, 4);
  drone.errInt.z = clamp(drone.errInt.z, -4, 4);

  const aDes = new THREE.Vector3(
    params.kp * err.x - params.kd * drone.vel.x + params.ki * drone.errInt.x,
    params.kp * err.y - params.kd * drone.vel.y + params.ki * drone.errInt.y + GRAVITY,
    params.kp * err.z - params.kd * drone.vel.z + params.ki * drone.errInt.z
  );

  // Limit horizontal acceleration to keep flight smooth & realistic
  const horizLen = Math.hypot(aDes.x, aDes.z);
  const maxHorizA = 9.5;
  if (horizLen > maxHorizA) {
    aDes.x = (aDes.x / horizLen) * maxHorizA;
    aDes.z = (aDes.z / horizLen) * maxHorizA;
  }

  // Compute desired yaw (face target in autopilot, or hold 0 in manual)
  let yawDes = 0;
  if (autopilot && Math.hypot(err.x, err.z) > 0.35) {
    yawDes = Math.atan2(-err.x, -err.z);
  }
  let yawErr = yawDes - drone.yaw;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;

  // Transform desired horizontal accel into drone yaw frame to get desired pitch & roll
  const cy = Math.cos(drone.yaw);
  const sy = Math.sin(drone.yaw);
  const aForward = -aDes.x * sy - aDes.z * cy;
  const aRight = aDes.x * cy - aDes.z * sy;
  const aUp = Math.max(2.0, aDes.y);

  const pitchDes = clamp(-Math.atan2(aForward, aUp), -MAX_TILT, MAX_TILT);
  const rollDes = clamp(-Math.atan2(aRight, aUp), -MAX_TILT, MAX_TILT);

  // Inner-loop Attitude PD
  const kpAtt = 28.0;
  const kdAtt = 7.5;
  const tauRoll = kpAtt * (rollDes - drone.roll) - kdAtt * drone.p;
  const tauPitch = kpAtt * (pitchDes - drone.pitch) - kdAtt * drone.q;
  const tauYaw = 8.0 * yawErr - 3.2 * drone.r;

  drone.p += tauRoll * dt;
  drone.q += tauPitch * dt;
  drone.r += tauYaw * dt;
  drone.roll = clamp(drone.roll + drone.p * dt, -0.95, 0.95);
  drone.pitch = clamp(drone.pitch + drone.q * dt, -0.95, 0.95);
  drone.yaw += drone.r * dt;

  // Compute total thrust & allocate across 4 motors (for visualization + realistic saturation)
  const cosTilt = Math.max(0.35, Math.cos(drone.roll) * Math.cos(drone.pitch));
  const totalThrust = clamp((MASS * aUp) / cosTilt, 0, MASS * 28.0);
  const baseT = totalThrust / 4;
  const mixR = clamp(tauRoll * 0.08, -1.8, 1.8);
  const mixP = clamp(tauPitch * 0.08, -1.8, 1.8);
  const mixY = clamp(tauYaw * 0.04, -0.8, 0.8);

  // 0:FL(-x,-z), 1:FR(+x,-z), 2:RR(+x,+z), 3:RL(-x,+z)
  drone.motorThrust[0] = clamp(baseT - mixR + mixP + mixY, 0.2, 9.0);
  drone.motorThrust[1] = clamp(baseT + mixR + mixP - mixY, 0.2, 9.0);
  drone.motorThrust[2] = clamp(baseT + mixR - mixP + mixY, 0.2, 9.0);
  drone.motorThrust[3] = clamp(baseT - mixR - mixP - mixY, 0.2, 9.0);

  // Body-up thrust vector in world space
  const euler = new THREE.Euler(drone.pitch, drone.yaw, drone.roll, 'YXZ');
  const upWorld = new THREE.Vector3(0, 1, 0).applyEuler(euler);
  const thrustForce = upWorld.multiplyScalar(totalThrust);

  // Aerodynamic drag + crosswind disturbance
  const windVel = getWindVelocity(simTime);
  const relWind = new THREE.Vector3().subVectors(windVel, drone.vel);
  drone.windForce.copy(windVel).multiplyScalar(DRAG_LIN * 1.15);
  const aeroForce = relWind.multiplyScalar(DRAG_LIN);

  const acc = new THREE.Vector3()
    .add(thrustForce)
    .add(aeroForce)
    .divideScalar(MASS);
  acc.y -= GRAVITY;

  drone.vel.addScaledVector(acc, dt);
  drone.pos.addScaledVector(drone.vel, dt);

  // Arena bounds & ground contact
  if (drone.pos.y < 0.14) {
    drone.pos.y = 0.14;
    if (drone.vel.y < 0) drone.vel.y = 0;
    drone.vel.x *= 0.85;
    drone.vel.z *= 0.85;
  }
  drone.pos.x = clamp(drone.pos.x, -9.5, 9.5);
  drone.pos.z = clamp(drone.pos.z, -9.5, 9.5);
  drone.pos.y = clamp(drone.pos.y, 0.14, 7.5);

  // Gate pass判定: the drone must actually go through the ring, not just
  // come near its centre. (The old sphere test, distance < 0.72 m, counted
  // the gate while the drone was still up to 0.71 m in front of the ring
  // plane, and would count a side pass that never enters the ring.)
  // Pass = this step's segment crosses the gate plane within the ring
  // opening (radial < 0.72 m; inner edge of the torus is at 0.885 m), or
  // the drone is inside the ring slab (|axial| < 0.25 m, radial < 0.72 m)
  // in case it settles hovering in the ring without a clean crossing.
  if (autopilot) {
    const gDef = GATE_DEFS[activeGate];
    const relPrev = prevPos.sub(gDef.pos);
    const relNow = drone.pos.clone().sub(gDef.pos);
    const axialPrev = relPrev.dot(gDef.normal);
    const axialNow = relNow.dot(gDef.normal);
    let throughRing = false;
    if ((axialPrev < 0 && axialNow >= 0) || (axialPrev > 0 && axialNow <= 0)) {
      const s = axialPrev / (axialPrev - axialNow);
      const cross = relPrev.clone().lerp(relNow, s);
      const radial = cross.sub(gDef.normal.clone().multiplyScalar(cross.dot(gDef.normal))).length();
      throughRing = radial < 0.72;
    }
    if (!throughRing && Math.abs(axialNow) < 0.25) {
      const radialNow = relNow.clone()
        .sub(gDef.normal.clone().multiplyScalar(axialNow)).length();
      throughRing = radialNow < 0.72;
    }
    if (throughRing) {
      lastPassedGate = activeGate;
      gateFlashTimer = 0.45;
      gatesPassed++;
      activeGate = (activeGate + 1) % GATE_DEFS.length;
    }
  }
}

// --- Visual Sync ---
function syncVisuals(dt) {
  droneGroup.position.copy(drone.pos);
  droneGroup.rotation.set(drone.pitch, drone.yaw, drone.roll, 'YXZ');

  // Spin rotors & scale individual thrust arrows
  for (let i = 0; i < 4; i++) {
    const tNorm = drone.motorThrust[i] / (MASS * GRAVITY * 0.25);
    rotors[i].mesh.rotation.y += rotors[i].spinDir * dt * (28 + tNorm * 32);
    const arrowLen = clamp(0.18 + tNorm * 0.42, 0.15, 1.1);
    thrustArrows[i].scale.set(1, arrowLen, 1);
  }

  // Update 3D wind vector arrow
  const wfLen = drone.windForce.length();
  if (windOn && wfLen > 0.08) {
    windArrow.visible = true;
    windArrow.position.copy(drone.pos).add(new THREE.Vector3(0, 0.18, 0));
    windArrow.setDirection(drone.windForce.clone().normalize());
    windArrow.setLength(clamp(wfLen * 0.48, 0.35, 2.2), 0.22, 0.12);
  } else {
    windArrow.visible = false;
  }

  // Update target reticle
  targetReticle.visible = !autopilot;
  targetReticle.position.copy(targetPos);
  targetReticle.rotation.y += dt * 1.4;

  // Update gate neon colors
  gateMeshes.forEach(({ glowMat, idx }) => {
    if (idx === lastPassedGate && gateFlashTimer > 0) {
      glowMat.color.setHex(0xffffff);
      glowMat.emissive.setHex(0xa9ec70);
      glowMat.emissiveIntensity = 2.6;
    } else if (autopilot && idx === activeGate) {
      glowMat.color.setHex(0xa9ec70);
      glowMat.emissive.setHex(0xa9ec70);
      glowMat.emissiveIntensity = 1.9 + 0.5 * Math.sin(simTime * 7);
    } else {
      glowMat.color.setHex(0x38bdf8);
      glowMat.emissive.setHex(0x38bdf8);
      glowMat.emissiveIntensity = 0.75;
    }
  });

  // Update flight trail
  if (running) {
    if (trailCount < TRAIL_LEN) {
      for (let i = trailCount; i < TRAIL_LEN; i++) {
        trailPos[i * 3] = drone.pos.x;
        trailPos[i * 3 + 1] = drone.pos.y;
        trailPos[i * 3 + 2] = drone.pos.z;
      }
      trailCount++;
    } else {
      trailPos.copyWithin(0, 3);
      const idx = (TRAIL_LEN - 1) * 3;
      trailPos[idx] = drone.pos.x;
      trailPos[idx + 1] = drone.pos.y;
      trailPos[idx + 2] = drone.pos.z;
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  // Update animated 3D wind streaks
  const wv = getWindVelocity(simTime);
  const wSpeed = wv.length();
  windLines.visible = windOn && wSpeed > 0.15;
  if (windLines.visible) {
    const dir = wv.clone().normalize();
    windMat.opacity = clamp(0.16 + wSpeed * 0.035, 0.16, 0.65);
    for (let i = 0; i < WIND_COUNT; i++) {
      const s = windSeeds[i];
      s.x += wv.x * dt * 0.85;
      s.y += wv.y * dt * 0.85;
      s.z += wv.z * dt * 0.85;
      if (s.x > 9) s.x -= 18;
      if (s.x < -9) s.x += 18;
      if (s.z > 9) s.z -= 18;
      if (s.z < -9) s.z += 18;
      if (s.y > 5.8) s.y = 0.5;
      if (s.y < 0.3) s.y = 5.4;

      const k = i * 6;
      const streak = s.len * clamp(wSpeed * 0.2, 0.4, 2.2);
      windLinePos[k] = s.x;
      windLinePos[k + 1] = s.y;
      windLinePos[k + 2] = s.z;
      windLinePos[k + 3] = s.x + dir.x * streak;
      windLinePos[k + 4] = s.y + dir.y * streak;
      windLinePos[k + 5] = s.z + dir.z * streak;
    }
    windGeo.attributes.position.needsUpdate = true;
  }

  // Chase camera tracking
  if (camMode === 'chase') {
    const back = new THREE.Vector3(0, 1.35, 3.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), drone.yaw);
    const desiredCam = drone.pos.clone().add(back);
    camera.position.lerp(desiredCam, clamp(dt * 4.5, 0.02, 0.25));
    orbit.target.lerp(drone.pos, clamp(dt * 6.0, 0.05, 0.3));
  }
}

// --- HUD & Telemetry ---
function updateTelemetry() {
  const speed = drone.vel.length();
  const errDist = drone.pos.distanceTo(targetPos);
  const wv = getWindVelocity(simTime);
  const wSpeed = wv.length();
  const rollDeg = radToDeg(drone.roll);
  const pitchDeg = radToDeg(drone.pitch);

  simDot.classList.toggle('live', running);
  simHud.textContent = running
    ? (autopilot ? `AUTOPILOT · GATE ${activeGate + 1}/${GATE_DEFS.length}` : 'MANUAL HOVER · 6-DOF')
    : 'PAUSED · QUADROTOR';

  windPill.textContent = windOn
    ? (gustTimer > 0 ? `GUST ${wSpeed.toFixed(1)} m/s` : `WIND ${wSpeed.toFixed(1)} m/s`)
    : 'WIND OFF';
  windPill.classList.toggle('wind-active', windOn && wSpeed > 0.2);

  attHud.textContent = `R ${rollDeg >= 0 ? '+' : ''}${rollDeg.toFixed(1)}° · P ${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}° · Y ${drone.pos.y.toFixed(2)}m`;

  modePill.textContent = autopilot ? 'AUTOPILOT' : 'MANUAL';
  modePill.classList.toggle('manual', !autopilot);

  const rows = [
    ['高度 Altitude', `${drone.pos.y.toFixed(2)} m`],
    ['飛行速度 Speed', `${speed.toFixed(2)} m/s`],
    ['橫滾 / 俯仰', `${rollDeg.toFixed(1)}° / ${pitchDeg.toFixed(1)}°`],
    ['追蹤誤差 Error', `${errDist.toFixed(2)} m`],
    ['通過閘門 Gates', `${gatesPassed}`],
    ['側風干擾 Force', `${drone.windForce.length().toFixed(2)} N`]
  ];
  metricsEl.innerHTML = rows
    .map(([k, v]) => `<div class="metric"><span>${k}</span><b>${v}</b></div>`)
    .join('');
}

// --- Controls & UI Wiring ---
function bindSlider(id, outId, key, manualTrigger = false) {
  const el = $(id);
  const out = $(outId);
  el.oninput = () => {
    params[key] = +el.value;
    out.textContent = (+el.value).toFixed(1);
    if (manualTrigger && autopilot) {
      setAutopilot(false);
    }
  };
}

bindSlider('kp', 'kp-out', 'kp');
bindSlider('kd', 'kd-out', 'kd');
bindSlider('ki', 'ki-out', 'ki');
bindSlider('windStrength', 'wind-out', 'windStrength');
bindSlider('targetY', 'ty-out', 'targetY', true);
bindSlider('targetX', 'tx-out', 'targetX', true);
bindSlider('targetZ', 'tz-out', 'targetZ', true);

function setAutopilot(val) {
  autopilot = val;
  $('autopilot').textContent = autopilot ? '穿環競速：開' : '穿環競速：關';
  $('autopilot').classList.toggle('btn-active', autopilot);
  statusEl.textContent = autopilot ? '自動穿環競速模式 · 6 閘門循環' : '手動定點懸停模式 · 可調整目標 XYZ';
}

$('play').onclick = () => {
  running = !running;
  $('play').textContent = running ? '暫停' : '繼續';
  statusEl.textContent = running ? '6-DOF 串級 PID 飛控運作中' : '模擬已暫停';
};

$('autopilot').onclick = () => setAutopilot(!autopilot);

$('wind').onclick = () => {
  windOn = !windOn;
  $('wind').textContent = windOn ? '陣風干擾：開' : '陣風干擾：關';
  $('wind').classList.toggle('btn-active', windOn);
};

$('gust').onclick = () => {
  if (!windOn) {
    windOn = true;
    $('wind').textContent = '陣風干擾：開';
    $('wind').classList.add('btn-active');
  }
  const a = Math.random() * Math.PI * 2;
  gustDir.set(Math.cos(a), 0.12, Math.sin(a)).normalize();
  gustTimer = 1.4;
  statusEl.textContent = '觸發瞬間強陣風脈衝！觀察 PID 姿態補償';
};

function resetSim() {
  drone.pos.set(0, 1.4, 0);
  drone.vel.set(0, 0, 0);
  drone.roll = drone.pitch = drone.yaw = 0;
  drone.p = drone.q = drone.r = 0;
  drone.errInt.set(0, 0, 0);
  activeGate = 0;
  gatesPassed = 0;
  gustTimer = 0;
  resetTrail();
  statusEl.textContent = '已重置四軸無人機與競速進度';
}

$('reset').onclick = resetSim;

const CAMERA_VIEWS = {
  iso: { pos: [8.8, 6.2, 9.2], target: [0, 1.8, 0] },
  side: { pos: [0, 3.0, 11.8], target: [0, 2.2, 0] },
  top: { pos: [0, 14.5, 0.2], target: [0, 0, 0] }
};

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.cam-preset').forEach(b => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    camMode = btn.dataset.view;
    if (CAMERA_VIEWS[camMode]) {
      camera.position.set(...CAMERA_VIEWS[camMode].pos);
      orbit.target.set(...CAMERA_VIEWS[camMode].target);
      orbit.update();
    }
  };
});

// --- Resize & Main Animation Loop ---
function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(300, Math.round(rect.width));
  const h = Math.max(300, Math.round(rect.height));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();
resetTrail();

let prevTime = performance.now();
let acc = 0;
let uiTimer = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;

  if (running) {
    acc += dt;
    const step = 1 / 120;
    while (acc >= step) {
      stepPhysics(step);
      acc -= step;
    }
  }

  syncVisuals(dt);
  orbit.update();
  renderer.render(scene, camera);

  uiTimer += dt;
  if (uiTimer >= 0.08) {
    uiTimer = 0;
    updateTelemetry();
  }
}

updateTelemetry();
requestAnimationFrame(animate);
