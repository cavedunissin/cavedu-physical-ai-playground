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

// ---------------------------------------------------------------------------
// 1. 3D Tabletop Scene + Articulated SO-101-style Arm
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b121b);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 20);
camera.position.set(0.45, 0.44, 0.56);

const overheadCam = new THREE.PerspectiveCamera(42, 460 / 430, 0.05, 10);
overheadCam.position.set(0.18, 0.72, 0.34);
overheadCam.lookAt(0.18, 0.02, 0.0);

const orbit = new OrbitControls(camera, canvas3d);
orbit.enableDamping = true;
orbit.target.set(0.14, 0.08, 0.0);

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
keyLight.position.set(0.8, 1.4, 0.9);
keyLight.castShadow = true;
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

// SO-101 (SO-ARM101) style arm: dark STS3215 servos + light PLA fork links,
// twin side plates, servo horns, wrist camera and two-finger gripper.
const armBase = new THREE.Group();
scene.add(armBase);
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
// STS3215 servo: rectangular body with round horn on the joint axis (z)
function servo(scale = 1) {
  const g = new THREE.Group();
  g.add(box(0.046 * scale, 0.04 * scale, 0.034 * scale, matServo));
  g.add(box(0.05 * scale, 0.012 * scale, 0.038 * scale, matDark, 0, -0.02 * scale, 0)); // mounting flange
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * scale, 0.015 * scale, 0.007, 24), matAccent);
  horn.rotation.x = Math.PI / 2;
  horn.position.z = 0.02 * scale;
  horn.castShadow = true;
  g.add(horn);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 12), matDark);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.022 * scale;
  g.add(hub);
  return g;
}
// PLA fork link: twin side plates + cross spacers, from pivot up `len`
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

// Base plate + yaw servo (joint 1)
armBase.add(box(0.115, 0.012, 0.115, matDark, 0, 0.006, 0));
armBase.add(box(0.1, 0.004, 0.1, matAccent, 0, 0.014, 0));
const baseServo = servo(1.15);
baseServo.position.y = 0.038;
armBase.add(baseServo);

const j1Yaw = new THREE.Group();
j1Yaw.position.y = 0.058;
armBase.add(j1Yaw);
j1Yaw.add(box(0.055, 0.016, 0.055, matPLA, 0, 0.002, 0)); // rotating turret deck

const shoulderPivot = new THREE.Group();
shoulderPivot.position.y = 0.012;
j1Yaw.add(shoulderPivot);
shoulderPivot.add(servo(1)); // shoulder STS3215
shoulderPivot.add(forkLink(0.16, 0.032));

const elbowPivot = new THREE.Group();
elbowPivot.position.y = 0.16;
shoulderPivot.add(elbowPivot);
elbowPivot.add(servo(0.92)); // elbow STS3215
elbowPivot.add(forkLink(0.15, 0.027));

const wristPivot = new THREE.Group();
wristPivot.position.y = 0.15;
elbowPivot.add(wristPivot);
wristPivot.add(servo(0.8)); // wrist STS3215
// Wrist camera module beside the gripper
const wristCam = new THREE.Group();
wristCam.add(box(0.026, 0.02, 0.014, matDark));
const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.008, 16), matLens);
lens.rotation.x = Math.PI / 2;
lens.position.set(0, 0, 0.01);
wristCam.add(lens);
wristCam.position.set(0.032, 0.028, 0);
wristPivot.add(wristCam);
// Gripper palm + L-shaped fingers (jaw groups slide on x when closing)
wristPivot.add(box(0.045, 0.018, 0.03, matPLA, 0, 0.026, 0));
function finger(side) {
  const g = new THREE.Group();
  g.add(box(0.008, 0.04, 0.016, matServo, 0, 0.02, 0));
  g.add(box(0.016, 0.01, 0.016, matDark, -side * 0.004, 0.042, 0)); // fingertip pad
  g.position.set(side * 0.018, 0.03, 0);
  return g;
}
const gripperJawL = finger(-1);
const gripperJawR = finger(1);
wristPivot.add(gripperJawL, gripperJawR);

// ---------------------------------------------------------------------------
// 2. Tabletop Objects with Classification / OWL Confidence / Mask Metadata
// ---------------------------------------------------------------------------
function makeProp(id, label, colorHex, conf, mesh, yawAngle = 0) {
  const g = new THREE.Group();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  g.rotation.y = yawAngle;
  scene.add(g);
  return { id, label, colorHex, conf, mesh: g, angle: yawAngle, home: new THREE.Vector3(), isObstacle: id === 'obstacle' };
}

const props = [
  makeProp('strawberry', 'strawberry', '#ef4444', 0.91,
    new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 14), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }))),
  makeProp('mug', 'blue mug', '#38bdf8', 0.87,
    new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.064, 22), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.28 }))),
  makeProp('cube', 'rotated block', '#f59e0b', 0.78,
    new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.024, 0.028), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 })), 0.65),
  makeProp('obstacle', 'obstacle cone', '#facc15', 0.94,
    new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 20), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })))
];

// Adjust Y resting offsets
props[0].mesh.position.set(0.22, 0.024, -0.09);
props[1].mesh.position.set(0.24, 0.032, 0.12);
props[2].mesh.position.set(0.14, 0.012, 0.04);
props[3].mesh.position.set(0.17, 0.055, -0.02);
props.forEach(p => p.home.copy(p.mesh.position));

let cvMode = 'segment'; // rgb | classify | detect | segment
let selectedId = 'strawberry';
let confThresh = 0.55;
let dilationPx = 14;
let graspAnim = null;

function randomizeProps() {
  const spots = [
    [0.24, -0.12], [0.25, 0.14], [0.13, 0.09], [0.18, -0.01]
  ].sort(() => Math.random() - 0.5);
  props.forEach((p, idx) => {
    const [x, z] = spots[idx];
    p.mesh.position.x = x + (Math.random() - 0.5) * 0.04;
    p.mesh.position.z = z + (Math.random() - 0.5) * 0.04;
    if (p.id === 'cube') {
      p.angle = (Math.random() - 0.5) * 2.2;
      p.mesh.rotation.y = p.angle;
    }
  });
  statusMsg.textContent = '已隨機重排桌面物體，請點擊右側影像進行分割或偵測！';
}

// ---------------------------------------------------------------------------
// 3. 2D Camera Projection + Classification + NanoOWL BBox + NanoSAM Mask
// ---------------------------------------------------------------------------
const _proj = new THREE.Vector3();
const _obsProj = new THREE.Vector3();

function projectTo2D(vec3) {
  _proj.copy(vec3).project(overheadCam);
  return {
    x: (_proj.x * 0.5 + 0.5) * cam2d.width,
    y: (-_proj.y * 0.5 + 0.5) * cam2d.height
  };
}

function updateClassificationBars() {
  const sel = props.find(p => p.id === selectedId) || props[0];
  const rows = props.map(p => {
    const score = p.id === sel.id ? p.conf : Math.max(0.08, 1 - p.conf - Math.random() * 0.25);
    return { label: p.label, pct: Math.round(score * 100) };
  }).sort((a, b) => b.pct - a.pct);

  clsBarsEl.innerHTML = rows.map(r =>
    `<div class="cls-row"><span>${r.label}</span><div class="cls-track"><div class="cls-fill" style="width:${r.pct}%"></div></div><span>${r.pct}%</span></div>`
  ).join('');
}

function draw2DPerception() {
  const w = cam2d.width, h = cam2d.height;
  ctx2d.fillStyle = '#0c1420';
  ctx2d.fillRect(0, 0, w, h);

  // Subtle camera grid
  ctx2d.strokeStyle = 'rgba(148,184,209,0.08)';
  ctx2d.lineWidth = 1;
  for (let gx = 40; gx < w; gx += 46) {
    ctx2d.beginPath(); ctx2d.moveTo(gx, 0); ctx2d.lineTo(gx, h); ctx2d.stroke();
  }
  for (let gy = 40; gy < h; gy += 46) {
    ctx2d.beginPath(); ctx2d.moveTo(0, gy); ctx2d.lineTo(w, gy); ctx2d.stroke();
  }

  overheadCam.updateMatrixWorld(true);
  const promptTerms = owlPromptInput.value.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);

  // Draw base object silhouettes first
  const projectedList = props.map(p => {
    const pt = projectTo2D(p.mesh.position);
    const rw = p.id === 'cube' ? 48 : p.id === 'obstacle' ? 30 : 28;
    const rh = p.id === 'cube' ? 20 : p.id === 'obstacle' ? 30 : 28;
    return { prop: p, cx: pt.x, cy: pt.y, rw, rh };
  });

  projectedList.forEach(({ prop, cx, cy, rw, rh }) => {
    ctx2d.save();
    ctx2d.translate(cx, cy);
    if (prop.id === 'cube') ctx2d.rotate(-prop.angle);
    ctx2d.fillStyle = prop.colorHex;
    if (prop.id === 'strawberry' || prop.id === 'mug') {
      ctx2d.beginPath(); ctx2d.arc(0, 0, rw * 0.65, 0, Math.PI * 2); ctx2d.fill();
    } else if (prop.id === 'obstacle') {
      ctx2d.beginPath(); ctx2d.moveTo(0, -20); ctx2d.lineTo(18, 16); ctx2d.lineTo(-18, 16); ctx2d.closePath(); ctx2d.fill();
    } else {
      ctx2d.fillRect(-rw / 2, -rh / 2, rw, rh);
    }
    ctx2d.restore();
  });

  // Overlay CV visualization by mode
  const selItem = projectedList.find(x => x.prop.id === selectedId) || projectedList[0];
  const obsItem = projectedList.find(x => x.prop.isObstacle);

  if (cvMode === 'classify') {
    ctx2d.fillStyle = 'rgba(8,14,22,0.75)';
    ctx2d.fillRect(14, 14, 240, 56);
    ctx2d.strokeStyle = '#38bdf8';
    ctx2d.strokeRect(14, 14, 240, 56);
    ctx2d.fillStyle = '#a9ec70';
    ctx2d.font = 'bold 12px monospace';
    ctx2d.fillText(`IMAGE CLASS: ${selItem.prop.label.toUpperCase()}`, 24, 36);
    ctx2d.fillStyle = '#cbd5e1';
    ctx2d.font = '11px monospace';
    ctx2d.fillText('⚠️ 分類僅知類別，無法輸出抓取座標！', 24, 56);
  } else if (cvMode === 'detect' || cvMode === 'segment') {
    projectedList.forEach(({ prop, cx, cy, rw, rh }) => {
      const matchedPrompt = promptTerms.length === 0 || promptTerms.some(t => prop.label.includes(t) || t === 'all');
      const passConf = prop.conf >= confThresh && matchedPrompt;
      if (!passConf) return;

      const isSel = prop.id === selectedId;
      if (cvMode === 'detect') {
        // Axis-aligned 2D Bounding Box (shows extra background margin on rotated cube!)
        const boxW = prop.id === 'cube' ? 56 : rw + 14;
        const boxH = prop.id === 'cube' ? 56 : rh + 14;
        ctx2d.strokeStyle = prop.isObstacle ? '#facc15' : (isSel ? '#a9ec70' : '#38bdf8');
        ctx2d.lineWidth = isSel ? 2.5 : 1.5;
        ctx2d.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
        ctx2d.fillStyle = ctx2d.strokeStyle;
        ctx2d.font = 'bold 11px monospace';
        ctx2d.fillText(`${prop.label} ${(prop.conf * 100).toFixed(0)}%`, cx - boxW / 2, cy - boxH / 2 - 5);
      } else {
        // NanoSAM Segmentation Mask + Safety Dilation Halo on obstacle
        if (prop.isObstacle && dilationPx > 0) {
          ctx2d.fillStyle = 'rgba(239, 68, 68, 0.24)';
          ctx2d.strokeStyle = '#ef4444';
          ctx2d.setLineDash([4, 3]);
          ctx2d.beginPath();
          ctx2d.arc(cx, cy, 20 + dilationPx, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.stroke();
          ctx2d.setLineDash([]);
        }
        ctx2d.save();
        ctx2d.translate(cx, cy);
        if (prop.id === 'cube') ctx2d.rotate(-prop.angle);
        ctx2d.fillStyle = isSel ? 'rgba(169, 236, 112, 0.48)' : 'rgba(56, 189, 248, 0.35)';
        ctx2d.strokeStyle = isSel ? '#a9ec70' : '#38bdf8';
        ctx2d.lineWidth = isSel ? 2.5 : 1.5;
        if (prop.id === 'strawberry' || prop.id === 'mug') {
          ctx2d.beginPath(); ctx2d.arc(0, 0, rw * 0.72, 0, Math.PI * 2); ctx2d.fill(); ctx2d.stroke();
        } else if (prop.id === 'obstacle') {
          ctx2d.beginPath(); ctx2d.moveTo(0, -22); ctx2d.lineTo(20, 18); ctx2d.lineTo(-20, 18); ctx2d.closePath(); ctx2d.fill(); ctx2d.stroke();
        } else {
          ctx2d.fillRect(-rw / 2 - 3, -rh / 2 - 3, rw + 6, rh + 6);
          ctx2d.strokeRect(-rw / 2 - 3, -rh / 2 - 3, rw + 6, rh + 6);
        }
        // Grasp Pose Affordance Crosshair & Jaw Bars on selected object
        if (isSel && !prop.isObstacle) {
          ctx2d.strokeStyle = '#ffffff';
          ctx2d.lineWidth = 2;
          ctx2d.beginPath(); ctx2d.moveTo(-14, 0); ctx2d.lineTo(14, 0); ctx2d.stroke();
          ctx2d.fillStyle = '#a9ec70';
          ctx2d.fillRect(-3, -18, 6, 8);
          ctx2d.fillRect(-3, 10, 6, 8);
        }
        ctx2d.restore();
      }
    });
  }

  // Update telemetry evaluation
  const passed = selItem.prop.conf >= confThresh;
  mTarget.textContent = selItem.prop.label;
  mCenter.textContent = cvMode === 'classify' ? 'N/A（無空間座標）' : passed ? `(${selItem.prop.mesh.position.x.toFixed(2)}, ${selItem.prop.mesh.position.z.toFixed(2)})` : '漏檢 (低於閾值)';
  mAngle.textContent = cvMode === 'segment' ? `${Math.round((selItem.prop.angle * 180) / Math.PI)}° (PCA 主軸)` : '0° (無旋轉估測)';

  if (!passed) {
    mSafety.textContent = 'MISS · 閾值過高漏檢';
    mSafety.style.color = '#f87171';
  } else if (obsItem && Math.hypot(selItem.cx - obsItem.cx, selItem.cy - obsItem.cy) < 28 + dilationPx) {
    mSafety.textContent = 'COLLISION RISK · 過近障礙遮罩';
    mSafety.style.color = '#f59e0b';
  } else {
    mSafety.textContent = 'CLEAR · 可安全抓取';
    mSafety.style.color = '#a9ec70';
  }
}

// ---------------------------------------------------------------------------
// 4. Execute Perception-to-Grasp on 3D SO-101 Arm
// ---------------------------------------------------------------------------
function executeGrasp() {
  const target = props.find(p => p.id === selectedId) || props[0];
  if (cvMode === 'rgb' || cvMode === 'classify') {
    statusMsg.textContent = '⚠️ RGB 與圖像分類沒有空間座標！請切換至「NanoOWL 偵測」或「NanoSAM 分割」再抓取。';
    hudArm.textContent = 'BLOCKED · 無座標資訊';
    return;
  }
  if (target.conf < confThresh) {
    statusMsg.textContent = `❌ 漏檢！目標信心度 (${target.conf.toFixed(2)}) 低於閾值 (${confThresh.toFixed(2)})，手臂抓空氣！`;
    hudArm.textContent = 'MISS · 漏檢空抓';
    return;
  }
  const yaw = Math.atan2(-target.mesh.position.z, target.mesh.position.x);
  // In BBox mode on rotated cube, introduce realistic axis misalignment
  const wristYaw = cvMode === 'segment' ? target.angle : 0;
  graspAnim = { target, yaw, wristYaw, t: 0 };
  hudArm.textContent = `EXECUTING · ${cvMode.toUpperCase()}`;
  statusMsg.textContent = cvMode === 'segment'
    ? `🦾 依 NanoSAM 分割質心與主軸角度 (${Math.round(wristYaw * 57.3)}°) 精準夾取！`
    : '🦾 依 NanoOWL BBox 中心點嘗試夾取（注意斜放物件無旋轉角資訊）';
}

// ---------------------------------------------------------------------------
// 5. UI Listeners & Loop
// ---------------------------------------------------------------------------
document.querySelectorAll('.mode-tab').forEach(btn => {
  btn.addEventListener('click', () => {
    cvMode = btn.dataset.cv;
    document.querySelectorAll('.mode-tab').forEach(b => b.classList.toggle('is-active', b === btn));
    hudCv.textContent = `MODE · ${cvMode.toUpperCase()}`;
    updateClassificationBars();
  });
});

cam2d.addEventListener('click', (ev) => {
  const r = cam2d.getBoundingClientRect();
  const mx = ((ev.clientX - r.left) / r.width) * cam2d.width;
  const my = ((ev.clientY - r.top) / r.height) * cam2d.height;
  let best = null, bestD = 60;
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
    statusMsg.textContent = `已點選「${best.label}」，按下「執行抓取」測試控制閉環！`;
  }
});

confSlider.oninput = () => { confThresh = +confSlider.value; confVal.textContent = confThresh.toFixed(2); };
dilSlider.oninput = () => { dilationPx = +dilSlider.value; dilVal.textContent = `${dilationPx} px`; };
$('btn-grasp').onclick = executeGrasp;
$('btn-randomize').onclick = randomizeProps;
$('btn-reset').onclick = () => {
  graspAnim = null;
  j1Yaw.rotation.y = 0;
  shoulderPivot.rotation.z = -0.35;
  elbowPivot.rotation.z = -0.8;
  wristPivot.rotation.z = -0.5;
  props.forEach(p => p.mesh.position.copy(p.home));
  hudArm.textContent = 'SO-101 · READY';
  statusMsg.textContent = '已重置桌面場景與機械臂姿態';
};

function resize() {
  const box = canvas3d.parentElement;
  if (!box) return;
  const w = box.clientWidth || 460, h = box.clientHeight || 430;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', resize);
resize();
updateClassificationBars();

shoulderPivot.rotation.z = -0.35;
elbowPivot.rotation.z = -0.8;
wristPivot.rotation.z = -0.5;

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (graspAnim) {
    graspAnim.t += dt * 0.42;
    const u = Math.min(1, graspAnim.t);
    const reach = Math.sin(u * Math.PI);
    j1Yaw.rotation.y = THREE.MathUtils.lerp(j1Yaw.rotation.y, graspAnim.yaw, 0.16);
    shoulderPivot.rotation.z = THREE.MathUtils.lerp(-0.35, -0.95, reach);
    elbowPivot.rotation.z = THREE.MathUtils.lerp(-0.8, -0.55, reach);
    wristPivot.rotation.y = THREE.MathUtils.lerp(0, graspAnim.wristYaw, reach);
    const close = u > 0.42 && u < 0.72 ? 0.009 : 0.018;
    gripperJawL.position.x = -close;
    gripperJawR.position.x = close;
    if (u >= 1) {
      graspAnim = null;
      hudArm.textContent = 'COMPLETED · 抓取動作完成';
    }
  }

  orbit.update();
  renderer.render(scene, camera);
  draw2DPerception();
}
animate();
