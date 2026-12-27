/* Lab: 一句話改夾爪 (Prompt-to-Parameter Gripper Tuning)
   概念模擬：three.js 程序建模 SO-101（SO-ARM）手臂夾蘋果。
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

/* SO-101（SO-ARM）造型：LeRobot 開源 6 軸手臂的辨識特徵——
   白/橘 3D 列印平板連桿（雙側板＋減重孔）、關節處黑色方形
   Feetech STS3215 伺服馬達盒＋圓形舵盤、圓形旋轉底座、
   平行夾爪。平面雙連桿 IK 驅動，造型照 SO-ARM 比例。 */
const SHOULDER = new THREE.Vector2(-1.5, 0.55);
const L1 = 1.55, L2 = 1.55;
const plaWhite = mat(0xf2efe9, 0.55, 0.05);   /* 白色 PLA 列印件 */
const plaOrange = mat(0xf97316, 0.5, 0.05);   /* SO-101 常見橘色件 */
const servoMat = mat(0x1c2430, 0.45, 0.35);   /* STS3215 黑色馬達盒 */
const hornMat = mat(0x9aa7b4, 0.35, 0.7);     /* 金屬舵盤 */
const padMat = mat(0x334155, 0.85, 0);        /* 指尖防滑墊 */

/* 伺服馬達盒：黑方盒＋兩側圓舵盤（軸沿 Z） */
function servoBox(w = 0.3, h = 0.3, d = 0.24) {
  const g = new THREE.Group();
  g.add(box(w, h, d, servoMat));
  [-1, 1].forEach((s) => {
    const horn = cyl(0.085, 0.085, 0.035, hornMat, 24);
    horn.rotation.x = Math.PI / 2;
    horn.position.z = s * (d / 2 + 0.012);
    g.add(horn);
    const hub = cyl(0.032, 0.032, 0.05, plaOrange, 16);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = s * (d / 2 + 0.02);
    g.add(hub);
  });
  return g;
}

/* 底座：圓形旋轉盤＋底座伺服盒＋肩部雙側板 */
const basePlate = cyl(0.46, 0.5, 0.07, plaOrange); basePlate.position.set(SHOULDER.x, 0.035, 0); scene.add(basePlate);
const turntable = cyl(0.36, 0.4, 0.09, plaWhite); turntable.position.set(SHOULDER.x, 0.115, 0); scene.add(turntable);
const baseServo = servoBox(0.34, 0.3, 0.28); baseServo.position.set(SHOULDER.x, 0.3, 0); scene.add(baseServo);
[-1, 1].forEach((s) => {
  const cheek = box(0.34, 0.42, 0.055, plaWhite);
  cheek.position.set(SHOULDER.x, 0.42, s * 0.165);
  scene.add(cheek);
});

/* 平板連桿：雙側列印板＋減重孔＋橘色飾條＋走線 */
function plateLink(len, plateH, gapZ, holeCount) {
  const g = new THREE.Group();
  [-1, 1].forEach((s) => {
    const plate = box(len, plateH, 0.05, plaWhite);
    plate.position.set(len / 2, 0, s * gapZ);
    g.add(plate);
    const stripe = box(len * 0.92, 0.045, 0.056, plaOrange);
    stripe.position.set(len / 2, plateH / 2 - 0.045, s * gapZ);
    g.add(stripe);
    for (let i = 0; i < holeCount; i++) {
      const hole = cyl(0.052, 0.052, 0.058, mat(0x11181f, 0.9, 0), 20);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(len * (0.24 + 0.52 * (holeCount === 1 ? 0.5 : i / (holeCount - 1))), -0.01, s * gapZ);
      g.add(hole);
    }
  });
  /* 連桿間隔柱與黑色走線 */
  [0.18, 0.82].forEach((u) => {
    const spacer = cyl(0.035, 0.035, gapZ * 2, hornMat, 14);
    spacer.rotation.x = Math.PI / 2;
    spacer.position.set(len * u, -plateH / 2 + 0.05, 0);
    g.add(spacer);
  });
  const cable = cyl(0.022, 0.022, len * 0.94, servoMat, 10);
  cable.rotation.z = Math.PI / 2;
  cable.position.set(len / 2, plateH / 2 + 0.035, 0);
  g.add(cable);
  return g;
}

const upperArm = new THREE.Group();
upperArm.position.set(SHOULDER.x, SHOULDER.y, 0);
const shoulderServo = servoBox(0.32, 0.32, 0.26); upperArm.add(shoulderServo);
upperArm.add(plateLink(L1, 0.26, 0.14, 3));
scene.add(upperArm);

const forearm = new THREE.Group();
const elbowServo = servoBox(0.29, 0.29, 0.23); forearm.add(elbowServo);
forearm.add(plateLink(L2, 0.22, 0.115, 3));
scene.add(forearm);

/* 夾爪：腕部伺服盒＋掌板＋平行雙指（長度隨 finger_length 變） */
const gripper = new THREE.Group();
scene.add(gripper);
const wristServo = servoBox(0.26, 0.26, 0.21); gripper.add(wristServo);
const wristRoll = cyl(0.09, 0.09, 0.16, plaOrange, 24);
wristRoll.position.y = -0.2;
gripper.add(wristRoll);
const palm = box(0.44, 0.09, 0.26, plaWhite);
palm.position.y = -0.31;
gripper.add(palm);
const palmStripe = box(0.44, 0.035, 0.27, plaOrange);
palmStripe.position.y = -0.275;
gripper.add(palmStripe);

function makeFinger(side) {
  const g = new THREE.Group();
  const finger = box(0.065, 1, 0.19, plaWhite);   /* 高度 1，之後 scale.y = 長度 */
  finger.name = 'fingerBody';
  g.add(finger);
  const pad = box(0.02, 1, 0.17, padMat);          /* 內側防滑墊，同步縮放 */
  pad.name = 'fingerPad';
  pad.position.x = -side * 0.042;
  g.add(pad);
  const tip = box(0.085, 0.08, 0.19, plaOrange);
  tip.name = 'fingerTip';
  g.add(tip);
  const ridges = new THREE.Group();
  ridges.name = 'ridges';
  for (let i = 0; i < 5; i++) {
    const r = box(0.028, 0.03, 0.18, plaOrange);
    r.position.set(-side * 0.058, -0.1 - i * 0.075, 0);
    ridges.add(r);
  }
  g.add(ridges);
  g.position.y = -0.35;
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
    const pad = f.getObjectByName('fingerPad');
    pad.scale.y = len * 0.92;
    pad.position.y = -len / 2;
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


/* ---------- 原始檔前後對照 ----------
   完整 so101_gripper.urdf 全文：左欄永遠是原始檔（DEFAULTS），
   右欄是目前參數；改動行紅刪/綠加高亮，其餘行原封不動，
   讓學生看到「一句話只改了檔案裡一行」。 */
const URDF_TEMPLATE = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<!-- SO-101 (SO-ARM) follower arm · LeRobot open hardware -->',
  '<robot name="so101">',
  '  <material name="pla_white">',
  '    <color rgba="0.95 0.94 0.91 1"/>',
  '  </material>',
  '  <material name="pla_orange">',
  '    <color rgba="0.98 0.45 0.09 1"/>',
  '  </material>',
  '  <link name="base_link">',
  '    <visual><geometry>',
  '      <cylinder radius="0.05" length="0.04"/>',
  '    </geometry><material name="pla_orange"/></visual>',
  '    <inertial><mass value="0.42"/></inertial>',
  '  </link>',
  '  <joint name="base_joint" type="revolute">',
  '    <parent link="base_link"/>',
  '    <child link="shoulder_link"/>',
  '    <axis xyz="0 0 1"/>',
  '    <limit lower="-1.92" upper="1.92" effort="3" velocity="3"/>',
  '  </joint>',
  '  <link name="shoulder_link">',
  '    <visual><geometry>',
  '      <box size="0.09 0.06 0.11"/>  <!-- STS3215 servo -->',
  '    </geometry><material name="pla_white"/></visual>',
  '  </link>',
  '  <joint name="shoulder_joint" type="revolute">',
  '    <parent link="shoulder_link"/>',
  '    <child link="upper_arm_link"/>',
  '    <axis xyz="0 1 0"/>',
  '    <limit lower="-1.75" upper="1.75" effort="3" velocity="3"/>',
  '  </joint>',
  '  <link name="upper_arm_link">',
  '    <visual><geometry>',
  '      <box size="0.21 0.05 0.07"/>  <!-- printed plate link -->',
  '    </geometry><material name="pla_white"/></visual>',
  '  </link>',
  '  <joint name="elbow_joint" type="revolute">',
  '    <parent link="upper_arm_link"/>',
  '    <child link="forearm_link"/>',
  '    <axis xyz="0 1 0"/>',
  '    <limit lower="-1.75" upper="1.75" effort="3" velocity="3"/>',
  '  </joint>',
  '  <link name="forearm_link">',
  '    <visual><geometry>',
  '      <box size="0.19 0.05 0.06"/>',
  '    </geometry><material name="pla_white"/></visual>',
  '  </link>',
  '  <joint name="wrist_flex_joint" type="revolute">',
  '    <parent link="forearm_link"/>',
  '    <child link="wrist_link"/>',
  '    <axis xyz="0 1 0"/>',
  '    <limit lower="-1.66" upper="1.66" effort="2" velocity="3"/>',
  '  </joint>',
  '  <link name="wrist_link">',
  '    <visual><geometry>',
  '      <box size="0.07 0.05 0.06"/>  <!-- STS3215 servo -->',
  '    </geometry><material name="pla_white"/></visual>',
  '  </link>',
  '  <joint name="wrist_roll_joint" type="revolute">',
  '    <parent link="wrist_link"/>',
  '    <child link="gripper_link"/>',
  '    <axis xyz="1 0 0"/>',
  '    <limit lower="-2.79" upper="2.79" effort="2" velocity="3"/>',
  '  </joint>',
  '  <link name="gripper_link">',
  '    <visual><geometry>',
  '      <box size="0.06 0.05 0.04"/>  <!-- parallel gripper palm -->',
  '    </geometry><material name="pla_orange"/></visual>',
  '  </link>',
  '  <!-- ===== gripper tuning parameters ===== -->',
  '  <gripper name="so101_claw">',
  '    {finger_length}',
  '    {friction_mu}',
  '    {grip_force}',
  '  </gripper>',
  '  <joint name="gripper_joint" type="revolute">',
  '    <parent link="gripper_link"/>',
  '    <child link="finger_link"/>',
  '    <axis xyz="0 1 0"/>',
  '    <limit lower="0" upper="1.75" effort="2" velocity="3"/>',
  '  </joint>',
  '  <link name="finger_link">',
  '    <visual><geometry>',
  '      <box size="0.05 0.02 0.03"/>  <!-- printed finger -->',
  '    </geometry><material name="pla_white"/></visual>',
  '    <collision><surface><friction>',
  '      <ode mu="0.30"/>  <!-- contact friction -->',
  '    </friction></surface></collision>',
  '  </link>',
  '</robot>'
];
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function urdfLines(values) {
  return URDF_TEMPLATE.map((line) => {
    let out = line;
    for (const m of PARAM_META) {
      out = out.replace(`{${m.key}}`, `${m.label}: ${m.fmt(values[m.key] * m.scale)}  ${m.unit}`);
    }
    return out;
  });
}
let fcMode = 'full';   /* 'full' 看全文 | 'diff' 只看差異 */
function renderFileCompare() {
  const before = urdfLines(DEFAULTS);
  const after = urdfLines(params);
  const changed = before.map((l, i) => l !== after[i]);
  const anyChange = changed.some(Boolean);
  const CONTEXT = 2;
  const visible = before.map((_, i) =>
    fcMode === 'full' || changed.some((c, j) => c && Math.abs(j - i) <= CONTEXT));
  const render = (lines, cls) => {
    const html = [];
    let skipping = false;
    lines.forEach((line, i) => {
      if (!visible[i]) {
        if (!skipping) html.push('<div class="ln gap"><span class="no">…</span><span>（未改動的行省略）</span></div>');
        skipping = true;
        return;
      }
      skipping = false;
      html.push(`<div class="ln${changed[i] ? ' ' + cls : ''}"><span class="no">${i + 1}</span><span>${escHtml(line) || ' '}</span></div>`);
    });
    if (fcMode === 'diff' && !anyChange) {
      html.push('<div class="ln gap"><span class="no"></span><span>還沒有任何改動——選一句 prompt，差異會出現在這裡。</span></div>');
    }
    return html.join('');
  };
  $('fcBefore').innerHTML = render(before, 'del');
  $('fcAfter').innerHTML = render(after, 'add');
  /* 全文模式自動捲到第一個改動行，不用學生自己找 */
  if (fcMode === 'full' && anyChange) {
    const first = changed.indexOf(true);
    [$('fcBefore'), $('fcAfter')].forEach((pane) => {
      const row = pane.children[first];
      if (row) pane.scrollTop = Math.max(0, row.offsetTop - pane.clientHeight / 2);
    });
  }
}
function setFcMode(mode) {
  fcMode = mode;
  $('fcDiffBtn').classList.toggle('on', mode === 'diff');
  $('fcFullBtn').classList.toggle('on', mode === 'full');
  renderFileCompare();
}
$('fcDiffBtn').addEventListener('click', () => setFcMode('diff'));
$('fcFullBtn').addEventListener('click', () => setFcMode('full'));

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
  renderFileCompare();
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
  hud.textContent = 'SO-101（SO-ARM）· 待命';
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
