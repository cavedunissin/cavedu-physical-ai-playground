/* Lab: 一句話改夾爪 (Prompt-to-Parameter Gripper Tuning)
   概念模擬：three.js 程序建模手臂（SO-101 風格）夾蘋果。
   prompt / 滑桿改的是參數物件，diff 面板呈現 URDF/YAML 參數檔的
   前後對照；夾取成敗由教學指數決定（長度45%+摩擦25%+夾力30%，
   門檻 0.57），不是真物理引擎，更不是真 Isaac Sim——頁面已標示。 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DEFAULTS = { finger_length: 3.0, friction_mu: 0.30, grip_force: 8 };
const params = { ...DEFAULTS };
const THRESHOLD = 0.57;
const score = () =>
  (params.finger_length / 6) * 0.45 + (params.friction_mu / 1.0) * 0.25 + (params.grip_force / 20) * 0.30;
const willSucceed = () => score() >= THRESHOLD;

const $ = (id) => document.getElementById(id);
const stage = $('gpStage');
const hud = $('hudState');
const statusMsg = $('statusMsg');

/* ---------- three.js 場景 ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1622);
scene.fog = new THREE.Fog(0x0d1622, 9, 18);
const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
camera.position.set(0.6, 2.3, 5.4);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0.2, 0.7, 0);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI / 2.05;

scene.add(new THREE.HemisphereLight(0xdfeaff, 0x2c3a2e, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.position.set(3.5, 6, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const mat = (color, rough = 0.6, metal = 0.15) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const box = (w, h, d, m) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
};
const cyl = (r0, r1, h, m, seg = 32) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
};

/* 桌面與地面 */
const table = box(5.6, 0.18, 2.2, mat(0x3d4b5c, 0.9, 0));
table.position.set(0.2, -0.09, 0);
scene.add(table);
const ground = new THREE.Mesh(new THREE.CircleGeometry(7, 48), mat(0x16202c, 1, 0));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.85;
ground.receiveShadow = true;
scene.add(ground);
[[-2.2, -0.85], [2.6, -0.85], [-2.2, 0.85], [2.6, 0.85]].forEach(([x, z]) => {
  const leg = box(0.12, 0.85, 0.12, mat(0x2a3644, 0.8, 0.3));
  leg.position.set(x, -0.43, z);
  scene.add(leg);
});

/* 蘋果 */
const APPLE_HOME = new THREE.Vector3(0.85, 0.16, 0);
const apple = new THREE.Group();
const appleBody = new THREE.Mesh(
  new THREE.SphereGeometry(0.16, 40, 32),
  new THREE.MeshStandardMaterial({ color: 0xd7263d, roughness: 0.35, metalness: 0.05 })
);
appleBody.scale.y = 0.92;
appleBody.castShadow = true;
apple.add(appleBody);
const stem = cyl(0.012, 0.018, 0.11, mat(0x6b4a2b, 0.9, 0), 10);
stem.position.y = 0.18; stem.rotation.z = 0.25;
apple.add(stem);
const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), mat(0x3fa34d, 0.7, 0));
leaf.scale.set(1.5, 0.35, 0.7);
leaf.position.set(0.07, 0.2, 0);
leaf.rotation.z = -0.5;
apple.add(leaf);
apple.position.copy(APPLE_HOME);
scene.add(apple);

/* 籃子（目標區） */
const BASKET = new THREE.Vector3(1.95, 0, 0);
const basket = new THREE.Group();
const basketMat = new THREE.MeshStandardMaterial({
  color: 0xf59e0b, roughness: 0.7, transparent: true, opacity: 0.32, side: THREE.DoubleSide
});
const bFloor = box(0.62, 0.04, 0.62, basketMat); bFloor.position.y = 0.02; basket.add(bFloor);
[[0, 0.31, 0.62, 0.04], [0, -0.31, 0.62, 0.04]].forEach(([x, z, w, d]) => {
  const side = box(w, 0.34, d, basketMat); side.position.set(x, 0.19, z); basket.add(side);
});
[[-0.31, 0], [0.31, 0]].forEach(([x, z]) => {
  const side = box(0.04, 0.34, 0.62, basketMat); side.position.set(x, 0.19, z); basket.add(side);
});
basket.position.copy(BASKET);
scene.add(basket);

/* 機械手臂：底座 + 雙連桿 IK + 夾爪 */
const SHOULDER = new THREE.Vector2(-1.5, 0.55);
const L1 = 1.55, L2 = 1.55;
const armMat = mat(0xe8edf2, 0.45, 0.25);
const accentMat = mat(0x38bdf8, 0.4, 0.3);
const darkMat = mat(0x22303f, 0.55, 0.4);

const base = cyl(0.34, 0.42, 0.3, darkMat); base.position.set(SHOULDER.x, 0.15, 0); scene.add(base);
const pedestal = cyl(0.17, 0.22, 0.3, armMat); pedestal.position.set(SHOULDER.x, 0.42, 0); scene.add(pedestal);

function linkMesh(len, r, m) {
  const g = new THREE.Group();
  const body = cyl(r, r * 0.88, len, m, 24);
  body.rotation.z = -Math.PI / 2;      /* 圓柱 Y 軸轉成沿 +X */
  body.position.x = len / 2;
  g.add(body);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(r * 1.45, 28, 22), accentMat);
  joint.castShadow = true;
  g.add(joint);
  return g;
}
const upperArm = linkMesh(L1, 0.115, armMat);
upperArm.position.set(SHOULDER.x, SHOULDER.y, 0);
scene.add(upperArm);
const forearm = linkMesh(L2, 0.095, armMat);
scene.add(forearm);

/* 夾爪：掌心 + 兩指（長度隨 finger_length 變）+ 防滑紋 */
const gripper = new THREE.Group();
scene.add(gripper);
const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 22), accentMat);
wrist.castShadow = true;
gripper.add(wrist);
const palm = box(0.46, 0.13, 0.3, darkMat);
palm.position.y = -0.12;
gripper.add(palm);

function makeFinger(side) {
  const g = new THREE.Group();
  const finger = box(0.07, 1, 0.2, armMat);   /* 高度 1，之後 scale.y = 長度 */
  finger.name = 'fingerBody';
  g.add(finger);
  const tip = box(0.09, 0.07, 0.2, accentMat);
  tip.name = 'fingerTip';
  g.add(tip);
  const ridges = new THREE.Group();
  ridges.name = 'ridges';
  for (let i = 0; i < 5; i++) {
    const r = box(0.025, 0.028, 0.19, mat(0xf59e0b, 0.85, 0));
    r.position.set(-side * 0.045, -0.12 - i * 0.075, 0);
    ridges.add(r);
  }
  g.add(ridges);
  g.position.y = -0.18;
  return g;
}
const fingerL = makeFinger(-1);
const fingerR = makeFinger(1);
gripper.add(fingerL, fingerR);

const fingerSceneLen = () => params.finger_length * 0.075; /* 3cm→0.225, 5cm→0.375 */
function layoutFingers(gapHalf) {
  const len = fingerSceneLen();
  [fingerL, fingerR].forEach((f, i) => {
    f.position.x = (i === 0 ? -1 : 1) * gapHalf;
    const body = f.getObjectByName('fingerBody');
    body.scale.y = len;
    body.position.y = -len / 2;
    f.getObjectByName('fingerTip').position.y = -len + 0.02;
    f.getObjectByName('ridges').visible = params.friction_mu >= 0.6;
  });
}

/* 雙連桿 IK（肘部朝上） */
function poseArm(wristPos, gapHalf) {
  const dx = wristPos.x - SHOULDER.x;
  const dy = wristPos.y - SHOULDER.y;
  const d = Math.min(Math.hypot(dx, dy), L1 + L2 - 0.02);
  const cosElbow = THREE.MathUtils.clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const elbow = -Math.acos(cosElbow); /* 肘朝上 */
  const shoulder = Math.atan2(dy, dx) - Math.atan2(L2 * Math.sin(elbow), L1 + L2 * Math.cos(elbow));
  upperArm.rotation.z = shoulder;
  const elbowPos = new THREE.Vector2(
    SHOULDER.x + L1 * Math.cos(shoulder),
    SHOULDER.y + L1 * Math.sin(shoulder)
  );
  forearm.position.set(elbowPos.x, elbowPos.y, 0);
  forearm.rotation.z = shoulder + elbow;
  gripper.position.set(wristPos.x, wristPos.y, 0);
  layoutFingers(gapHalf);
}

/* ---------- 夾取動畫 ---------- */
const HOME = new THREE.Vector2(-0.75, 1.55);
const ABOVE = new THREE.Vector2(APPLE_HOME.x, 1.0);
const GRASP = new THREE.Vector2(APPLE_HOME.x, 0.68); /* 掌心約 0.56，指尖依長度包覆 */
const LIFT = new THREE.Vector2(APPLE_HOME.x, 1.35);
const BASKET_ABOVE = new THREE.Vector2(BASKET.x, 1.35);
const BASKET_DOWN = new THREE.Vector2(BASKET.x, 0.85);
const GAP_OPEN = 0.24, GAP_CLOSED = 0.165;
const ease = (u) => u * u * (3 - 2 * u);
const lerpV = (a, b, u) => new THREE.Vector2(
  a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u
);

let anim = null;   /* { t0, success, slipped } */
let runs = 0;
poseArm(HOME, GAP_OPEN);

function runGrasp() {
  if (anim) return;
  apple.position.copy(APPLE_HOME);
  apple.rotation.set(0, 0, 0);
  anim = { t0: performance.now(), success: willSucceed() };
  runs++;
  $('btnRun').disabled = true;
  hud.textContent = '夾取中…';
  statusMsg.textContent = `執行夾取：finger_length=${params.finger_length.toFixed(1)}cm · μ=${params.friction_mu.toFixed(2)} · ${params.grip_force}N`;
}

function stepAnim(now) {
  if (!anim) return;
  const t = (now - anim.t0) / 1000;
  const seg = (t0, t1) => ease(THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1));
  let wristPos = HOME, gap = GAP_OPEN;

  if (t < 0.7) { wristPos = lerpV(HOME, ABOVE, seg(0, 0.7)); }
  else if (t < 1.2) { wristPos = lerpV(ABOVE, GRASP, seg(0.7, 1.2)); }
  else if (t < 1.65) {
    wristPos = GRASP;
    gap = GAP_OPEN + (GAP_CLOSED - GAP_OPEN) * seg(1.2, 1.65);
    if (t > 1.45) hud.textContent = '夾爪閉合…';
  } else if (t < 2.35) {
    wristPos = lerpV(GRASP, LIFT, seg(1.65, 2.35));
    gap = GAP_CLOSED;
    if (anim.success) {
      apple.position.set(wristPos.x, wristPos.y - 0.52, 0);
      hud.textContent = '夾住了！往籃子移動';
    } else if (t < 1.95) {
      /* 先被帶起一點點，再滑掉——失敗要看得懂 */
      apple.position.set(APPLE_HOME.x, APPLE_HOME.y + (wristPos.y - GRASP.y) * 0.55, 0);
      hud.textContent = '好像夾到了…？';
    } else {
      const u = (t - 1.95) / 0.4;
      apple.position.set(
        APPLE_HOME.x + 0.3 * u,
        Math.max(APPLE_HOME.y, APPLE_HOME.y + 0.16 - 0.75 * u * u),
        0
      );
      apple.rotation.z = -1.4 * u;
      hud.textContent = '💨 滑掉了！';
    }
  } else if (anim.success && t < 3.05) {
    wristPos = lerpV(LIFT, BASKET_ABOVE, seg(2.35, 3.05));
    gap = GAP_CLOSED;
    apple.position.set(wristPos.x, wristPos.y - 0.52, 0);
  } else if (anim.success && t < 3.45) {
    wristPos = lerpV(BASKET_ABOVE, BASKET_DOWN, seg(3.05, 3.45));
    gap = GAP_CLOSED;
    apple.position.set(wristPos.x, wristPos.y - 0.52, 0);
  } else if (anim.success && t < 3.85) {
    wristPos = BASKET_DOWN;
    gap = GAP_CLOSED + (GAP_OPEN - GAP_CLOSED) * seg(3.45, 3.85);
    const u = seg(3.5, 3.85);
    apple.position.set(BASKET.x, (BASKET_DOWN.y - 0.52) * (1 - u) + 0.2 * u, 0);
    apple.rotation.z = 0.3 * u;
    hud.textContent = '放進籃子了 🍎';
  } else if (t < (anim.success ? 4.6 : 3.2)) {
    const from = anim.success ? BASKET_DOWN : LIFT;
    const t0 = anim.success ? 3.85 : 2.35;
    wristPos = lerpV(from, HOME, seg(t0, anim.success ? 4.6 : 3.2));
    gap = GAP_OPEN;
  } else {
    poseArm(HOME, GAP_OPEN);
    hud.textContent = anim.success ? '✅ 夾取成功' : '❌ 夾取失敗：蘋果滑掉';
    statusMsg.textContent = anim.success
      ? `成功！成功指數 ${Math.round(score() * 100)} 分（門檻 57）。改參數 → 重跑驗證，就是這樣。`
      : `失敗，成功指數只有 ${Math.round(score() * 100)} 分（門檻 57）。選一句 prompt 改參數，再重跑。`;
    anim = null;
    $('btnRun').disabled = false;
    return;
  }
  poseArm(wristPos, gap);
}

/* ---------- diff 面板與參數 UI ---------- */
const PARAM_META = [
  { key: 'finger_length', label: 'finger_length', fmt: (v) => v.toFixed(3), unit: '# m（URDF 用公尺）', scale: 0.01 },
  { key: 'friction_mu', label: 'friction_mu', fmt: (v) => v.toFixed(2), unit: '# 指尖摩擦係數', scale: 1 },
  { key: 'grip_force', label: 'grip_force', fmt: (v) => String(v), unit: '# N（牛頓）', scale: 1 }
];
function renderDiff(sourceLabel) {
  const lines = [`<span class="file">so101_gripper.urdf（夾爪參數）</span>`,
    `<span class="ctx">  &lt;gripper name="so101_claw"&gt;</span>`];
  let changed = 0;
  for (const m of PARAM_META) {
    const now = params[m.key] * m.scale;
    const was = DEFAULTS[m.key] * m.scale;
    if (Math.abs(now - was) > 1e-9) {
      changed++;
      lines.push(`<span class="del">-   ${m.label}: ${m.fmt(was)}  ${m.unit}</span>`);
      lines.push(`<span class="add">+   ${m.label}: ${m.fmt(now)}  ${m.unit}</span>`);
    } else {
      lines.push(`<span class="ctx">    ${m.label}: ${m.fmt(now)}  ${m.unit}</span>`);
    }
  }
  lines.push(`<span class="ctx">  &lt;/gripper&gt;</span>`);
  lines.push(`<span class="ctx">${changed ? `← ${sourceLabel}，改了 ${changed} 個參數` : '← 原始參數，還沒改。選一句 prompt 試試'}</span>`);
  $('diffBox').innerHTML = lines.join('\n');
}

function syncUi(sourceLabel) {
  $('lenSlider').value = params.finger_length;
  $('muSlider').value = params.friction_mu;
  $('forceSlider').value = params.grip_force;
  $('lenVal').textContent = params.finger_length.toFixed(1) + ' cm';
  $('muVal').textContent = params.friction_mu.toFixed(2);
  $('forceVal').textContent = params.grip_force + ' N';
  const s = score();
  $('scoreVal').textContent = `— ${Math.round(s * 100)} 分`;
  $('scoreFill').style.width = Math.min(100, s * 100) + '%';
  $('scoreMark').style.left = (THRESHOLD * 100) + '%';
  renderDiff(sourceLabel);
  if (!anim) poseArm(HOME, GAP_OPEN);
}

const PROMPTS = {
  length: { text: '夾爪加長 2 公分', apply: () => { params.finger_length = 5.0; } },
  pad: { text: '指尖加防滑紋', apply: () => { params.friction_mu = 0.90; } },
  force: { text: '夾持力加大', apply: () => { params.grip_force = 20; } },
  combo: {
    text: '三個一起改，穩一點',
    apply: () => { params.finger_length = 5.0; params.friction_mu = 0.90; params.grip_force = 20; }
  }
};
document.querySelectorAll('[data-prompt]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = PROMPTS[btn.dataset.prompt];
    Object.assign(params, DEFAULTS); /* 每句 prompt 都從原始參數出發，方便比較 */
    p.apply();
    syncUi(`prompt「${p.text}」`);
    statusMsg.textContent = `AI 已修改參數檔，準備重跑驗證…`;
    setTimeout(runGrasp, 650);
  });
});

$('lenSlider').addEventListener('input', (e) => {
  params.finger_length = +e.target.value; syncUi('手動拉滑桿');
});
$('muSlider').addEventListener('input', (e) => {
  params.friction_mu = +e.target.value; syncUi('手動拉滑桿');
});
$('forceSlider').addEventListener('input', (e) => {
  params.grip_force = +e.target.value; syncUi('手動拉滑桿');
});
$('btnRun').addEventListener('click', runGrasp);
$('btnReset').addEventListener('click', () => {
  Object.assign(params, DEFAULTS);
  apple.position.copy(APPLE_HOME);
  apple.rotation.set(0, 0, 0);
  syncUi('重置');
  hud.textContent = 'SO-101 風格手臂 · 待命';
  statusMsg.textContent = '已回到原始參數（夾爪 3.0 cm）。按「執行夾取」看它失敗，或選一句 prompt。';
});

/* ---------- 主迴圈 ---------- */
function resize() {
  const w = stage.clientWidth || 640;
  const h = stage.clientHeight || 460;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
resize();
new ResizeObserver(resize).observe(stage);

renderer.setAnimationLoop(() => {
  stepAnim(performance.now());
  orbit.update();
  renderer.render(scene, camera);
});

syncUi('原始參數');
window.__gripperLab = { params, score, willSucceed, get runs() { return runs; } };
/* 開頁先示範一次失敗，學生才知道要修什麼 */
setTimeout(runGrasp, 900);
