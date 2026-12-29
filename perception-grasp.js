import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const canvas3d = $('scene3d');
const cam2d = $('cam2d');
const ctx2d = cam2d.getContext('2d');
const hudArm = $('hud-arm');
const hudCv = $('hud-cv');
const statusMsg = $('status-msg');
const targetPill = $('target-pill');
const owlPromptInput = $('owl-prompt');
const confSlider = $('conf-slider');
const confVal = $('conf-val');
const dilSlider = $('dil-slider');
const dilVal = $('dil-val');
const clsBarsEl = $('cls-bars');
const mTarget = $('m-target');
const mCenter = $('m-center');
const mAngle = $('m-angle');
const mSafety = $('m-safety');
const btnGrasp = $('btn-grasp');
const btnRandom = $('btn-randomize');
const btnReset = $('btn-reset');

// ---------------------------------------------------------------------------
// 1. 3D scene + SO-101-style arm (dark STS3215 servos, light PLA fork links)
// ---------------------------------------------------------------------------
// WebGL may be unavailable (blocked GPU, old device): degrade to 2D-only
// instead of letting the whole module die with blank canvases + dead UI.
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
} catch (err) {
  renderer = null;
  const box = $('err-3d');
  if (box) {
    box.classList.add('is-visible');
    $('err-3d-msg').textContent = '⚠️ 此裝置無法啟用 WebGL，3D 工作台無法顯示；右側 2D 感知畫面與抓取流程仍可操作。';
  }
  hudArm.textContent = 'SO-101 · 2D 模式（無 WebGL）';
  statusMsg.textContent = '⚠️ WebGL 不可用，已切換為 2D 感知模式，抓取流程照常可跑。';
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
if (renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 20);
camera.position.set(0.48, 0.42, 0.58);
const overheadCam = new THREE.PerspectiveCamera(42, 460 / 430, 0.05, 10);
overheadCam.position.set(0.18, 0.72, 0.34);
overheadCam.lookAt(0.18, 0.02, 0.0);

const orbit = renderer ? new OrbitControls(camera, canvas3d) : null;
if (orbit) {
  orbit.enableDamping = true;
  orbit.target.set(0.14, 0.08, 0.0);
  orbit.maxPolarAngle = Math.PI * 0.55;
}

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(0.8, 1.4, 0.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.8));

const table = new THREE.Mesh(
  new THREE.BoxGeometry(0.95, 0.03, 0.75),
  new THREE.MeshStandardMaterial({ color: 0x1b2432, roughness: 0.75 })
);
table.position.set(0.12, -0.015, 0);
table.receiveShadow = true;
scene.add(table);
const grid = new THREE.GridHelper(0.8, 16, 0x334155, 0x1e293b);
grid.position.set(0.12, 0.001, 0);
scene.add(grid);
// Drop-zone ring: where a successful grasp carries the object
const dropRing = new THREE.Mesh(
  new THREE.RingGeometry(0.045, 0.052, 40),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
);
dropRing.rotation.x = -Math.PI / 2;
dropRing.position.set(0.30, 0.002, 0.02);
scene.add(dropRing);
const DROP = new THREE.Vector3(0.30, 0, 0.02);

const matPLA = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.5, metalness: 0.05 });
const matServo = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.34, metalness: 0.45 });
const matDark = new THREE.MeshStandardMaterial({ color: 0x141a21, roughness: 0.45, metalness: 0.5 });
const matAccent = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.2 });
const matLens = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.6, emissive: 0x0369a1, emissiveIntensity: 0.5 });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
function servo(scale = 1) {
  const g = new THREE.Group();
  g.add(box(0.046 * scale, 0.04 * scale, 0.034 * scale, matServo));
  g.add(box(0.05 * scale, 0.012 * scale, 0.038 * scale, matDark, 0, -0.02 * scale, 0));
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * scale, 0.015 * scale, 0.007, 24), matAccent);
  horn.rotation.x = Math.PI / 2;
  horn.position.z = 0.02 * scale;
  horn.castShadow = true;
  g.add(horn);
  return g;
}
function forkLink(len, plateW = 0.03) {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    g.add(box(plateW, len, 0.006, matPLA, 0, len / 2, side * 0.021));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(plateW / 2, plateW / 2, 0.006, 20), matPLA);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, len, side * 0.021);
    cap.castShadow = true;
    g.add(cap);
  }
  g.add(box(plateW * 0.7, 0.014, 0.036, matPLA, 0, len * 0.45, 0));
  g.add(box(plateW * 0.7, 0.014, 0.036, matPLA, 0, len * 0.85, 0));
  return g;
}

const armBase = new THREE.Group();
scene.add(armBase);
armBase.add(box(0.115, 0.012, 0.115, matDark, 0, 0.006, 0));
armBase.add(box(0.1, 0.004, 0.1, matAccent, 0, 0.014, 0));
const baseServo = servo(1.15);
baseServo.position.y = 0.038;
armBase.add(baseServo);

const j1Yaw = new THREE.Group();
j1Yaw.position.y = 0.058;
armBase.add(j1Yaw);
j1Yaw.add(box(0.055, 0.016, 0.055, matPLA, 0, 0.002, 0));

const L1 = 0.16, L2 = 0.15;
const SHOULDER_Y = 0.07; // 0.058 + 0.012
const shoulderPivot = new THREE.Group();
shoulderPivot.position.y = 0.012;
j1Yaw.add(shoulderPivot);
shoulderPivot.add(servo(1));
shoulderPivot.add(forkLink(L1, 0.032));

const elbowPivot = new THREE.Group();
elbowPivot.position.y = L1;
shoulderPivot.add(elbowPivot);
elbowPivot.add(servo(0.92));
elbowPivot.add(forkLink(L2, 0.027));

const wristPivot = new THREE.Group();
wristPivot.position.y = L2;
elbowPivot.add(wristPivot);
wristPivot.add(servo(0.8));
const wristCam = new THREE.Group();
wristCam.add(box(0.026, 0.02, 0.014, matDark));
const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.008, 16), matLens);
lens.rotation.x = Math.PI / 2;
lens.position.set(0, 0, 0.01);
wristCam.add(lens);
wristCam.position.set(0.034, 0.02, 0);
wristPivot.add(wristCam);

// Gripper group rotates around the finger axis (local +Y) for grasp yaw.
const gripperGroup = new THREE.Group();
wristPivot.add(gripperGroup);
gripperGroup.add(box(0.05, 0.018, 0.032, matPLA, 0, 0.026, 0));
function finger(side) {
  const g = new THREE.Group();
  g.add(box(0.008, 0.045, 0.018, matServo, 0, 0.022, 0));
  g.add(box(0.014, 0.012, 0.018, matDark, -side * 0.003, 0.046, 0)); // fingertip pad
  g.position.set(side * 0.034, 0.032, 0);
  return g;
}
const jawL = finger(-1);
const jawR = finger(1);
gripperGroup.add(jawL, jawR);
const JAW_OPEN = 0.034;      // half-width, fully open
const TIP_LOCAL_Y = 0.084;   // wrist pivot -> fingertip, along gripper +Y
let jawHalf = JAW_OPEN;

// Two-bone IK in the arm plane. phi = angle from +Y toward +X; rotation.z = -phi.
// EE target = fingertip point; wrist sits TIP above it (gripper points down).
function poseArm(tip, graspYaw) {
  const yaw = Math.atan2(-tip.z, tip.x);
  j1Yaw.rotation.y = yaw;
  const r = Math.hypot(tip.x, tip.z);
  const wy = tip.y + TIP_LOCAL_Y - SHOULDER_Y;
  let d = Math.hypot(r, wy);
  const maxD = L1 + L2 - 0.004;
  const scale = d > maxD ? maxD / d : 1;
  const rr = r * scale, yy = wy * scale;
  d = Math.min(d, maxD);
  const phiT = Math.atan2(rr, yy);
  const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const phi1 = phiT - Math.acos(cosA);
  const cosE = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
  const phi2 = phi1 + (Math.PI - Math.acos(cosE));
  shoulderPivot.rotation.z = -phi1;
  elbowPivot.rotation.z = -(phi2 - phi1);
  wristPivot.rotation.z = -(Math.PI - phi2); // gripper straight down
  gripperGroup.rotation.y = graspYaw;
  jawL.position.x = -jawHalf;
  jawR.position.x = jawHalf;
}
const HOME_TIP = new THREE.Vector3(0.13, 0.17, 0.10);
let tipNow = HOME_TIP.clone();
let graspYawNow = 0;

// ---------------------------------------------------------------------------
// 2. Props (recognizable shapes, real grasp widths, prompt keywords)
// ---------------------------------------------------------------------------
function std(color, rough = 0.45) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough });
}
function buildStrawberry() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.024, 20, 16), std(0xef4444, 0.35));
  body.scale.y = 1.15;
  g.add(body);
  const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.014, 8), std(0x22c55e, 0.6));
  leaf.position.y = 0.028;
  g.add(leaf);
  return g;
}
function buildMug() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.064, 24, 1, true), std(0x38bdf8, 0.25));
  cup.material.side = THREE.DoubleSide;
  g.add(cup);
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.025, 24), std(0x0284c7, 0.3));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = -0.031;
  g.add(bottom);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.026, 24), std(0x3f2a1d, 0.2));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.026;
  g.add(coffee);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.005, 10, 20, Math.PI), std(0x38bdf8, 0.25));
  handle.position.set(0.03, 0, 0);
  handle.rotation.z = -Math.PI / 2;
  g.add(handle);
  return g;
}
function buildBlock() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.024, 0.028), std(0xf59e0b)));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.006, 0.03), std(0x92400e, 0.6));
  stripe.position.y = 0.006;
  g.add(stripe);
  return g;
}
function buildCone() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 22), std(0xf97316, 0.5)));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, 0.02, 22, 1, true), std(0xf8fafc, 0.4));
  band.position.y = -0.01;
  g.add(band);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.075), std(0xea580c, 0.6));
  base.position.y = -0.052;
  g.add(base);
  return g;
}

function makeProp(id, label, colorHex, conf, keywords, graspHalf, restY, mesh, yawAngle = 0) {
  mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  mesh.rotation.y = yawAngle;
  scene.add(mesh);
  return {
    id, label, colorHex, conf, keywords, graspHalf, restY,
    mesh, angle: yawAngle, home: new THREE.Vector3(),
    isObstacle: id === 'obstacle', held: false
  };
}
const props = [
  makeProp('strawberry', 'strawberry', '#ef4444', 0.91, ['strawberry', 'berry', 'fruit'], 0.023, 0.027, buildStrawberry()),
  makeProp('mug', 'blue mug', '#38bdf8', 0.87, ['mug', 'cup', 'blue'], 0.028, 0.032, buildMug()),
  makeProp('cube', 'rotated block', '#f59e0b', 0.78, ['cube', 'block', 'box'], 0.014, 0.012, buildBlock(), 0.65),
  makeProp('obstacle', 'obstacle cone', '#f97316', 0.94, ['obstacle', 'cone'], 0, 0.055, buildCone())
];
props[0].mesh.position.set(0.22, props[0].restY, -0.10);
props[1].mesh.position.set(0.23, props[1].restY, 0.13);
props[2].mesh.position.set(0.15, props[2].restY, 0.05);
props[3].mesh.position.set(0.19, props[3].restY, -0.02);
props.forEach(p => p.home.copy(p.mesh.position));

let cvMode = 'segment';
let selectedId = 'strawberry';
let confThresh = 0.55;
let dilationPx = 14;
let graspAnim = null;
const sel = () => props.find(p => p.id === selectedId) || props[0];
const obstacle = () => props.find(p => p.isObstacle);

function promptTerms() {
  return owlPromptInput.value.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
}
function promptMatch(p) {
  const terms = promptTerms();
  return terms.length === 0 || terms.some(t => t === 'all' || p.keywords.some(k => k.includes(t) || t.includes(k)));
}
function collisionRisk() {
  const s = sel(), o = obstacle();
  const d = Math.hypot(s.mesh.position.x - o.mesh.position.x, s.mesh.position.z - o.mesh.position.z);
  return d < 0.055 + dilationPx * 0.0012;
}

// ---------------------------------------------------------------------------
// 3. 2D camera view: silhouettes scaled by real projection, CV overlays
// ---------------------------------------------------------------------------
const _v = new THREE.Vector3();
function projectTo2D(vec3) {
  _v.copy(vec3).project(overheadCam);
  return { x: (_v.x * 0.5 + 0.5) * cam2d.width, y: (-_v.y * 0.5 + 0.5) * cam2d.height };
}
function pxPerMeter(at) {
  const a = projectTo2D(at);
  const b = projectTo2D(new THREE.Vector3(at.x + 0.05, at.y, at.z));
  return Math.hypot(b.x - a.x, b.y - a.y) / 0.05;
}
// Deterministic teaching scores (not a real model): fixed per selected class.
const CLS_SCORES = {
  strawberry: [['strawberry', 91], ['tomato', 5], ['apple', 3], ['other', 1]],
  mug: [['blue mug', 87], ['cup', 8], ['bottle', 3], ['other', 2]],
  cube: [['rotated block', 78], ['box', 12], ['brick', 6], ['other', 4]],
  obstacle: [['obstacle cone', 94], ['traffic cone', 4], ['other', 2]]
};
function updateClassificationBars() {
  const rows = CLS_SCORES[selectedId] || CLS_SCORES.strawberry;
  clsBarsEl.innerHTML = rows.map(([label, pct]) =>
    `<div class="cls-row"><span>${label}</span><div class="cls-track"><div class="cls-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div>`
  ).join('');
}

let metricsCache = '';
function updateMetrics(items) {
  const s = sel();
  const passed = s.conf >= confThresh && promptMatch(s);
  const angleTxt = cvMode === 'segment'
    ? `${Math.round(s.angle * 57.3)}° (mask PCA 主軸)`
    : cvMode === 'detect' ? '0° (BBox 無旋轉資訊)' : '—';
  const centerTxt = (cvMode === 'rgb' || cvMode === 'classify')
    ? 'N/A（無空間座標）'
    : !promptMatch(s) ? '未被 prompt 命中'
    : s.conf < confThresh ? '漏檢 (低於閾值)'
    : `(${(s.mesh.position.x * 100).toFixed(0)}, ${(s.mesh.position.z * 100).toFixed(0)}) cm`;
  let safety, color;
  if (!passed && (cvMode === 'detect' || cvMode === 'segment')) { safety = 'MISS · 不會抓取'; color = '#f87171'; }
  else if (collisionRisk()) { safety = 'COLLISION RISK · 過近障礙遮罩'; color = '#f59e0b'; }
  else { safety = 'CLEAR · 可安全抓取'; color = '#a9ec70'; }
  const key = [s.label, centerTxt, angleTxt, safety].join('|');
  if (key === metricsCache) return;
  metricsCache = key;
  mTarget.textContent = s.label;
  mCenter.textContent = centerTxt;
  mAngle.textContent = angleTxt;
  mSafety.textContent = safety;
  mSafety.style.color = color;
}

function drawPropShape(p, cx, cy, scale, fill, stroke) {
  ctx2d.save();
  ctx2d.translate(cx, cy);
  ctx2d.fillStyle = fill;
  ctx2d.strokeStyle = stroke;
  ctx2d.lineWidth = 2;
  if (p.id === 'strawberry') {
    const r = 0.024 * scale;
    ctx2d.beginPath(); ctx2d.arc(0, 0, r, 0, Math.PI * 2); ctx2d.fill(); ctx2d.stroke();
    ctx2d.fillStyle = '#22c55e';
    ctx2d.beginPath(); ctx2d.arc(0, -r * 0.8, r * 0.45, 0, Math.PI * 2); ctx2d.fill();
  } else if (p.id === 'mug') {
    const r = 0.028 * scale;
    ctx2d.beginPath(); ctx2d.arc(0, 0, r, 0, Math.PI * 2); ctx2d.fill(); ctx2d.stroke();
    ctx2d.beginPath(); ctx2d.arc(r * 1.15, 0, r * 0.5, -1.2, 1.2); ctx2d.stroke();
    ctx2d.fillStyle = 'rgba(63,42,29,0.85)';
    ctx2d.beginPath(); ctx2d.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx2d.fill();
  } else if (p.id === 'cube') {
    ctx2d.rotate(-p.angle);
    const w = 0.072 * scale, h = 0.028 * scale;
    ctx2d.fillRect(-w / 2, -h / 2, w, h);
    ctx2d.strokeRect(-w / 2, -h / 2, w, h);
  } else {
    const r = 0.036 * scale;
    ctx2d.beginPath(); ctx2d.arc(0, 0, r, 0, Math.PI * 2); ctx2d.fill(); ctx2d.stroke();
    ctx2d.fillStyle = 'rgba(248,250,252,0.9)';
    ctx2d.beginPath(); ctx2d.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx2d.fill();
  }
  ctx2d.restore();
}

function draw2DPerception() {
  const w = cam2d.width, h = cam2d.height;
  ctx2d.fillStyle = '#0c1420';
  ctx2d.fillRect(0, 0, w, h);
  ctx2d.strokeStyle = 'rgba(148,184,209,0.08)';
  ctx2d.lineWidth = 1;
  for (let gx = 40; gx < w; gx += 46) { ctx2d.beginPath(); ctx2d.moveTo(gx, 0); ctx2d.lineTo(gx, h); ctx2d.stroke(); }
  for (let gy = 40; gy < h; gy += 46) { ctx2d.beginPath(); ctx2d.moveTo(0, gy); ctx2d.lineTo(w, gy); ctx2d.stroke(); }

  overheadCam.updateMatrixWorld(true);
  const items = props.map(p => {
    const pt = projectTo2D(p.mesh.position);
    return { prop: p, cx: pt.x, cy: pt.y, scale: pxPerMeter(p.mesh.position) };
  });
  // base silhouettes (what the camera sees)
  items.forEach(({ prop, cx, cy, scale }) =>
    drawPropShape(prop, cx, cy, scale, prop.colorHex, 'rgba(255,255,255,0.35)'));
  // gripper projection: where the fingers are over the table
  const gp = projectTo2D(tipNow);
  ctx2d.strokeStyle = 'rgba(249,115,22,0.9)';
  ctx2d.lineWidth = 2;
  ctx2d.beginPath(); ctx2d.arc(gp.x, gp.y, Math.max(6, jawHalf * pxPerMeter(tipNow)), 0, Math.PI * 2); ctx2d.stroke();
  ctx2d.beginPath();
  ctx2d.moveTo(gp.x - 5, gp.y); ctx2d.lineTo(gp.x + 5, gp.y);
  ctx2d.moveTo(gp.x, gp.y - 5); ctx2d.lineTo(gp.x, gp.y + 5);
  ctx2d.stroke();

  const s = sel();
  if (cvMode === 'classify') {
    ctx2d.fillStyle = 'rgba(8,14,22,0.82)';
    ctx2d.fillRect(14, h - 72, 262, 56);
    ctx2d.strokeStyle = '#38bdf8';
    ctx2d.strokeRect(14, h - 72, 262, 56);
    ctx2d.fillStyle = '#a9ec70';
    ctx2d.font = 'bold 12px monospace';
    ctx2d.fillText(`IMAGE CLASS: ${s.label.toUpperCase()}`, 24, h - 50);
    ctx2d.fillStyle = '#cbd5e1';
    ctx2d.font = '11px monospace';
    ctx2d.fillText('⚠️ 分類僅知類別，無法輸出抓取座標！', 24, h - 30);
  } else if (cvMode === 'detect' || cvMode === 'segment') {
    items.forEach(({ prop, cx, cy, scale }) => {
      const pass = prop.conf >= confThresh && promptMatch(prop);
      const isSel = prop.id === selectedId;
      if (!pass) {
        ctx2d.fillStyle = 'rgba(248,113,113,0.9)';
        ctx2d.font = 'bold 10px monospace';
        ctx2d.fillText(promptMatch(prop) ? '✕ 低於閾值' : '✕ prompt 未命中', cx - 30, cy - 26);
        return;
      }
      if (cvMode === 'detect') {
        // Axis-aligned bbox: rotated block gets a big square full of background
        const ext = prop.id === 'cube'
          ? (Math.abs(Math.cos(prop.angle)) * 0.072 + Math.abs(Math.sin(prop.angle)) * 0.028) * scale
          : (prop.graspHalf || 0.036) * 2 * scale + 12;
        const extY = prop.id === 'cube'
          ? (Math.abs(Math.sin(prop.angle)) * 0.072 + Math.abs(Math.cos(prop.angle)) * 0.028) * scale
          : ext;
        ctx2d.strokeStyle = prop.isObstacle ? '#facc15' : (isSel ? '#a9ec70' : '#38bdf8');
        ctx2d.lineWidth = isSel ? 2.5 : 1.5;
        ctx2d.strokeRect(cx - ext / 2, cy - extY / 2, ext, extY);
        ctx2d.fillStyle = ctx2d.strokeStyle;
        ctx2d.font = 'bold 11px monospace';
        ctx2d.fillText(`${prop.label} ${(prop.conf * 100).toFixed(0)}%`, cx - ext / 2, cy - extY / 2 - 5);
        if (isSel) { // bbox center cross: the (angle-blind) grasp point
          ctx2d.strokeStyle = '#ffffff';
          ctx2d.beginPath();
          ctx2d.moveTo(cx - 8, cy); ctx2d.lineTo(cx + 8, cy);
          ctx2d.moveTo(cx, cy - 8); ctx2d.lineTo(cx, cy + 8);
          ctx2d.stroke();
        }
      } else {
        if (prop.isObstacle && dilationPx > 0) {
          ctx2d.fillStyle = 'rgba(239,68,68,0.22)';
          ctx2d.strokeStyle = '#ef4444';
          ctx2d.setLineDash([4, 3]);
          ctx2d.beginPath();
          ctx2d.arc(cx, cy, 0.036 * scale + dilationPx, 0, Math.PI * 2);
          ctx2d.fill(); ctx2d.stroke();
          ctx2d.setLineDash([]);
        }
        drawPropShape(prop, cx, cy, scale * 1.06,
          isSel ? 'rgba(169,236,112,0.45)' : 'rgba(56,189,248,0.35)',
          prop.isObstacle ? '#facc15' : (isSel ? '#a9ec70' : '#38bdf8'));
        ctx2d.fillStyle = isSel ? '#a9ec70' : '#7dd3fc';
        ctx2d.font = 'bold 11px monospace';
        ctx2d.fillText(`${prop.label} ${(prop.conf * 100).toFixed(0)}%`, cx - 34, cy - (prop.graspHalf || 0.036) * scale - 10);
        if (isSel && !prop.isObstacle) {
          // grasp affordance: jaw bars aligned to mask principal axis
          ctx2d.save();
          ctx2d.translate(cx, cy);
          ctx2d.rotate(-prop.angle);
          ctx2d.fillStyle = '#ffffff';
          const off = (prop.graspHalf + 0.008) * scale;
          ctx2d.fillRect(-16, -off - 4, 32, 5);
          ctx2d.fillRect(-16, off - 1, 32, 5);
          ctx2d.restore();
        }
      }
    });
  }
  updateMetrics(items);
}

// ---------------------------------------------------------------------------
// 4. Grasp sequence: approach -> descend -> close -> lift -> carry -> place
//    Outcome depends on perception quality, honestly simulated:
//    segment = aligned grasp; detect on rotated block = jaw misalignment slip;
//    collision risk = abort before descend.
// ---------------------------------------------------------------------------
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function setBusy(busy) {
  btnGrasp.disabled = busy;
  btnRandom.disabled = busy;
  btnReset.disabled = busy;
}

function executeGrasp() {
  if (graspAnim) return;
  const target = sel();
  if (cvMode === 'rgb' || cvMode === 'classify') {
    statusMsg.textContent = '⚠️ RGB 與圖像分類沒有空間座標！請切換至「NanoOWL 偵測」或「NanoSAM 分割」再抓取。';
    hudArm.textContent = 'BLOCKED · 無座標資訊';
    return;
  }
  if (!promptMatch(target)) {
    statusMsg.textContent = `❌ prompt 沒有命中「${target.label}」，NanoOWL 根本沒偵測到它。把關鍵字加進 prompt 再試。`;
    hudArm.textContent = 'MISS · prompt 未命中';
    return;
  }
  if (target.conf < confThresh) {
    statusMsg.textContent = `❌ 漏檢！目標信心度 (${target.conf.toFixed(2)}) 低於閾值 (${confThresh.toFixed(2)})，手臂不動作。調低閾值再試。`;
    hudArm.textContent = 'MISS · 漏檢';
    return;
  }
  const angleErr = cvMode === 'segment' ? 0 : Math.abs(target.angle);
  const willSlip = angleErr > 0.42; // >24° jaw misalignment on elongated object
  const blocked = collisionRisk();
  const tp = target.mesh.position.clone();
  // Jaw separation axis must align with the object's short axis.
  // Segment mode knows the true angle; BBox mode assumes 0 (world-aligned).
  const yawToTarget = Math.atan2(-tp.z, tp.x);
  let graspYaw = yawToTarget - (cvMode === 'segment' ? target.angle : 0) - Math.PI / 2;
  graspYaw = Math.atan2(Math.sin(graspYaw), Math.cos(graspYaw));
  const above = new THREE.Vector3(tp.x, 0.17, tp.z);
  const down = new THREE.Vector3(tp.x, target.restY + 0.012, tp.z);
  const dropAbove = new THREE.Vector3(DROP.x, 0.17, DROP.z);
  const dropDown = new THREE.Vector3(DROP.x, target.restY + 0.012, DROP.z);
  const phases = blocked
    ? [
        { tip: above, yaw: graspYaw, jaw: JAW_OPEN, dur: 1.1, label: 'APPROACH · 移動到目標上方' },
        { tip: above, yaw: graspYaw, jaw: JAW_OPEN, dur: 0.9, label: 'ABORT · 障礙遮罩內，拒絕下降', onStart: () => {
            statusMsg.textContent = '⛔ 安全評估 COLLISION RISK：目標在障礙物膨脹遮罩內，手臂拒絕下降。把 dilation 調小或重排桌面。';
          } },
        { tip: HOME_TIP, yaw: 0, jaw: JAW_OPEN, dur: 1.0, label: 'RETREAT · 回到待機姿態' }
      ]
    : [
        { tip: above, yaw: graspYaw, jaw: JAW_OPEN, dur: 1.1, label: 'APPROACH · 移動到目標上方' },
        { tip: down, yaw: graspYaw, jaw: JAW_OPEN, dur: 0.9, label: 'DESCEND · 下降到夾取高度' },
        { tip: down, yaw: graspYaw, jaw: target.graspHalf + 0.002, dur: 0.7, label: 'CLOSE · 夾爪閉合',
          onEnd: () => { if (!willSlip) target.held = true; } },
        { tip: above, yaw: graspYaw, jaw: target.graspHalf + 0.002, dur: 1.0,
          label: willSlip ? 'SLIP · 夾爪角度對不齊，物體滑落！' : 'LIFT · 抬起物體',
          onStart: () => {
            if (willSlip) {
              target.mesh.rotation.y += 0.5;
              target.angle = target.mesh.rotation.y;
              statusMsg.textContent = `💥 BBox 沒有旋轉角，夾爪與斜放的 block 差了 ${Math.round(angleErr * 57.3)}°，一抬就滑掉。切到 NanoSAM 分割用主軸角度再試！`;
            }
          } },
        ...(willSlip
          ? [{ tip: HOME_TIP, yaw: 0, jaw: JAW_OPEN, dur: 1.0, label: 'RETREAT · 空手回到待機' }]
          : [
              { tip: dropAbove, yaw: graspYaw, jaw: target.graspHalf + 0.002, dur: 1.1, label: 'CARRY · 搬運到綠色放置圈' },
              { tip: dropDown, yaw: graspYaw, jaw: target.graspHalf + 0.002, dur: 0.8, label: 'PLACE · 放下物體' },
              { tip: dropDown, yaw: graspYaw, jaw: JAW_OPEN, dur: 0.6, label: 'RELEASE · 張開夾爪',
                onStart: () => {
                  target.held = false;
                  target.mesh.position.set(DROP.x, target.restY, DROP.z);
                  target.home.copy(target.mesh.position);
                } },
              { tip: HOME_TIP, yaw: 0, jaw: JAW_OPEN, dur: 1.0, label: 'RETREAT · 回到待機姿態' }
            ])
      ];
  graspAnim = { target, phases, idx: 0, t: 0, fromTip: tipNow.clone(), fromYaw: graspYawNow, fromJaw: jawHalf, willSlip, blocked };
  setBusy(true);
  hudArm.textContent = `EXECUTING · ${cvMode.toUpperCase()}`;
  statusMsg.textContent = cvMode === 'segment'
    ? `🦾 依 NanoSAM 分割質心與主軸角度 (${Math.round(target.angle * 57.3)}°) 夾取「${target.label}」…`
    : `🦾 依 NanoOWL BBox 中心點夾取「${target.label}」（無旋轉角資訊）…`;
  startPhase();
}

function startPhase() {
  const ph = graspAnim.phases[graspAnim.idx];
  graspAnim.fromTip = tipNow.clone();
  graspAnim.fromYaw = graspYawNow;
  graspAnim.fromJaw = jawHalf;
  graspAnim.t = 0;
  hudArm.textContent = ph.label;
  if (ph.onStart) ph.onStart();
}

function stepGrasp(dt) {
  const ph = graspAnim.phases[graspAnim.idx];
  graspAnim.t += dt / ph.dur;
  const u = ease(Math.min(1, graspAnim.t));
  tipNow.lerpVectors(graspAnim.fromTip, ph.tip, u);
  graspYawNow = THREE.MathUtils.lerp(graspAnim.fromYaw, ph.yaw, u);
  jawHalf = THREE.MathUtils.lerp(graspAnim.fromJaw, ph.jaw, u);
  const target = graspAnim.target;
  if (target.held) {
    // object center stays at the same offset below the fingertip as at grasp
    target.mesh.position.set(tipNow.x, tipNow.y - 0.012, tipNow.z);
  }
  if (graspAnim.t >= 1) {
    if (ph.onEnd) ph.onEnd();
    graspAnim.idx += 1;
    if (graspAnim.idx >= graspAnim.phases.length) {
      const { willSlip, blocked, target: tg } = graspAnim;
      graspAnim = null;
      setBusy(false);
      hudArm.textContent = blocked ? 'ABORTED · 安全中止' : willSlip ? 'FAILED · 滑落' : 'COMPLETED · 抓取成功';
      if (!blocked && !willSlip) {
        statusMsg.textContent = `✅ 成功把「${tg.label}」搬到綠色放置圈！換個物體或模式再試一次，比較感知品質的差別。`;
      }
    } else {
      startPhase();
    }
  }
}

// ---------------------------------------------------------------------------
// 5. UI + loop
// ---------------------------------------------------------------------------
document.querySelectorAll('.mode-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    cvMode = btn.dataset.cv;
    document.querySelectorAll('.mode-tab').forEach(b => b.classList.toggle('is-active', b === btn));
    hudCv.textContent = `MODE · ${cvMode.toUpperCase()}`;
    metricsCache = '';
  });
});

cam2d.addEventListener('click', (ev) => {
  if (graspAnim) return;
  const r = cam2d.getBoundingClientRect();
  const mx = ((ev.clientX - r.left) / r.width) * cam2d.width;
  const my = ((ev.clientY - r.top) / r.height) * cam2d.height;
  let best = null, bestD = 64;
  props.forEach(p => {
    if (p.isObstacle) return;
    const pt = projectTo2D(p.mesh.position);
    const d = Math.hypot(mx - pt.x, my - pt.y);
    if (d < bestD) { bestD = d; best = p; }
  });
  if (best) {
    selectedId = best.id;
    targetPill.textContent = `目標：${best.label}`;
    updateClassificationBars();
    metricsCache = '';
    statusMsg.textContent = `已點選「${best.label}」，按下「執行抓取」測試感知到控制的閉環！`;
  }
});

confSlider.oninput = () => { confThresh = +confSlider.value; confVal.textContent = confThresh.toFixed(2); metricsCache = ''; };
dilSlider.oninput = () => { dilationPx = +dilSlider.value; dilVal.textContent = `${dilationPx} px`; metricsCache = ''; };
owlPromptInput.oninput = () => { metricsCache = ''; };
btnGrasp.onclick = executeGrasp;

const SPOTS = [[0.24, -0.13], [0.25, 0.14], [0.14, 0.10], [0.19, -0.02], [0.16, -0.14], [0.27, 0.05]];
btnRandom.onclick = () => {
  if (graspAnim) return;
  const spots = [...SPOTS].sort(() => Math.random() - 0.5);
  props.forEach((p, i) => {
    p.held = false;
    p.mesh.position.set(spots[i][0], p.restY, spots[i][1]);
    if (p.id === 'cube') {
      p.angle = (Math.random() - 0.5) * 2.4;
      p.mesh.rotation.y = p.angle;
    }
    p.home.copy(p.mesh.position);
  });
  metricsCache = '';
  statusMsg.textContent = '已隨機重排桌面物體（位置互不重疊），點選目標後執行抓取！';
};

btnReset.onclick = () => {
  if (graspAnim) return;
  props.forEach(p => {
    p.held = false;
    p.mesh.position.copy(p.home);
    if (p.id === 'cube') { p.angle = 0.65; p.mesh.rotation.y = 0.65; }
  });
  tipNow = HOME_TIP.clone();
  graspYawNow = 0;
  jawHalf = JAW_OPEN;
  metricsCache = '';
  hudArm.textContent = 'SO-101 · READY';
  statusMsg.textContent = '已重置桌面場景與機械臂姿態';
};

function resize() {
  const box = canvas3d.parentElement;
  if (!box) return;
  const w = box.clientWidth || 460, h = box.clientHeight || 430;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (renderer) renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();
updateClassificationBars();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (graspAnim) stepGrasp(dt);
  poseArm(tipNow, graspYawNow);
  if (orbit) orbit.update();
  if (renderer) renderer.render(scene, camera);
  draw2DPerception();
}
animate();
window.__pgReady = true;
