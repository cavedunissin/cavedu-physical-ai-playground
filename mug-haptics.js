import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { USDZLoader } from 'three/addons/loaders/USDZLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FilesetResolver, HandLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/+esm';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const viewportWrap = $('viewport-wrap');
const dropzone = $('dropzone');
const statusMsg = $('status-msg');
const hudState = $('hud-state');
const assetBadge = $('asset-badge');

const btnWebcam = $('btn-webcam');
const btnPhoto = $('btn-photo');
const btnImport = $('btn-import');
const btnDropTest = $('btn-drop-test');
const btnReset = $('btn-reset');
const inputPhoto = $('input-photo');
const inputModel = $('input-model');
const backendUrlInput = $('backend-url');

const camWrap = $('cam-wrap');
const btnCamToggle = $('btn-cam-toggle');
const webcamVideo = $('webcam-video');
const handOverlay = $('hand-overlay');
const camPlaceholder = $('cam-placeholder');

const sliderWeight = $('slider-weight');
const valWeight = $('val-weight');
const sliderShake = $('slider-shake');
const valShake = $('val-shake');
const sliderPinch = $('slider-pinch');
const valPinch = $('val-pinch');

const teleDepth = $('tele-depth');
const telePinch = $('tele-pinch');
const telePressure = $('tele-pressure');
const teleImpacts = $('tele-impacts');

// ---------------------------------------------------------------------------
// Three.js PBR Studio
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;

const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 20);
camera.position.set(0, 0.34, 0.56);

const orbit = new OrbitControls(camera, canvas);
orbit.enableDamping = true;
orbit.dampingFactor = 0.07;
orbit.target.set(0, 0.08, 0);
orbit.minDistance = 0.22;
orbit.maxDistance = 1.4;
orbit.maxPolarAngle = Math.PI * 0.49;

const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.4);
keyLight.position.set(0.9, 1.5, 1.1);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
fillLight.position.set(-1.1, 0.8, 0.6);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
rimLight.position.set(0, 0.9, -1.2);
scene.add(rimLight);
scene.add(new THREE.AmbientLight(0xdbeafe, 0.28));

const tableMesh = new THREE.Mesh(
  new THREE.BoxGeometry(1.15, 0.04, 0.82),
  new THREE.MeshStandardMaterial({ color: 0x1e2533, roughness: 0.72, metalness: 0.12 })
);
tableMesh.position.set(0, -0.02, 0);
tableMesh.receiveShadow = true;
scene.add(tableMesh);

const grid = new THREE.GridHelper(1.06, 20, 0x334155, 0x1e293b);
grid.position.y = 0.0006;
scene.add(grid);

const mugRoot = new THREE.Group();
scene.add(mugRoot);

// Shattered Ceramic Shards System (Dent on medium impact, Shatter on heavy impact!)
const shatterGroup = new THREE.Group();
scene.add(shatterGroup);
let mugHp = 100;
let isShattered = false;
const shards = [];

function clearShards() {
  while (shatterGroup.children.length) shatterGroup.remove(shatterGroup.children[0]);
  shards.length = 0;
  isShattered = false;
  mugHp = 100;
  mugRoot.visible = true;
}

function dentMugAtImpact(impulse) {
  mugHp = Math.max(0, mugHp - Math.round(impulse * 22));
  const impactAngle = Math.random() * Math.PI * 2;
  const ix = Math.cos(impactAngle) * 0.04;
  const iz = Math.sin(impactAngle) * 0.04;
  const iy = 0.02 + Math.random() * 0.06;
  const dentDepth = THREE.MathUtils.clamp(impulse * 0.0045, 0.004, 0.014);
  mugRoot.traverse((n) => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const pos = n.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const d = Math.hypot(vx - ix, vy - iy, vz - iz);
      if (d < 0.036) {
        const w = (1 - d / 0.036);
        const rXZ = Math.max(0.001, Math.hypot(vx, vz));
        pos.setX(i, vx - (vx / rXZ) * dentDepth * w);
        pos.setZ(i, vz - (vz / rXZ) * dentDepth * w);
      }
    }
    pos.needsUpdate = true;
    n.geometry.computeVertexNormals();
  });
  statusMsg.textContent = `💥 撞擊力道過大（衝量 ${impulse.toFixed(1)}）！杯身已凹陷，剩餘耐久 ${mugHp}%`;
}

function playCeramicShatter() {
  unlockAudio();
  if (!audioCtx || audioCtx.state !== 'running') return;
  for (let i = 0; i < 6; i++) {
    setTimeout(() => playCeramicImpact(1.2 + Math.random() * 1.1), i * 32);
  }
}

function shatterMug(origin) {
  if (isShattered) return;
  isShattered = true;
  mugHp = 0;
  mugRoot.visible = false;
  physState = 'IDLE';
  // stepPhysics stops running once shattered, so set the HUD here or it
  // stays stuck on AIRBORNE.
  hudState.textContent = '💥 SHATTERED · 杯子已摔破（請按復原）';
  grabbingHandId = -1;
  mouseGrab = false;
  applyMugHighlight('none', 0);
  playCeramicShatter();
  triggerShake(3.2, shakeIntensity);

  const shardMats = [
    new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.25, clearcoat: 0.6, side: THREE.DoubleSide }),
    new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.22, clearcoat: 0.7, side: THREE.DoubleSide })
  ];
  for (let i = 0; i < 18; i++) {
    const geo = new THREE.TetrahedronGeometry(0.014 + Math.random() * 0.014, 0);
    geo.scale(1.4, 0.35, 1.1);
    const mesh = new THREE.Mesh(geo, shardMats[i % 5 === 0 ? 1 : 0]);
    mesh.castShadow = true;
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.06,
      Math.max(0.02, origin.y + 0.03 + Math.random() * 0.06),
      origin.z + (Math.random() - 0.5) * 0.06
    );
    const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.5;
    const spd = 0.55 + Math.random() * 1.1;
    shatterGroup.add(mesh);
    shards.push({
      mesh,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 0.6 + Math.random() * 1.1, Math.sin(ang) * spd),
      rot: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14)
    });
  }
  statusMsg.textContent = '💥 馬克杯摔破了！請點擊「↺ 復原初始場景」換一個新杯子！';
}

// Contact / Hover / Grabbed Highlight Halo on tabletop + mug emissive helper
const contactHaloMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.0,
  side: THREE.DoubleSide
});
const contactHalo = new THREE.Mesh(new THREE.RingGeometry(0.062, 0.076, 48), contactHaloMat);
contactHalo.rotation.x = -Math.PI / 2;
contactHalo.position.y = 0.002;
scene.add(contactHalo);

function applyMugHighlight(mode, pressure = 0) {
  // mode: 'none' | 'hover' | 'contact' | 'grabbed'
  mugRoot.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    const mats = Array.isArray(n.material) ? n.material : [n.material];
    mats.forEach((m) => {
      if (!m.emissive) return;
      if (mode === 'grabbed') {
        m.emissive.setHex(0x10b981);
        m.emissiveIntensity = 0.34;
      } else if (mode === 'contact') {
        m.emissive.setHex(pressure > 0.5 ? 0xef4444 : 0xf59e0b);
        m.emissiveIntensity = 0.22 + pressure * 0.32;
      } else if (mode === 'hover') {
        m.emissive.setHex(0x38bdf8);
        m.emissiveIntensity = 0.26;
      } else {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0.0;
      }
    });
  });

  contactHalo.position.set(mugRoot.position.x, 0.0025, mugRoot.position.z);
  if (mode === 'grabbed') {
    contactHaloMat.color.setHex(0x34d399);
    contactHaloMat.opacity = 0.85;
    contactHalo.scale.setScalar(1.08);
  } else if (mode === 'contact') {
    contactHaloMat.color.setHex(pressure > 0.5 ? 0xef4444 : 0xf59e0b);
    contactHaloMat.opacity = 0.78;
    contactHalo.scale.setScalar(1.04 + pressure * 0.14);
  } else if (mode === 'hover') {
    contactHaloMat.color.setHex(0x38bdf8);
    contactHaloMat.opacity = 0.65;
    contactHalo.scale.setScalar(1.02);
  } else {
    contactHaloMat.opacity = 0.0;
  }
}

// ---------------------------------------------------------------------------
// Pseudo-Haptics Engine (Camera Shake + Pressure Halo + Ceramic Web Audio)
// ---------------------------------------------------------------------------
let audioCtx = null;
let lastImpactAt = 0;
let impactCount = 0;
let shakeAmp = 0;
let shakeTime = 0;
const appliedShake = new THREE.Vector3();

function unlockAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
}

function playCeramicImpact(impulse) {
  if (impulse < 0.08) return;
  const now = performance.now();
  if (now - lastImpactAt < 45) return;
  lastImpactAt = now;
  impactCount++;
  if (teleImpacts) teleImpacts.textContent = String(impactCount);

  unlockAudio();
  if (!audioCtx || audioCtx.state !== 'running') return;
  const t0 = audioCtx.currentTime;
  const scale = Math.min(1, Math.pow(impulse / 1.4, 0.75));
  const master = audioCtx.createGain();
  master.gain.setValueAtTime(0.45 * scale, t0);
  master.connect(audioCtx.destination);

  const jitter = 0.96 + Math.random() * 0.08;
  [
    { f: 1120 * jitter, a: 0.42, d: 0.14 },
    { f: 2480 * jitter, a: 0.28, d: 0.095 },
    { f: 225 * jitter, a: 0.55, d: 0.06 }
  ].forEach((p) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.frequency.setValueAtTime(p.f, t0);
    osc.frequency.exponentialRampToValueAtTime(p.f * 0.96, t0 + p.d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(p.a, t0 + 0.0025);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + p.d);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + p.d + 0.015);
  });
}

function triggerShake(impulse, intensity) {
  if (intensity <= 0.001 || impulse <= 0.05) return;
  shakeAmp = Math.max(shakeAmp, Math.min(0.032, impulse * 0.011 * intensity));
  shakeTime = 0;
}

function makePressureRing() {
  const group = new THREE.Group();
  const outerMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthTest: false });
  group.add(new THREE.Mesh(new THREE.RingGeometry(0.012, 0.018, 32), outerMat));
  group.add(new THREE.Mesh(new THREE.CircleGeometry(0.011, 24), innerMat));
  group.visible = false;
  group.renderOrder = 999;
  scene.add(group);
  return { group, outerMat, innerMat };
}
const pressureRings = [makePressureRing(), makePressureRing()];

// ---------------------------------------------------------------------------
// Mug Builder (Default PBR + Photo UV-Mapped Mug + GLB/USDZ Normalizer)
// ---------------------------------------------------------------------------
let mugRadius = 0.055;
let mugHeight = 0.135;

function createCeramicMug(photoTexture = null) {
  const group = new THREE.Group();
  const pts = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.04, 0), new THREE.Vector2(0.044, 0.006),
    new THREE.Vector2(0.045, 0.098), new THREE.Vector2(0.044, 0.104), new THREE.Vector2(0.039, 0.104),
    new THREE.Vector2(0.037, 0.098), new THREE.Vector2(0.036, 0.011), new THREE.Vector2(0, 0.011)
  ];
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14
  });
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  if (photoTexture) {
    const wrapMat = new THREE.MeshPhysicalMaterial({
      map: photoTexture,
      roughness: 0.28,
      clearcoat: 0.65
    });
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.0454, 0.0444, 0.084, 56, 1, true), wrapMat);
    wrap.position.y = 0.052;
    group.add(wrap);
  } else {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0453, 0.0453, 0.016, 56, 1, true),
      new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.18, clearcoat: 0.85 })
    );
    band.position.y = 0.074;
    group.add(band);
  }

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.043, 0.082, 0), new THREE.Vector3(0.070, 0.080, 0),
    new THREE.Vector3(0.074, 0.052, 0), new THREE.Vector3(0.068, 0.025, 0),
    new THREE.Vector3(0.043, 0.022, 0)
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 28, 0.0068, 16, false), mat);
  handle.castShadow = true;
  group.add(handle);
  return group;
}

function setMugObject(obj, label) {
  while (mugRoot.children.length) mugRoot.remove(mugRoot.children[0]);
  obj.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
  obj.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(obj);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);
  const scale = 0.135 / Math.max(rawSize.x, rawSize.y, rawSize.z, 1e-4);

  const wrap = new THREE.Group();
  obj.scale.multiplyScalar(scale);
  obj.position.set(-rawCenter.x * scale, -rawBox.min.y * scale, -rawCenter.z * scale);
  wrap.add(obj);
  mugRoot.add(wrap);

  wrap.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(wrap);
  const normSize = new THREE.Vector3();
  normBox.getSize(normSize);
  mugRadius = Math.max(0.035, Math.max(normSize.x, normSize.z) * 0.48);
  mugHeight = Math.max(0.07, normSize.y);
  assetBadge.textContent = label;
  resetMug();
}

// ---------------------------------------------------------------------------
// MediaPipe Dual-Hand Tracking + Z-Axis Depth Estimation
// ---------------------------------------------------------------------------
const HAND_CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]
];
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

let landmarker = null;
let camStream = null;
let tracking = false;
let lastVideoTime = -1;
const overlayCtx = handOverlay.getContext('2d');

function makeHandRig(hex) {
  const group = new THREE.Group();
  group.visible = false;
  const jMat = new THREE.MeshPhysicalMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.25, transparent: true, opacity: 0.72 });
  const bMat = new THREE.MeshPhysicalMaterial({ color: 0xcbd5e1, emissive: hex, emissiveIntensity: 0.14, transparent: true, opacity: 0.48 });
  const joints = Array.from({ length: 21 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10), jMat);
    group.add(m);
    return m;
  });
  const bones = HAND_CONNECTIONS.map(() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0045, 1, 8), bMat);
    group.add(m);
    return m;
  });
  scene.add(group);
  return { group, joints, bones };
}

const handRigs = [makeHandRig(0x38bdf8), makeHandRig(0xa78bfa)];
const handsState = [0, 1].map((id) => ({
  id, active: false,
  palmPos: new THREE.Vector3(), pinchPos: new THREE.Vector3(),
  thumbTip: new THREE.Vector3(), indexTip: new THREE.Vector3(),
  pinchDist: 1, estimatedZ: 0, wristQuat: new THREE.Quaternion(),
  lms3D: Array.from({ length: 21 }, () => new THREE.Vector3()),
  inited: false
}));

const _vA = new THREE.Vector3(), _vB = new THREE.Vector3(), _dir = new THREE.Vector3();
const _mid = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _bX = new THREE.Vector3(), _bY = new THREE.Vector3(), _bZ = new THREE.Vector3(), _rotM = new THREE.Matrix4();

function updateHands(pinchThresh) {
  if (!tracking || !landmarker || webcamVideo.readyState < 2) return;
  if (webcamVideo.currentTime === lastVideoTime) return;
  lastVideoTime = webcamVideo.currentTime;

  const vw = webcamVideo.videoWidth || 640;
  const vh = webcamVideo.videoHeight || 480;
  if (handOverlay.width !== vw || handOverlay.height !== vh) {
    handOverlay.width = vw;
    handOverlay.height = vh;
  }

  const res = landmarker.detectForVideo(webcamVideo, performance.now());
  const detected = res.landmarks || [];

  overlayCtx.clearRect(0, 0, vw, vh);
  detected.forEach((lms, i) => {
    overlayCtx.strokeStyle = i === 0 ? '#38bdf8' : '#a78bfa';
    overlayCtx.lineWidth = 2.5;
    overlayCtx.beginPath();
    HAND_CONNECTIONS.forEach(([a, b]) => {
      overlayCtx.moveTo((1 - lms[a].x) * vw, lms[a].y * vh);
      overlayCtx.lineTo((1 - lms[b].x) * vw, lms[b].y * vh);
    });
    overlayCtx.stroke();
  });

  for (let i = 0; i < 2; i++) {
    const st = handsState[i];
    const rig = handRigs[i];
    if (i >= detected.length) {
      st.active = false;
      st.inited = false;
      rig.group.visible = false;
      continue;
    }
    const lms = detected[i];
    st.active = true;
    const palmPx = Math.hypot((lms[9].x - lms[0].x) * vw, (lms[9].y - lms[0].y) * vh);
    const targetZ = THREE.MathUtils.clamp(((115 - palmPx) / 115) * 0.46, -0.32, 0.32);
    st.estimatedZ = st.inited ? THREE.MathUtils.lerp(st.estimatedZ, targetZ, 0.28) : targetZ;

    const alpha = st.inited ? 0.42 : 1.0;
    for (let j = 0; j < 21; j++) {
      const wx = (0.5 - lms[j].x) * 0.62;
      const wy = (1.0 - lms[j].y) * 0.44 + 0.04;
      const wz = st.estimatedZ + lms[j].z * 0.28;
      if (alpha >= 1) st.lms3D[j].set(wx, wy, wz);
      else st.lms3D[j].lerp(_vA.set(wx, wy, wz), alpha);
    }
    st.inited = true;

    st.thumbTip.copy(st.lms3D[4]);
    st.indexTip.copy(st.lms3D[8]);
    st.pinchPos.addVectors(st.thumbTip, st.indexTip).multiplyScalar(0.5);
    st.palmPos.copy(st.lms3D[0]).add(st.lms3D[5]).add(st.lms3D[9]).add(st.lms3D[17]).multiplyScalar(0.25);
    st.pinchDist = Math.hypot(lms[4].x - lms[8].x, lms[4].y - lms[8].y, (lms[4].z - lms[8].z) * 0.6);

    _bY.subVectors(st.lms3D[9], st.lms3D[0]).normalize();
    _bX.subVectors(st.lms3D[5], st.lms3D[17]).normalize();
    _bZ.crossVectors(_bX, _bY).normalize();
    if (_bZ.lengthSq() > 0.001) {
      _bX.crossVectors(_bY, _bZ).normalize();
      _rotM.makeBasis(_bX, _bY, _bZ);
      st.wristQuat.setFromRotationMatrix(_rotM);
    }

    rig.group.visible = true;
    for (let j = 0; j < 21; j++) rig.joints[j].position.copy(st.lms3D[j]);
    HAND_CONNECTIONS.forEach(([a, b], k) => {
      _vA.copy(st.lms3D[a]);
      _vB.copy(st.lms3D[b]);
      _dir.subVectors(_vB, _vA);
      const len = _dir.length();
      const bone = rig.bones[k];
      if (len < 1e-4) { bone.visible = false; return; }
      bone.visible = true;
      _mid.addVectors(_vA, _vB).multiplyScalar(0.5);
      bone.position.copy(_mid);
      bone.scale.set(1, len, 1);
      bone.quaternion.setFromUnitVectors(_up, _dir.normalize());
    });
  }
}

// ---------------------------------------------------------------------------
// Physics + Grasp State Machine + Spring-Damper + Inertial Tilt
// ---------------------------------------------------------------------------
let physState = 'IDLE'; // IDLE | GRABBED | AIRBORNE
let grabbingHandId = -1;
let mouseGrab = false;
const mouseTarget = new THREE.Vector3();
const mugVel = new THREE.Vector3();
const grabPosOffset = new THREE.Vector3();
const grabRotOffset = new THREE.Quaternion();
const targetPos = new THREE.Vector3();
const targetQuat = new THREE.Quaternion();

let weight = 0.55;
let shakeIntensity = 1.0;
let pinchThreshold = 0.065;

function resetMug() {
  physState = 'IDLE';
  // stepPhysics stops running once shattered, so set the HUD here or it
  // stays stuck on AIRBORNE.
  hudState.textContent = '💥 SHATTERED · 杯子已摔破（請按復原）';
  grabbingHandId = -1;
  mouseGrab = false;
  mugRoot.position.set(0, 0, 0);
  mugRoot.quaternion.identity();
  mugVel.set(0, 0, 0);
}

const _invQ = new THREE.Quaternion(), _tiltQ = new THREE.Quaternion(), _tiltAx = new THREE.Vector3();
const _upQ = new THREE.Quaternion(), _acc = new THREE.Vector3(), _center = new THREE.Vector3();
const _localPt = new THREE.Vector3();
const _cG = new THREE.Color(0x22c55e), _cA = new THREE.Color(0xf59e0b), _cR = new THREE.Color(0xef4444), _cT = new THREE.Color();

function stepPhysics(dt) {
  const safeDt = Math.min(dt, 0.05);

  // Pressure rings & hand telemetry + hover/contact detection
  let maxPressure = 0, minPinch = null, activeZ = null, anyHandNear = false;
  _center.set(0, mugHeight * 0.5, 0).applyQuaternion(mugRoot.quaternion).add(mugRoot.position);
  const envelopeR = Math.max(mugRadius, mugHeight * 0.52) + 0.055;
  handsState.forEach((h, idx) => {
    const ring = pressureRings[idx];
    if (h.active) {
      if (h.pinchPos.distanceTo(_center) <= envelopeR) anyHandNear = true;
      if (minPinch === null || h.pinchDist < minPinch) minPinch = h.pinchDist;
      if (activeZ === null) activeZ = h.estimatedZ;
      _invQ.copy(mugRoot.quaternion).invert();
      let bestD = 0, bestPt = null, bestN = null;
      [h.indexTip, h.thumbTip].forEach((tip) => {
        _localPt.copy(tip).sub(mugRoot.position).applyQuaternion(_invQ);
        if (_localPt.y < -0.01 || _localPt.y > mugHeight + 0.01) return;
        const r = Math.hypot(_localPt.x, _localPt.z);
        const shell = mugRadius + 0.014;
        if (r < shell) {
          const dn = THREE.MathUtils.clamp((shell - r) / 0.038, 0, 1);
          if (dn > bestD) {
            bestD = dn;
            const ang = Math.atan2(_localPt.z, _localPt.x);
            bestPt = new THREE.Vector3(Math.cos(ang) * mugRadius, THREE.MathUtils.clamp(_localPt.y, 0.01, mugHeight - 0.01), Math.sin(ang) * mugRadius);
            bestN = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
          }
        }
      });
      if (bestPt && bestD > 0.01) {
        maxPressure = Math.max(maxPressure, bestD);
        const wN = bestN.applyQuaternion(mugRoot.quaternion).normalize();
        const wP = bestPt.applyQuaternion(mugRoot.quaternion).add(mugRoot.position).addScaledVector(wN, 0.002);
        ring.group.visible = true;
        ring.group.position.copy(wP);
        ring.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), wN);
        ring.group.scale.setScalar(0.75 + bestD * 1.35);
        _cT.lerpColors(bestD < 0.5 ? _cG : _cA, bestD < 0.5 ? _cA : _cR, bestD < 0.5 ? bestD * 2 : (bestD - 0.5) * 2);
        ring.outerMat.color.copy(_cT);
        ring.innerMat.color.copy(_cT);
      } else {
        ring.group.visible = false;
      }
    } else {
      ring.group.visible = false;
    }
  });

  if (!mouseGrab) {
    if (physState === 'GRABBED' && grabbingHandId >= 0 && grabbingHandId < 2) {
      const ch = handsState[grabbingHandId];
      if (!ch || !ch.active || ch.pinchDist > pinchThreshold * 1.28) {
        grabbingHandId = -1;
        physState = 'AIRBORNE';
      }
    }
    _center.set(0, mugHeight * 0.5, 0).applyQuaternion(mugRoot.quaternion).add(mugRoot.position);
    for (const h of handsState) {
      if (!h.active || h.id === grabbingHandId) continue;
      if (h.pinchDist < pinchThreshold && h.pinchPos.distanceTo(_center) <= Math.max(mugRadius, mugHeight * 0.52) + 0.055) {
        physState = 'GRABBED';
        grabbingHandId = h.id;
        grabPosOffset.set(0, -mugHeight * 0.42, 0);
        _invQ.copy(h.wristQuat).invert();
        grabRotOffset.multiplyQuaternions(_invQ, mugRoot.quaternion);
        break;
      }
    }
  }

  const massFactor = 0.5 + weight * 1.6;
  if (physState === 'GRABBED') {
    const k = THREE.MathUtils.lerp(240, 62, weight);
    const c = 2 * Math.sqrt(k) * THREE.MathUtils.lerp(0.72, 0.96, weight);
    if (mouseGrab) {
      targetPos.copy(mouseTarget).add(grabPosOffset);
      targetQuat.copy(grabRotOffset);
    } else {
      const h = handsState[grabbingHandId];
      if (h?.active) {
        targetPos.copy(h.palmPos).add(grabPosOffset);
        targetQuat.multiplyQuaternions(h.wristQuat, grabRotOffset);
      }
    }
    targetPos.y = Math.max(0, targetPos.y);
    _acc.subVectors(targetPos, mugRoot.position).multiplyScalar(k).addScaledVector(mugVel, -c);
    mugVel.addScaledVector(_acc, safeDt);
    mugRoot.position.addScaledVector(mugVel, safeDt);
    if (mugRoot.position.y < 0) {
      const sp = Math.abs(mugVel.y);
      mugRoot.position.y = 0;
      mugVel.y = 0;
      if (sp > 0.35) {
        const imp = sp * massFactor;
        triggerShake(imp, shakeIntensity);
        playCeramicImpact(imp);
        if (imp >= 2.8) shatterMug(mugRoot.position);
        else if (imp >= 1.55) {
          dentMugAtImpact(imp);
          if (mugHp <= 0) shatterMug(mugRoot.position);
        }
      }
    }
    const spdXZ = Math.hypot(mugVel.x, mugVel.z);
    const tiltAng = THREE.MathUtils.clamp(spdXZ * (0.14 + weight * 0.32), 0, 0.42);
    if (tiltAng > 0.004) {
      _tiltAx.set(mugVel.z, 0, -mugVel.x).normalize();
      _tiltQ.setFromAxisAngle(_tiltAx, tiltAng);
      targetQuat.premultiply(_tiltQ);
    }
    mugRoot.quaternion.slerp(targetQuat, 1 - Math.exp(-THREE.MathUtils.lerp(18, 6.5, weight) * safeDt));
  } else if (physState === 'AIRBORNE') {
    mugVel.y += -9.81 * safeDt;
    mugVel.multiplyScalar(1 - 0.35 * safeDt);
    mugRoot.position.addScaledVector(mugVel, safeDt);
    mugRoot.quaternion.slerp(_upQ, 1 - Math.exp(-5 * safeDt));
    if (mugRoot.position.y <= 0) {
      mugRoot.position.y = 0;
      const sp = Math.abs(mugVel.y);
      // One frame of gravity alone is ~0.16 m/s; below 0.35 treat as settled
      // contact, otherwise the mug micro-bounces forever and the impact
      // counter runs away while the state never returns to IDLE.
      if (sp > 0.35) {
        const imp = sp * massFactor;
        triggerShake(imp, shakeIntensity);
        playCeramicImpact(imp);
        if (imp >= 2.8) {
          shatterMug(mugRoot.position);
          return;
        } else if (imp >= 1.55) {
          dentMugAtImpact(imp);
          if (mugHp <= 0) {
            shatterMug(mugRoot.position);
            return;
          }
        }
        mugVel.y = sp * 0.26;
        mugVel.x *= 0.62;
        mugVel.z *= 0.62;
      } else {
        mugVel.y = 0;
        mugVel.x *= 0.72;
        mugVel.z *= 0.72;
        if (Math.hypot(mugVel.x, mugVel.z) < 0.05) {
          mugVel.set(0, 0, 0);
          physState = 'IDLE';
        }
      }
    }
    if (Math.abs(mugRoot.position.x) > 0.46) { mugRoot.position.x = Math.sign(mugRoot.position.x) * 0.46; mugVel.x *= -0.45; }
    if (Math.abs(mugRoot.position.z) > 0.34) { mugRoot.position.z = Math.sign(mugRoot.position.z) * 0.34; mugVel.z *= -0.45; }
    if (mugRoot.position.y <= 0.001 && mugVel.lengthSq() < 0.0008) {
      mugVel.set(0, 0, 0);
      mugRoot.position.y = 0;
      physState = 'IDLE';
    }
  }

  hudState.textContent = isShattered
    ? '💥 SHATTERED · 杯子已摔破（請按復原）'
    : physState === 'GRABBED'
      ? 'GRABBED · 已抓取高亮中'
      : physState === 'AIRBORNE'
        ? 'AIRBORNE · 重力落下中'
        : maxPressure > 0.01
          ? 'CONTACT · 接觸壓力感測中'
          : anyHandNear || mouseHoveringMug
            ? 'READY · 手部已進入抓取範圍'
            : `IDLE · 耐久 ${mugHp}%`;
  teleDepth.textContent = activeZ !== null ? `${activeZ.toFixed(2)} m` : '-- m';
  telePinch.textContent = minPinch !== null ? minPinch.toFixed(3) : '--';
  telePressure.textContent = `${Math.round(maxPressure * 100)}%`;

  if (physState === 'GRABBED') applyMugHighlight('grabbed', maxPressure);
  else if (maxPressure > 0.01) applyMugHighlight('contact', maxPressure);
  else if (anyHandNear || mouseHoveringMug) applyMugHighlight('hover', 0);
  else applyMugHighlight('none', 0);
}

// ---------------------------------------------------------------------------
// Asset Upload & Drag-and-Drop (Works Offline in Browser + Optional Backend)
// ---------------------------------------------------------------------------
const gltfLoader = new GLTFLoader();
const usdzLoader = new USDZLoader();

async function handlePhoto(file) {
  if (!file) return;
  unlockAudio();
  const base = backendUrlInput.value.trim().replace(/\/$/, '');
  if (base) {
    try {
      statusMsg.textContent = '上傳至後端 AI 重建 3D 網格中…';
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${base}/api/image-to-3d`, { method: 'POST', body: fd });
      const data = await res.json();
      const gltf = await gltfLoader.loadAsync(data.model_url.startsWith('http') ? data.model_url : `${base}${data.model_url}`);
      setMugObject(gltf.scene, `Photo-to-3D (${data.mode || 'Backend'})`);
      statusMsg.textContent = '已完成後端 3D 網格重建！';
      return;
    } catch {
      statusMsg.textContent = '後端未連線，自動切換為瀏覽器本地 Photo-to-Mug 貼圖！';
    }
  }
  const url = URL.createObjectURL(file);
  new THREE.TextureLoader().load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    setMugObject(createCeramicMug(tex), '照片貼圖 3D 馬克杯');
    statusMsg.textContent = `已將「${file.name}」貼圖至 3D 馬克杯，立刻抓取把玩！`;
    URL.revokeObjectURL(url);
  });
}

async function handleModel(file) {
  if (!file) return;
  unlockAudio();
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return handlePhoto(file);
  const url = URL.createObjectURL(file);
  try {
    if (ext === '.usdz') {
      const grp = await usdzLoader.loadAsync(url);
      setMugObject(grp, file.name);
    } else {
      const gltf = await gltfLoader.loadAsync(url);
      setMugObject(gltf.scene, file.name);
    }
    statusMsg.textContent = `已載入並正規化：${file.name}`;
  } catch (e) {
    statusMsg.textContent = `模型載入失敗：${e.message}`;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// UI Events + Shift-Mouse Drag + Boot
// ---------------------------------------------------------------------------
setMugObject(createCeramicMug(), '內建 PBR 陶瓷杯');

btnWebcam.onclick = async () => {
  unlockAudio();
  if (tracking) {
    tracking = false;
    camStream?.getTracks().forEach((t) => t.stop());
    camStream = null;
    webcamVideo.srcObject = null;
    handRigs.forEach((r) => { r.group.visible = false; });
    camPlaceholder.classList.remove('hidden');
    btnWebcam.textContent = '🖐️ 啟動 Webcam 雙手追蹤';
    return;
  }
  btnWebcam.disabled = true;
  btnWebcam.textContent = '載入 MediaPipe…';
  try {
    if (!landmarker) {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 2
      });
    }
    camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    webcamVideo.srcObject = camStream;
    await webcamVideo.play();
    tracking = true;
    camWrap.classList.remove('collapsed');
    camPlaceholder.classList.add('hidden');
    btnWebcam.textContent = '⏹️ 關閉 Webcam 追蹤';
  } catch (e) {
    statusMsg.textContent = `Webcam 啟動失敗：${e.message}`;
    btnWebcam.textContent = '🖐️ 啟動 Webcam 雙手追蹤';
  } finally {
    btnWebcam.disabled = false;
  }
};

btnCamToggle.onclick = () => camWrap.classList.toggle('collapsed');
btnPhoto.onclick = () => { unlockAudio(); inputPhoto.value = ''; inputPhoto.click(); };
inputPhoto.onchange = (e) => handlePhoto(e.target.files?.[0]);
btnImport.onclick = () => { unlockAudio(); inputModel.value = ''; inputModel.click(); };
inputModel.onchange = (e) => handleModel(e.target.files?.[0]);
btnReset.onclick = () => {
  unlockAudio();
  resetToInitialScene();
};

function resetToInitialScene() {
  clearShards();
  // 1. Restore default PBR ceramic mug (even if photo/GLB/USDZ was loaded)
  setMugObject(createCeramicMug(), '內建 PBR 陶瓷杯');
  // 2. Reset camera & orbit target
  camera.position.set(0, 0.34, 0.56);
  orbit.target.set(0, 0.08, 0);
  orbit.update();
  // 3. Reset sliders & physics parameters
  weight = 0.55;
  shakeIntensity = 1.0;
  pinchThreshold = 0.065;
  sliderWeight.value = '0.55';
  valWeight.textContent = '0.55';
  sliderShake.value = '1.00';
  valShake.textContent = '1.00';
  sliderPinch.value = '0.065';
  valPinch.textContent = '0.065';
  // 4. Clear shake, impacts, pressure rings, and highlights
  shakeAmp = 0;
  impactCount = 0;
  if (teleImpacts) teleImpacts.textContent = '0';
  pressureRings.forEach((r) => { r.group.visible = false; });
  mouseHoveringMug = false;
  applyMugHighlight('none', 0);
  statusMsg.textContent = '已一鍵復原至初始場景與預設馬克杯；直接拖曳杯子即可抓取';
}
btnDropTest.onclick = () => {
  unlockAudio();
  if (isShattered) clearShards();
  mugRoot.position.set(0, 0.52, 0);
  mugVel.set((Math.random() - 0.5) * 0.3, -2.6, (Math.random() - 0.5) * 0.3);
  physState = 'AIRBORNE';
};

sliderWeight.oninput = () => { weight = +sliderWeight.value; valWeight.textContent = weight.toFixed(2); };
sliderShake.oninput = () => { shakeIntensity = +sliderShake.value; valShake.textContent = shakeIntensity.toFixed(2); };
sliderPinch.oninput = () => { pinchThreshold = +sliderPinch.value; valPinch.textContent = pinchThreshold.toFixed(3); };

viewportWrap.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('show'); });
viewportWrap.addEventListener('dragleave', () => dropzone.classList.remove('show'));
viewportWrap.addEventListener('drop', (e) => { e.preventDefault(); dropzone.classList.remove('show'); handleModel(e.dataTransfer?.files?.[0]); });

// Direct drag fallback: grab the mug with mouse/touch (no Shift needed);
// dragging empty space still orbits the camera.
let mouseHoveringMug = false;
const raycaster = new THREE.Raycaster(), pNDC = new THREE.Vector2(), dragPlane = new THREE.Plane(), dragHit = new THREE.Vector3();
canvas.addEventListener('pointerdown', (ev) => {
  unlockAudio();
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  const r = canvas.getBoundingClientRect();
  pNDC.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pNDC, camera);
  const hits = raycaster.intersectObject(mugRoot, true);
  if (hits.length) {
    orbit.enabled = false;
    mouseGrab = true;
    physState = 'GRABBED';
    grabbingHandId = 99;
    mouseTarget.copy(hits[0].point);
    grabPosOffset.subVectors(mugRoot.position, hits[0].point);
    grabRotOffset.copy(mugRoot.quaternion);
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    dragPlane.setFromNormalAndCoplanarPoint(camDir.negate(), hits[0].point);
  }
});
window.addEventListener('pointermove', (ev) => {
  const r = canvas.getBoundingClientRect();
  pNDC.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pNDC, camera);
  if (mouseGrab) {
    if (raycaster.ray.intersectPlane(dragPlane, dragHit)) mouseTarget.copy(dragHit);
    return;
  }
  const hits = raycaster.intersectObject(mugRoot, true);
  mouseHoveringMug = hits.length > 0;
});
window.addEventListener('pointerup', () => {
  if (mouseGrab) { mouseGrab = false; grabbingHandId = -1; physState = 'AIRBORNE'; orbit.enabled = true; }
});

function resize() {
  const w = viewportWrap.clientWidth || 800;
  const h = viewportWrap.clientHeight || 540;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (appliedShake.lengthSq() > 0) { camera.position.sub(appliedShake); appliedShake.set(0, 0, 0); }
  orbit.update();
  updateHands(pinchThreshold);
  if (!isShattered) stepPhysics(dt);
  // Step shattered shards physics
  if (shards.length) {
    shards.forEach((s) => {
      s.vel.y -= 9.81 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rot.x * dt;
      s.mesh.rotation.y += s.rot.y * dt;
      s.mesh.rotation.z += s.rot.z * dt;
      if (s.mesh.position.y <= 0.008) {
        s.mesh.position.y = 0.008;
        s.vel.y = Math.abs(s.vel.y) * 0.28;
        s.vel.x *= 0.78;
        s.vel.z *= 0.78;
        s.rot.multiplyScalar(0.8);
      }
    });
  }
  if (shakeAmp > 0.00015) {
    shakeTime += dt;
    const env = shakeAmp * Math.exp(-14 * shakeTime);
    if (env <= 0.00015) shakeAmp = 0;
    else {
      const t = shakeTime * 58;
      appliedShake.set(Math.sin(t * 1.13) * env, Math.cos(t * 1.71) * env * 1.25, Math.sin(t * 0.89 + 1.1) * env * 0.6);
      camera.position.add(appliedShake);
    }
  }
  renderer.render(scene, camera);
}
animate();
