// lab01.js — CAVEDU Interactive Lab #01: Physics & Collision
// Three.js 0.169.0 + Rapier 0.14.0, in-browser teaching lab.
// Rebuilt 2026-12-10 in cavedu-physical-ai-playground because the
// original pages.dev build's source could not be found.
// Fixes by design vs the original:
//  - Slope tunnelling at low μ: cube rigid body has CCD enabled,
//    physics runs at 120 Hz (1/120 s substeps), and the ground is a
//    0.5 m thick box, not a thin slab — the cube can no longer step
//    through the ground at the slope→ground transition.
//  - Gripper has a real release phase: a 放開夾爪 button opens the
//    fingers and the cube falls under gravity; a slipped cube stays a
//    dynamic body and falls instead of freezing mid-air.
//  - Sliders are native input[type=range], so mouse drag works.
//  - Mesh 比較 shows 5 shapes side by side; 錯誤 Collider offers
//    4 mesh types, each with a 2x oversized collider.
const $ = (id) => document.getElementById(id);
const G = 9.81;
const STEP = 1 / 120;
const SLOPE_DEG = 25;
const SLOPE = (SLOPE_DEG * Math.PI) / 180;
const SIN = Math.sin(SLOPE), COS = Math.cos(SLOPE);
const LIME = 0xa9ec70;

let THREE = null, OrbitControls = null, RoomEnvironment = null, RAPIER = null, ready = false;
let renderer, scene, camera, controls, envRT = null;
let world = null;
let tab = 'mesh';
let running = false, simTime = 0, acc = 0, lastT = 0, stepCount = 0;
let dynPairs = []; // {body, mesh}
let wires = [];
let named = {}; // named bodies / colliders for the current tab
let phase = null;

const TAB_META = {
  mesh:  { badge: 'Mesh 比較',     code: 'MESH' },
  fall:  { badge: '自由落體',      code: 'FALL' },
  slope: { badge: '斜面摩擦',      code: 'SLOPE' },
  grip:  { badge: '夾爪抓取',      code: 'GRIP' },
  wrong: { badge: '錯誤 Collider', code: 'COLLIDER' },
};

function setStatus(t) { const el = $('status'); if (el) el.textContent = t; }
function setMetrics(t) { const el = $('metrics'); if (el) el.textContent = t; }
function updateHud(stateText) {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const pill = $('mode-pill');
  const meta = TAB_META[tab] || TAB_META.mesh;
  if (pill) pill.textContent = meta.badge;
  if (dot) {
    dot.classList.toggle('live', ready && !running);
    dot.classList.toggle('running', ready && running);
  }
  if (hud) {
    if (stateText) {
      hud.textContent = stateText;
    } else if (!ready) {
      hud.textContent = 'LOADING · RAPIER 3D';
    } else if (running) {
      hud.textContent = `SIM · ${meta.code} · ${simTime.toFixed(2)}s`;
    } else {
      hud.textContent = `READY · ${meta.code} · 120 Hz`;
    }
  }
}
function speedOf(body) { const v = body.linvel(); return Math.hypot(v.x, v.y, v.z); }

// ---------- scene helpers ----------
function mat(color, rough = 0.36, metal = 0.12) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}
function addLights() {
  // Studio 3-point lighting matching SO-101 PBR workbench
  scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.78));

  const key = new THREE.DirectionalLight(0xfff7ed, 2.15);
  key.position.set(7.5, 13.5, 6.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -10; key.shadow.camera.right = 10;
  key.shadow.camera.top = 10; key.shadow.camera.bottom = -10;
  key.shadow.camera.near = 1; key.shadow.camera.far = 36;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x38bdf8, 0.95);
  rim.position.set(-8.5, 6.5, -7.5);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xcbd5e1, 0.42);
  fill.position.set(-5.5, 4.5, 7.0);
  scene.add(fill);
}
function addGround() {
  // 0.5 m thick ground slab (top surface at y = 0). A thin slab is what
  // let the fast cube tunnel through at the slope→ground transition.
  const g = new THREE.Mesh(new THREE.BoxGeometry(30, 0.5, 16),
    new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.88, metalness: 0.14 }));
  g.position.y = -0.25; g.receiveShadow = true; scene.add(g);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.25, 0));
  named.groundCol = world.createCollider(
    RAPIER.ColliderDesc.cuboid(15, 0.25, 8).setFriction(0.8).setRestitution(0), body);

  const grid = new THREE.GridHelper(30, 30, 0x2c465c, 0x162634);
  grid.position.y = 0.006;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  scene.add(grid);

  // Subtle studio origin calibration ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.24, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.008;
  scene.add(ring);
}
function wireFor(geo, color = LIME) {
  const g = geo instanceof THREE.BoxGeometry
    ? new THREE.EdgesGeometry(geo)
    : new THREE.WireframeGeometry(geo);
  const w = new THREE.LineSegments(g,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 }));
  w.visible = $('showCollider').checked;
  wires.push(w);
  return w;
}
function quatZ(deg) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (deg * Math.PI) / 180));
  return { x: q.x, y: q.y, z: q.z, w: q.w };
}
function makeDynamic(mesh, colliderDesc, opts = {}) {
  const d = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(opts.x || 0, opts.y || 0, opts.z || 0);
  if (opts.rot) d.setRotation(opts.rot);
  if (opts.ccd !== false) d.setCcdEnabled(true); // anti-tunnelling
  // Never let Rapier put a lab body to sleep: at marginal μ the cube's
  // velocity briefly dips to zero mid-slide and a sleeping body freezes
  // forever (verified headless: μ=0.45 stuck at sleep=true); a held
  // gripper cube must also stay awake or it will not fall on release.
  d.setCanSleep(false);
  if (opts.lockRotations) d.lockRotations();
  const body = world.createRigidBody(d);
  const col = world.createCollider(
    colliderDesc.setFriction(opts.friction ?? 0.5).setRestitution(opts.restitution ?? 0),
    body);
  if (opts.density) col.setDensity(opts.density);
  scene.add(mesh);
  dynPairs.push({ body, mesh });
  return { body, col };
}
function makeFixed(mesh, colliderDesc, pos, rot) {
  const d = RAPIER.RigidBodyDesc.fixed();
  if (pos) d.setTranslation(pos.x, pos.y, pos.z);
  if (rot) d.setRotation(rot);
  const body = world.createRigidBody(d);
  const col = world.createCollider(colliderDesc, body);
  scene.add(mesh);
  return { body, col };
}
function syncMeshes() {
  for (const { body, mesh } of dynPairs) {
    const p = body.translation(), r = body.rotation();
    mesh.position.set(p.x, p.y, p.z);
    mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }
}

// ---------- tab 1: Mesh 比較 ----------
const MESH_DEFS = [
  { key: 'cube', label: '立方體', color: 0xa9ec70,
    geo: () => new THREE.BoxGeometry(0.6, 0.6, 0.6),
    col: () => RAPIER.ColliderDesc.cuboid(0.3, 0.3, 0.3), restY: 0.3 },
  { key: 'sphere', label: '球體', color: 0x38bdf8,
    geo: () => new THREE.SphereGeometry(0.35, 32, 24),
    col: () => RAPIER.ColliderDesc.ball(0.35), restY: 0.35 },
  { key: 'cyl', label: '圓柱體', color: 0xf59e0b,
    geo: () => new THREE.CylinderGeometry(0.3, 0.3, 0.7, 32),
    col: () => RAPIER.ColliderDesc.cylinder(0.35, 0.3), restY: 0.35 },
  { key: 'irreg', label: '不規則方體', color: 0xe879f9,
    geo: () => new THREE.BoxGeometry(0.9, 0.4, 0.5),
    col: () => RAPIER.ColliderDesc.cuboid(0.45, 0.2, 0.25), restY: 0.2 },
  { key: 'capsule', label: '膠囊體', color: 0xf472b6,
    geo: () => new THREE.CapsuleGeometry(0.25, 0.5, 8, 16),
    col: () => RAPIER.ColliderDesc.capsule(0.25, 0.25), restY: 0.5 },
];
function buildMeshTab() {
  const xs = [-4.4, -2.2, 0, 2.2, 4.4];
  named.shapes = MESH_DEFS.map((d, i) => {
    const mesh = new THREE.Mesh(d.geo(), mat(d.color));
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.position.set(xs[i], d.restY, 0);
    mesh.add(wireFor(mesh.geometry));
    const { body } = makeDynamic(mesh, d.col(),
      { x: xs[i], y: d.restY, z: 0, friction: 0.5, lockRotations: true });
    return { ...d, mesh, body, x: xs[i] };
  });
  phase = { state: 'idle', restTimer: 0 };
  setMetrics('由左至右：立方體 0.60 m｜球體 Ø 0.70 m｜圓柱體 Ø 0.60 × 0.70 m｜不規則方體 0.90 × 0.40 × 0.50 m｜膠囊體 Ø 0.50 × 1.00 m\n每個形狀的綠色線框就是 Rapier 實際使用的碰撞體；勾選「顯示 Collision Mesh」可比對線框與外觀是否重合。');
  setStatus('五種形狀並排展示。按「開始實驗」讓它們從 0.6 m 高處落下再靜止。');
}
function runMesh() {
  for (const s of named.shapes) {
    s.body.setTranslation({ x: s.x, y: s.restY + 0.6, z: 0 }, true);
    s.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }
  phase = { state: 'dropping', restTimer: 0 };
}
function checkMesh() {
  if (phase.state !== 'dropping') return;
  const still = named.shapes.some((s) => speedOf(s.body) > 0.05);
  if (!still) {
    phase.restTimer += STEP;
    if (phase.restTimer > 0.4) {
      running = false; phase.state = 'done';
      setStatus('五種形狀已落回地面並靜止。比較看看：每種形狀的碰撞線框都和外觀重合。');
    }
  } else phase.restTimer = 0;
}

// ---------- tab 2: 自由落體 ----------
function buildFallTab() {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(LIME));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.position.set(0, 3.0, 0);
  mesh.add(wireFor(mesh.geometry));
  const { body } = makeDynamic(mesh, RAPIER.ColliderDesc.cuboid(0.15, 0.15, 0.15),
    { x: 0, y: 3.0, z: 0, friction: 0.5 });
  named.cube = body;
  phase = { state: 'idle', t0: 0, tFall: null, restTimer: 0 };
  setMetrics('理論落地時間 t = √(2h/g)，h = 2.7 m、g = 9.81 m/s² → 約 0.74 s\n方塊 0.30 m，中心起始高度 3.00 m；離散時間步會讓實測略有差異。\n實測落地時間：—');
  setStatus('方塊已就位（中心高度 3.00 m）。按「開始實驗」釋放。');
}
function checkFall() {
  if (phase.state !== 'falling') return;
  const b = named.cube;
  const bottom = b.translation().y - 0.15;
  // Position-only detection: CCD zeroes the velocity on the contact step,
  // so a vy < 0 test would miss the landing.
  if (phase.tFall === null && bottom <= 0.003) {
    phase.tFall = simTime - phase.t0;
    setMetrics(`理論落地時間 t = √(2h/g)，h = 2.7 m、g = 9.81 m/s² → 約 0.74 s\n方塊 0.30 m，中心起始高度 3.00 m；離散時間步會讓實測略有差異。\n實測落地時間：${phase.tFall.toFixed(2)} s`);
    setStatus(`落地：實測 ${phase.tFall.toFixed(2)} s（理論約 0.74 s）。`);
  }
  if (phase.tFall !== null && speedOf(b) < 0.05) {
    phase.restTimer += STEP;
    if (phase.restTimer > 0.4) {
      running = false; phase.state = 'done';
      setStatus(`已落地並靜止：實測 ${phase.tFall.toFixed(2)} s（理論約 0.74 s）。改變質量不會改變真空中的落體加速度。`);
    }
  } else if (phase.tFall !== null) phase.restTimer = 0;
}

// ---------- tab 3: 斜面摩擦 ----------
function predictedA(mu) { return G * (SIN - mu * COS); }
function buildSlopeTab() {
  const mu = parseFloat($('muSlope').value);
  // Slope: 6 m long, 0.3 m thick, 3 m wide, rotated -25° about Z.
  // Group height puts the bottom tip of the top surface exactly at y = 0.
  const slopeY = 3 * SIN - 0.15 * COS; // ≈ 1.132
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 3), mat(0x2a3f54, 0.42, 0.35));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.position.set(0, slopeY, 0);
  mesh.rotation.z = -SLOPE;
  mesh.add(wireFor(mesh.geometry));
  const s = makeFixed(mesh,
    RAPIER.ColliderDesc.cuboid(3, 0.15, 1.5).setFriction(mu).setRestitution(0),
    { x: 0, y: slopeY, z: 0 }, quatZ(-25));
  named.slopeCol = s.col;
  // Cube starts 0.8 m down the surface from the top, sitting flush.
  const topX = -3 * COS + 0.15 * SIN;
  const topY = 3 * SIN + 0.15 * COS + slopeY;
  const s0 = 0.8;
  const cx = topX + s0 * COS + 0.15 * SIN;
  const cy = topY - s0 * SIN + 0.15 * COS;
  const cm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(LIME));
  cm.castShadow = true; cm.receiveShadow = true;
  cm.position.set(cx, cy, 0); cm.rotation.z = -SLOPE;
  cm.add(wireFor(cm.geometry));
  const c = makeDynamic(cm, RAPIER.ColliderDesc.cuboid(0.15, 0.15, 0.15),
    { x: cx, y: cy, z: 0, rot: quatZ(-25), friction: mu });
  named.cube = c.body; named.cubeCol = c.col;
  named.start = { x: cx, y: cy };
  phase = { state: 'idle', t0: 0, moved: false, restTimer: 0 };
  updateSlopeMetrics();
  setStatus('方塊已放在斜面頂端。按「開始實驗」讓它滑下。');
}
function updateSlopeMetrics() {
  const mu = parseFloat($('muSlope').value);
  const a = predictedA(mu);
  setMetrics(`斜面 25°｜μ = ${mu.toFixed(2)}\n預測沿斜面加速度 a = g(sin25° − μcos25°) = ${a > 0 ? a.toFixed(2) : '0.00'} m/s²` +
    (a <= 0 ? '（μ ≥ tan25° ≈ 0.47，靜摩擦抵銷重力分量）' : '') +
    `\n地面摩擦固定 0.8（捕捉區），滑桿只調整斜面摩擦；方塊開 CCD、物理 120 Hz 子步、地面厚 0.5 m，不會穿模。`);
}
function checkSlope() {
  if (phase.state !== 'sliding') return;
  const b = named.cube;
  const v = speedOf(b);
  if (v > 0.05) phase.moved = true;
  if (!phase.moved && simTime - phase.t0 > 1.5) {
    running = false; phase.state = 'done';
    setStatus('靜止：μ ≥ tan 25° ≈ 0.47，靜摩擦抵銷重力沿斜面的分量，物體停留在斜面上。');
    return;
  }
  if (phase.moved && v < 0.05) {
    phase.restTimer += STEP;
    if (phase.restTimer > 0.4) {
      running = false; phase.state = 'done';
      const mu = parseFloat($('muSlope').value);
      setStatus(`已滑到地面並停下（μ = ${mu.toFixed(2)}，全程可見、沒有消失）。`);
    }
  } else if (phase.moved) phase.restTimer = 0;
  // Safety net: the cube must never fall through the world.
  if (b.translation().y < -1) {
    running = false; phase.state = 'error';
    setStatus('異常：方塊掉出地面（不應發生，請回報）。');
  }
  if ((stepCount % 15) === 0 && phase.state === 'sliding') {
    const p = b.translation();
    setMetrics($('metrics').textContent.split('\n')[0] + '\n' +
      `即時速度 ${v.toFixed(2)} m/s｜位置 x = ${p.x.toFixed(2)} m，y = ${p.y.toFixed(2)} m` +
      '\n地面摩擦固定 0.8（捕捉區），滑桿只調整斜面摩擦；方塊開 CCD、物理 120 Hz 子步、地面厚 0.5 m，不會穿模。');
  }
}

// ---------- tab 4: 夾爪抓取 ----------
const GRIP_OPEN_X = 0.45, GRIP_CLOSED_X = 0.215;
const GRIP_Y0 = 0.55, GRIP_Y1 = 1.65, FINGER_H = 1.0;
const GRIP_CLOSE_T = 0.9, GRIP_LIFT_T = 3.1, GRIP_RELEASE_T = 0.6;
function buildGripTab() {
  const mu = parseFloat($('muGrip').value);
  const cm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat(LIME));
  cm.castShadow = true; cm.receiveShadow = true;
  cm.position.set(0, 0.15, 0);
  cm.add(wireFor(cm.geometry));
  // Cube mass ≈ 0.055 kg: density = 0.055 / 0.3^3 ≈ 2.04 kg/m³.
  const c = makeDynamic(cm, RAPIER.ColliderDesc.cuboid(0.15, 0.15, 0.15).setDensity(2.037),
    { x: 0, y: 0.15, z: 0, friction: mu });
  named.cube = c.body; named.cubeCol = c.col;
  named.fingers = [-1, 1].map((sign) => {
    const fm = new THREE.Mesh(new THREE.BoxGeometry(0.14, FINGER_H, 0.5), mat(0x647a91, 0.32, 0.48));
    fm.castShadow = true; fm.receiveShadow = true;
    fm.position.set(sign * GRIP_OPEN_X, GRIP_Y0, 0);
    fm.add(wireFor(fm.geometry));
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(sign * GRIP_OPEN_X, GRIP_Y0, 0));
    const col = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.07, FINGER_H / 2, 0.25).setFriction(mu).setRestitution(0), body);
    scene.add(fm);
    return { mesh: fm, body, col, sign };
  });
  // Top bar (visual only) joining the two fingers.
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.5), mat(0x334c66, 0.34, 0.52));
  bar.castShadow = true;
  bar.position.set(0, GRIP_Y0 + 0.56, 0);
  scene.add(bar);
  named.bar = bar;
  named.fingerTarget = { x: GRIP_OPEN_X, y: GRIP_Y0 };
  phase = { state: 'idle', t: 0, restTimer: 0 };
  setMetrics(`方塊質量約 0.055 kg｜夾爪為運動學碰撞體（教學簡化，未模擬致動器力限制）\nμ = ${mu.toFixed(2)}：μ 越低越容易滑脫，μ 越高越可能隨夾爪升高。\n流程：閉合 → 抬升 →（成功則）按「放開夾爪」讓方塊落回地面。`);
  setStatus('方塊已就位。按「開始實驗」，夾爪閉合後抬升。');
  $('release').disabled = true;
}
function smooth(k) { const x = Math.max(0, Math.min(1, k)); return x * x * (3 - 2 * x); }
function stepGrip() {
  // Compute finger targets from the phase clock, BEFORE world.step().
  const t = phase.t;
  let tx = GRIP_OPEN_X, ty = GRIP_Y0;
  if (phase.state === 'closing') {
    const k = smooth(t / GRIP_CLOSE_T);
    tx = GRIP_OPEN_X + (GRIP_CLOSED_X - GRIP_OPEN_X) * k;
    if (t >= GRIP_CLOSE_T) { phase.state = 'lifting'; phase.t = 0; }
  } else if (phase.state === 'lifting') {
    tx = GRIP_CLOSED_X;
    ty = GRIP_Y0 + (GRIP_Y1 - GRIP_Y0) * Math.min(1, t / GRIP_LIFT_T);
    if (t >= GRIP_LIFT_T) {
      const cubeY = named.cube.translation().y;
      if (cubeY > 0.9) {
        phase.state = 'held';
        setStatus('方塊隨夾爪升高：接觸摩擦暫時足以承載這次負載。按「放開夾爪」讓它落回地面。');
        $('release').disabled = false;
      } else {
        phase.state = 'slipped';
        setStatus('方塊滑落：目前摩擦或夾持接觸不足。調整條件後重試。');
      }
    }
  } else if (phase.state === 'held') {
    tx = GRIP_CLOSED_X; ty = GRIP_Y1;
  } else if (phase.state === 'releasing') {
    const k = smooth(t / GRIP_RELEASE_T);
    tx = GRIP_CLOSED_X + (GRIP_OPEN_X - GRIP_CLOSED_X) * k;
    ty = GRIP_Y1;
    if (t >= GRIP_RELEASE_T) {
      phase.state = 'done';
      setStatus('已放開夾爪：方塊正在落回地面…');
    }
  } else if (phase.state === 'slipped' || phase.state === 'done' || phase.state === 'idle') {
    tx = phase.state === 'done' ? GRIP_OPEN_X : named.fingerTarget.x;
    ty = phase.state === 'done' ? GRIP_Y1 : named.fingerTarget.y;
    if (phase.state === 'idle') { tx = GRIP_OPEN_X; ty = GRIP_Y0; }
  }
  named.fingerTarget = { x: tx, y: ty };
  for (const f of named.fingers) {
    f.body.setNextKinematicTranslation({ x: f.sign * tx, y: ty, z: 0 });
  }
  phase.t += STEP;
}
function syncGripMeshes() {
  for (const f of named.fingers) {
    const p = f.body.translation();
    f.mesh.position.set(p.x, p.y, p.z);
  }
  const p0 = named.fingers[0].body.translation();
  named.bar.position.set(0, p0.y + 0.56, 0);
}
function checkGrip() {
  const cubeY = named.cube.translation().y;
  if (phase.state === 'lifting' && named.fingerTarget.y > 1.0 && cubeY < 0.4) {
    // Slipped mid-lift: the cube stays a dynamic body, so it falls.
    phase.state = 'slipped';
    setStatus('方塊滑落：目前摩擦或夾持接觸不足。調整條件後重試。');
  }
  if ((phase.state === 'slipped' || phase.state === 'done') && speedOf(named.cube) < 0.05) {
    phase.restTimer += STEP;
    if (phase.restTimer > 0.4) {
      running = false;
      setStatus(phase.state === 'slipped'
        ? '方塊已滑落到地面並停下。提高 μ 或檢查接觸位置後再試一次。'
        : '方塊已落回地面並停下。');
      phase.state = 'ended';
    }
  } else if (phase.state === 'slipped' || phase.state === 'done') phase.restTimer = 0;
}

// ---------- tab 5: 錯誤 Collider ----------
const WRONG_SHAPES = [
  { key: 'cube', label: '立方體', visual: '0.52 m', collider: '1.04 m',
    geo: () => new THREE.BoxGeometry(0.52, 0.52, 0.52),
    col: () => RAPIER.ColliderDesc.cuboid(0.52, 0.52, 0.52), restY: 0.52, float: 0.26 },
  { key: 'sphere', label: '球體', visual: 'Ø 0.52 m', collider: 'Ø 1.04 m',
    geo: () => new THREE.SphereGeometry(0.26, 32, 24),
    col: () => RAPIER.ColliderDesc.ball(0.52), restY: 0.52, float: 0.26 },
  { key: 'cyl', label: '圓柱體', visual: 'Ø 0.52 × 0.52 m', collider: 'Ø 1.04 × 1.04 m',
    geo: () => new THREE.CylinderGeometry(0.26, 0.26, 0.52, 32),
    col: () => RAPIER.ColliderDesc.cylinder(0.52, 0.52), restY: 0.52, float: 0.26 },
  { key: 'irreg', label: '不規則方體', visual: '0.52 × 0.34 × 0.66 m', collider: '1.04 × 0.68 × 1.32 m',
    geo: () => new THREE.BoxGeometry(0.52, 0.34, 0.66),
    col: () => RAPIER.ColliderDesc.cuboid(0.52, 0.34, 0.66), restY: 0.34, float: 0.17 },
];
function buildWrongTab() {
  const key = $('wrongShape').value;
  const d = WRONG_SHAPES.find((s) => s.key === key) || WRONG_SHAPES[0];
  const mesh = new THREE.Mesh(d.geo(), mat(LIME));
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.position.set(0, d.restY + 1.5, 0);
  mesh.add(wireFor(mesh.geometry, 0xf59e0b)); // oversized collider in orange
  const { body } = makeDynamic(mesh, d.col(),
    { x: 0, y: d.restY + 1.5, z: 0, friction: 0.5 });
  named.cube = body;
  named.wrong = d;
  phase = { state: 'idle', restTimer: 0 };
  setMetrics(`${d.label}：視覺 ${d.visual}｜碰撞體 ${d.collider}（2 倍大）\n碰撞體比視覺大一倍時，物體會在視覺碰到地面之前就被碰撞體撐住，看起來像懸空。\n開始實驗後，物體會落下並停在碰撞體接觸地面的高度。`);
  setStatus(`${d.label}已就位（視覺 ${d.visual}，橘色碰撞盒 ${d.collider}）。按「開始實驗」讓它落下。`);
}
function checkWrong() {
  if (phase.state !== 'dropping') return;
  const b = named.cube;
  if (speedOf(b) < 0.05) {
    phase.restTimer += STEP;
    if (phase.restTimer > 0.4) {
      running = false; phase.state = 'done';
      const d = named.wrong;
      setStatus(`碰撞體先接觸地面：視覺 ${d.visual}，碰撞體 ${d.collider}，${d.label}懸空約 ${d.float.toFixed(2)} m。`);
    }
  } else phase.restTimer = 0;
}

// ---------- tab switching / run control ----------
const CAMERAS = {
  mesh: { pos: [0, 3.4, 11.5], tgt: [0, 0.9, 0] },
  fall: { pos: [4.5, 3.6, 7.5], tgt: [0, 1.5, 0] },
  slope: { pos: [7.5, 4.6, 9.5], tgt: [0.3, 1.1, 0] },
  grip: { pos: [4.2, 3.4, 7], tgt: [0, 1.0, 0] },
  wrong: { pos: [4.5, 3.6, 7.5], tgt: [0, 0.9, 0] },
};
const BUILDERS = {
  mesh: buildMeshTab, fall: buildFallTab, slope: buildSlopeTab,
  grip: buildGripTab, wrong: buildWrongTab,
};
function switchPanels(id) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  document.querySelectorAll('.tabpanel').forEach((p) => p.classList.toggle('on', p.id === 'panel-' + id));
  $('release').hidden = id !== 'grip';
  updateHud();
}
function buildTab(id) {
  tab = id;
  running = false; simTime = 0; acc = 0; stepCount = 0; phase = null;
  switchPanels(id);
  if (!ready) return;
  dynPairs = []; wires = []; named = {};
  if (scene) {
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
  }
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b121b);
  scene.fog = new THREE.FogExp2(0x0b121b, 0.02);
  if (envRT) {
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;
  }
  addLights();
  world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = STEP; // 120 Hz substeps: anti-tunnelling
  addGround();
  BUILDERS[id]();
  const cam = CAMERAS[id];
  camera.position.set(...cam.pos);
  controls.target.set(...cam.tgt);
  controls.update();
  updateHud();
}
function startRun() {
  if (!ready) { setStatus('載入中，請稍候…'); return; }
  if (running) return;
  buildTab(tab); // fresh scene every run
  if (tab === 'mesh') runMesh();
  else if (tab === 'fall') phase = { state: 'falling', t0: simTime, tFall: null, restTimer: 0 };
  else if (tab === 'slope') phase = { state: 'sliding', t0: simTime, moved: false, restTimer: 0 };
  else if (tab === 'grip') { phase = { state: 'closing', t: 0, restTimer: 0 }; $('release').disabled = true; }
  else if (tab === 'wrong') phase = { state: 'dropping', restTimer: 0 };
  running = true;
  setStatus('實驗進行中…');
  updateHud();
}
function stepPhysics() {
  simTime += STEP; stepCount += 1;
  if (tab === 'grip') stepGrip();
  world.step();
  if (tab === 'fall') checkFall();
  else if (tab === 'slope') checkSlope();
  else if (tab === 'mesh') checkMesh();
  else if (tab === 'wrong') checkWrong();
  else if (tab === 'grip') checkGrip();
  if (!running || (stepCount % 6) === 0) updateHud();
}
function animate(now) {
  requestAnimationFrame(animate);
  if (!ready) return;
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016);
  lastT = now;
  if (running) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 6) { stepPhysics(); acc -= STEP; n += 1; }
    if (n === 6) acc = 0;
  }
  syncMeshes();
  if (tab === 'grip' && named.fingers) syncGripMeshes();
  controls.update();
  renderer.render(scene, camera);
}

// ---------- boot / UI wiring ----------
function initRenderer() {
  const holder = $('scene');
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  holder.append(renderer.domElement);

  if (RoomEnvironment) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
  }

  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.minDistance = 3; controls.maxDistance = 28;
  controls.maxPolarAngle = Math.PI * 0.492;
  const resize = () => {
    const w = holder.clientWidth || 800, h = holder.clientHeight || 540;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(holder);
  window.addEventListener('resize', resize);
  resize();
}
async function boot() {
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    ({ RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js'));
    RAPIER = (await import('rapier')).default;
    await RAPIER.init();
    initRenderer();
    ready = true;
    buildTab(tab);
    setStatus('就緒：切換分頁後按「開始實驗」。拖曳旋轉、滾輪縮放。');
    updateHud();
    requestAnimationFrame(animate);
  } catch (e) {
    setStatus('載入失敗：需要連線下載 Three.js / Rapier 函式庫。' +
      (e && e.message ? '（' + e.message + '）' : ''));
    updateHud('ERROR · RAPIER 3D');
  }
}

document.querySelectorAll('.tabs button').forEach((b) => {
  b.addEventListener('click', () => { if (ready) buildTab(b.dataset.tab); else { tab = b.dataset.tab; switchPanels(tab); } });
});
$('run').addEventListener('click', startRun);
$('reset').addEventListener('click', () => {
  if (!ready) return;
  buildTab(tab);
  setStatus('已重設場景。');
});
$('release').addEventListener('click', () => {
  if (!ready || tab !== 'grip' || !phase || phase.state !== 'held') return;
  phase.state = 'releasing'; phase.t = 0;
  $('release').disabled = true;
  setStatus('正在放開夾爪…');
});
$('showCollider').addEventListener('change', (e) => {
  wires.forEach((w) => { w.visible = e.target.checked; });
});
$('muSlope').addEventListener('input', () => {
  const mu = parseFloat($('muSlope').value);
  $('muSlopeVal').textContent = mu.toFixed(2);
  updateSlopeMetrics();
  if (ready && tab === 'slope' && named.slopeCol) {
    named.slopeCol.setFriction(mu);
    if (named.cubeCol) named.cubeCol.setFriction(mu);
  }
});
$('muGrip').addEventListener('input', () => {
  const mu = parseFloat($('muGrip').value);
  $('muGripVal').textContent = mu.toFixed(2);
  if (ready && tab === 'grip') {
    for (const f of named.fingers || []) f.col.setFriction(mu);
    if (named.cubeCol) named.cubeCol.setFriction(mu);
  }
});
$('wrongShape').addEventListener('change', () => { if (ready) buildTab('wrong'); });
addEventListener('pagehide', () => {
  envRT?.dispose();
  renderer?.dispose();
});
boot();
